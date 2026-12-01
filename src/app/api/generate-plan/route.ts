import { NextRequest, NextResponse } from "next/server";
import { Type } from "@google/genai";
import {
  CORE_CATALOG,
  VALID_CATEGORY_IDS,
  fallbackGeneratePlan,
  getCatalogById,
  getCurrentMonthYear,
  getGeminiClient,
  getModelName,
} from "@/lib/gemini";
import type {
  CarePlan,
  CategoryId,
  HouseholdType,
  ServiceLogEntry,
  SmartReminder,
} from "@/types/care";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const entries: ServiceLogEntry[] = Array.isArray(body?.entries)
      ? body.entries
      : [];
    const city: string =
      typeof body?.city === "string" && body.city.trim()
        ? body.city.trim()
        : "Delhi NCR";

    const ALLOWED_HOUSEHOLDS: HouseholdType[] = [
      "Solo Renter",
      "Working Couple",
      "Nuclear Family",
      "Living with Parents",
      "Joint Family",
      "Family with Kids & Pets",
    ];
    const householdType: HouseholdType =
      typeof body?.householdType === "string" &&
      ALLOWED_HOUSEHOLDS.includes(body.householdType as HouseholdType)
        ? (body.householdType as HouseholdType)
        : "Nuclear Family";

    const cityAqi =
      typeof body?.aqi === "number" && Number.isFinite(body.aqi)
        ? Math.round(body.aqi)
        : null;
    const aqiCategory =
      typeof body?.aqiCategory === "string" ? body.aqiCategory : "";
    const aqiContext = cityAqi
      ? `Current Air Quality: AQI ${cityAqi} (${aqiCategory || "measured"}). When AQI is 150 or higher, factor dust and pollution into sofa/carpet cleaning, AC filter descaling, or kitchen exhaust suggestions where relevant.`
      : "";

    const dismissedCategories: string[] = Array.isArray(
      body?.dismissedCategories
    )
      ? body.dismissedCategories.map(String)
      : [];

    const ai = getGeminiClient();
    if (!ai) {
      return NextResponse.json(
        fallbackGeneratePlan({
          entries,
          city,
          householdType,
          dismissedCategories,
        })
      );
    }

    const currentMonth = getCurrentMonthYear();
    const catalogContext = CORE_CATALOG.map((c) => ({
      id: c.id,
      name: c.name,
      typicalCycleMonths: c.typicalCycleMonths,
      cycleLabel: c.cycleLabel,
      seasonalPeaks: c.seasonalPeaks,
      examples: c.examples,
    }));

    const userHistorySummary =
      entries.length > 0
        ? entries.map((e) => ({
            service: e.serviceTitle,
            categoryId: e.categoryId,
            provider: e.provider,
            dateLabel: e.dateLabel,
            monthsAgo: e.monthsAgo,
          }))
        : [];

    const systemInstruction = `You are the AI Reasoning Engine for Urban Company's "My Home Care Log & Smart Maintenance Tracker" MVP.
Your sole product objective is Post-Visit Recall & Consideration (BO 1): keeping the home care log useful between visits and surfacing at most 2 genuinely relevant cross-category reminders inside a 90-day window.

STRICT RULES:
1. NEVER recommend a category that the user already completed recently (where monthsAgo < 70% of that category's typicalCycleMonths). Example: if they serviced AC 1 month ago, DO NOT recommend AC service again — recommend a DIFFERENT relevant category!
2. NEVER recommend any category listed in dismissedCategories.
3. ONLY pick categoryId values from the provided Core Catalog JSON. NEVER suggest InstaHelp, daily maid, wall panels, home painting, coupons, discounts, or fake prices.
4. Return AT MOST 2 reminders (or fewer if nearly everything is covered/dismissed).
5. Each reminder's "whyNow" must be concrete, warm, non-pushy, and 1-2 short sentences explicitly connecting: (a) the user's city & current Indian season (${currentMonth} in ${city}), (b) their household type (${householdType}), and (c) what they have or haven't done in their log.
6. Offline-to-UC Awareness (PO 1.2): If the user previously logged any "Local / Offline" service in their history, and a recommended category either matches an overdue offline job OR bridges from their offline habit, include a crisp, non-pushy 1-sentence "offlineBridgeNote" letting them know Urban Company covers that service with digital records. Otherwise set offlineBridgeNote to null.
7. Keep pulseHeadline under 7 words and pulseSubtext under 18 words.${
      aqiContext ? `\n8. ${aqiContext}` : ""
    }`;

    const promptPayload = JSON.stringify({
      currentMonth,
      city,
      householdType,
      cityAqi,
      aqiCategory,
      dismissedCategories,
      loggedServices: userHistorySummary,
      allowedCoreCatalog: catalogContext,
    });

    const response = await ai.models.generateContent({
      model: getModelName(),
      contents: `Generate a personalized 90-day Home Care Plan and max 2 cross-category reminders from this JSON context:\n${promptPayload}`,
      config: {
        systemInstruction,
        temperature: 0.25,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            pulseHeadline: { type: Type.STRING },
            pulseSubtext: { type: Type.STRING },
            reminders: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  categoryId: { type: Type.STRING },
                  suggestedService: { type: Type.STRING },
                  whyNow: { type: Type.STRING },
                  timingWindow: { type: Type.STRING },
                  offlineBridgeNote: { type: Type.STRING, nullable: true },
                },
                required: [
                  "categoryId",
                  "suggestedService",
                  "whyNow",
                  "timingWindow",
                  "offlineBridgeNote",
                ],
              },
            },
          },
          required: ["pulseHeadline", "pulseSubtext", "reminders"],
        },
      },
    });

    const parsed = JSON.parse(response.text || "{}");
    const dismissedSet = new Set(dismissedCategories);
    const recentlyDoneSet = new Set(
      entries
        .filter(
          (e) =>
            e.monthsAgo < getCatalogById(e.categoryId).typicalCycleMonths * 0.65
        )
        .map((e) => e.categoryId)
    );

    const rawReminders = Array.isArray(parsed.reminders)
      ? parsed.reminders
      : [];
    const seen = new Set<string>();
    const safeReminders: SmartReminder[] = [];

    for (const r of rawReminders) {
      const id = String(r.categoryId || "");
      if (!VALID_CATEGORY_IDS.has(id)) continue;
      if (
        dismissedSet.has(id) ||
        recentlyDoneSet.has(id as CategoryId) ||
        seen.has(id)
      ) {
        continue;
      }
      seen.add(id);
      const cat = getCatalogById(id as CategoryId);
      safeReminders.push({
        categoryId: cat.id,
        categoryName: cat.name,
        suggestedService: String(r.suggestedService || cat.examples[0]).slice(
          0,
          64
        ),
        whyNow: String(r.whyNow || "").slice(0, 360),
        timingWindow: String(r.timingWindow || "Next 30–60 days").slice(0, 42),
        typicalCycle: cat.cycleLabel,
        offlineBridgeNote:
          typeof r.offlineBridgeNote === "string" && r.offlineBridgeNote.trim()
            ? r.offlineBridgeNote.trim().slice(0, 220)
            : null,
        exploreUrl: cat.exploreUrl,
      });
      if (safeReminders.length >= 2) break;
    }

    const plan: CarePlan = {
      pulseHeadline: String(
        parsed.pulseHeadline ||
          (safeReminders.length > 0
            ? `${safeReminders.length} timely reminders ready`
            : "Your home is all caught up")
      ).slice(0, 64),
      pulseSubtext: String(
        parsed.pulseSubtext ||
          `Tailored for ${city} (${householdType}) in ${currentMonth}.`
      ).slice(0, 140),
      reminders: safeReminders,
      poweredBy: "gemini",
    };

    return NextResponse.json(plan);
  } catch (err) {
    console.error("generate-plan error:", err);
    return NextResponse.json(
      {
        error: "Unable to refresh your 90-day plan right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
