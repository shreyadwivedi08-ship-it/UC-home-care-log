import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import {
  CORE_CATALOG,
  VALID_CATEGORY_IDS,
  fallbackParseLog,
  getCatalogById,
  getCurrentMonthYear,
  getGeminiClient,
  getModelName,
} from "@/lib/gemini";
import type { CategoryId, ParseLogResponse } from "@/types/care";

const BASE_CYCLE_MONTHS: Record<CategoryId, number> = {
  womens_salon: 1,
  mens_salon: 1,
  bathroom_kitchen_clean: 2,
  plumber_electrician: 4,
  sofa_carpet_clean: 6,
  ro_purifier: 6,
  ac_appliance_care: 6,
  pest_control: 6,
};

function computeGoodUntilLabel(
  categoryId: CategoryId,
  monthsAgo: number,
  serviceTitle = "",
  householdType = ""
): string {
  const safeMonthsAgo =
    Number.isFinite(monthsAgo) && monthsAgo >= 0 ? monthsAgo : 0;
  const title = serviceTitle.toLowerCase();
  let cycle = BASE_CYCLE_MONTHS[categoryId] ?? 3;

  if (categoryId === "ac_appliance_care") {
    if (title.includes("geyser") || title.includes("heater")) cycle = 12;
  } else if (categoryId === "bathroom_kitchen_clean") {
    if (title.includes("chimney") || title.includes("exhaust")) cycle = 3;
  } else if (categoryId === "pest_control") {
    if (title.includes("termite")) cycle = 12;
  } else if (categoryId === "ro_purifier") {
    if (title.includes("membrane")) cycle = 12;
  } else if (categoryId === "plumber_electrician") {
    if (
      title.includes("switch") ||
      title.includes("fan") ||
      title.includes("wiring")
    ) {
      cycle = 6;
    }
  }

  if (
    householdType === "Family with Kids & Pets" &&
    (categoryId === "sofa_carpet_clean" ||
      categoryId === "bathroom_kitchen_clean")
  ) {
    cycle = Math.max(1.5, cycle - 1);
  }

  const remaining = cycle - safeMonthsAgo;

  if (remaining <= -1) {
    const overdue = Math.round(Math.abs(remaining));
    return `Overdue by ~${overdue} mo${overdue > 1 ? "s" : ""}`;
  }
  if (remaining <= 0.15) {
    return "Due now";
  }
  if (remaining < 0.85) {
    const weeks = Math.max(1, Math.round(remaining * 4));
    return `Good for ~${weeks} more wk${weeks > 1 ? "s" : ""}`;
  }

  const target = new Date(Date.now() + Math.round(remaining * 30.4) * 86400000);
  const monthYear = target.toLocaleDateString("en-IN", {
    month: "short",
    year: "numeric",
  });
  return `Good until ${monthYear}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    const city = typeof body?.city === "string" ? body.city : "Delhi NCR";
    const householdType =
      typeof body?.householdType === "string" ? body.householdType : "";

    if (!rawText) {
      return NextResponse.json(
        {
          error:
            "Please enter a brief description of a past home or salon service.",
        },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      const fallback = fallbackParseLog(rawText);
      fallback.entries = fallback.entries.map((entry) => ({
        ...entry,
        goodUntilLabel: computeGoodUntilLabel(
          entry.categoryId,
          entry.monthsAgo,
          entry.serviceTitle,
          householdType
        ),
      }));
      return NextResponse.json(fallback);
    }

    const currentMonth = getCurrentMonthYear();
    const catalogSummary = CORE_CATALOG.map(
      (c) =>
        `- ${c.id}: "${c.name}" (cycle: ${c.typicalCycleMonths} mos; examples: ${c.examples.join(", ")})`
    ).join("\n");

    const systemInstruction = `You are a structured Home Service Log Parser for an Urban Company companion MVP (focus: Post-Visit Recall & Consideration).
Current date context: ${currentMonth}. User city: ${city}.

Allowed Urban Company Core Category IDs (use ONLY these exact IDs):
${catalogSummary}

Rules:
1. Users may write casual English or Hinglish and may mention 1 to 4 different services in one sentence (e.g., "Diwali se pehle local bande se sofa clean aur last week UC se geyser repair"). Split every distinct service into its own entry.
2. Classify provider strictly as "Urban Company" or "Local / Offline". If the user mentions UC / Urban Company / UrbanClap, use "Urban Company". If they mention local, nearby salon, society plumber, maid/vendor, brand helpline, or NoBroker, use "Local / Offline". If unspecified, default to "Urban Company".
3. Estimate monthsAgo accurately relative to ${currentMonth} (0.25 for this week/yesterday, 0.5 for 2 weeks ago, 1 for last month, 2 for 2 months ago, etc.).
4. Provide a brief goodUntilLabel based on the category's typical cycle.
5. GUARDRAIL: If the user asks to book a slot, pay, fetch live prices, contact a professional, or requests InstaHelp/daily maid or home painting quotes, set guardrailNote explaining politely that this companion tracks past home care and 90-day recall only (no live booking, pricing, or scraping) and links to urbancompany.com. Otherwise set guardrailNote to null.
6. If the input is total gibberish with zero recognizable home/salon/repair service, return an empty entries array and a friendly guardrailNote asking for a home/salon service example.`;

    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: `Parse this user household service note into structured JSON entries: "${rawText}"`,
      config: {
        systemInstruction,
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            entries: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  serviceTitle: { type: Type.STRING },
                  categoryId: { type: Type.STRING },
                  provider: {
                    type: Type.STRING,
                    enum: ["Urban Company", "Local / Offline"],
                  },
                  dateLabel: { type: Type.STRING },
                  monthsAgo: { type: Type.NUMBER },
                  goodUntilLabel: { type: Type.STRING },
                },
                required: [
                  "serviceTitle",
                  "categoryId",
                  "provider",
                  "dateLabel",
                  "monthsAgo",
                  "goodUntilLabel",
                ],
              },
            },
            guardrailNote: { type: Type.STRING, nullable: true },
          },
          required: ["entries", "guardrailNote"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : [];

    const cleanedEntries = rawEntries.map((item: Record<string, unknown>) => {
      const candidateId = String(item.categoryId || "");
      const safeId: CategoryId = VALID_CATEGORY_IDS.has(candidateId)
        ? (candidateId as CategoryId)
        : "plumber_electrician";
      const cat = getCatalogById(safeId);
      const serviceTitle = String(item.serviceTitle || cat.name).slice(0, 64);
      const monthsAgo =
        typeof item.monthsAgo === "number" && Number.isFinite(item.monthsAgo)
          ? Math.max(0, Math.min(24, item.monthsAgo))
          : 1;

      return {
        serviceTitle,
        categoryId: safeId,
        categoryName: cat.name,
        provider:
          item.provider === "Local / Offline"
            ? ("Local / Offline" as const)
            : ("Urban Company" as const),
        dateLabel: String(item.dateLabel || "Recently").slice(0, 24),
        monthsAgo,
        goodUntilLabel: computeGoodUntilLabel(
          safeId,
          monthsAgo,
          serviceTitle,
          householdType
        ),
        sourceNote: rawText,
      };
    });

    const payload: ParseLogResponse = {
      entries: cleanedEntries,
      guardrailNote:
        typeof parsed.guardrailNote === "string" && parsed.guardrailNote.trim()
          ? parsed.guardrailNote.trim()
          : null,
      poweredBy: "gemini",
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error("parse-log error:", err);
    return NextResponse.json(
      {
        error:
          "Could not parse that note right now. Please try a short service phrase like 'UC AC service in April'.",
      },
      { status: 500 }
    );
  }
}
