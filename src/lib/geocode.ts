import { getCountryName } from "./geo";
import type { GeoResult } from "./types";

interface OpenMeteoResult {
  name: string;
  country_code?: string;
  country?: string;
  latitude: number;
  longitude: number;
  admin1?: string;
}

export async function searchCities(query: string): Promise<GeoResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", q);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const res = await fetch(url.toString(), {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error("geocode_failed");

  const data = (await res.json()) as { results?: OpenMeteoResult[] };
  return (data.results || []).map((r) => {
    const countryCode = (r.country_code || "").toUpperCase();
    const countryName = r.country || getCountryName(countryCode);
    const label = [r.name, r.admin1, countryName].filter(Boolean).join(", ");
    return {
      city: r.name,
      countryCode,
      countryName,
      lat: r.latitude,
      lon: r.longitude,
      label,
    };
  });
}
