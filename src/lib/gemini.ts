import { GoogleGenAI } from "@google/genai";
import catalog from "@/data/uc_core_catalog.json";
import type {
  CatalogItem,
  CategoryId,
  HouseholdType,
  ParseLogResponse,
  CarePlan,
  ServiceLogEntry,
  SmartReminder,
} from "@/types/care";

export const CORE_CATALOG = catalog as CatalogItem[];

export const VALID_CATEGORY_IDS = new Set<string>(
  CORE_CATALOG.map((c) => c.id)
);

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.ucapi_key)?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

export function getModelName(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
}

export function getCurrentMonthYear(): string {
  return new Date().toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });
}

export function getCatalogById(id: string): CatalogItem {
  return (
    CORE_CATALOG.find((c) => c.id === id) ||
    CORE_CATALOG.find((c) => c.id === "plumber_electrician")!
  );
}

/**
 * Deterministic fallback parser ONLY used if GEMINI_API_KEY is not configured yet.
 */
export function fallbackParseLog(text: string): ParseLogResponse {
  const lower = text.toLowerCase();
  const guardrailWords = ["book now", "confirm slot", "call technician", "live price", "schedule a pro"];
  const hitGuardrail = guardrailWords.some((w) => lower.includes(w));

  const provider =
    lower.includes("local") ||
    lower.includes("offline") ||
    lower.includes("nearby") ||
    lower.includes("society") ||
    lower.includes("brand")
      ? "Local / Offline"
      : "Urban Company";

  const matchers: Array<{ keys: string[]; id: CategoryId; title: string }> = [
    { keys: ["ac", "geyser", "washing", "fridge", "microwave", "appliance"], id: "ac_appliance_care", title: lower.includes("geyser") ? "Geyser Repair & Check" : "AC / Appliance Service" },
    { keys: ["ro", "purifier", "water filter"], id: "ro_purifier", title: "RO Water Purifier Service" },
    { keys: ["bathroom", "kitchen", "chimney", "deep clean"], id: "bathroom_kitchen_clean", title: lower.includes("kitchen") ? "Kitchen Deep Cleaning" : "Bathroom Deep Cleaning" },
    { keys: ["sofa", "carpet", "mattress"], id: "sofa_carpet_clean", title: "Sofa / Carpet Cleaning" },
    { keys: ["pest", "cockroach", "termite", "ant"], id: "pest_control", title: "Pest Control Service" },
    { keys: ["plumb", "tap", "pipe", "electric", "switch", "fan", "carpenter", "door"], id: "plumber_electrician", title: lower.includes("electr") ? "Electrical Repair" : "Plumbing / Home Repair" },
    { keys: ["beard", "kid", "son", "men", "barber"], id: "mens_salon", title: lower.includes("son") || lower.includes("kid") ? "Kid's Haircut at Home" : "Men's Grooming" },
    { keys: ["salon", "facial", "wax", "manicure", "pedicure", "spa", "massage", "haircut"], id: "womens_salon", title: "At-Home Salon & Spa" },
  ];

  const matched = matchers.filter((m) => m.keys.some((k) => lower.includes(k)));
  const picks = matched.length > 0 ? matched.slice(0, 3) : [{ id: "plumber_electrician" as CategoryId, title: text.trim().slice(0, 48) }];

  const monthsAgo =
    lower.includes("yesterday") || lower.includes("week") || lower.includes("recent")
      ? 0.25
      : lower.includes("last month")
        ? 1
        : lower.includes("2 month") || lower.includes("two month")
          ? 2
          : lower.includes("april") || lower.includes("summer")
            ? 5
            : 1;

  const dateLabel =
    monthsAgo < 1
      ? "Recently"
      : monthsAgo === 1
        ? "Last month"
        : `${Math.round(monthsAgo)} mos ago`;

  const entries = picks.map((p) => {
    const cat = getCatalogById(p.id);
    const remaining = Math.max(1, Math.round(cat.typicalCycleMonths - monthsAgo));
    return {
      serviceTitle: p.title,
      categoryId: cat.id,
      categoryName: cat.name,
      provider: provider as "Urban Company" | "Local / Offline",
      dateLabel,
      monthsAgo,
      goodUntilLabel:
        monthsAgo >= cat.typicalCycleMonths
          ? "Due for a refresh"
          : `Good for ~${remaining} more mo${remaining > 1 ? "s" : ""}`,
      sourceNote: text.trim(),
    };
  });

  return {
    entries,
    guardrailNote: hitGuardrail
      ? "This companion tracks your home care history and 90-day reminders only—it does not book slots or fetch live prices. Use Explore on UC to book directly."
      : null,
    poweredBy: "fallback",
  };
}

