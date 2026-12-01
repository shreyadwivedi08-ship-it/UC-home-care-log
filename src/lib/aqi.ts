export interface CityAqiInfo {
  aqi: number;
  category: "Good" | "Moderate" | "Poor" | "Very Poor" | "Severe";
  badgeClass: string;
  careHint: string;
  source: "live" | "typical";
}

interface CityGeoFallback {
  lat: number;
  lon: number;
  fallbackAqi: number;
}

const CITY_GEO: Record<string, CityGeoFallback> = {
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

function buildAqiInfo(aqi: number, source: "live" | "typical"): CityAqiInfo {
  if (aqi <= 50) {
    return {
      aqi,
      category: "Good",
      badgeClass: "bg-emerald-500/20 text-emerald-200 border-emerald-400/30",
      careHint: "Clean air — follow normal home maintenance cycles.",
      source,
    };
  }
  if (aqi <= 100) {
    return {
      aqi,
      category: "Moderate",
      badgeClass: "bg-amber-500/20 text-amber-200 border-amber-400/30",
      careHint: "Light urban dust — keep AC filters and vents on schedule.",
      source,
    };
  }
  if (aqi <= 200) {
    return {
      aqi,
      category: "Poor",
      badgeClass: "bg-orange-500/20 text-orange-200 border-orange-400/30",
      careHint:
        "Elevated dust & PM2.5 — prioritize AC filter cleaning, sofa dust removal, and kitchen chimney degreasing.",
      source,
    };
  }
  if (aqi <= 300) {
    return {
      aqi,
      category: "Very Poor",
      badgeClass: "bg-rose-500/20 text-rose-200 border-rose-400/30",
      careHint:
        "Heavy particulate dust — sofas, carpets, and AC coils trap pollutants faster.",
      source,
    };
  }
  return {
    aqi,
    category: "Severe",
    badgeClass: "bg-purple-500/25 text-purple-200 border-purple-400/40",
    careHint:
      "Severe smog & fine dust — prioritize indoor dust cleaning (sofa/carpet, AC filters, kitchen exhaust).",
    source,
  };
}

export function getFallbackCityAqi(city: string): CityAqiInfo {
  const entry = CITY_GEO[city];
  return buildAqiInfo(entry ? entry.fallbackAqi : 125, "typical");
}

export async function fetchLiveCityAqi(city: string): Promise<CityAqiInfo> {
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
