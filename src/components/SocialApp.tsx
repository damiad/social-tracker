import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { GlobeView } from "./GlobeView";
import {
  archiveContact,
  clearSampleContacts,
  createContact,
  deleteContacts,
  downloadBackup,
  importContactsJson,
  isArchived,
  flushPending,
  listContacts,
  loadSampleContacts,
  restoreContact,
  touchLastContacted,
  updateContact,
} from "@/lib/contactsStore";
import {
  isBrowserOnline,
  pendingCount,
  SYNC_EVENT,
} from "@/lib/offlineSync";
import { searchCities } from "@/lib/geocode";
import { getCountryFlag, haversineKm } from "@/lib/geo";
import {
  LINK_PLATFORMS,
  getPlatform,
  linkHref,
  type KnownLinkPlatform,
} from "@/lib/platforms";
import { resetIosViewportAfterKeyboard } from "@/lib/iosViewport";
import { copyTextSync } from "@/lib/copyText";
import {
  CONTACT_RATINGS,
  isContactRating,
  validateContactForm,
  type Contact,
  type ContactFormDraft,
  type ContactLink,
  type ContactRating,
  type GeoResult,
} from "@/lib/types";

interface SocialAppProps {
  uid: string | null;
  me: { name: string; email: string; synced: boolean };
  syncNote: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
}

type OriginMode = "none" | "here" | "city";

const DISTANCE_OPTIONS = [
  { label: "Anywhere", value: 0 },
  { label: "50 km", value: 50 },
  { label: "150 km", value: 150 },
  { label: "500 km", value: 500 },
  { label: "1,000 km", value: 1000 },
  { label: "2,500 km", value: 2500 },
];

const EMPTY_FORM = {
  name: "",
  city: "",
  countryCode: "",
  countryName: "",
  lat: 0,
  lon: 0,
  rating: null,
  note: "",
  metAt: "",
  links: [{ platform: "instagram", value: "" }],
} as const satisfies ContactFormDraft;

type SortMode = "rating" | "newest" | "oldest" | "name" | "nearest" | "recent";

function formatAddedOn(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Compact month/year for list rows — stays visually quiet. */
function formatMonthYear(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
  });
}

