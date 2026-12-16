import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import type { Contact } from "@/lib/types";

const Globe = lazy(() => import("react-globe.gl"));

/** three-globe radius is 100; camera distance ≈ 100 * (1 + altitude). */
const GLOBE_RADIUS = 100;
const MIN_ALTITUDE = 0.12; // close city-level zoom
const MAX_ALTITUDE = 6; // wide overview
const MIN_DISTANCE = GLOBE_RADIUS * (1 + MIN_ALTITUDE);
const MAX_DISTANCE = GLOBE_RADIUS * (1 + MAX_ALTITUDE);

interface GlobeViewProps {
  contacts: Contact[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  origin?: { lat: number; lon: number } | null;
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
    return () => ro.disconnect();
  }, []);

  const points = useMemo(
    () =>
      contacts.map((c) => ({
        ...c,
        size: c.id === selectedId ? 1.05 : 0.72,
        color: c.id === selectedId ? "#f2c14e" : "#5ec8c0",
      })),
    [contacts, selectedId],
  );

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

  useEffect(() => {
    const g = globeRef.current;
    if (!g) return;
    const target = selectedId
      ? contacts.find((c) => c.id === selectedId)
      : null;
    if (target) {
      g.pointOfView({ lat: target.lat, lng: target.lon, altitude: 0.85 }, 900);
    }
  }, [selectedId, contacts]);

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
            pointLat="lat"
            pointLng="lon"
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
              // Library slows zoom as you get closer — keep pinch/wheel usable.
              const alt = g.pointOfView()?.altitude ?? 2;
              controls.minDistance = MIN_DISTANCE;
              controls.maxDistance = MAX_DISTANCE;
              controls.zoomSpeed = Math.max(
                0.75,
                Math.min(2.8, (alt + 0.35) * 1.1),
              );
            }}
            onPointClick={(p) => {
              const hit = p as Contact;
              if (hit?.id) onSelect(hit.id);
            }}
            pointLabel={(d) => {
              const c = d as Contact;
              return `<div style="font-family:Manrope,sans-serif;padding:6px 8px"><strong>${c.name}</strong><br/>${c.city}, ${c.countryName}</div>`;
            }}
            ringsData={rings}
            ringColor={() => "rgba(242,193,78,0.45)"}
            ringMaxRadius="maxR"
            ringPropagationSpeed="propagationSpeed"
            ringRepeatPeriod="repeatPeriod"
          />
        </Suspense>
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
