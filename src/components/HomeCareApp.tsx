"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles,
  ChevronDown,
  Home,
  ClipboardList,
  LayoutGrid,
  ShieldCheck,
  ExternalLink,
  CheckCircle2,
  X,
  RotateCcw,
  Trash2,
  Loader2,
  ArrowRight,
  Info,
  Wind,
  Droplets,
  Wrench,
  Sofa,
  Scissors,
  UserCheck,
  Bug,
  Bath,
  Clock,
  Check,
  Layers,
  Plus,
} from "lucide-react";
import catalog from "@/data/uc_core_catalog.json";
import type {
  CarePlan,
  CatalogItem,
  CategoryId,
  HouseholdType,
  ParseLogResponse,
  ServiceLogEntry,
  SmartReminder,
} from "@/types/care";

type ExtendedHouseholdType =
  | HouseholdType
  | "Working Couple"
  | "Joint Family"
  | "Family with Kids & Pets";

interface CityAqiInfo {
  aqi: number;
  category: "Good" | "Moderate" | "Poor" | "Very Poor" | "Severe";
  badgeClass: string;
  careHint: string;
  source: "live" | "typical";
}

const CITY_GEO: Record<
  string,
  { lat: number; lon: number; fallbackAqi: number }
> = {
  "Delhi NCR": { lat: 28.6139, lon: 77.209, fallbackAqi: 285 },
  Mumbai: { lat: 19.076, lon: 72.8777, fallbackAqi: 135 },
  Bangalore: { lat: 12.9716, lon: 77.5946, fallbackAqi: 82 },
  Hyderabad: { lat: 17.385, lon: 78.4867, fallbackAqi: 112 },
  Pune: { lat: 18.5204, lon: 73.8567, fallbackAqi: 108 },
  Chennai: { lat: 13.0827, lon: 80.2707, fallbackAqi: 94 },
  Kolkata: { lat: 22.5726, lon: 88.3639, fallbackAqi: 198 },
  Jaipur: { lat: 26.9124, lon: 75.7873, fallbackAqi: 176 },
  Patna: { lat: 25.5941, lon: 85.1376, fallbackAqi: 242 },
  Varanasi: { lat: 25.3176, lon: 82.9739, fallbackAqi: 215 },
  Ahmedabad: { lat: 23.0225, lon: 72.5714, fallbackAqi: 164 },
  Lucknow: { lat: 26.8467, lon: 80.9462, fallbackAqi: 228 },
};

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

const WHEN_OPTIONS = [
  { label: "This week", monthsAgo: 0.25 },
  { label: "2 weeks ago", monthsAgo: 0.5 },
  { label: "Last month", monthsAgo: 1 },
  { label: "3 months ago", monthsAgo: 3 },
  { label: "6 months ago", monthsAgo: 6 },
];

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

function buildAqiInfo(aqi: number, source: "live" | "typical"): CityAqiInfo {
  if (aqi <= 50) {
    return {
      aqi,
      category: "Good",
      badgeClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
      careHint: "Clean air — follow normal home care cycles.",
      source,
    };
  }
  if (aqi <= 100) {
    return {
      aqi,
      category: "Moderate",
      badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/30",
      careHint: "Light urban dust — keep AC filters & vents on schedule.",
      source,
    };
  }
  if (aqi <= 200) {
    return {
      aqi,
      category: "Poor",
      badgeClass: "bg-orange-500/20 text-orange-200 border-orange-400/30",
      careHint: "Elevated dust — prioritize AC filters, sofa & chimney care.",
      source,
    };
  }
  if (aqi <= 300) {
    return {
      aqi,
      category: "Very Poor",
      badgeClass: "bg-rose-500/20 text-rose-200 border-rose-400/30",
      careHint: "Heavy fine dust — sofas, carpets & AC coils trap dust fast.",
      source,
    };
  }
  return {
    aqi,
    category: "Severe",
    badgeClass: "bg-purple-500/25 text-purple-200 border-purple-400/40",
    careHint: "Severe smog — prioritize indoor dust & AC filter cleaning.",
    source,
  };
}

function getFallbackCityAqi(city: string): CityAqiInfo {
  const entry = CITY_GEO[city];
  return buildAqiInfo(entry ? entry.fallbackAqi : 125, "typical");
}

