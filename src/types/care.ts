export type HouseholdType =
  | "Solo Renter"
  | "Working Couple"
  | "Nuclear Family"
  | "Living with Parents"
  | "Joint Family"
  | "Family with Kids & Pets";

export type ProviderType = "Urban Company" | "Local / Offline";

export type CategoryId =
  | "womens_salon"
  | "mens_salon"
  | "bathroom_kitchen_clean"
  | "sofa_carpet_clean"
  | "ac_appliance_care"
  | "plumber_electrician"
  | "ro_purifier"
  | "pest_control";

export interface CatalogItem {
  id: CategoryId;
  name: string;
  shortName: string;
  group: string;
  typicalCycleMonths: number;
  cycleLabel: string;
  seasonalPeaks: string[];
  householdFit: string[];
  examples: string[];
  exploreUrl: string;
}

export interface ServiceLogEntry {
  id: string;
  serviceTitle: string;
  categoryId: CategoryId;
  categoryName: string;
  provider: ProviderType;
  dateLabel: string; // e.g., "Nov 2026" or "Last week"
  monthsAgo: number; // numeric estimate used to prevent spammy repeat nudges
  goodUntilLabel: string; // e.g., "Good until Apr 2027"
  sourceNote?: string;
}

export interface SmartReminder {
  categoryId: CategoryId;
  categoryName: string;
  suggestedService: string;
  whyNow: string;
  timingWindow: string; // e.g., "Ideal in next 2-4 weeks"
  typicalCycle: string;
  offlineBridgeNote: string | null; // highlights UC covers a category user did offline
  exploreUrl: string;
}

export interface CarePlan {
  pulseHeadline: string;
  pulseSubtext: string;
  reminders: SmartReminder[];
  poweredBy: "gemini" | "fallback";
}

export interface ParseLogResponse {
  entries: Omit<ServiceLogEntry, "id">[];
  guardrailNote: string | null;
  poweredBy: "gemini" | "fallback";
}
