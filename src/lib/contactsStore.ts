import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { APP_ID, db, firebaseConfigured } from "../firebase";
import { SAMPLE_PEOPLE } from "./samplePeople";
import { asKnownPlatform } from "./platforms";
import {
  applyPending,
  clearPendingId,
  enqueuePending,
  isBrowserOnline,
  readPending,
} from "./offlineSync";
import {
  isContactRating,
  type Contact,
  type ContactInput,
  type ContactLink,
  type ContactRating,
} from "./types";

const LOCAL_KEY = "social-tracker-contacts-v1";

/** Loose shape for imports / legacy docs — normalized into Contact. */
type ContactWriteLoose = {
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
};

function cloudReady(uid: string | null): uid is string {
  return Boolean(uid && firebaseConfigured && db);
}

function newId(): string {
  return crypto.randomUUID();
}

function sanitizeLinks(links: ContactLink[] | undefined): ContactLink[] {
  if (!Array.isArray(links)) return [];
  return links
    .filter((l) => l && typeof l.value === "string" && l.value.trim())
    .map((l) => ({
      platform: asKnownPlatform(String(l.platform || "other").slice(0, 40)),
      value: l.value.trim().slice(0, 200),
    }))
    .slice(0, 12);
}

function coerceRating(value: unknown): ContactRating | null {
  if (value == null || value === "") return null;
  const n = Math.round(Number(value));
  return isContactRating(n) ? n : null;
}

function normalizeInput(
  input: ContactInput | ContactWriteLoose,
  isSample = false,
  id?: string,
): Contact {
  const now = new Date().toISOString();
  return {
    id: id || newId(),
    name: input.name.trim().slice(0, 120),
    city: input.city.trim().slice(0, 120),
    countryCode: input.countryCode.trim().toUpperCase().slice(0, 2),
    countryName: input.countryName.trim().slice(0, 120),
    lat: Number(input.lat),
    lon: Number(input.lon),
    rating: coerceRating(input.rating),
    note: input.note?.trim().slice(0, 500) || null,
    metAt: input.metAt?.trim().slice(0, 200) || null,
    links: sanitizeLinks(input.links),
    isSample,
    createdAt: now,
    updatedAt: now,
    lastContactedAt: null,
    archivedAt: null,
  };
}

export function isArchived(contact: Contact): boolean {
  return Boolean(contact.archivedAt);
}

function upsertLocal(contact: Contact) {
  const all = readLocal().filter((c) => c.id !== contact.id);
  all.push(contact);
  writeLocal(all);
}