async function fetchLiveCityAqi(city: string): Promise<CityAqiInfo> {
  const entry = CITY_GEO[city];
  if (!entry) return getFallbackCityAqi(city);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${entry.lat}&longitude=${entry.lon}&current=us_aqi`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return getFallbackCityAqi(city);

    const data = await res.json();
    const rawAqi = data?.current?.us_aqi;
    if (typeof rawAqi === "number" && Number.isFinite(rawAqi) && rawAqi > 0) {
      return buildAqiInfo(Math.round(rawAqi), "live");
    }
    return getFallbackCityAqi(city);
  } catch {
    return getFallbackCityAqi(city);
  } finally {
    clearTimeout(timeout);
  }
}

const CORE_CATALOG = catalog as CatalogItem[];

const CITIES = [
  "Delhi NCR",
  "Mumbai",
  "Bangalore",
  "Hyderabad",
  "Pune",
  "Chennai",
  "Kolkata",
  "Jaipur",
  "Patna",
  "Varanasi",
  "Ahmedabad",
  "Lucknow",
];

const HOUSEHOLD_TYPES: ExtendedHouseholdType[] = [
  "Nuclear Family",
  "Joint Family",
  "Working Couple",
  "Solo Renter",
  "Living with Parents",
  "Family with Kids & Pets",
];

const STORAGE_KEY = "uc_home_care_log_v1";

interface DemoPreset {
  id: string;
  label: string;
  city: string;
  householdType: ExtendedHouseholdType;
  summary: string;
  entries: ServiceLogEntry[];
}

const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "delhi-family",
    label: "Delhi NCR · Nuclear Family",
    city: "Delhi NCR",
    householdType: "Nuclear Family",
    summary: "Booked UC Kid's Haircut & Summer AC; uses local tech for RO.",
    entries: [
      {
        id: "demo-1",
        serviceTitle: "Kid's Haircut at Home",
        categoryId: "mens_salon",
        categoryName: "Men's Salon & Grooming",
        provider: "Urban Company",
        dateLabel: "3 weeks ago",
        monthsAgo: 0.75,
        goodUntilLabel: "Good for ~1 more wk",
      },
      {
        id: "demo-2",
        serviceTitle: "RO Filter Cartridge Change",
        categoryId: "ro_purifier",
        categoryName: "RO Water Purifier Service",
        provider: "Local / Offline",
        dateLabel: "5 months ago",
        monthsAgo: 5,
        goodUntilLabel: "Good until Jan 2027",
      },
      {
        id: "demo-3",
        serviceTitle: "Split AC Foam-Jet Service",
        categoryId: "ac_appliance_care",
        categoryName: "AC & Appliance Repair",
        provider: "Urban Company",
        dateLabel: "7 months ago",
        monthsAgo: 7,
        goodUntilLabel: "Overdue by ~1 mo",
      },
    ],
  },
  {
    id: "chennai-joint",
    label: "Chennai · Joint Family",
    city: "Chennai",
    householdType: "Joint Family",
    summary: "Booked UC Women's Salon & Chimney Clean; local pest vendor.",
    entries: [
      {
        id: "demo-8",
        serviceTitle: "Facial & Waxing Package",
        categoryId: "womens_salon",
        categoryName: "Women's Salon & Spa",
        provider: "Urban Company",
        dateLabel: "3 weeks ago",
        monthsAgo: 0.75,
        goodUntilLabel: "Good for ~1 more wk",
      },
      {
        id: "demo-9",
        serviceTitle: "Kitchen Chimney & Stove Clean",
        categoryId: "bathroom_kitchen_clean",
        categoryName: "Bathroom & Kitchen Cleaning",
        provider: "Urban Company",
        dateLabel: "2 months ago",
        monthsAgo: 2,
        goodUntilLabel: "Good until Jan 2027",
      },
      {
        id: "demo-10",
        serviceTitle: "Cockroach Gel Pest Control",
        categoryId: "pest_control",
        categoryName: "Pest Control",
        provider: "Local / Offline",
        dateLabel: "6 months ago",
        monthsAgo: 6,
        goodUntilLabel: "Due now",
      },
    ],
  },
  {
    id: "pune-kids-pets",
    label: "Pune · Family with Kids & Pets",
    city: "Pune",
    householdType: "Family with Kids & Pets",
    summary: "Booked UC Bathroom Deep Clean; local sofa & upholstery care.",
    entries: [
      {
        id: "demo-15",
        serviceTitle: "Intense Bathroom Deep Clean",
        categoryId: "bathroom_kitchen_clean",
        categoryName: "Bathroom & Kitchen Cleaning",
        provider: "Urban Company",
        dateLabel: "Last month",
        monthsAgo: 1,
        goodUntilLabel: "Good for ~2 more wks",
      },
      {
        id: "demo-16",
        serviceTitle: "5-Seater Sofa Vacuum & Wash",
        categoryId: "sofa_carpet_clean",
        categoryName: "Sofa & Carpet Cleaning",
        provider: "Local / Offline",
        dateLabel: "5 months ago",
        monthsAgo: 5,
        goodUntilLabel: "Due now",
      },
    ],
  },
  {
    id: "hyd-couple",
    label: "Hyderabad · Working Couple",
    city: "Hyderabad",
    householdType: "Working Couple",
    summary: "Booked UC Sofa Shampooing; handled plumbing offline.",
    entries: [
      {
        id: "demo-11",
        serviceTitle: "5-Seater Sofa Shampooing",
        categoryId: "sofa_carpet_clean",
        categoryName: "Sofa & Carpet Cleaning",
        provider: "Urban Company",
        dateLabel: "2 months ago",
        monthsAgo: 2,
        goodUntilLabel: "Good until Apr 2027",
      },
      {
        id: "demo-12",
        serviceTitle: "Tap & Mixer Leak Fix",
        categoryId: "plumber_electrician",
        categoryName: "Electrician, Plumber & Carpenter",
        provider: "Local / Offline",
        dateLabel: "Last month",
        monthsAgo: 1,
        goodUntilLabel: "Good until Mar 2027",
      },
    ],
  },
  {
    id: "blr-solo",
    label: "Bangalore · Solo Renter",
    city: "Bangalore",
    householdType: "Solo Renter",
    summary: "Trusted UC for Geyser Repair; uses local salon for haircuts.",
    entries: [
      {
        id: "demo-4",
        serviceTitle: "Geyser Filament Repair",
        categoryId: "ac_appliance_care",
        categoryName: "AC & Appliance Repair",
        provider: "Urban Company",
        dateLabel: "Last month",
        monthsAgo: 1,
        goodUntilLabel: "Good until Nov 2027",
      },
      {
        id: "demo-5",
        serviceTitle: "Haircut & Beard Trim",
        categoryId: "mens_salon",
        categoryName: "Men's Salon & Grooming",
        provider: "Local / Offline",
        dateLabel: "2 weeks ago",
        monthsAgo: 0.5,
        goodUntilLabel: "Good for ~2 more wks",
      },
    ],
  },
  {
    id: "patna-joint",
    label: "Patna · Joint Family",
    city: "Patna",
    householdType: "Joint Family",
    summary: "Booked UC Washing Machine Check; local RO & plumber.",
    entries: [
      {
        id: "demo-13",
        serviceTitle: "Washing Machine Check-Up",
        categoryId: "ac_appliance_care",
        categoryName: "AC & Appliance Repair",
        provider: "Urban Company",
        dateLabel: "2 months ago",
        monthsAgo: 2,
        goodUntilLabel: "Good until Apr 2027",
      },
      {
        id: "demo-14",
        serviceTitle: "RO Water Purifier Servicing",
        categoryId: "ro_purifier",
        categoryName: "RO Water Purifier Service",
        provider: "Local / Offline",
        dateLabel: "5 months ago",
        monthsAgo: 5,
        goodUntilLabel: "Good until Jan 2027",
      },
    ],
  },
];

const QUICK_EXAMPLES = [
  "UC AC service in April, local plumber last week",
  "Got my son's haircut on UC 2 weeks ago",
  "Diwali se pehle local vendor se sofa clean karwaya",
];

function CategoryIcon({
  id,
  className = "w-6 h-6",
}: {
  id: CategoryId;
  className?: string;
}) {
  switch (id) {
    case "womens_salon":
      return <Sparkles className={`${className} text-[#B85282]`} />;
    case "mens_salon":
      return <Scissors className={`${className} text-[#3B5B8C]`} />;
    case "bathroom_kitchen_clean":
      return <Bath className={`${className} text-[#0E7C66]`} />;
    case "sofa_carpet_clean":
      return <Sofa className={`${className} text-[#8F5B3C]`} />;
    case "ac_appliance_care":
      return <Wind className={`${className} text-[#2E6EA6]`} />;
    case "plumber_electrician":
      return <Wrench className={`${className} text-[#C85A32]`} />;
    case "ro_purifier":
      return <Droplets className={`${className} text-[#1A84B8]`} />;
    case "pest_control":
      return <Bug className={`${className} text-[#6B4E9B]`} />;
    default:
      return <UserCheck className={className} />;
  }
}

