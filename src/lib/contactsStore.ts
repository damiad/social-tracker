import { SAMPLE_PEOPLE } from "./samplePeople";
import type { Contact, ContactInput, ContactLink } from "./types";

const LOCAL_KEY = "social-tracker-contacts-v1";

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

function normalizeInput(input: ContactInput, isSample = false): Contact {
  const now = new Date().toISOString();
  const rating =
    input.rating == null || Number.isNaN(Number(input.rating))
      ? null
      : Math.min(5, Math.max(1, Math.round(Number(input.rating))));
  return {
    id: newId(),
    name: input.name.trim().slice(0, 120),
    city: input.city.trim().slice(0, 120),
    countryCode: input.countryCode.trim().toUpperCase().slice(0, 2),
    countryName: input.countryName.trim().slice(0, 120),
    lat: Number(input.lat),
    lon: Number(input.lon),
    rating,
    note: input.note?.trim().slice(0, 500) || null,
    links: sanitizeLinks(input.links),
    isSample,
    createdAt: now,
    updatedAt: now,
  };
}

function readAll(): Contact[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Contact[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(contacts: Contact[]) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(contacts));
}

export function listContacts(): Contact[] {
  return readAll().sort((a, b) => a.name.localeCompare(b.name));
}

export function createContact(
  input: ContactInput,
  isSample = false,
): Contact {
  const contact = normalizeInput(input, isSample);
  const all = readAll();
  all.push(contact);
  writeAll(all);
  return contact;
}

export function updateContact(
  id: string,
  input: ContactInput,
): Contact | null {
  const all = readAll();
  const idx = all.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const now = new Date().toISOString();
  const rating =
    input.rating == null || Number.isNaN(Number(input.rating))
      ? null
      : Math.min(5, Math.max(1, Math.round(Number(input.rating))));
  const updated: Contact = {
    ...all[idx],
    name: input.name.trim().slice(0, 120),
    city: input.city.trim().slice(0, 120),
    countryCode: input.countryCode.trim().toUpperCase().slice(0, 2),
    countryName: input.countryName.trim().slice(0, 120),
    lat: Number(input.lat),
    lon: Number(input.lon),
    rating,
    note: input.note?.trim().slice(0, 500) || null,
    links: sanitizeLinks(input.links),
    isSample: false,
    updatedAt: now,
  };
  all[idx] = updated;
  writeAll(all);
  return updated;
}

export function deleteContact(id: string): boolean {
  const all = readAll();
  const next = all.filter((c) => c.id !== id);
  if (next.length === all.length) return false;
  writeAll(next);
  return true;
}

export function clearSampleContacts(): Contact[] {
  const next = readAll().filter((c) => !c.isSample);
  writeAll(next);
  return listContacts();
}

export function loadSampleContacts(): Contact[] {
  clearSampleContacts();
  for (const person of SAMPLE_PEOPLE) {
    createContact(person, true);
  }
  return listContacts();
}

export function exportContactsJson(): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      contacts: listContacts(),
    },
    null,
    2,
  );
}

export function importContactsJson(raw: string, mode: "replace" | "merge") {
  const data = JSON.parse(raw) as { contacts?: Contact[] } | Contact[];
  const incoming = Array.isArray(data)
    ? data
    : Array.isArray(data.contacts)
      ? data.contacts
      : null;
  if (!incoming) throw new Error("invalid_backup");

  const cleaned: Contact[] = incoming
    .filter((c) => c && typeof c.name === "string" && c.city && c.countryCode)
    .map((c) => ({
      id: typeof c.id === "string" && c.id ? c.id : newId(),
      name: String(c.name).slice(0, 120),
      city: String(c.city).slice(0, 120),
      countryCode: String(c.countryCode).toUpperCase().slice(0, 2),
      countryName: String(c.countryName || c.countryCode).slice(0, 120),
      lat: Number(c.lat),
      lon: Number(c.lon),
      rating:
        c.rating == null
          ? null
          : Math.min(5, Math.max(1, Math.round(Number(c.rating)))),
      note: c.note ? String(c.note).slice(0, 500) : null,
      links: sanitizeLinks(c.links),
      isSample: Boolean(c.isSample),
      createdAt: c.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }))
    .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lon));

  if (mode === "replace") {
    writeAll(cleaned);
  } else {
    const byId = new Map(readAll().map((c) => [c.id, c]));
    for (const c of cleaned) byId.set(c.id, c);
    writeAll(Array.from(byId.values()));
  }
  return listContacts();
}

export function downloadBackup() {
  const blob = new Blob([exportContactsJson()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `social-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
