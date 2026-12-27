/**
 * Social / messaging platforms.
 * Add a row here to support a new network — UI, validation, and hrefs pick it up.
 *
 * Telegram and WhatsApp: store username and/or phone as separate link rows
 * (Add link twice) when you have both.
 */
export interface LinkPlatformDef {
  id: string;
  label: string;
  /** Short hint under the value field */
  placeholder: string;
  inputMode?: "text" | "tel" | "url";
  /**
   * open = follow toHref.
   * copy-and-open = copy the stored ID, then open the app (WeChat has no public profile URL).
   */
  action: "open" | "copy-and-open";
  toHref: (raw: string) => string | null;
}

function stripAt(value: string): string {
  return value.trim().replace(/^@/, "");
}

function asUrlOrNull(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v) || /^tg:\/\//i.test(v)) return v;
  return v.includes(".") ? `https://${v}` : null;
}

function digitsOnly(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

/** Phone-like if mostly digits and long enough for an intl number. */
function looksLikePhone(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes("t.me/")) return false;
  const digits = digitsOnly(trimmed);
  if (digits.length < 8 || digits.length > 15) return false;
  // Allow +, spaces, dashes, parentheses — reject clear usernames with letters
  return /^[\d\s+\-().]+$/.test(trimmed);
}

function telegramHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || /^tg:\/\//i.test(trimmed)) return trimmed;

  if (looksLikePhone(trimmed)) {
    const phone = digitsOnly(trimmed);
    // Opens Telegram chat by phone when the app is installed
    return `tg://resolve?phone=${phone}`;
  }

  const handle = stripAt(trimmed);
  if (!handle) return null;
  return `https://t.me/${encodeURIComponent(handle)}`;
}

function whatsappHref(raw: string): string | null {
  // iPhone Contacts often pastes bidi marks or special dashes. Strip those
  // so a phone still becomes digits-only wa.me/<number>.
  const trimmed = raw
    .trim()
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const withoutHost = trimmed
    .replace(/^wa\.me\//i, "")
    .replace(/^api\.whatsapp\.com\/send\/?\??(?:phone|username)=/i, "");

  const candidate = stripAt(withoutHost).split(/[/?#&]/)[0] || "";
  if (!candidate) return null;

  // Letters mean a username. Digits-only (any punctuation) stays a phone link.
  if (/[a-z]/i.test(candidate)) {
    return `https://wa.me/${encodeURIComponent(candidate)}`;
  }

  const digits = digitsOnly(candidate);
  return digits ? `https://wa.me/${digits}` : null;
}

function messengerHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const handle = stripAt(trimmed)
    .replace(/^m\.me\//i, "")
    .replace(/^facebook\.com\//i, "");
  if (!handle) return null;
  return `https://m.me/${encodeURIComponent(handle)}`;
}

export const LINK_PLATFORMS: LinkPlatformDef[] = [
  {
    id: "instagram",
    label: "Instagram",
    placeholder: "@handle",
    action: "open",
    toHref: (raw) => {
      const handle = stripAt(raw);
      if (!handle) return null;
      if (/^https?:\/\//i.test(raw.trim())) return raw.trim();
      return `https://instagram.com/${encodeURIComponent(handle)}`;
    },
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    placeholder: "@username or +971…",
    action: "open",
    toHref: whatsappHref,
  },
  {
    id: "telegram",
    label: "Telegram",
    placeholder: "@handle or +971…",
    action: "open",
    toHref: telegramHref,
  },
  {
    id: "messenger",
    label: "Messenger",
    placeholder: "@username or m.me/…",
    action: "open",
    toHref: messengerHref,
  },
  {
    id: "wechat",
    label: "WeChat",
    placeholder: "WeChat ID",
    action: "copy-and-open",
    // iOS Safari can launch WeChat with weixin://, but WeChat ignores profile
    // paths from outside the app. There is no public profile URL like Instagram.
    toHref: (raw) => (raw.trim() ? "weixin://" : null),
  },
  {
    id: "other",
    label: "Other / URL",
    placeholder: "https://…",
    inputMode: "url",
    action: "open",
    toHref: asUrlOrNull,
  },
];

export const LINK_PLATFORM_IDS = [
  "instagram",
  "whatsapp",
  "telegram",
  "messenger",
  "wechat",
  "other",
] as const;

export type KnownLinkPlatform = (typeof LINK_PLATFORM_IDS)[number];

const byId = new Map(LINK_PLATFORMS.map((p) => [p.id, p]));

export function getPlatform(id: string): LinkPlatformDef {
  return (
    byId.get(id) ?? {
      id,
      label: id,
      placeholder: "Value",
      action: "open" as const,
      toHref: asUrlOrNull,
    }
  );
}

export function linkHref(platform: string, value: string): string | null {
  return getPlatform(platform).toHref(value);
}

export function isKnownPlatform(id: string): id is KnownLinkPlatform {
  return byId.has(id);
}

export function asKnownPlatform(id: string): KnownLinkPlatform {
  const normalized = id.trim().toLowerCase();
  return isKnownPlatform(normalized) ? normalized : "other";
}