export default function HomeCareApp() {
  const [activeTab, setActiveTab] = useState<
    "home" | "log" | "catalog" | "about"
  >("home");
  const [city, setCity] = useState<string>("Delhi NCR");
  const [customCityInput, setCustomCityInput] = useState<string>("");
  const [householdType, setHouseholdType] =
    useState<ExtendedHouseholdType>("Nuclear Family");
  const [aqiInfo, setAqiInfo] = useState<CityAqiInfo>(() =>
    getFallbackCityAqi("Delhi NCR")
  );
  const [entries, setEntries] = useState<ServiceLogEntry[]>([]);
  const [dismissedCategories, setDismissedCategories] = useState<string[]>([]);
  const [plan, setPlan] = useState<CarePlan | null>(null);
  const [inputText, setInputText] = useState<string>("");
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isPlanning, setIsPlanning] = useState<boolean>(false);
  const [guardrailNote, setGuardrailNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showContextSheet, setShowContextSheet] = useState<boolean>(false);
  const [showDemoSheet, setShowDemoSheet] = useState<boolean>(false);
  const [selectedTile, setSelectedTile] = useState<CatalogItem | null>(null);
  const [tileService, setTileService] = useState<string>("");
  const [tileProvider, setTileProvider] = useState<
    "Urban Company" | "Local / Offline"
  >("Urban Company");
  const [tileWhenIdx, setTileWhenIdx] = useState<number>(0);
  const [hydrated, setHydrated] = useState<boolean>(false);
  const [expandedWhyNow, setExpandedWhyNow] = useState<Record<string, boolean>>({});

  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const topInputRef = useRef<HTMLInputElement>(null);

  // Load saved local state (zero PII)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.city) setCity(parsed.city);
        if (parsed.householdType) setHouseholdType(parsed.householdType);
        if (Array.isArray(parsed.entries)) setEntries(parsed.entries);
        if (Array.isArray(parsed.dismissedCategories)) {
          setDismissedCategories(parsed.dismissedCategories);
        }
      }
    } catch {
      // ignore storage issues
    } finally {
      setHydrated(true);
    }
  }, []);

  // Fetch live AQI whenever city changes
  useEffect(() => {
    let active = true;
    setAqiInfo(getFallbackCityAqi(city));
    fetchLiveCityAqi(city).then((info) => {
      if (active) setAqiInfo(info);
    });
    return () => {
      active = false;
    };
  }, [city]);

  // Persist local state
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ city, householdType, entries, dismissedCategories })
      );
    } catch {
      // ignore storage issues
    }
  }, [hydrated, city, householdType, entries, dismissedCategories]);

  // Trigger AI 90-Day Plan generation whenever household context or log changes
  const refreshPlan = async (
    nextEntries: ServiceLogEntry[],
    nextCity: string,
    nextHousehold: ExtendedHouseholdType,
    nextDismissed: string[],
    overrideAqi?: CityAqiInfo
  ) => {
    setIsPlanning(true);
    setErrorMsg(null);
    const activeAqi = overrideAqi ?? getFallbackCityAqi(nextCity);
    try {
      const res = await fetch("/api/generate-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: nextEntries,
          city: nextCity,
          householdType: nextHousehold,
          dismissedCategories: nextDismissed,
          aqi: activeAqi.aqi,
          aqiCategory: activeAqi.category,
        }),
      });
      if (!res.ok) throw new Error("Plan request failed");
      const data: CarePlan = await res.json();
      setPlan(data);
    } catch {
      setErrorMsg("Could not refresh your 90-day plan right now. Tap Retry.");
    } finally {
      setIsPlanning(false);
    }
  };

  useEffect(() => {
    if (!hydrated) return;
    refreshPlan(entries, city, householdType, dismissedCategories, aqiInfo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2800);
  };

  const handleLogSubmit = async (e?: React.FormEvent, overrideText?: string) => {
    if (e) e.preventDefault();
    const textToParse = (overrideText ?? inputText).trim();
    if (!textToParse) {
      setErrorMsg("Type 1 short line about a recent UC or local service first.");
      return;
    }

    setIsParsing(true);
    setErrorMsg(null);
    setGuardrailNote(null);

    try {
      const res = await fetch("/api/parse-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: textToParse, city, householdType }),
      });
      const data: ParseLogResponse & { error?: string } = await res.json();

      if (!res.ok) {
        setErrorMsg(data.error || "Could not log that entry.");
        return;
      }

      if (data.guardrailNote) {
        setGuardrailNote(data.guardrailNote);
      }

      if (data.entries && data.entries.length > 0) {
        const stamped: ServiceLogEntry[] = data.entries.map((item, idx) => ({
          ...item,
          id: `log-${Date.now()}-${idx}`,
        }));
        const updatedEntries = [...stamped, ...entries];

        // Un-dismiss any category the user just logged
        const loggedIds = new Set(stamped.map((s) => s.categoryId));
        const nextDismissed = dismissedCategories.filter(
          (d) => !loggedIds.has(d as CategoryId)
        );

        setEntries(updatedEntries);
        setDismissedCategories(nextDismissed);
        setInputText("");
        showToast(
          `Logged ${stamped.length} service${stamped.length > 1 ? "s" : ""} — updating 90-day plan`
        );
        await refreshPlan(
          updatedEntries,
          city,
          householdType,
          nextDismissed,
          aqiInfo
        );
      }
    } catch {
      setErrorMsg("Network issue while parsing your note. Please try again.");
    } finally {
      setIsParsing(false);
    }
  };

  const openTileSheet = (cat: CatalogItem) => {
    setSelectedTile(cat);
    setTileService(cat.examples[0] || cat.name);
    setTileProvider("Urban Company");
    setTileWhenIdx(0);
  };

  const handleSaveTileLog = async () => {
    if (!selectedTile) return;
    const when = WHEN_OPTIONS[tileWhenIdx] || WHEN_OPTIONS[0];
    const cleanTitle = tileService.trim() || selectedTile.name;

    const newEntry: ServiceLogEntry = {
      id: `tile-${Date.now()}`,
      serviceTitle: cleanTitle,
      categoryId: selectedTile.id,
      categoryName: selectedTile.name,
      provider: tileProvider,
      dateLabel: when.label,
      monthsAgo: when.monthsAgo,
      goodUntilLabel: computeGoodUntilLabel(
        selectedTile.id,
        when.monthsAgo,
        cleanTitle,
        householdType
      ),
    };

    const nextEntries = [newEntry, ...entries];
    const nextDismissed = dismissedCategories.filter(
      (d) => d !== selectedTile.id
    );

    setEntries(nextEntries);
    setDismissedCategories(nextDismissed);
    setSelectedTile(null);
    showToast(`Added ${cleanTitle} to your Home Care Log`);
    await refreshPlan(nextEntries, city, householdType, nextDismissed, aqiInfo);
  };

  const handleMarkDoneLocally = async (reminder: SmartReminder) => {
    const newEntry: ServiceLogEntry = {
      id: `local-${Date.now()}`,
      serviceTitle: reminder.suggestedService,
      categoryId: reminder.categoryId,
      categoryName: reminder.categoryName,
      provider: "Local / Offline",
      dateLabel: "Just marked done",
      monthsAgo: 0.1,
      goodUntilLabel: computeGoodUntilLabel(
        reminder.categoryId,
        0.1,
        reminder.suggestedService,
        householdType
      ),
    };
    const nextEntries = [newEntry, ...entries];
    setEntries(nextEntries);
    showToast(`Marked ${reminder.categoryName} done locally — recalculating`);
    await refreshPlan(
      nextEntries,
      city,
      householdType,
      dismissedCategories,
      aqiInfo
    );
  };

  const handleDismissReminder = async (reminder: SmartReminder) => {
    const nextDismissed = Array.from(
      new Set([...dismissedCategories, reminder.categoryId])
    );
    setDismissedCategories(nextDismissed);
    showToast(`Skipped ${reminder.categoryName} — refreshing next cue`);
    await refreshPlan(entries, city, householdType, nextDismissed, aqiInfo);
  };

  const handleDeleteEntry = async (id: string) => {
    const nextEntries = entries.filter((item) => item.id !== id);
    setEntries(nextEntries);
    showToast("Removed from Home Care Log");
    await refreshPlan(
      nextEntries,
      city,
      householdType,
      dismissedCategories,
      aqiInfo
    );
  };

  const handleLoadPreset = async (preset: DemoPreset) => {
    const presetAqi = getFallbackCityAqi(preset.city);
    setCity(preset.city);
    setHouseholdType(preset.householdType);
    setEntries(preset.entries);
    setDismissedCategories([]);
    setGuardrailNote(null);
    setShowDemoSheet(false);
    setActiveTab("home");
    showToast(`Loaded sample: ${preset.label}`);
    await refreshPlan(
      preset.entries,
      preset.city,
      preset.householdType,
      [],
      presetAqi
    );
  };

  const handleResetAll = async () => {
    setEntries([]);
    setDismissedCategories([]);
    setGuardrailNote(null);
    setErrorMsg(null);
    setShowDemoSheet(false);
    showToast("Cleared Home Care Log");
    await refreshPlan([], city, householdType, [], aqiInfo);
  };

  const handleSaveContext = async (
    nextCity: string,
    nextHousehold: ExtendedHouseholdType
  ) => {
    const cleanCity = nextCity.trim() || "Delhi NCR";
    const nextAqi = getFallbackCityAqi(cleanCity);
    setCity(cleanCity);
    setHouseholdType(nextHousehold);
    setShowContextSheet(false);
    showToast(`Updated to ${cleanCity} · ${nextHousehold}`);
    await refreshPlan(
      entries,
      cleanCity,
      nextHousehold,
      dismissedCategories,
      nextAqi
    );
  };

  // Compute tile badges for the 8-tile UC-style grid
  const tileStatusMap = useMemo(() => {
    const map: Record<string, { label: string; tone: "done" | "due" | "cycle" }> =
      {};
    const reminderIds = new Set(
      (plan?.reminders || []).map((r) => r.categoryId)
    );

    for (const cat of CORE_CATALOG) {
      const latest = entries.find((e) => e.categoryId === cat.id);
      if (reminderIds.has(cat.id)) {
        map[cat.id] = { label: "Due soon", tone: "due" };
      } else if (latest) {
        map[cat.id] = {
          label:
            latest.dateLabel.length <= 12
              ? `Done · ${latest.dateLabel}`
              : "Logged",
          tone: "done",
        };
      } else {
        map[cat.id] = {
          label: cat.cycleLabel.replace("Every ", ""),
          tone: "cycle",
        };
      }
    }
    return map;
  }, [entries, plan]);

  const ucCount = entries.filter((e) => e.provider === "Urban Company").length;
  const localCount = entries.filter(
    (e) => e.provider === "Local / Offline"
  ).length;

  const selectedTilePreview = selectedTile
    ? computeGoodUntilLabel(
        selectedTile.id,
        (WHEN_OPTIONS[tileWhenIdx] || WHEN_OPTIONS[0]).monthsAgo,
        tileService,
        householdType
      )
    : "";

  return (
    <div className="min-h-screen flex justify-center sm:py-5 sm:px-4">
      {/* Mobile-first Urban Company App Shell */}
      <div className="relative w-full max-w-[430px] min-h-screen sm:min-h-[844px] bg-white sm:rounded-[34px] sm:shadow-2xl sm:border sm:border-neutral-200/80 flex flex-col overflow-hidden">
        {/* Toast notification */}
        {toastMsg && (
          <div className="fixed sm:absolute top-4 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-[380px] bg-[#161616] text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-lg flex items-center justify-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#F08C7B] shrink-0" />
            <span className="truncate">{toastMsg}</span>
          </div>
        )}

        {/* Main Scrollable Viewport */}
        <div
          ref={scrollViewportRef}
          className="flex-1 overflow-y-auto pb-24 no-scrollbar"
        >
          {/* ==================== HOME TAB ==================== */}
          {activeTab === "home" && (
            <>
              {/* Warm Coral Hero Header */}
              <div className="uc-hero-gradient px-4 pt-5 pb-5">
                {/* Top Row: Title + City/Household Picker + Right Action Buttons */}
                <div className="flex items-start justify-between gap-2 mb-3.5">
                  <div>
                    <h1 className="text-[22px] leading-tight font-extrabold text-white tracking-tight">
                      My Home Care
                    </h1>
                    <button
                      type="button"
                      onClick={() => setShowContextSheet(true)}
                      className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-medium text-white/95 hover:text-white transition"
                    >
                      <span>
                        {city} · {householdType}
                      </span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-90" />
                    </button>
                  </div>

                  {/* Right Frosted Buttons */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowDemoSheet(true)}
                      className="relative flex flex-col items-center group"
                      title="Load sample household"
                    >
                      <span className="w-9 h-9 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-[#C54E3C] group-hover:scale-105 transition">
                        <Layers className="w-4 h-4" />
                      </span>
                      <span className="-mt-1.5 px-1.5 py-[1px] rounded-full bg-white text-[9px] font-bold text-[#161616] shadow-sm">
                        Sample
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetAll}
                      className="w-9 h-9 rounded-full bg-white/90 shadow-sm flex items-center justify-center text-[#444] hover:scale-105 transition"
                      title="Reset Home Care Log"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Clear Past-Service Logger Card (not a search bar) */}
                <div className="bg-white/95 rounded-2xl shadow-md p-2.5 border border-white/70">
                  <div className="flex items-center justify-between px-1 mb-1.5">
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wide text-[#C54E3C]">
                      <Sparkles className="w-3 h-3" />
                      AI Quick-Log · Add a Past Service
                    </span>
                    <span className="text-[10px] text-[#8E8E93]">
                      English or Hinglish
                    </span>
                  </div>
                  <form
                    onSubmit={(e) => handleLogSubmit(e)}
                    className="flex items-center gap-2 bg-[#F6F6F7] rounded-xl pl-3 pr-1.5 py-1.5 border border-neutral-200/80 focus-within:border-[#E16956] focus-within:bg-white transition"
                  >
                    <input
                      ref={topInputRef}
                      type="text"
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="e.g. 'UC AC in Apr, local plumber last week'"
                      className="flex-1 bg-transparent text-[13px] text-[#161616] placeholder:text-[#8E8E93] focus:outline-none min-w-0"
                      disabled={isParsing}
                    />
                    <button
                      type="submit"
                      disabled={isParsing}
                      className="shrink-0 bg-[#161616] hover:bg-[#333] disabled:opacity-60 text-white text-[12px] font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1 transition"
                    >
                      {isParsing ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Saving</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </>
                      )}
                    </button>
                  </form>
                </div>

                {/* Quick Tap Example Chips */}
                <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  <span className="text-[10px] font-semibold text-white/90 shrink-0 uppercase tracking-wide">
                    Try:
                  </span>
                  {QUICK_EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      disabled={isParsing}
                      onClick={() => handleLogSubmit(undefined, ex)}
                      className="shrink-0 text-[11px] font-medium bg-white/25 hover:bg-white/35 text-white backdrop-blur-sm px-2.5 py-1 rounded-full transition"
                    >
                      + {ex.length > 28 ? `${ex.slice(0, 28)}…` : ex}
                    </button>
                  ))}
                </div>

                {/* Featured Hero Status Card */}
                <div className="mt-3.5 rounded-2xl bg-gradient-to-br from-[#231F20] via-[#2F2526] to-[#4A2E2B] text-white p-4 shadow-md relative overflow-hidden">
                  <div className="absolute -right-6 -top-6 w-28 h-28 rounded-full bg-[#E16956]/25 blur-xl pointer-events-none" />
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-[#FFD7CC]">
                      <Sparkles className="w-3 h-3" />
                      {plan?.poweredBy === "gemini"
                        ? "Live Gemini 90-Day Care Pulse"
                        : "Smart 90-Day Care Pulse"}
                    </span>
                    <span className="text-[11px] text-white/75 font-medium">
                      {entries.length} logged
                    </span>
                  </div>

                  {isPlanning && !plan ? (
                    <div className="py-2 flex items-center gap-2 text-sm text-white/80">
                      <Loader2 className="w-4 h-4 animate-spin text-[#F08C7B]" />
                      <span>Analyzing your home routine…</span>
                    </div>
                  ) : (
                    <>
                      <h2 className="text-[17px] font-bold leading-snug">
                        {plan?.pulseHeadline ||
                          "Keep your home cared for inside 90 days"}
                      </h2>
                      <p className="mt-1 text-[12px] text-white/80 leading-relaxed">
                        {plan?.pulseSubtext ||
                          "Log 1–2 recent UC or local services above to get timely, spam-free cross-category reminders."}
                      </p>
                    </>
                  )}

                  {/* City Air Quality Badge */}
                  <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full border ${aqiInfo.badgeClass}`}
                    >
                      AQI {aqiInfo.aqi} · {aqiInfo.category}
                      {aqiInfo.source === "live" ? " (Live)" : ""}
                    </span>
                    <span className="text-[11px] text-white/65 line-clamp-1">
                      {aqiInfo.careHint}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] pt-2.5 border-t border-white/10">
                    <div className="flex items-center gap-3 text-white/85">
                      <span>
                        UC: <strong>{ucCount}</strong>
                      </span>
                      <span>
                        Local: <strong>{localCount}</strong>
                      </span>
                    </div>

                    {entries.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowDemoSheet(true)}
                        className="inline-flex items-center gap-1 font-semibold text-[#FFD7CC] hover:text-white"
                      >
                        Try Sample Home <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTab("log")}
                        className="inline-flex items-center gap-1 font-semibold text-[#FFD7CC] hover:text-white"
                      >
                        View Timeline <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Guardrail / Error Alert Banners */}
              {guardrailNote && (
                <div className="mx-4 mb-3 rounded-xl bg-[#FFF6ED] border border-[#F5D0A9] p-3 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#B85D19] shrink-0 mt-0.5" />
                  <div className="flex-1 text-[12px] text-[#7A3B0E] leading-relaxed">
                    {guardrailNote}
                  </div>
                  <button
                    type="button"
                    onClick={() => setGuardrailNote(null)}
                    className="text-[#9E5A27]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="mx-4 mb-3 rounded-xl bg-red-50 border border-red-200 p-3 flex items-center justify-between gap-2 text-[12px] text-red-700">
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() =>
                      refreshPlan(
                        entries,
                        city,
                        householdType,
                        dismissedCategories,
                        aqiInfo
                      )
                    }
                    className="font-semibold underline shrink-0"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* ==================== 8-TILE CORE CATEGORY GRID ==================== */}
              <section className="px-4 pt-1 pb-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-[15px] font-bold text-[#161616]">
                    Your Home Care Map
                  </h3>
                  <span className="text-[11px] text-[#6E6E73]">
                    Tap any service to log or book
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-x-2.5 gap-y-3.5">
                  {CORE_CATALOG.map((cat) => {
                    const badge = tileStatusMap[cat.id];
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => openTileSheet(cat)}
                        className="flex flex-col items-center text-center group"
                      >
                        <div className="relative w-full aspect-square rounded-2xl bg-[#F6F6F7] group-hover:bg-[#EFEFF2] transition flex items-center justify-center p-2">
                          <CategoryIcon id={cat.id} className="w-7 h-7" />
                          {/* Floating Pill Tag */}
                          <span
                            className={`absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2 py-[2px] rounded-full text-[9.5px] font-bold shadow-sm border ${
                              badge.tone === "due"
                                ? "bg-[#FDEEEB] text-[#C54E3C] border-[#F6C8BE]"
                                : badge.tone === "done"
                                  ? "bg-white text-[#0F7B53] border-emerald-100"
                                  : "bg-white text-[#6E6E73] border-neutral-100"
                            }`}
                          >
                            {badge.label}
                          </span>
                        </div>
                        <span className="mt-3 text-[11px] leading-[1.25] font-medium text-[#1F1F1F] line-clamp-2">
                          {cat.shortName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              <div className="h-2 bg-[#F4F4F5]" />

              {/* ==================== SMART 90-DAY REMINDERS (BO 1 CORE) ==================== */}
              <section className="px-4 py-4">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-[17px] font-extrabold text-[#161616] tracking-tight">
                      Next 90-Day Reminders
                    </h3>
                    <p className="text-[11.5px] text-[#6E6E73]">
                      Max 2 cross-category cues · Never repeats recent jobs
                    </p>
                  </div>
                  {isPlanning && (
                    <Loader2 className="w-4 h-4 animate-spin text-[#E16956]" />
                  )}
                </div>

                {plan && plan.reminders.length > 0 ? (
                  <div className="space-y-3">
               {plan.reminders.map((rem) => {
  const isWhyOpen = !!expandedWhyNow[rem.categoryId];
  return (
    <div
      key={rem.categoryId}
      className="rounded-2xl border border-neutral-200/90 bg-white p-3.5 shadow-[0_2px_10px_rgba(0,0,0,0.03)]"
    >
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#F6F6F7] flex items-center justify-center shrink-0">
          <CategoryIcon id={rem.categoryId} className="w-6 h-6" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#C54E3C]">
              {rem.categoryName}
            </span>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F6F6F7] text-[#0F7B53] shrink-0">
              <Clock className="w-2.5 h-2.5" />
              {rem.timingWindow}
            </span>
          </div>

          <h4 className="text-[15px] font-bold text-[#161616] mt-1">
            {rem.suggestedService}
          </h4>

          {/* Collapsible "Why now?" Tab */}
          <div className="mt-2">
            <button
              type="button"
              aria-expanded={isWhyOpen}
              onClick={() =>
                setExpandedWhyNow((prev) => ({
                  ...prev,
                  [rem.categoryId]: !prev[rem.categoryId],
                }))
              }
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold border transition ${
                isWhyOpen
                  ? "bg-emerald-100 text-emerald-950 border-emerald-300"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
              }`}
            >
              <span>Why now?</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  isWhyOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {isWhyOpen && (
              <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-[12px] text-[#2C2C2E] space-y-1.5">
                <div className="flex flex-wrap gap-1.5 pb-1.5 border-b border-emerald-200/70">
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#161616] border border-emerald-200/80">
                    Cycle: {rem.typicalCycle}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#161616] border border-emerald-200/80">
                    {city} · AQI {aqiInfo.aqi}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#161616] border border-emerald-200/80">
                    Home: {householdType}
                  </span>
                </div>
                <p className="text-[12px] text-[#3A3A3C] leading-relaxed pt-0.5">
                  {rem.whyNow}
                </p>
                <p className="text-[10.5px] font-semibold text-emerald-800/85 pt-0.5">
                  Trusted timing · No promo spam
                </p>
              </div>
            )}
          </div>

          {/* Offline-to-UC Awareness Tag (PO 1.2) */}
          {rem.offlineBridgeNote && (
            <div className="mt-2.5 rounded-lg bg-[#F5F3FF] border border-[#E5DEFF] px-2.5 py-1.5 text-[11.5px] text-[#4C2FA0] leading-snug">
              <strong>Good to know:</strong> {rem.offlineBridgeNote}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Actions */}
      <div className="mt-3 pt-3 border-t border-neutral-100 flex items-center gap-2">
        <a
          href={rem.exploreUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#161616] hover:bg-[#303030] text-white text-[12px] font-semibold py-2 px-3 rounded-xl transition"
        >
          <span>Explore on UC</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
        <button
          type="button"
          disabled={isPlanning}
          onClick={() => handleMarkDoneLocally(rem)}
          className="inline-flex items-center gap-1 bg-[#F6F6F7] hover:bg-neutral-200/80 text-[#161616] text-[11.5px] font-semibold py-2 px-2.5 rounded-xl transition"
        >
          <Check className="w-3.5 h-3.5 text-[#0F7B53]" />
          <span>Done locally</span>
        </button>
        <button
          type="button"
          disabled={isPlanning}
          onClick={() => handleDismissReminder(rem)}
          className="text-[11.5px] font-medium text-[#6E6E73] hover:text-[#161616] px-2 py-2 rounded-xl transition"
          title="Skip this reminder"
        >
          Skip
        </button>
      </div>
    </div>
  );
})}
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#F8F8F9] border border-dashed border-neutral-300 p-5 text-center">
                    <CheckCircle2 className="w-7 h-7 text-[#0F7B53] mx-auto mb-2" />
                    <p className="text-[13.5px] font-bold text-[#161616]">
                      No overdue reminders right now
                    </p>
                    <p className="text-[12px] text-[#6E6E73] mt-1">
                      You can reset skipped categories or log another home job
                      above anytime.
                    </p>
                    {dismissedCategories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setDismissedCategories([]);
                          refreshPlan(
                            entries,
                            city,
                            householdType,
                            [],
                            aqiInfo
                          );
                        }}
                        className="mt-3 text-[12px] font-semibold text-[#C54E3C] underline"
                      >
                        Restore skipped reminders
                      </button>
                    )}
                  </div>
                )}
              </section>

              <div className="h-2 bg-[#F4F4F5]" />

              {/* ==================== RECENT CARE LOG PREVIEW ==================== */}
              <section className="px-4 py-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[16px] font-extrabold text-[#161616]">
                    My Home Care Log
                  </h3>
                  {entries.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("log")}
                      className="text-[12px] font-semibold text-[#C54E3C]"
                    >
                      See all ({entries.length})
                    </button>
                  )}
                </div>

                {/* Transparent In-App Auto-Population Framing */}
                <p className="text-[11.5px] text-[#6E6E73] mb-3 bg-[#F7F7F8] rounded-xl px-3 py-2 flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 text-[#6E6E73] shrink-0 mt-0.5" />
                  <span>
                    In-app, completed UC bookings auto-populate here. In this
                    standalone MVP, tap any tile or log a service above.
                  </span>
                </p>

                {entries.length === 0 ? (
                  <div className="rounded-2xl border border-neutral-200 p-4 text-center">
                    <p className="text-[13px] font-semibold text-[#161616]">
                      Your care timeline is empty
                    </p>
                    <p className="text-[12px] text-[#6E6E73] mt-1">
                      Tap any service tile above or load a realistic sample
                      household to test live AI reminders.
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowDemoSheet(true)}
                      className="mt-3 inline-flex items-center gap-1.5 bg-[#FDEEEB] text-[#C54E3C] text-[12px] font-bold px-4 py-2 rounded-full"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Load Sample Household
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {entries.slice(0, 3).map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-neutral-200/80 bg-white p-3 flex items-center gap-3"
                      >
                        <div className="w-10 h-10 rounded-xl bg-[#F6F6F7] flex items-center justify-center shrink-0">
                          <CategoryIcon id={item.categoryId} className="w-5 h-5" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-[13.5px] font-bold text-[#161616] truncate">
                              {item.serviceTitle}
                            </p>
                          </div>
                          <div className="flex items-center flex-wrap gap-1.5 mt-1">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                item.provider === "Urban Company"
                                  ? "bg-[#161616] text-white"
                                  : "bg-[#FFF3E0] text-[#9A5B13]"
                              }`}
                            >
                              {item.provider}
                            </span>
                            <span className="text-[11px] text-[#6E6E73]">
                              {item.dateLabel}
                            </span>
                            <span className="text-[11px] font-semibold text-[#0F7B53]">
                              · {item.goodUntilLabel}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(item.id)}
                          className="p-1.5 text-neutral-400 hover:text-red-500 transition"
                          title="Delete entry"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* ==================== TIMELINE TAB ==================== */}
          {activeTab === "log" && (
            <div className="px-4 pt-5 pb-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-[20px] font-extrabold text-[#161616]">
                    My Home Care Log
                  </h2>
                  <p className="text-[12px] text-[#6E6E73]">
                    {city} · {householdType} · AQI {aqiInfo.aqi}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDemoSheet(true)}
                  className="text-[12px] font-bold text-[#C54E3C] bg-[#FDEEEB] px-3 py-1.5 rounded-full"
                >
                  Samples
                </button>
              </div>

              {/* Split Summary */}
              <div className="grid grid-cols-2 gap-2.5 mb-4">
                <div className="rounded-2xl bg-[#161616] text-white p-3.5">
                  <p className="text-[11px] text-white/70 font-medium">
                    Urban Company
                  </p>
                  <p className="text-[22px] font-extrabold mt-0.5">{ucCount}</p>
                  <p className="text-[10.5px] text-white/65">
                    Auto-tracked in-app
                  </p>
                </div>
                <div className="rounded-2xl bg-[#FFF6EB] border border-[#F5DFC4] text-[#7D4912] p-3.5">
                  <p className="text-[11px] font-medium opacity-80">
                    Local / Offline
                  </p>
                  <p className="text-[22px] font-extrabold mt-0.5">
                    {localCount}
                  </p>
                  <p className="text-[10.5px] opacity-75">
                    Added via 1-line AI
                  </p>
                </div>
              </div>

              {/* Quick Add Form */}
              <form
                onSubmit={(e) => handleLogSubmit(e)}
                className="mb-4 bg-[#F6F6F7] rounded-2xl p-2 flex items-center gap-2 border border-neutral-200"
              >
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder="Add UC or local job in 1 line..."
                  className="flex-1 bg-transparent px-2 text-[13px] focus:outline-none"
                  disabled={isParsing}
                />
                <button
                  type="submit"
                  disabled={isParsing}
                  className="bg-[#161616] text-white text-[12px] font-semibold px-3.5 py-2 rounded-xl"
                >
                  {isParsing ? "..." : "Add"}
                </button>
              </form>

              {entries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-neutral-300 p-8 text-center">
                  <p className="text-[14px] font-bold text-[#161616]">
                    No services logged yet
                  </p>
                  <p className="text-[12px] text-[#6E6E73] mt-1">
                    Add your first service above or load a sample household.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {entries.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-neutral-200 p-3.5 flex items-start gap-3"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#F6F6F7] flex items-center justify-center shrink-0">
                        <CategoryIcon id={item.categoryId} className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-bold text-[#161616]">
                          {item.serviceTitle}
                        </p>
                        <p className="text-[11.5px] text-[#6E6E73]">
                          {item.categoryName}
                        </p>
                        <div className="flex items-center flex-wrap gap-1.5 mt-2">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              item.provider === "Urban Company"
                                ? "bg-[#161616] text-white"
                                : "bg-[#FFF3E0] text-[#9A5B13]"
                            }`}
                          >
                            {item.provider}
                          </span>
                          <span className="text-[11px] text-[#6E6E73]">
                            {item.dateLabel}
                          </span>
                          <span className="text-[11px] font-semibold text-[#0F7B53]">
                            · {item.goodUntilLabel}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(item.id)}
                        className="p-1.5 text-neutral-400 hover:text-red-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ==================== PUBLIC CORE CATALOG TAB ==================== */}
          {activeTab === "catalog" && (
            <div className="px-4 pt-5 pb-6">
              <h2 className="text-[20px] font-extrabold text-[#161616]">
                Public UC Core Catalog
              </h2>
              <p className="text-[12px] text-[#6E6E73] mt-1 mb-4 leading-relaxed">
                Grounded solely on publicly known Urban Company core home &
                salon categories and standard Indian care cycles (excludes
                InstaHelp and site-visit painting/wall panels).
              </p>

              <div className="space-y-3">
                {CORE_CATALOG.map((cat) => (
                  <div
                    key={cat.id}
                    className="rounded-2xl border border-neutral-200 p-3.5 bg-white"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F6F6F7] flex items-center justify-center shrink-0">
                        <CategoryIcon id={cat.id} className="w-5 h-5" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-[14px] font-bold text-[#161616]">
                            {cat.name}
                          </h3>
                          <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#F6F6F7] text-[#444]">
                            {cat.cycleLabel}
                          </span>
                        </div>
                        <p className="text-[11.5px] text-[#6E6E73] mt-0.5">
                          Peak: {cat.seasonalPeaks.join(" · ")}
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {cat.examples.map((ex) => (
                        <span
                          key={ex}
                          className="text-[11px] bg-[#F8F8F9] border border-neutral-200/70 text-[#333] px-2 py-0.5 rounded-lg"
                        >
                          {ex}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ==================== ABOUT MVP / GUARDRAILS TAB ==================== */}
          {activeTab === "about" && (
            <div className="px-4 pt-5 pb-6 space-y-4">
              <div>
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#FDEEEB] text-[#C54E3C]">
                  Consumer Growth MVP · BO 1
                </span>
                <h2 className="text-[20px] font-extrabold text-[#161616] mt-2">
                  My Home Care Log & Smart Maintenance Tracker
                </h2>
                <p className="text-[12.5px] text-[#555] mt-1 leading-relaxed">
                  Designed to improve{" "}
                  <strong>90-Day Core Repeat Booking Rate</strong> by turning
                  post-visit silence into timely, spam-free cross-category
                  recall (<strong>PO 1.1</strong> & <strong>PO 1.2</strong>).
                </p>
              </div>

              <div className="rounded-2xl bg-[#F7F7F8] p-4 space-y-2.5 text-[12.5px] text-[#333]">
                <h3 className="font-bold text-[#161616] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#E16956]" />
                  What Makes It AI-Native
                </h3>
                <p>
                  <strong>1. Zero-Form 1-Line Ingestion:</strong> Parses messy
                  English or Hinglish notes into structured UC vs. Local
                  timeline records automatically.
                </p>
                <p>
                  <strong>2. Contextual Cross-Category Reasoning:</strong>{" "}
                  Connects logged history, city seasonality, live AQI, and
                  household profile to surface max 2 non-spammy reminders inside
                  90 days—never nagging for recently completed jobs.
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2 text-[12.5px] text-emerald-950">
                <h3 className="font-bold flex items-center gap-1.5 text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  MVP Guardrails & Privacy
                </h3>
                <ul className="list-disc pl-4 space-y-1">
                  <li>
                    Does <strong>not</strong> scrape Urban Company or access
                    private accounts.
                  </li>
                  <li>
                    Does <strong>not</strong> book slots, message pros, or quote
                    live prices.
                  </li>
                  <li>
                    Collects <strong>zero PII</strong> (no name, email, phone,
                    or street address)—saved only locally in your browser.
                  </li>
                  <li>
                    No discounts, coupons, or cashback levers—pure customer-side
                    recall.
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* ==================== STICKY BOTTOM NAV ==================== */}
        <nav className="sticky bottom-0 left-0 right-0 bg-white border-t border-neutral-200/80 px-2 py-2 flex items-center justify-around z-30">
          {[
            { id: "home", label: "Home", icon: Home },
            { id: "log", label: "Care Log", icon: ClipboardList },
            { id: "catalog", label: "Catalog", icon: LayoutGrid },
            { id: "about", label: "About", icon: ShieldCheck },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition ${
                  active
                    ? "text-[#161616]"
                    : "text-[#8E8E93] hover:text-[#444]"
                }`}
              >
                <Icon
                  className={`w-5 h-5 ${
                    active ? "stroke-[2.4]" : "stroke-[1.8]"
                  }`}
                />
                <span
                  className={`text-[10.5px] ${
                    active ? "font-bold text-[#161616]" : "font-medium"
                  }`}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </nav>

        {/* ==================== TILE QUICK-LOG & EXPLORE SHEET ==================== */}
        {selectedTile && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
            <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[85vh] overflow-y-auto shadow-2xl">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#F6F6F7] flex items-center justify-center shrink-0">
                    <CategoryIcon id={selectedTile.id} className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-[16px] font-extrabold text-[#161616] leading-tight">
                      {selectedTile.name}
                    </h3>
                    <p className="text-[11.5px] text-[#6E6E73] mt-0.5">
                      Typical cycle: {selectedTile.cycleLabel}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTile(null)}
                  className="p-1 text-neutral-500 hover:text-neutral-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* 1. Service selection */}
              <div className="mb-4">
                <p className="text-[12px] font-bold text-[#555] mb-2">
                  Which service did you get done?
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedTile.examples.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() => setTileService(ex)}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                        tileService === ex
                          ? "bg-[#161616] text-white border-[#161616]"
                          : "bg-white text-[#333] border-neutral-200 hover:border-neutral-400"
                      }`}
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Provider toggle */}
              <div className="mb-4">
                <p className="text-[12px] font-bold text-[#555] mb-2">
                  Booked through
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(["Urban Company", "Local / Offline"] as const).map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => setTileProvider(prov)}
                      className={`py-2 px-3 rounded-xl text-[12.5px] font-semibold border transition ${
                        tileProvider === prov
                          ? "bg-[#FDEEEB] text-[#C54E3C] border-[#E16956]"
                          : "bg-white text-[#333] border-neutral-200"
                      }`}
                    >
                      {prov}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. When */}
              <div className="mb-4">
                <p className="text-[12px] font-bold text-[#555] mb-2">
                  When was it done?
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {WHEN_OPTIONS.map((opt, idx) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setTileWhenIdx(idx)}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                        tileWhenIdx === idx
                          ? "bg-[#161616] text-white border-[#161616]"
                          : "bg-white text-[#333] border-neutral-200 hover:border-neutral-400"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Next-Due Preview */}
              <div className="mb-4 rounded-xl bg-[#F7F7F8] px-3 py-2 flex items-center justify-between text-[12px]">
                <span className="text-[#6E6E73]">Next care status:</span>
                <span className="font-bold text-[#0F7B53]">
                  {selectedTilePreview}
                </span>
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleSaveTileLog}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#161616] hover:bg-[#303030] text-white text-[13px] font-semibold transition flex items-center justify-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Save to Home Care Log</span>
                </button>
                <a
                  href={
                    selectedTile.exploreUrl || "https://www.urbancompany.com"
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-[#F6F6F7] hover:bg-neutral-200/80 text-[#161616] text-[12.5px] font-semibold transition flex items-center justify-center gap-1.5"
                >
                  <span>Need to book this? Explore on UC</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        )}

        {/* ==================== CITY & HOUSEHOLD SHEET ==================== */}
        {showContextSheet && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
            <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[85vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[16px] font-extrabold text-[#161616]">
                  Home Context (No Address Needed)
                </h3>
                <button
                  type="button"
                  onClick={() => setShowContextSheet(false)}
                  className="p-1 text-neutral-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mb-4">
                <p className="text-[12px] font-bold text-[#555] mb-2">
                  City (for local season & AQI)
                </p>
                <div className="flex flex-wrap gap-2">
                  {CITIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => handleSaveContext(c, householdType)}
                      className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition ${
                        city === c
                          ? "bg-[#161616] text-white border-[#161616]"
                          : "bg-white text-[#333] border-neutral-200 hover:border-neutral-400"
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {/* Custom City Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (customCityInput.trim()) {
                      handleSaveContext(customCityInput.trim(), householdType);
                      setCustomCityInput("");
                    }
                  }}
                  className="mt-2.5 flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={customCityInput}
                    onChange={(e) => setCustomCityInput(e.target.value)}
                    placeholder="Other Indian city (e.g., Kochi, Indore)..."
                    className="flex-1 rounded-xl border border-neutral-200 px-3 py-1.5 text-[12px] focus:outline-none focus:border-[#161616]"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-neutral-100 hover:bg-neutral-200 text-[#161616] text-[12px] font-semibold px-3 py-1.5 transition"
                  >
                    Set
                  </button>
                </form>
              </div>

              <div>
                <p className="text-[12px] font-bold text-[#555] mb-2">
                  Household Profile
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {HOUSEHOLD_TYPES.map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => handleSaveContext(city, h)}
                      className={`px-3.5 py-2.5 rounded-xl text-left text-[13px] font-semibold border flex items-center justify-between ${
                        householdType === h
                          ? "bg-[#FDEEEB] text-[#C54E3C] border-[#E16956]"
                          : "bg-white text-[#222] border-neutral-200"
                      }`}
                    >
                      <span>{h}</span>
                      {householdType === h && <Check className="w-4 h-4" />}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== SAMPLE HOUSEHOLD SHEET ==================== */}
        {showDemoSheet && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center sm:p-4">
            <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl p-5 max-h-[85vh] overflow-y-auto shadow-2xl">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[16px] font-extrabold text-[#161616]">
                  Try a Sample Household
                </h3>
                <button
                  type="button"
                  onClick={() => setShowDemoSheet(false)}
                  className="p-1 text-neutral-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-[12px] text-[#6E6E73] mb-4">
                Simulates how completed UC bookings auto-populate in-app
                alongside local jobs.
              </p>

              <div className="space-y-2.5">
                {DEMO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLoadPreset(preset)}
                    className="w-full text-left rounded-2xl border border-neutral-200 hover:border-[#E16956] p-3.5 transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[13.5px] font-bold text-[#161616]">
                        {preset.label}
                      </span>
                      <span className="text-[11px] font-semibold text-[#C54E3C]">
                        Load →
                      </span>
                    </div>
                    <p className="text-[12px] text-[#6E6E73] mt-1">
                      {preset.summary}
                    </p>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleResetAll}
                className="mt-4 w-full py-2.5 rounded-xl bg-[#F6F6F7] text-[12.5px] font-semibold text-[#444] hover:bg-neutral-200 transition"
              >
                Start Fresh (Empty Log)
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