async function persistContact(
  uid: string | null,
  contact: Contact,
): Promise<Contact> {
  upsertLocal(contact);
  if (!cloudReady(uid)) return contact;
  enqueuePending({ kind: "upsert", id: contact.id, contact });
  void flushPending(uid);
  return contact;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

/** Push queued offline writes to Firestore. Safe to call often. */
export async function flushPending(uid: string | null): Promise<number> {
  if (!cloudReady(uid) || !isBrowserOnline()) return readPending().length;
  const ops = readPending();
  for (const op of ops) {
    try {
      if (op.kind === "delete") {
        await withTimeout(deleteDoc(contactDoc(uid, op.id)), 8000);
      } else {
        await withTimeout(setDoc(contactDoc(uid, op.id), op.contact), 8000);
      }
      clearPendingId(op.id);
    } catch (err) {
      console.error(err);
      break;
    }
  }
  return readPending().length;
}

async function findContact(
  uid: string | null,
  id: string,
): Promise<Contact | null> {
  return (
    (cloudReady(uid) ? await listContacts(uid) : readLocal()).find(
      (c) => c.id === id,
    ) ?? null
  );
}

function contactsCol(uid: string) {
  if (!db) throw new Error("Firestore is not configured");
  return collection(db, `artifacts/${APP_ID}/users/${uid}/contacts`);
}

function contactDoc(uid: string, id: string) {
  if (!db) throw new Error("Firestore is not configured");
  return doc(db, `artifacts/${APP_ID}/users/${uid}/contacts/${id}`);
}

function readLocal(): Contact[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Contact[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(contacts: Contact[]) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(contacts));
}

function sortContacts(contacts: Contact[]) {
  return [...contacts].sort((a, b) => a.name.localeCompare(b.name));
}

export async function listContacts(uid: string | null): Promise<Contact[]> {
  if (!cloudReady(uid)) return sortContacts(applyPending(readLocal()));

  await flushPending(uid);

  try {
    const snap = await withTimeout(getDocs(contactsCol(uid)), 8000);
    const cloud = snap.docs.map((d) => {
      const data = d.data() as Contact;
      return {
        ...data,
        id: d.id,
        archivedAt: data.archivedAt ?? null,
        lastContactedAt: data.lastContactedAt ?? null,
        metAt: data.metAt ?? null,
      };
    });
    const merged = applyPending(cloud);
    writeLocal(merged);
    return sortContacts(merged);
  } catch (err) {
    console.error(err);
    return sortContacts(applyPending(readLocal()));
  }
}

export async function createContact(
  uid: string | null,
  input: ContactInput,
  isSample = false,
): Promise<Contact> {
  const contact = normalizeInput(input, isSample);
  return persistContact(uid, contact);
}

export async function updateContact(
  uid: string | null,
  id: string,
  input: ContactInput,
): Promise<Contact | null> {
  const existing = (
    cloudReady(uid) ? await listContacts(uid) : readLocal()
  ).find((c) => c.id === id);
  if (!existing) return null;
  const updated = normalizeInput(input, existing.isSample, id);
  updated.createdAt = existing.createdAt;
  updated.updatedAt = new Date().toISOString();
  updated.lastContactedAt = existing.lastContactedAt ?? null;
  updated.archivedAt = existing.archivedAt ?? null;
  return persistContact(uid, updated);
}

/** Bump lastContactedAt when the owner opens/copies a social link. */
export async function touchLastContacted(
  uid: string | null,
  id: string,
): Promise<Contact | null> {
  const existing = await findContact(uid, id);
  if (!existing) return null;
  const now = new Date().toISOString();
  return persistContact(uid, {
    ...existing,
    lastContactedAt: now,
    updatedAt: now,
  });
}

export async function archiveContact(
  uid: string | null,
  id: string,
): Promise<Contact | null> {
  const existing = await findContact(uid, id);
  if (!existing) return null;
  const now = new Date().toISOString();
  return persistContact(uid, {
    ...existing,
    archivedAt: now,
    updatedAt: now,
  });
}

export async function restoreContact(
  uid: string | null,
  id: string,
): Promise<Contact | null> {
  const existing = await findContact(uid, id);
  if (!existing) return null;
  const now = new Date().toISOString();
  return persistContact(uid, {
    ...existing,
    archivedAt: null,
    updatedAt: now,
  });
}

/** Permanent delete — prefer archive for day-to-day removal. */
export async function deleteContacts(
  uid: string | null,
  ids: string[],
): Promise<number> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return 0;

  const before = readLocal().length;
  writeLocal(readLocal().filter((c) => !unique.includes(c.id)));
  if (cloudReady(uid)) {
    for (const id of unique) enqueuePending({ kind: "delete", id });
    void flushPending(uid);
  }
  return before - readLocal().length;
}

export async function deleteContact(
  uid: string | null,
  id: string,
): Promise<boolean> {
  const n = await deleteContacts(uid, [id]);
  return n > 0;
}

export async function clearSampleContacts(
  uid: string | null,
): Promise<Contact[]> {
  const all = cloudReady(uid) ? await listContacts(uid) : readLocal();
  const samples = all.filter((c) => c.isSample);
  if (samples.length) {
    await deleteContacts(
      uid,
      samples.map((s) => s.id),
    );
  }
  return sortContacts(readLocal().filter((c) => !c.isSample));
}

export async function loadSampleContacts(
  uid: string | null,
): Promise<Contact[]> {
  await clearSampleContacts(uid);
  for (const person of SAMPLE_PEOPLE) {
    await createContact(uid, person, true);
  }
  return listContacts(uid);
}