export function SocialApp({ uid, me, syncNote, onSignIn, onSignOut }: SocialAppProps) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [wechatHelp, setWechatHelp] = useState<{
    id: string;
    contactId: string;
    copied: boolean;
  } | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [includeArchived, setIncludeArchived] = useState(false);
  const [selectedArchiveIds, setSelectedArchiveIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [country, setCountry] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [minRating, setMinRating] = useState(0);
  const [distanceKm, setDistanceKm] = useState(0);
  const [sortMode, setSortMode] = useState<SortMode>("rating");
  const [originMode, setOriginMode] = useState<OriginMode>("none");
  const [origin, setOrigin] = useState<{
    lat: number;
    lon: number;
    label: string;
  } | null>(null);
  const [originQuery, setOriginQuery] = useState("");
  const [originResults, setOriginResults] = useState<GeoResult[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState<ContactFormDraft>({
    ...EMPTY_FORM,
    links: EMPTY_FORM.links.map((l) => ({ ...l })),
  });
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<GeoResult[]>([]);
  const [cityLookupNote, setCityLookupNote] = useState<string | null>(null);
  const [online, setOnline] = useState(() => isBrowserOnline());
  const [queued, setQueued] = useState(() => pendingCount());
  const [saving, setSaving] = useState(false);
  const skipCityGeocode = useRef(false);
  /** While set, city geocode stays off until the query differs (fixes Strict Mode + edit open). */
  const lockedCityQuery = useRef<string | null>(null);
  const skipOriginGeocode = useRef(false);
  const importRef = useRef<HTMLInputElement | null>(null);
  const cityFieldRef = useRef<HTMLDivElement | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      setContacts(await listContacts(uid));
      setQueued(pendingCount());
    } catch {
      setError("Could not load your people. Refresh and try again.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [uid]);

  useEffect(() => {
    function refreshQueue() {
      setQueued(pendingCount());
      setOnline(isBrowserOnline());
    }
    async function onOnline() {
      setOnline(true);
      await flushPending(uid);
      refreshQueue();
      await loadAll();
    }
    function onOffline() {
      setOnline(false);
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener(SYNC_EVENT, refreshQueue);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener(SYNC_EVENT, refreshQueue);
    };
  }, [uid]);

  useEffect(() => {
    return () => {
      if (toastTimer.current != null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    if (formOpen) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prevOverflow;
        resetIosViewportAfterKeyboard();
      };
    }
    resetIosViewportAfterKeyboard();
  }, [formOpen]);

  useEffect(() => {
    if (skipCityGeocode.current) {
      skipCityGeocode.current = false;
      setCityResults([]);
      return;
    }
    if (
      lockedCityQuery.current !== null &&
      cityQuery === lockedCityQuery.current
    ) {
      setCityResults([]);
      return;
    }
    if (cityQuery.trim().length < 2) {
      setCityResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setCityResults(await searchCities(cityQuery));
        setCityLookupNote(null);
      } catch {
        setCityResults([]);
        setCityLookupNote(
          isBrowserOnline()
            ? "Could not look up that city. Try again."
            : "City lookup needs internet. You can still edit people already saved.",
        );
      }
    }, 220);
    return () => clearTimeout(t);
  }, [cityQuery]);

  useEffect(() => {
    if (cityResults.length === 0) return;
    function onPointerDown(e: PointerEvent) {
      const root = cityFieldRef.current;
      if (root && !root.contains(e.target as Node)) {
        setCityResults([]);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setCityResults([]);
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [cityResults.length]);

  useEffect(() => {
    if (skipOriginGeocode.current) {
      skipOriginGeocode.current = false;
      setOriginResults([]);
      return;
    }
    if (originMode !== "city" || originQuery.trim().length < 2) {
      setOriginResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        setOriginResults(await searchCities(originQuery));
      } catch {
        /* ignore */
      }
    }, 220);
    return () => clearTimeout(t);
  }, [originQuery, originMode]);

  const countries = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of contacts) map.set(c.countryCode, c.countryName);
    return Array.from(map.entries())
      .map(([code, name]) => ({ code, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      if (!country || c.countryCode === country) set.add(c.city);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [contacts, country]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts
      .map((c) => {
        const distance =
          origin != null
            ? Math.round(haversineKm(origin.lat, origin.lon, c.lat, c.lon))
            : undefined;
        return { ...c, distanceKm: distance };
      })
      .filter((c) => {
        if (!includeArchived && isArchived(c)) return false;
        if (q) {
          const linkBlob = (c.links || [])
            .map((l) => `${l.platform} ${l.value}`)
            .join(" ");
          const haystack =
            `${c.name} ${c.city} ${c.countryName} ${c.note || ""} ${c.metAt || ""} ${linkBlob}`
              .toLowerCase()
              .replace(/@/g, "");
          const needle = q.replace(/@/g, "");
          if (!haystack.includes(needle)) return false;
        }
        if (country && c.countryCode !== country) return false;
        if (cityFilter && c.city !== cityFilter) return false;
        if (minRating > 0 && (c.rating ?? 0) < minRating) return false;
        if (distanceKm > 0 && origin != null) {
          if ((c.distanceKm ?? Infinity) > distanceKm) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Active before archived when both are shown
        const aArch = isArchived(a) ? 1 : 0;
        const bArch = isArchived(b) ? 1 : 0;
        if (aArch !== bArch) return aArch - bArch;
        const mode =
          sortMode === "nearest" && origin == null ? "rating" : sortMode;
        if (mode === "nearest") {
          return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
        }
        if (mode === "rating") {
          const diff = (b.rating ?? 0) - (a.rating ?? 0);
          if (diff !== 0) return diff;
          return a.name.localeCompare(b.name);
        }
        if (mode === "newest") {
          return (b.createdAt || "").localeCompare(a.createdAt || "");
        }
        if (mode === "oldest") {
          return (a.createdAt || "").localeCompare(b.createdAt || "");
        }
        if (mode === "recent") {
          return (b.lastContactedAt || "").localeCompare(
            a.lastContactedAt || "",
          );
        }
        return a.name.localeCompare(b.name);
      });
  }, [
    contacts,
    query,
    includeArchived,
    country,
    cityFilter,
    minRating,
    distanceKm,
    origin,
    sortMode,
  ]);

  /** Globe never shows archived people */
  const globeContacts = useMemo(
    () => filtered.filter((c) => !isArchived(c)),
    [filtered],
  );

  const archivedInView = useMemo(
    () => filtered.filter((c) => isArchived(c)),
    [filtered],
  );

  const selected = filtered.find((c) => c.id === selectedId) ||
    contacts.find((c) => c.id === selectedId) ||
    null;

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      links: EMPTY_FORM.links.map((l) => ({ ...l })),
    });
    lockedCityQuery.current = null;
    setCityQuery("");
    setCityResults([]);
    setError(null);
    setFormOpen(true);
  }

  function openEdit(contact: Contact) {
    setEditing(contact);
    const rating = isContactRating(contact.rating) ? contact.rating : null;
    setForm({
      name: contact.name,
      city: contact.city,
      countryCode: contact.countryCode,
      countryName: contact.countryName,
      lat: contact.lat,
      lon: contact.lon,
      rating,
      note: contact.note || "",
      metAt: contact.metAt || "",
      links:
        contact.links.length > 0
          ? contact.links.map((l) => ({ ...l }))
          : [{ platform: "instagram", value: "" }],
    });
    const label = `${contact.city}, ${contact.countryName}`;
    lockedCityQuery.current = label;
    skipCityGeocode.current = true;
    setCityQuery(label);
    setCityResults([]);
    setError(null);
    setFormOpen(true);
  }

  function pickCity(result: GeoResult) {
    skipCityGeocode.current = true;
    lockedCityQuery.current = result.label;
    setForm((prev) => ({
      ...prev,
      city: result.city,
      countryCode: result.countryCode,
      countryName: result.countryName,
      lat: result.lat,
      lon: result.lon,
    }));
    setCityQuery(result.label);
    setCityResults([]);
  }

  function updateLink(index: number, patch: Partial<ContactLink>) {
    setForm((prev) => {
      const links = [...prev.links];
      const current = links[index];
      if (!current) return prev;
      links[index] = { ...current, ...patch };
      return { ...prev, links };
    });
  }

  function addLinkRow() {
    setForm((prev) => ({
      ...prev,
      links: [...prev.links, { platform: "instagram", value: "" }],
    }));
  }

  function removeLinkRow(index: number) {
    setForm((prev) => {
      if (prev.links.length <= 1) return prev;
      return {
        ...prev,
        links: prev.links.filter((_, i) => i !== index),
      };
    });
  }

  function moveLinkRow(index: number, direction: -1 | 1) {
    setForm((prev) => {
      const links = [...prev.links];
      const next = index + direction;
      if (next < 0 || next >= links.length) return prev;
      const tmp = links[index];
      links[index] = links[next]!;
      links[next] = tmp!;
      return { ...prev, links };
    });
  }

  const formHasLink = form.links.some((l) => l.value.trim());
  const formReady =
    Boolean(form.name.trim()) &&
    Boolean(form.city) &&
    form.rating != null &&
    formHasLink;

  function showToast(message: string) {
    setToast(message);
    if (toastTimer.current != null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, 3500);
  }

  function onWeChatOpen(wechatId: string, contactId: string) {
    const id = wechatId.trim().replace(/^@/, "");
    const copied = copyTextSync(id);
    setWechatHelp({ id, contactId, copied });
    void onSocialAction(contactId);
  }

  async function onSocialAction(contactId: string) {
    try {
      const updated = await touchLastContacted(uid, contactId);
      if (updated) {
        setContacts((prev) =>
          prev.map((c) => (c.id === contactId ? updated : c)),
        );
      }
    } catch (err) {
      console.error(err);
    }
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    const validated = validateContactForm(form);
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const contact = editing
        ? await updateContact(uid, editing.id, validated.input)
        : await createContact(uid, validated.input, false);
      if (!contact) throw new Error("save_failed");
      setContacts((prev) => {
        const others = prev.filter((c) => c.id !== contact.id);
        return [...others, contact].sort((a, b) =>
          a.name.localeCompare(b.name),
        );
      });
      // Show the saved person even if prior nearby filters would hide them.
      setCountry("");
      setCityFilter("");
      setDistanceKm(0);
      setOriginMode("none");
      setOrigin(null);
      setSelectedId(contact.id);
      setFormOpen(false);
      resetIosViewportAfterKeyboard();
    } catch {
      setError("Could not save that person.");
    } finally {
      setSaving(false);
    }
  }

  function closeForm() {
    setFormOpen(false);
    resetIosViewportAfterKeyboard();
  }

  function patchContact(updated: Contact) {
    setContacts((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c)),
    );
  }

  async function onArchive(id: string) {
    if (!confirm("Archive this person? You can restore them later.")) return;
    try {
      const updated = await archiveContact(uid, id);
      if (!updated) {
        setError("Could not archive.");
        return;
      }
      patchContact(updated);
      setSelectedArchiveIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (!includeArchived && selectedId === id) setSelectedId(null);
    } catch {
      setError("Could not archive.");
    }
  }

  async function onRestore(id: string) {
    try {
      const updated = await restoreContact(uid, id);
      if (!updated) {
        setError("Could not restore.");
        return;
      }
      patchContact(updated);
      setSelectedArchiveIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    } catch {
      setError("Could not restore.");
    }
  }

  async function onDeleteForever(ids: string[]) {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const label =
      unique.length === 1
        ? "Delete this person forever? This cannot be undone."
        : `Delete ${unique.length} people forever? This cannot be undone.`;
    if (!confirm(label)) return;
    try {
      await deleteContacts(uid, unique);
      setContacts((prev) => prev.filter((c) => !unique.includes(c.id)));
      setSelectedArchiveIds((prev) => {
        const next = new Set(prev);
        for (const id of unique) next.delete(id);
        return next;
      });
      if (selectedId && unique.includes(selectedId)) setSelectedId(null);
      if (editing && unique.includes(editing.id)) setFormOpen(false);
    } catch {
      setError("Could not delete.");
    }
  }

  function toggleArchiveSelect(id: string) {
    setSelectedArchiveIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function clearSamples() {
    setContacts(await clearSampleContacts(uid));
    try {
      localStorage.setItem("social_tracker_samples_dismissed", "1");
    } catch {
      /* ignore */
    }
  }

  async function loadSamples() {
    try {
      setContacts(await loadSampleContacts(uid));
      localStorage.removeItem("social_tracker_samples_dismissed");
    } catch {
      setError("Could not load sample people.");
    }
  }

  function onImportFile(file: File | null) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      void (async () => {
        try {
          const next = await importContactsJson(
            uid,
            String(reader.result || ""),
            "merge",
          );
          setContacts(next);
          setError(null);
        } catch {
          setError("Could not import that backup file.");
        }
      })();
    };
    reader.readAsText(file);
  }

  useEffect(() => {
    if (loading || contacts.length > 0) return;
    try {
      if (localStorage.getItem("social_tracker_samples_dismissed") === "1") {
        return;
      }
    } catch {
      /* ignore */
    }
    loadSamples();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  function useMyLocation() {
    if (!navigator.geolocation) {
      setError("Geolocation is not available in this browser.");
      return;
    }
    setOriginMode("here");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
          label: "My current location",
        });
        setError(null);
      },
      () => {
        setError("Could not read your location. Pick a city instead.");
        setOriginMode("city");
      },
      { enableHighAccuracy: false, timeout: 8000 },
    );
  }

  const hasSamples = contacts.some((c) => c.isSample);

  return (
    <div className="app-shell min-h-screen text-[#e8f2ef]">
      <header className="relative z-20 px-5 pt-6 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-[1400px] items-end justify-between gap-4">
          <div>
            <p className="font-display text-4xl tracking-tight text-[#f4f7f5] sm:text-5xl">
              Social Tracker
            </p>
            <p className="mt-2 max-w-xl text-sm text-[#9bb8b2] sm:text-base">
              Your people on a globe — find who is nearby when you land.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 text-right text-sm">
            <div className="text-[#d5e8e3]">{me.name}</div>
            <div className="text-xs text-[#8eaaa4]">{me.email}</div>
            {syncNote && (
              <div className="text-xs text-[#5ec8c0]">{syncNote}</div>
            )}
            {(!online || queued > 0) && (
              <div className="text-xs text-[#f2c14e]">
                {!online
                  ? "Offline — you can still view and edit saved people"
                  : `Waiting to sync ${queued} change${queued === 1 ? "" : "s"}`}
              </div>
            )}
            {!me.synced && (
              <button
                type="button"
                onClick={onSignIn}
                className="text-xs text-[#f2c14e] underline-offset-2 hover:underline"
              >
                Sign in to sync devices
              </button>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => downloadBackup(contacts)}
                className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-[#d5e8e3] hover:border-white/30"
              >
                Export backup
              </button>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-[#d5e8e3] hover:border-white/30"
              >
                Import backup
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="rounded-full border border-white/15 px-3 py-1.5 text-xs text-[#d5e8e3] hover:border-white/30"
              >
                {me.synced ? "Sign out" : "Back"}
              </button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  onImportFile(e.target.files?.[0] || null);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid max-w-[1400px] gap-5 px-5 py-6 sm:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:px-10">
        <section className="overflow-hidden rounded-[28px] border border-white/10 bg-[#07151c]/55 shadow-[0_30px_80px_rgba(0,0,0,0.35)] backdrop-blur-sm">
          <div className="flex items-center justify-between gap-3 border-b border-white/5 px-5 py-3">
            <div>
              <h2 className="font-display text-lg text-[#f2f8f6]">Globe</h2>
              <p className="text-xs text-[#7f9c96]">
                {globeContacts.length} on globe
                {includeArchived && archivedInView.length
                  ? ` · ${archivedInView.length} archived in list`
                  : ""}
                {origin ? ` · from ${origin.label}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={openCreate}
              className="rounded-full bg-[#f2c14e] px-4 py-2 text-sm font-semibold text-[#1a1404] transition hover:bg-[#ffd76a]"
            >
              Add person
            </button>
          </div>
          <div className="h-[52vh] min-h-[420px]">
            <GlobeView
              contacts={globeContacts}
              selectedId={selectedId}
              onSelect={(id) =>
                setSelectedId((prev) => (prev === id ? null : id))
              }
              origin={origin}
            />
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="rounded-[28px] border border-white/10 bg-[#07151c]/70 p-5 backdrop-blur-sm">
            <h2 className="font-display text-lg text-[#f2f8f6]">Find nearby</h2>
            <p className="mt-1 text-sm text-[#7f9c96]">
              Set where you are, then filter by distance, country, or city.
            </p>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={useMyLocation}
                className={`rounded-full border px-3 py-1.5 text-sm transition ${
                  originMode === "here"
                    ? "border-[#5ec8c0] bg-[#5ec8c0]/15 text-[#d8fffa]"
                    : "border-white/10 text-[#b7d0ca] hover:border-white/25"
                }`}
              >
                Use my location
              </button>
              <button
                type="button"
                onClick={() => setOriginMode("city")}
                className={`rounded-full border px-3 py-1.5 text-sm transition ${
                  originMode === "city"
                    ? "border-[#5ec8c0] bg-[#5ec8c0]/15 text-[#d8fffa]"
                    : "border-white/10 text-[#b7d0ca] hover:border-white/25"
                }`}
              >
                Pick a city
              </button>
              <button
                type="button"
                onClick={() => {
                  setOriginMode("none");
                  setOrigin(null);
                  setDistanceKm(0);
                }}
                className="rounded-full border border-white/10 px-3 py-1.5 text-sm text-[#b7d0ca] hover:border-white/25"
              >
                Clear
              </button>
            </div>

            {originMode === "city" && (
              <div className="relative mt-3">
                <input
                  value={originQuery}
                  onChange={(e) => setOriginQuery(e.target.value)}
                  placeholder="Search city for your stay…"
                  className="w-full rounded-2xl border border-white/10 bg-[#0b1f27] px-4 py-3 text-sm outline-none ring-[#5ec8c0] placeholder:text-[#6f8b85] focus:ring-1"
                />
                {originResults.length > 0 && (
                  <ul className="absolute z-30 mt-1 max-h-48 w-full overflow-auto rounded-2xl border border-white/10 bg-[#0b1f27] py-1 shadow-xl">
                    {originResults.map((r) => (
                      <li key={`${r.label}-${r.lat}`}>
                        <button
                          type="button"
                          className="block w-full px-4 py-2 text-left text-sm hover:bg-white/5"
                          onClick={() => {
                            skipOriginGeocode.current = true;
                            setOrigin({
                              lat: r.lat,
                              lon: r.lon,
                              label: r.label,
                            });
                            setOriginQuery(r.label);
                            setOriginResults([]);
                          }}
                        >
                          {r.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-[#8eaaa4]">
                Distance
                <select
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  disabled={!origin}
                  className="mt-1 w-full rounded-2xl border border-white/10 bg-[#0b1f27] px-3 py-2.5 text-sm text-[#e8f2ef] disabled:opacity-40"
                >
                  {DISTANCE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[#8eaaa4]">
                Country
                <select
                  value={country}
                  onChange={(e) => {
                    setCountry(e.target.value);
                    setCityFilter("");
                  }}
                  className="mt-1 w-full rounded-2xl border border-white/10 bg-[#0b1f27] px-3 py-2.5 text-sm"
                >
                  <option value="">All countries</option>
                  {countries.map((c) => (
                    <option key={c.code} value={c.code}>
                      {getCountryFlag(c.code)} {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[#8eaaa4]">
                City
                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-white/10 bg-[#0b1f27] px-3 py-2.5 text-sm"
                >
                  <option value="">All cities</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[#8eaaa4]">
                Min rating
                <select
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  className="mt-1 w-full rounded-2xl border border-white/10 bg-[#0b1f27] px-3 py-2.5 text-sm"
                >
                  <option value={0}>Any</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}+
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-3 block text-xs text-[#8eaaa4]">
              Search
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Name, city, @handle, phone, Messenger, WeChat…"
                className="mt-1 w-full rounded-2xl border border-white/10 bg-[#0b1f27] px-4 py-2.5 text-sm outline-none ring-[#5ec8c0] placeholder:text-[#6f8b85] focus:ring-1"
              />
            </label>
            <label className="mt-3 flex items-center gap-2 text-sm text-[#b7d0ca]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  if (!e.target.checked) setSelectedArchiveIds(new Set());
                }}
                className="rounded border-white/20 bg-[#0b1f27]"
              />
              Include archived in list & search
            </label>
          </div>

          <div className="rounded-[28px] border border-white/10 bg-[#07151c]/70 p-5 backdrop-blur-sm">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg text-[#f2f8f6]">People</h2>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={openCreate}
                  className="rounded-full bg-[#f2c14e] px-3 py-1.5 text-xs font-semibold text-[#1a1404] transition hover:bg-[#ffd76a]"
                >
                  Add person
                </button>
                <label className="flex items-center gap-2 text-xs text-[#8eaaa4]">
                  Sort
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="rounded-full border border-white/10 bg-[#0b1f27] px-3 py-1.5 text-sm text-[#e8f2ef]"
                  >
                    <option value="rating">Rating high → low</option>
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="recent">Recently contacted</option>
                    <option value="name">Name A–Z</option>
                    <option value="nearest" disabled={origin == null}>
                      Nearest
                    </option>
                  </select>
                </label>
                {hasSamples ? (
                  <button
                    type="button"
                    onClick={() => void clearSamples()}
                    className="text-xs text-[#8eaaa4] underline-offset-2 hover:text-[#d5e8e3] hover:underline"
                  >
                    Clear sample people
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void loadSamples()}
                    className="text-xs text-[#8eaaa4] underline-offset-2 hover:text-[#d5e8e3] hover:underline"
                  >
                    Load sample people
                  </button>
                )}
              </div>
            </div>

            {loading && (
              <p className="text-sm text-[#8eaaa4]">Loading your network…</p>
            )}
            {error && (
              <p className="mb-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
                {error}
              </p>
            )}

            {includeArchived && archivedInView.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedArchiveIds(
                      new Set(archivedInView.map((c) => c.id)),
                    )
                  }
                  className="text-xs text-[#8eaaa4] underline-offset-2 hover:underline"
                >
                  Select all archived
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedArchiveIds(new Set())}
                  className="text-xs text-[#8eaaa4] underline-offset-2 hover:underline"
                >
                  Clear selection
                </button>
                <button
                  type="button"
                  disabled={selectedArchiveIds.size === 0}
                  onClick={() =>
                    void onDeleteForever([...selectedArchiveIds])
                  }
                  className="rounded-full border border-rose-400/40 px-3 py-1 text-xs text-rose-100 hover:bg-rose-500/10 disabled:opacity-40"
                >
                  Delete selected forever
                  {selectedArchiveIds.size
                    ? ` (${selectedArchiveIds.size})`
                    : ""}
                </button>
              </div>
            )}

            <ul className="max-h-[42vh] space-y-2 overflow-auto pr-1">
              {filtered.map((c) => {
                const archived = isArchived(c);
                return (
                  <li key={c.id} className="flex items-stretch gap-2">
                    {includeArchived && archived && (
                      <label className="flex items-center px-1">
                        <input
                          type="checkbox"
                          checked={selectedArchiveIds.has(c.id)}
                          onChange={() => toggleArchiveSelect(c.id)}
                          className="rounded border-white/20 bg-[#0b1f27]"
                          aria-label={`Select ${c.name} for permanent delete`}
                        />
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedId((prev) => (prev === c.id ? null : c.id))
                      }
                      className={`min-w-0 flex-1 rounded-2xl border px-4 py-3 text-left transition ${
                        selectedId === c.id
                          ? "border-[#f2c14e]/50 bg-[#f2c14e]/10"
                          : archived
                            ? "border-white/5 bg-white/[0.015] opacity-80 hover:border-white/15"
                            : "border-white/8 bg-white/[0.02] hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <div className="font-medium text-[#f2f8f6]">
                              {c.name}
                              {archived && (
                                <span className="ml-2 text-[10px] uppercase tracking-wide text-[#c4a574]">
                                  archived
                                </span>
                              )}
                              {c.isSample && (
                                <span className="ml-2 text-[10px] uppercase tracking-wide text-[#8eaaa4]">
                                  sample
                                </span>
                              )}
                            </div>
                            {c.createdAt && (
                              <time
                                dateTime={c.createdAt}
                                className="shrink-0 text-[10px] tabular-nums text-[#5f7872]"
                              >
                                {formatMonthYear(c.createdAt)}
                              </time>
                            )}
                          </div>
                          <div className="mt-0.5 text-sm text-[#8eaaa4]">
                            {getCountryFlag(c.countryCode)} {c.city},{" "}
                            {c.countryName}
                            {c.distanceKm != null
                              ? ` · ${c.distanceKm} km`
                              : ""}
                          </div>
                          {c.note && (
                            <p className="mt-1 line-clamp-2 text-sm leading-snug text-[#c5dbd5]">
                              {c.note}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-sm text-[#f2c14e]">
                          {c.rating ? `${"★".repeat(c.rating)}` : ""}
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
              {!loading && filtered.length === 0 && (
                <li className="text-sm text-[#8eaaa4]">
                  No people match these filters.
                </li>
              )}
            </ul>

            {selected && (
              <div className="mt-4 rounded-2xl border border-white/10 bg-[#0b1f27] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl text-[#f4f7f5]">
                      {selected.name}
                    </h3>
                    <p className="text-sm text-[#8eaaa4]">
                      {getCountryFlag(selected.countryCode)} {selected.city},{" "}
                      {selected.countryName}
                    </p>
                    {(selected.metAt ||
                      selected.createdAt ||
                      selected.lastContactedAt) && (
                      <p className="mt-1 text-xs text-[#6f8b85]">
                        {selected.metAt ? `Met: ${selected.metAt}` : ""}
                        {selected.metAt && selected.createdAt ? " · " : ""}
                        {selected.createdAt
                          ? `Added ${formatAddedOn(selected.createdAt)}`
                          : ""}
                        {selected.lastContactedAt
                          ? ` · Contacted ${formatAddedOn(selected.lastContactedAt)}`
                          : ""}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(selected)}
                      className="rounded-full border border-white/15 px-3 py-1 text-xs text-[#d5e8e3] hover:border-white/30"
                    >
                      Edit
                    </button>
                    {isArchived(selected) ? (
                      <>
                        <button
                          type="button"
                          onClick={() => void onRestore(selected.id)}
                          className="rounded-full border border-[#5ec8c0]/40 px-3 py-1 text-xs text-[#d8fffa] hover:bg-[#5ec8c0]/10"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteForever([selected.id])}
                          className="rounded-full border border-rose-400/30 px-3 py-1 text-xs text-rose-100 hover:bg-rose-500/10"
                        >
                          Delete forever
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onArchive(selected.id)}
                        className="rounded-full border border-white/15 px-3 py-1 text-xs text-[#d5e8e3] hover:border-white/30"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
                {selected.note && (
                  <p className="mt-3 text-sm text-[#c5dbd5]">{selected.note}</p>
                )}
                {selected.links.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {selected.links.map((link) => {
                      const def = getPlatform(link.platform);
                      const href = linkHref(link.platform, link.value);
                      const className =
                        "rounded-full border border-[#5ec8c0]/30 bg-[#5ec8c0]/10 px-3 py-1 text-xs text-[#d8fffa] hover:bg-[#5ec8c0]/20";
                      if (def.action === "copy-and-open" && href) {
                        return (
                          <button
                            key={`${link.platform}-${link.value}`}
                            type="button"
                            className={className}
                            title={`Find ${link.value} in WeChat`}
                            onClick={() =>
                              onWeChatOpen(link.value, selected.id)
                            }
                          >
                            {def.label}: {link.value}
                          </button>
                        );
                      }
                      if (!href) {
                        return (
                          <button
                            key={`${link.platform}-${link.value}`}
                            type="button"
                            className={className}
                            title={`Copy ${def.label} ID`}
                            onClick={() => {
                              const copied = copyTextSync(link.value);
                              showToast(
                                copied
                                  ? `Copied ${link.value}`
                                  : `${def.label}: ${link.value}`,
                              );
                              void onSocialAction(selected.id);
                            }}
                          >
                            {def.label}: {link.value}
                          </button>
                        );
                      }
                      return (
                        <a
                          key={`${link.platform}-${link.value}`}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className={className}
                          onClick={() => void onSocialAction(selected.id)}
                        >
                          {def.label}
                        </a>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </main>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center">
          <form
            onSubmit={(e) => void onSave(e)}
            className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-[28px] border border-white/10 bg-[#0b1a20] p-5 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#f4f7f5]">
                {editing ? "Edit person" : "Add person"}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="text-sm text-[#8eaaa4] hover:text-white"
              >
                Close
              </button>
            </div>

            <label className="block text-xs text-[#8eaaa4]">
              Name
              <input
                required
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                className="mt-1 w-full rounded-2xl border border-white/10 bg-[#07151c] px-4 py-3 text-base outline-none focus:ring-1 focus:ring-[#5ec8c0]"
              />
            </label>

            <div ref={cityFieldRef} className="relative mt-3">
              <label className="block text-xs text-[#8eaaa4]">
                City / country
                <input
                  value={cityQuery}
                  onChange={(e) => {
                    const next = e.target.value;
                    lockedCityQuery.current = null;
                    setCityQuery(next);
                    const committed = form.city
                      ? `${form.city}, ${form.countryName}`
                      : "";
                    if (next.trim() !== committed.trim()) {
                      setForm((prev) => ({
                        ...prev,
                        city: "",
                        countryCode: "",
                        countryName: "",
                        lat: 0,
                        lon: 0,
                      }));
                    }
                  }}
                  onFocus={() => {
                    // Editing existing city: don't open suggestions until they type
                    if (
                      lockedCityQuery.current !== null &&
                      cityQuery === lockedCityQuery.current
                    ) {
                      setCityResults([]);
                    }
                  }}
                  placeholder="Start typing a city…"
                  className="mt-1 w-full rounded-2xl border border-white/10 bg-[#07151c] px-4 py-3 text-base outline-none focus:ring-1 focus:ring-[#5ec8c0]"
                />
              </label>
              {cityResults.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-2xl border border-white/10 bg-[#0b1f27] py-1">
                  {cityResults.map((r) => (
                    <li key={`${r.label}-${r.lat}`}>
                      <button
                        type="button"
                        className="block w-full px-4 py-2 text-left text-sm hover:bg-white/5"
                        onClick={() => pickCity(r)}
                      >
                        {r.label}
                      </button>
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      className="block w-full px-4 py-2 text-left text-xs text-[#8eaaa4] hover:bg-white/5"
                      onClick={() => setCityResults([])}
                    >
                      Dismiss suggestions
                    </button>
                  </li>
                </ul>
              )}
              {form.city && (
                <p className="mt-1 text-[11px] text-[#5ec8c0]">
                  Selected: {form.city}, {form.countryName}
                </p>
              )}
              {cityLookupNote && (
                <p className="mt-1 text-[11px] text-[#f2c14e]">{cityLookupNote}</p>
              )}
            </div>

            <label className="mt-3 block text-xs text-[#8eaaa4]">
              Rating
              <select
                required
                value={form.rating ?? ""}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    rating: e.target.value
                      ? (Number(e.target.value) as ContactRating)
                      : null,
                  }))
                }
                className="mt-1 w-full rounded-2xl border border-white/10 bg-[#07151c] px-4 py-3 text-base"
              >
                <option value="" disabled>
                  Select rating
                </option>
                {CONTACT_RATINGS.map((n) => (
                  <option key={n} value={n}>
                    {n} / 5
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs text-[#8eaaa4]">
                  Contact links (at least one) — order = preference (↑↓).
                  WhatsApp and Telegram: @handle and/or phone as separate rows.
                  WeChat: ID
                  only — WeChat cannot open a profile from a website, so the ID
                  is copied for search.
                </p>
                <button
                  type="button"
                  onClick={addLinkRow}
                  className="text-xs text-[#5ec8c0] hover:underline"
                >
                  Add link
                </button>
              </div>
              <div className="space-y-2">
                {form.links.map((link, index) => {
                  const def = getPlatform(link.platform);
                  const linksLen = form.links.length;
                  return (
                    <div key={index} className="flex gap-2">
                      <div className="flex flex-col">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => moveLinkRow(index, -1)}
                          className="px-1 text-[10px] text-[#8eaaa4] hover:text-white disabled:opacity-30"
                          aria-label="Move link up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={index >= linksLen - 1}
                          onClick={() => moveLinkRow(index, 1)}
                          className="px-1 text-[10px] text-[#8eaaa4] hover:text-white disabled:opacity-30"
                          aria-label="Move link down"
                        >
                          ↓
                        </button>
                      </div>
                      <select
                        value={link.platform}
                        onChange={(e) =>
                          updateLink(index, {
                            platform: e.target.value as KnownLinkPlatform,
                          })
                        }
                        className="w-36 rounded-2xl border border-white/10 bg-[#07151c] px-3 py-2 text-base"
                      >
                        {LINK_PLATFORMS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                      <input
                        value={link.value}
                        onChange={(e) =>
                          updateLink(index, { value: e.target.value })
                        }
                        placeholder={def.placeholder}
                        inputMode={def.inputMode}
                        className="flex-1 rounded-2xl border border-white/10 bg-[#07151c] px-3 py-2 text-base"
                      />
                      <button
                        type="button"
                        onClick={() => removeLinkRow(index)}
                        disabled={form.links.length <= 1}
                        className="px-2 text-[#8eaaa4] hover:text-white disabled:opacity-30"
                        aria-label="Remove link"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <label className="mt-4 block text-xs text-[#8eaaa4]">
              Met at (optional)
              <input
                value={form.metAt}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, metAt: e.target.value }))
                }
                placeholder="Lisbon hostel, Mar 2024"
                className="mt-1 w-full rounded-2xl border border-white/10 bg-[#07151c] px-4 py-3 text-base outline-none focus:ring-1 focus:ring-[#5ec8c0]"
              />
            </label>

            <label className="mt-3 block text-xs text-[#8eaaa4]">
              Note (optional)
              <textarea
                value={form.note}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, note: e.target.value }))
                }
                rows={3}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-[#07151c] px-4 py-3 text-base outline-none focus:ring-1 focus:ring-[#5ec8c0]"
              />
            </label>

            {error && formOpen && (
              <p className="mt-3 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving || !formReady}
              className="mt-5 w-full rounded-full bg-[#f2c14e] px-4 py-3 text-sm font-semibold text-[#1a1404] transition hover:bg-[#ffd76a] disabled:opacity-50"
            >
              {saving ? "Saving…" : editing ? "Save changes" : "Save person"}
            </button>
          </form>
        </div>
      )}

      {wechatHelp && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-4 sm:items-center">
          <div className="w-full max-w-md rounded-[28px] border border-white/10 bg-[#0b1a20] p-5 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-3">
              <h2 className="font-display text-2xl text-[#f4f7f5]">
                Find in WeChat
              </h2>
              <button
                type="button"
                onClick={() => setWechatHelp(null)}
                className="text-sm text-[#8eaaa4] hover:text-white"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-[#b7d0ca]">
              WeChat does not let a website open someone’s profile on iPhone.
              The ID is copied — search it in WeChat.
            </p>
            <p className="mt-4 break-all rounded-2xl border border-white/10 bg-[#07151c] px-4 py-3 text-center font-display text-xl text-[#f4f7f5]">
              {wechatHelp.id}
            </p>
            <p className="mt-2 text-center text-xs text-[#5ec8c0]">
              {wechatHelp.copied ? "Copied" : "Copy failed — select the ID above"}
            </p>
            <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-[#c5dbd5]">
              <li>Open WeChat</li>
              <li>Tap the search icon</li>
              <li>Paste the ID and open the person</li>
            </ol>
            <div className="mt-5 flex flex-col gap-2">
              <a
                href="weixin://"
                className="rounded-full bg-[#f2c14e] px-4 py-3 text-center text-sm font-semibold text-[#1a1404]"
                onClick={() => {
                  copyTextSync(wechatHelp.id);
                }}
              >
                Open WeChat
              </a>
              <button
                type="button"
                className="rounded-full border border-white/15 px-4 py-2.5 text-sm text-[#d5e8e3]"
                onClick={() => {
                  const copied = copyTextSync(wechatHelp.id);
                  setWechatHelp((prev) =>
                    prev ? { ...prev, copied } : prev,
                  );
                  showToast(copied ? `Copied ${wechatHelp.id}` : wechatHelp.id);
                }}
              >
                Copy ID again
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex justify-center px-4">
          <p className="max-w-sm rounded-full border border-white/15 bg-[#0b1a20]/95 px-4 py-2 text-center text-sm text-[#e8f2ef] shadow-lg">
            {toast}
          </p>
        </div>
      )}
    </div>
  );
}
