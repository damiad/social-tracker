const DEG_TO_RAD = Math.PI / 180;
const regionNames =
  typeof Intl !== "undefined" && typeof Intl.DisplayNames !== "undefined"
    ? new Intl.DisplayNames(["en"], { type: "region" })
    : null;

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLon = (lon2 - lon1) * DEG_TO_RAD;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * DEG_TO_RAD) *
      Math.cos(lat2 * DEG_TO_RAD) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function getCountryName(code: string): string {
  if (!code) return "Unknown";
  try {
    return regionNames?.of(code.toUpperCase()) ?? code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

export function getCountryFlag(code: string): string {
  if (!code || code.length !== 2) return "";
  const upper = code.toUpperCase();
  const base = 0x1f1e6 - 65;
  return String.fromCodePoint(
    upper.charCodeAt(0) + base,
    upper.charCodeAt(1) + base,
  );
}

export function linkHref(
  platform: string,
  value: string,
): string | null {
  const raw = value.trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;

  switch (platform) {
    case "instagram": {
      const handle = raw.replace(/^@/, "");
      return `https://instagram.com/${encodeURIComponent(handle)}`;
    }
    case "telegram": {
      const handle = raw.replace(/^@/, "");
      return `https://t.me/${encodeURIComponent(handle)}`;
    }
    case "whatsapp": {
      const digits = raw.replace(/[^\d+]/g, "").replace(/^\+/, "");
      if (!digits) return null;
      return `https://wa.me/${digits}`;
    }
    default:
      return raw.includes(".") ? `https://${raw}` : null;
  }
}