/** Upload browser-only contacts into the signed-in cloud account (merge by id). */
export async function syncLocalIntoCloud(uid: string): Promise<Contact[]> {
  if (!cloudReady(uid)) return sortContacts(readLocal());
  const local = applyPending(readLocal());
  await flushPending(uid);

  let cloud: Contact[] = [];
  try {
    const snap = await getDocs(contactsCol(uid));
    cloud = snap.docs.map((d) => {
      const data = d.data() as Contact;
      return {
        ...data,
        id: d.id,
        archivedAt: data.archivedAt ?? null,
        lastContactedAt: data.lastContactedAt ?? null,
        metAt: data.metAt ?? null,
      };
    });
  } catch (err) {
    console.error(err);
    writeLocal(local);
    return sortContacts(local);
  }

  const byId = new Map(cloud.map((c) => [c.id, c]));
  const deleted = new Set(
    readPending().filter((op) => op.kind === "delete").map((op) => op.id),
  );
  for (const id of deleted) byId.delete(id);

  for (const c of local) {
    if (deleted.has(c.id)) continue;
    const existing = byId.get(c.id);
    if (!existing || (c.updatedAt || "") > (existing.updatedAt || "")) {
      enqueuePending({ kind: "upsert", id: c.id, contact: c });
      byId.set(c.id, c);
    }
  }
  await flushPending(uid);
  const merged = applyPending(Array.from(byId.values()));
  writeLocal(merged);
  return sortContacts(merged);
}

export function exportContactsJson(contacts: Contact[]): string {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      contacts,
    },
    null,
    2,
  );
}

export async function importContactsJson(
  uid: string | null,
  raw: string,
  mode: "replace" | "merge",
): Promise<Contact[]> {
  const data = JSON.parse(raw) as { contacts?: Contact[] } | Contact[];
  const incoming = Array.isArray(data)
    ? data
    : Array.isArray(data.contacts)
      ? data.contacts
      : null;
  if (!incoming) throw new Error("invalid_backup");

  const cleaned = incoming
    .filter((c) => c && typeof c.name === "string" && c.city && c.countryCode)
    .map((c) => {
      const contact = normalizeInput(
        {
          name: String(c.name),
          city: String(c.city),
          countryCode: String(c.countryCode),
          countryName: String(c.countryName || c.countryCode),
          lat: Number(c.lat),
          lon: Number(c.lon),
          rating: c.rating,
          note: c.note,
          metAt: c.metAt,
          links: c.links,
        },
        Boolean(c.isSample),
        typeof c.id === "string" && c.id ? c.id : undefined,
      );
      if (typeof c.createdAt === "string" && c.createdAt) {
        contact.createdAt = c.createdAt;
      }
      if (typeof c.lastContactedAt === "string" && c.lastContactedAt) {
        contact.lastContactedAt = c.lastContactedAt;
      }
      if (typeof c.archivedAt === "string" && c.archivedAt) {
        contact.archivedAt = c.archivedAt;
      }
      return contact;
    })
    .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lon));

  if (!cloudReady(uid)) {
    if (mode === "replace") writeLocal(cleaned);
    else {
      const byId = new Map(readLocal().map((c) => [c.id, c]));
      for (const c of cleaned) byId.set(c.id, c);
      writeLocal(Array.from(byId.values()));
    }
    return sortContacts(readLocal());
  }

  if (mode === "replace") {
    const existing = await listContacts(uid);
    const keep = new Set(cleaned.map((c) => c.id));
    const remove = existing.filter((c) => !keep.has(c.id)).map((c) => c.id);
    if (remove.length) await deleteContacts(uid, remove);
  }
  for (const c of cleaned) {
    await persistContact(uid, c);
  }
  await flushPending(uid);
  return listContacts(uid);
}

export function downloadBackup(contacts: Contact[]) {
  const blob = new Blob([exportContactsJson(contacts)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `social-tracker-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
