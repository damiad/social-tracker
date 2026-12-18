import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import type { Contact } from "@/lib/types";
import { getCountryFlag } from "@/lib/geo";

const Globe = lazy(() => import("react-globe.gl"));

/** three-globe radius is 100; camera distance ≈ 100 * (1 + altitude). */
const GLOBE_RADIUS = 100;
const MIN_ALTITUDE = 0.12;
const MAX_ALTITUDE = 6;
const MIN_DISTANCE = GLOBE_RADIUS * (1 + MIN_ALTITUDE);
const MAX_DISTANCE = GLOBE_RADIUS * (1 + MAX_ALTITUDE);
/** Above this altitude, same-city people collapse into one cluster marker. */
const CLUSTER_ALTITUDE = 1.35;
const DEG_TO_RAD = Math.PI / 180;

interface GlobeViewProps {
  contacts: Contact[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  origin?: { lat: number; lon: number } | null;
}

type PersonPoint = Contact & {
  kind: "person";
  displayLat: number;
  displayLng: number;
  size: number;
  color: string;
  cityKey: string;
  cityCount: number;
};

type ClusterPoint = {
  kind: "cluster";
  id: string;
  cityKey: string;
  lat: number;
  lon: number;
  displayLat: number;
  displayLng: number;
  city: string;
  countryCode: string;
  countryName: string;
  count: number;
  members: Contact[];
  size: number;
  color: string;
};

type GlobePoint = PersonPoint | ClusterPoint;

function cityKeyOf(c: Pick<Contact, "city" | "countryCode">): string {
  return `${c.countryCode}|${c.city}`.toLowerCase();
}

function spiralOffset(
  index: number,
  total: number,
  lat: number,
): { dLat: number; dLng: number } {
  if (total <= 1) return { dLat: 0, dLng: 0 };
  const angle = (index / total) * Math.PI * 2 + index * 0.35;
  const ring = Math.floor(index / 7);
  const radiusDeg = 0.06 + ring * 0.045;
  const cosLat = Math.max(0.2, Math.cos(lat * DEG_TO_RAD));
  return {
    dLat: Math.cos(angle) * radiusDeg,
    dLng: (Math.sin(angle) * radiusDeg) / cosLat,
  };
}

function groupByCity(contacts: Contact[]): Map<string, Contact[]> {
  const map = new Map<string, Contact[]>();
  for (const c of contacts) {
    const key = cityKeyOf(c);
    const list = map.get(key);
    if (list) list.push(c);
    else map.set(key, [c]);
  }
  return map;
}

function configureControls(globe: {
  controls: () => {
    minDistance: number;
    maxDistance: number;
    enableDamping: boolean;
    dampingFactor: number;
    zoomSpeed: number;
    enableZoom: boolean;
  };
} | null) {
  const controls = globe?.controls?.();
  if (!controls) return;
  controls.enableZoom = true;
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = MIN_DISTANCE;
  controls.maxDistance = MAX_DISTANCE;
  controls.zoomSpeed = 1.4;
}

export function GlobeView({
  contacts,
  selectedId,
  onSelect,
  origin,
}: GlobeViewProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const globeRef = useRef<any>(null);
  const [size, setSize] = useState({ w: 640, h: 480 });
  const [mounted, setMounted] = useState(false);
  const [altitude, setAltitude] = useState(2.5);
  const [cityPick, setCityPick] = useState<{
    city: string;
    countryCode: string;
    countryName: string;
    members: Contact[];
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setSize({
        w: Math.max(320, Math.floor(rect.width)),
        h: Math.max(360, Math.floor(rect.height)),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // iOS keyboard / viewport-scale changes don't always fire ResizeObserver.
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
    };
  }, []);

  useEffect(() => {
    // Clear picker if selection left that city or contacts changed.
    if (!cityPick) return;
    if (
      selectedId &&
      !cityPick.members.some((m) => m.id === selectedId)
    ) {
      setCityPick(null);
    }
  }, [selectedId, cityPick]);

  const cityGroups = useMemo(() => groupByCity(contacts), [contacts]);

  const points = useMemo((): GlobePoint[] => {
    const clustered = altitude > CLUSTER_ALTITUDE;
    const out: GlobePoint[] = [];

    for (const [cityKey, members] of cityGroups) {
      const anchor = members[0]!;
      if (clustered && members.length > 1) {
        const hasSelected = members.some((m) => m.id === selectedId);
        out.push({
          kind: "cluster",
          id: `cluster:${cityKey}`,
          cityKey,
          lat: anchor.lat,
          lon: anchor.lon,
          displayLat: anchor.lat,
          displayLng: anchor.lon,
          city: anchor.city,
          countryCode: anchor.countryCode,
          countryName: anchor.countryName,
          count: members.length,
          members,
          size: hasSelected ? 1.35 : 1.05 + Math.min(0.55, members.length * 0.08),
          color: hasSelected ? "#f2c14e" : "#5ec8c0",
        });
        continue;
      }

      members.forEach((c, index) => {
        const { dLat, dLng } = spiralOffset(index, members.length, c.lat);
        out.push({
          ...c,
          kind: "person",
          cityKey,
          cityCount: members.length,
          displayLat: c.lat + dLat,
          displayLng: c.lon + dLng,
          size: c.id === selectedId ? 1.05 : members.length > 1 ? 0.62 : 0.72,
          color: c.id === selectedId ? "#f2c14e" : "#5ec8c0",
        });
      });
    }

    return out;
  }, [cityGroups, altitude, selectedId]);

  const rings = useMemo(() => {
    if (!origin) return [];
    return [
      {
        lat: origin.lat,
        lng: origin.lon,
        maxR: 4,
        propagationSpeed: 2,
        repeatPeriod: 1200,
      },
    ];
  }, [origin]);

  const prevSelectedId = useRef<string | null>(null);
  useEffect(() => {
    if (selectedId === prevSelectedId.current) return;
    prevSelectedId.current = selectedId;

    if (!selectedId) {
      setCityPick(null);
      return;
    }

    const g = globeRef.current;
    const target = contacts.find((c) => c.id === selectedId);
    if (!target) return;

    // Keep phone view a bit farther so post-add focus doesn't feel like page zoom.
    const focusAlt = typeof window !== "undefined" && window.innerWidth < 640 ? 1.25 : 0.85;
    g?.pointOfView({ lat: target.lat, lng: target.lon, altitude: focusAlt }, 900);
    setAltitude(focusAlt);
    const peers = cityGroups.get(cityKeyOf(target)) || [target];
    if (peers.length > 1) {
      setCityPick({
        city: target.city,
        countryCode: target.countryCode,
        countryName: target.countryName,
        members: peers,
      });
    } else {
      setCityPick(null);
    }
  }, [selectedId, contacts, cityGroups]);

  function openCityCluster(cluster: ClusterPoint) {
    const g = globeRef.current;
    g?.pointOfView(
      { lat: cluster.lat, lng: cluster.lon, altitude: 0.55 },
      800,
    );
    setAltitude(0.55);
    setCityPick({
      city: cluster.city,
      countryCode: cluster.countryCode,
      countryName: cluster.countryName,
      members: cluster.members,
    });
  }

  return (
    <div
      ref={wrapRef}
      className="globe-stage relative h-full min-h-[420px] w-full overflow-hidden"
    >
      <div className="pointer-events-none absolute inset-0 z-10 bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(6,18,24,0.55)_100%)]" />
      {mounted && (
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center text-sm text-[#8eaaa4]">
              Loading globe…
            </div>
          }
        >
          <Globe
            ref={globeRef}
            width={size.w}
            height={size.h}
            backgroundColor="#06131a"
            globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
            bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
            atmosphereColor="#7fd4cc"
            atmosphereAltitude={0.18}
            pointsData={points}
            pointLat="displayLat"
            pointLng="displayLng"
            pointAltitude={0.02}
            pointRadius="size"
            pointColor="color"
            pointsMerge={false}
            pointsTransitionDuration={0}
            onGlobeReady={() => configureControls(globeRef.current)}
            onZoom={() => {
              const g = globeRef.current;
              if (!g) return;
              const controls = g.controls();
              if (!controls) return;
              const alt = g.pointOfView()?.altitude ?? 2;
              setAltitude(alt);
              controls.minDistance = MIN_DISTANCE;
              controls.maxDistance = MAX_DISTANCE;
              controls.zoomSpeed = Math.max(
                0.75,
                Math.min(2.8, (alt + 0.35) * 1.1),
              );
            }}
            onPointClick={(p) => {
              const hit = p as GlobePoint;
              if (!hit) return;
              if (hit.kind === "cluster") {
                openCityCluster(hit);
                return;
              }
              if (hit.kind === "person" && hit.id) {
                if (hit.cityCount > 1) {
                  const peers = cityGroups.get(hit.cityKey) || [hit];
                  setCityPick({
                    city: hit.city,
                    countryCode: hit.countryCode,
                    countryName: hit.countryName,
                    members: peers,
                  });
                } else {
                  setCityPick(null);
                }
                onSelect(hit.id);
              }
            }}
            pointLabel={(d) => {
              const p = d as GlobePoint;
              if (p.kind === "cluster") {
                return `<div style="font-family:Manrope,sans-serif;padding:6px 8px"><strong>${p.city}</strong><br/>${p.count} people</div>`;
              }
              const extra =
                p.cityCount > 1 ? `<br/><span style="opacity:.75">${p.cityCount} in ${p.city}</span>` : "";
              return `<div style="font-family:Manrope,sans-serif;padding:6px 8px"><strong>${p.name}</strong><br/>${p.city}, ${p.countryName}${extra}</div>`;
            }}
            ringsData={rings}
            ringColor={() => "rgba(242,193,78,0.45)"}
            ringMaxRadius="maxR"
            ringPropagationSpeed="propagationSpeed"
            ringRepeatPeriod="repeatPeriod"
          />
        </Suspense>
      )}

      {cityPick && cityPick.members.length > 1 && (
        <div className="absolute bottom-3 left-3 right-3 z-30 sm:left-auto sm:right-3 sm:w-72">
          <div className="rounded-2xl border border-white/10 bg-[#0b1a20]/95 p-3 shadow-xl backdrop-blur-sm">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-[#f2f8f6]">
                  {getCountryFlag(cityPick.countryCode)} {cityPick.city}
                </p>
                <p className="text-[11px] text-[#7f9c96]">
                  {cityPick.members.length} people here — pick one
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCityPick(null)}
                className="text-xs text-[#8eaaa4] hover:text-white"
              >
                Close
              </button>
            </div>
            <ul className="max-h-40 space-y-1 overflow-auto">
              {cityPick.members.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(m.id)}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition ${
                      selectedId === m.id
                        ? "bg-[#f2c14e]/15 text-[#f2f8f6]"
                        : "text-[#d5e8e3] hover:bg-white/5"
                    }`}
                  >
                    <span className="truncate">{m.name}</span>
                    <span className="ml-2 shrink-0 text-[#f2c14e]">
                      {m.rating ? "★".repeat(m.rating) : ""}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {contacts.length === 0 && (
        <div className="absolute inset-0 z-20 flex items-center justify-center">
          <p className="rounded-xl border border-white/10 bg-[#0b1f2a]/80 px-4 py-3 text-sm text-[#d9ebe8]">
            Add people to light up the globe
          </p>
        </div>
      )}
    </div>
  );
}
