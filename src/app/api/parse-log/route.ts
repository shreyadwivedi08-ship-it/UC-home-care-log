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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawText = typeof body?.text === "string" ? body.text.trim() : "";
    const city = typeof body?.city === "string" ? body.city : "Delhi NCR";

    if (!rawText) {
      return NextResponse.json(
        { error: "Please enter a brief description of a past home or salon service." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(fallbackParseLog(rawText));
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
3. Estimate monthsAgo (0.25 for this week/yesterday, 0.5 for 2 weeks ago, 1 for last month, etc. relative to ${currentMonth}).
4. Compute a crisp goodUntilLabel based on the category's typical cycle (e.g., "Good until May 2027" or "Due soon for refresh").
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

      return {
        serviceTitle: String(item.serviceTitle || cat.name).slice(0, 64),
        categoryId: safeId,
        categoryName: cat.name,
        provider:
          item.provider === "Local / Offline"
            ? ("Local / Offline" as const)
            : ("Urban Company" as const),
        dateLabel: String(item.dateLabel || "Recently").slice(0, 24),
        monthsAgo:
          typeof item.monthsAgo === "number" && Number.isFinite(item.monthsAgo)
            ? Math.max(0, Math.min(24, item.monthsAgo))
            : 1,
        goodUntilLabel: String(item.goodUntilLabel || cat.cycleLabel).slice(0, 40),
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
      { error: "Could not parse that note right now. Please try a short service phrase like 'UC AC service in April'." },
      { status: 500 }
    );
  }
}
