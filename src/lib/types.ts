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
  /** Ordered social / chat links — extend via LINK_PLATFORMS */
  links: ContactLink[];
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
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
