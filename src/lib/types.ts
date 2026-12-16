export type LinkPlatform = "instagram" | "whatsapp" | "telegram" | "other";

export interface ContactLink {
  platform: LinkPlatform;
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
