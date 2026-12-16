import { requireIdentity } from "../../../../cursor/identity";
import { getCountryName } from "../../../lib/geo";
import type { GeoResult } from "../../../lib/types";

export const dynamic = "force-dynamic";

interface OpenMeteoResult {
  name: string;
  country_code?: string;
  country?: string;
  latitude: number;
  longitude: number;
  admin1?: string;
}

export async function GET(request: Request) {
  const identity = await requireIdentity(request);
  if (identity instanceof Response) return identity;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return Response.json({ results: [] as GeoResult[] }, {
      headers: { "cache-control": "private, no-store" },
    });
  }

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", q);
  url.searchParams.set("count", "8");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  const res = await fetch(url.toString(), {
    headers: { accept: "application/json" },
    next: { revalidate: 86400 },
  });
  if (!res.ok) {
    return Response.json(
      { error: "geocode_failed" },
      { status: 502, headers: { "cache-control": "private, no-store" } },
    );
  }

  const data = (await res.json()) as { results?: OpenMeteoResult[] };
  const results: GeoResult[] = (data.results || []).map((r) => {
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

  return Response.json(
    { results },
    { headers: { "cache-control": "private, no-store" } },
  );
}