/**
 * Deterministic fallback plan ONLY used if GEMINI_API_KEY is not configured yet.
 */
export function fallbackGeneratePlan(params: {
  entries: ServiceLogEntry[];
  city: string;
  householdType: HouseholdType;
  dismissedCategories: string[];
}): CarePlan {
  const recentIds = new Set(
    params.entries
      .filter((e) => e.monthsAgo < getCatalogById(e.categoryId).typicalCycleMonths * 0.7)
      .map((e) => e.categoryId)
  );
  const dismissed = new Set(params.dismissedCategories);
  const offlineCategories = new Set(
    params.entries.filter((e) => e.provider === "Local / Offline").map((e) => e.categoryId)
  );

  const monthIdx = new Date().getMonth(); // 0-11
  const season =
    monthIdx >= 10 || monthIdx <= 1
      ? "winter"
      : monthIdx >= 2 && monthIdx <= 5
        ? "summer"
        : "monsoon";

  const priorityBySeason: Record<string, CategoryId[]> = {
    winter: [
      "ac_appliance_care",
      "bathroom_kitchen_clean",
      "sofa_carpet_clean",
      "ro_purifier",
      "womens_salon",
      "mens_salon",
      "plumber_electrician",
      "pest_control",
    ],
    summer: [
      "ac_appliance_care",
      "pest_control",
      "ro_purifier",
      "bathroom_kitchen_clean",
      "womens_salon",
      "mens_salon",
      "sofa_carpet_clean",
      "plumber_electrician",
    ],
    monsoon: [
      "bathroom_kitchen_clean",
      "ro_purifier",
      "pest_control",
      "plumber_electrician",
      "sofa_carpet_clean",
      "womens_salon",
      "mens_salon",
      "ac_appliance_care",
    ],
  };

  const candidates = priorityBySeason[season].filter(
    (id) => !recentIds.has(id) && !dismissed.has(id)
  );

  const reminders: SmartReminder[] = candidates.slice(0, 2).map((id) => {
    const cat = getCatalogById(id);
    const serviceExample =
      id === "ac_appliance_care" && season === "winter"
        ? "Geyser Check & Winter Appliance Care"
        : cat.examples[0];

    const offlineNote = offlineCategories.has(id)
      ? `You handled ${cat.shortName} offline earlier — Urban Company also offers this with standardized digital bills.`
      : null;

    return {
      categoryId: cat.id,
      categoryName: cat.name,
      suggestedService: serviceExample,
      whyNow: `Well-timed for ${params.city}'s ${season} routine for a ${params.householdType.toLowerCase()} — and not covered in your recent log.`,
      timingWindow: "Suggested within next 30–60 days",
      typicalCycle: cat.cycleLabel,
      offlineBridgeNote: offlineNote,
      exploreUrl: cat.exploreUrl,
    };
  });

  return {
    pulseHeadline:
      reminders.length > 0
        ? `${reminders.length} timely 90-day reminder${reminders.length > 1 ? "s" : ""} ready`
        : "Your home looks all caught up!",
    pulseSubtext:
      params.entries.length > 0
        ? `Based on ${params.entries.length} logged service${params.entries.length > 1 ? "s" : ""} in ${params.city} (${params.householdType}).`
        : `Add 1–2 recent UC or local services above to personalize your ${params.city} 90-day plan.`,
    reminders,
    poweredBy: "fallback",
  };
}
