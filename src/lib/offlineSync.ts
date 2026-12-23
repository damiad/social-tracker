import type { Contact } from "./types";

const PENDING_KEY = "social-tracker-pending-v1";
export const SYNC_EVENT = "social-tracker-sync";

export type PendingOp =
  | { kind: "upsert"; id: string; contact: Contact }
  | { kind: "delete"; id: string };

function emitSync() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SYNC_EVENT));
}

export function isBrowserOnline(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

export function readPending(): PendingOp[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as PendingOp[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writePending(ops: PendingOp[]) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(ops));
  emitSync();
}

export function pendingCount(): number {
  return readPending().length;
}

/** Later op for the same contact replaces the earlier one. */
export function enqueuePending(op: PendingOp) {
  const next = readPending().filter((item) => item.id !== op.id);
  next.push(op);
  writePending(next);
}

export function clearPendingId(id: string) {
  writePending(readPending().filter((item) => item.id !== id));
}

export function applyPending(contacts: Contact[], ops = readPending()): Contact[] {
  const byId = new Map(contacts.map((c) => [c.id, c]));
  for (const op of ops) {
    if (op.kind === "delete") byId.delete(op.id);
    else byId.set(op.id, op.contact);
  }
  return Array.from(byId.values());
}
