import type { KnownLinkPlatform } from "./platforms";

/** Known registry ids; unknown strings still allowed when reading older data. */
export type LinkPlatform = KnownLinkPlatform | (string & {});

export interface ContactLink {
  /** Registry id: instagram | whatsapp | telegram | wechat | other | future ids */
  platform: LinkPlatform;
  /** Handle, phone, WeChat ID, or URL — meaning depends on platform */
  value: string;
}

export interface Contact {
  id: string;
  name: string;
  city: string;
  countryCode: string;
  countryName: string;
  lat: number;
  lon: number;
  rating: number | null;
  note: string | null;
  /** Optional where/when you met — free text e.g. "Lisbon hostel, Mar 2024" */
  metAt: string | null;
  /** Ordered social / chat links — first = preferred; reorder in the form */
  links: ContactLink[];
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
  /** Set automatically when you open/copy a social link */
  lastContactedAt: string | null;
  /** Soft-delete: ISO timestamp when archived; null = active */
  archivedAt: string | null;
  distanceKm?: number;
}

export interface ContactInput {
  name: string;
  city: string;
  countryCode: string;
  countryName: string;
  lat: number;
  lon: number;
  rating?: number | null;
  note?: string | null;
  metAt?: string | null;
  links?: ContactLink[];
}

export interface GeoResult {
  city: string;
  countryCode: string;
  countryName: string;
  lat: number;
  lon: number;
  label: string;
}
