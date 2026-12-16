import { sql } from "./db";
import type { Contact, ContactInput, ContactLink } from "./types";

interface ContactRow {
  id: string;
  name: string;
  city: string;
  country_code: string;
  country_name: string;
  lat: number;
  lon: number;
  rating: number | null;
  note: string | null;
  links: ContactLink[] | string;
  is_sample: boolean;
  created_at: string | Date;
  updated_at: string | Date;
}

function parseLinks(links: ContactLink[] | string): ContactLink[] {
  if (Array.isArray(links)) return links;
  try {
    const parsed = JSON.parse(links) as ContactLink[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function mapRow(row: ContactRow): Contact {
  return {
    id: row.id,
    name: row.name,
    city: row.city,
    countryCode: row.country_code,
    countryName: row.country_name,
    lat: Number(row.lat),
    lon: Number(row.lon),
    rating: row.rating == null ? null : Number(row.rating),
    note: row.note,
    links: parseLinks(row.links),
    isSample: Boolean(row.is_sample),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at),
  };
}

export const SAMPLE_PEOPLE: ContactInput[] = [
  {
    name: "Marta Kowalska",
    city: "Warsaw",
    countryCode: "PL",
    countryName: "Poland",
    lat: 52.2297,
    lon: 21.0122,
    rating: 5,
    note: "Met at a rooftop bar — great food tips",
    links: [
      { platform: "instagram", value: "marta.warsaw" },
      { platform: "whatsapp", value: "+48111222333" },
    ],
  },
  {
    name: "Leo Nguyen",
    city: "Da Nang",
    countryCode: "VN",
    countryName: "Vietnam",
    lat: 16.0544,
    lon: 108.2022,
    rating: 4,
    note: "Surf mornings, coffee afternoons",
    links: [{ platform: "telegram", value: "leodanang" }],
  },
  {
    name: "Sofia Alvarez",
    city: "Buenos Aires",
    countryCode: "AR",
    countryName: "Argentina",
    lat: -34.6037,
    lon: -58.3816,
    rating: 5,
    note: "Tango night host",
    links: [
      { platform: "instagram", value: "sofia.ba" },
      { platform: "whatsapp", value: "+541145556666" },
    ],
  },
  {
    name: "Kenji Sato",
    city: "Tokyo",
    countryCode: "JP",
    countryName: "Japan",
    lat: 35.6762,
    lon: 139.6503,
    rating: 4,
    note: "Best izakaya crawl",
    links: [{ platform: "instagram", value: "kenji.tokyo" }],
  },
  {
    name: "Amira Hassan",
    city: "Dubai",
    countryCode: "AE",
    countryName: "United Arab Emirates",
    lat: 25.2048,
    lon: 55.2708,
    rating: 5,
    note: "Desert camp + brunch planner",
    links: [
      { platform: "whatsapp", value: "+971501112233" },
      { platform: "instagram", value: "amira.dxb" },
    ],
  },
  {
    name: "Tom Hughes",
    city: "Lisbon",
    countryCode: "PT",
    countryName: "Portugal",
    lat: 38.7223,
    lon: -9.1393,
    rating: 3,
    note: "Digital nomad cowork",
    links: [{ platform: "telegram", value: "tomlisbon" }],
  },
  {
    name: "Priya Sharma",
    city: "Bali",
    countryCode: "ID",
    countryName: "Indonesia",
    lat: -8.4095,
    lon: 115.1889,
    rating: 5,
    note: "Ubud villa network",
    links: [
      { platform: "instagram", value: "priya.bali" },
      { platform: "whatsapp", value: "+628123456789" },
    ],
  },
  {
    name: "Nina Petrov",
    city: "Tbilisi",
    countryCode: "GE",
    countryName: "Georgia",
    lat: 41.7151,
    lon: 44.8271,
    rating: 4,
    note: "Wine region road trip",
    links: [{ platform: "telegram", value: "ninatbilisi" }],
  },
];

function newId(): string {
  return crypto.randomUUID();
}

function sanitizeLinks(links: ContactLink[] | undefined): ContactLink[] {
  if (!Array.isArray(links)) return [];
  const allowed = new Set(["instagram", "whatsapp", "telegram", "other"]);
  return links
    .filter(
      (l) =>
        l &&
        typeof l.value === "string" &&
        l.value.trim() &&
        allowed.has(l.platform),
    )
    .map((l) => ({
      platform: l.platform,
      value: l.value.trim().slice(0, 200),
    }))
    .slice(0, 8);
}

export async function listContacts(ownerId: string): Promise<Contact[]> {
  const rows = await sql<ContactRow>(
    `select id, name, city, country_code, country_name, lat, lon, rating, note, links, is_sample, created_at, updated_at
     from contacts
     where owner_id = $1
     order by name asc`,
    [ownerId],
  );
  return rows.map(mapRow);
}

export async function createContact(
  ownerId: string,
  input: ContactInput,
  isSample = false,
): Promise<Contact> {
  const id = newId();
  const links = sanitizeLinks(input.links);
  const rating =
    input.rating == null || Number.isNaN(Number(input.rating))
      ? null
      : Math.min(5, Math.max(1, Math.round(Number(input.rating))));
  const rows = await sql<ContactRow>(
    `insert into contacts
      (id, owner_id, name, city, country_code, country_name, lat, lon, rating, note, links, is_sample)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12)
     returning id, name, city, country_code, country_name, lat, lon, rating, note, links, is_sample, created_at, updated_at`,
    [
      id,
      ownerId,
      input.name.trim().slice(0, 120),
      input.city.trim().slice(0, 120),
      input.countryCode.trim().toUpperCase().slice(0, 2),
      input.countryName.trim().slice(0, 120),
      Number(input.lat),
      Number(input.lon),
      rating,
      input.note?.trim().slice(0, 500) || null,
      JSON.stringify(links),
      isSample,
    ],
  );
  return mapRow(rows[0]);
}

export async function updateContact(
  ownerId: string,
  id: string,
  input: ContactInput,
): Promise<Contact | null> {
  const links = sanitizeLinks(input.links);
  const rating =
    input.rating == null || Number.isNaN(Number(input.rating))
      ? null
      : Math.min(5, Math.max(1, Math.round(Number(input.rating))));
  const rows = await sql<ContactRow>(
    `update contacts set
      name = $3,
      city = $4,
      country_code = $5,
      country_name = $6,
      lat = $7,
      lon = $8,
      rating = $9,
      note = $10,
      links = $11::jsonb,
      is_sample = false,
      updated_at = now()
     where id = $1 and owner_id = $2
     returning id, name, city, country_code, country_name, lat, lon, rating, note, links, is_sample, created_at, updated_at`,
    [
      id,
      ownerId,
      input.name.trim().slice(0, 120),
      input.city.trim().slice(0, 120),
      input.countryCode.trim().toUpperCase().slice(0, 2),
      input.countryName.trim().slice(0, 120),
      Number(input.lat),
      Number(input.lon),
      rating,
      input.note?.trim().slice(0, 500) || null,
      JSON.stringify(links),
    ],
  );
  return rows[0] ? mapRow(rows[0]) : null;
}

export async function deleteContact(
  ownerId: string,
  id: string,
): Promise<boolean> {
  const rows = await sql<{ id: string }>(
    `delete from contacts where id = $1 and owner_id = $2 returning id`,
    [id, ownerId],
  );
  return rows.length > 0;
}

export async function clearSampleContacts(ownerId: string): Promise<void> {
  await sql(`delete from contacts where owner_id = $1 and is_sample = true`, [
    ownerId,
  ]);
}
