import type { KnownLinkPlatform } from "./platforms";

/**
 * Canonical shapes for Social Tracker contacts.
 *
 * Flow:
 *   ContactFormDraft  → (validate) → ContactInput → (normalize) → Contact
 *
 * - ContactFormDraft: UI state (rating may be unset; link rows may be empty)
 * - ContactInput:     validated create/update payload
 * - Contact:          persisted document (Firestore / localStorage)
 */

/** Star rating — always 1–5 when set. */
export type ContactRating = 1 | 2 | 3 | 4 | 5;

export const CONTACT_RATINGS = [1, 2, 3, 4, 5] as const satisfies readonly ContactRating[];

/** One social / chat link. Platform ids come from LINK_PLATFORM_IDS. */
export interface ContactLink {
  platform: KnownLinkPlatform;
  /** Handle, phone, WeChat ID, or URL — meaning depends on platform */
  value: string;
}

/** Shared geo + identity fields on every person. */
export interface ContactLocation {
  city: string;
  /** ISO 3166-1 alpha-2 */
  countryCode: string;
  countryName: string;
  lat: number;
  lon: number;
}

/**
 * Validated write payload (create / update).
 * Rating and at least one non-empty link are required.
 */
export interface ContactInput extends ContactLocation {
  name: string;
  rating: ContactRating;
  note?: string | null;
  /** Free text e.g. "Lisbon hostel, Mar 2024" */
  metAt?: string | null;
  /** Ordered links — first = preferred. Must have length ≥ 1 after trim. */
  links: ContactLink[];
}

/**
 * Add / edit form draft. Mirrors ContactInput but allows incomplete fields
 * until submit (unset rating, empty link row placeholders).
 */
export interface ContactFormDraft extends ContactLocation {
  name: string;
  rating: ContactRating | null;
  note: string;
  metAt: string;
  links: ContactLink[];
}

/**
 * Persisted contact document.
 * `rating` may be null for older records created before rating was required.
 */
export interface Contact extends ContactLocation {
  id: string;
  name: string;
  rating: ContactRating | null;
  note: string | null;
  metAt: string | null;
  links: ContactLink[];
  isSample: boolean;
  /** ISO-8601 */
  createdAt: string;
  /** ISO-8601 */
  updatedAt: string;
  /** ISO-8601 — set when you open/copy a social link */
  lastContactedAt: string | null;
  /** ISO-8601 soft-delete; null = active */
  archivedAt: string | null;
  /** Present only when computed for nearby filters */
  distanceKm?: number;
}

/** City autocomplete hit from Open-Meteo (or similar). */
export interface GeoResult {
  city: string;
  countryCode: string;
  countryName: string;
  lat: number;
  lon: number;
  label: string;
}

/** @deprecated Prefer KnownLinkPlatform; kept for gradual call-site updates. */
export type LinkPlatform = KnownLinkPlatform;

export function isContactRating(value: unknown): value is ContactRating {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  );
}

export function filledLinks(links: readonly ContactLink[]): ContactLink[] {
  return links
    .filter((l) => l.value.trim())
    .map((l) => ({
      platform: l.platform,
      value: l.value.trim(),
    }));
}

export type ContactFormValidation =
  | { ok: true; input: ContactInput }
  | { ok: false; error: string };

/** Turn a form draft into a ContactInput, or a user-facing error. */
export function validateContactForm(
  draft: ContactFormDraft,
): ContactFormValidation {
  if (!draft.name.trim()) {
    return { ok: false, error: "Name is required." };
  }
  if (!draft.city.trim() || !draft.countryCode.trim()) {
    return { ok: false, error: "Pick a city from the suggestions." };
  }
  if (!isContactRating(draft.rating)) {
    return { ok: false, error: "Rating is required." };
  }
  const links = filledLinks(draft.links);
  if (links.length === 0) {
    return { ok: false, error: "Add at least one contact link." };
  }
  return {
    ok: true,
    input: {
      name: draft.name.trim(),
      city: draft.city.trim(),
      countryCode: draft.countryCode.trim().toUpperCase(),
      countryName: draft.countryName.trim(),
      lat: draft.lat,
      lon: draft.lon,
      rating: draft.rating,
      note: draft.note.trim() || null,
      metAt: draft.metAt.trim() || null,
      links,
    },
  };
}
