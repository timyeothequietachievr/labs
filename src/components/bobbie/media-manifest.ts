/**
 * Bobbie tribute media manifest.
 *
 * Real samples only:
 * 1. Drop web-ready files under `public/bobbie/samples/`
 * 2. Publish `public/bobbie/samples/manifest.json` (see manifest.example.json)
 * 3. On load, the collage uses that pack — never Unsplash/Picsum/stock fallbacks.
 *
 * Accepted ingest (later / local pack): stills `.heic` `.jpeg` `.jpg` `.png`,
 * plus movie/video clips. HEIC must be converted to JPEG/WebP before serving —
 * browsers poorly support HEIC.
 */

export type TributeMediaKind = "image" | "video";

export type TributeMedia = {
  id: string;
  kind: TributeMediaKind;
  /** Absolute URL or site path (e.g. /bobbie/samples/foo.jpg). */
  src: string;
  alt: string;
  orientation: "portrait" | "landscape";
  /** Optional poster for video tiles. */
  poster?: string;
  /** Focal point 0–1 for object-position (subject-centered crop). */
  focusX?: number;
  focusY?: number;
};

/** Entries as written in public/bobbie/samples/manifest.json */
export type SampleManifestFile = {
  version?: number;
  /** Optional ambient track under /bobbie/samples/ (e.g. audio/ambient.mp3) */
  ambientAudio?: string;
  items: Array<{
    id: string;
    kind: TributeMediaKind;
    /** Filename or path relative to /bobbie/samples/ */
    file: string;
    alt?: string;
    orientation?: "portrait" | "landscape";
    /** Relative poster path for videos */
    poster?: string;
    /** 0–1 focal point for cover crop */
    focusX?: number;
    focusY?: number;
  }>;
};

/** Public folder base for the local / Tim sample pack. */
export const BOBBIE_SAMPLES_BASE = "/bobbie/samples";

export const SAMPLES_MANIFEST_URL = `${BOBBIE_SAMPLES_BASE}/manifest.json`;

/** Default ambient path Tim can drop a local file into. */
export const AMBIENT_AUDIO_RELATIVE = "audio/ambient.mp3";

export function sampleSrc(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  return `${BOBBIE_SAMPLES_BASE}/${clean}`;
}

function clamp01(n: number | undefined, fallback: number): number {
  if (typeof n !== "number" || Number.isNaN(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

export function resolveSampleManifest(
  raw: SampleManifestFile,
): { items: TributeMedia[]; ambientAudio?: string } {
  const items = (raw.items ?? [])
    .filter((item) => item?.file && item?.id && item?.kind)
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      src: sampleSrc(item.file),
      alt: item.alt ?? item.id,
      orientation: item.orientation ?? "landscape",
      poster: item.poster ? sampleSrc(item.poster) : undefined,
      focusX: clamp01(item.focusX, 0.5),
      focusY: clamp01(item.focusY, 0.42),
    }));

  const ambientRelative = raw.ambientAudio?.trim() || AMBIENT_AUDIO_RELATIVE;

  return {
    items,
    ambientAudio: sampleSrc(ambientRelative),
  };
}

/**
 * Empty until `public/bobbie/samples/manifest.json` loads.
 * Intentionally no CDN / Unsplash / Picsum placeholders.
 */
export const MEDIA_POOL: TributeMedia[] = [];

export async function loadSampleManifest(): Promise<{
  items: TributeMedia[];
  ambientAudio?: string;
} | null> {
  try {
    const res = await fetch(SAMPLES_MANIFEST_URL, { cache: "no-store" });
    if (!res.ok) return null;
    const raw = (await res.json()) as SampleManifestFile;
    const resolved = resolveSampleManifest(raw);
    if (!resolved.items.length) return null;

    // Only wire ambient if the local file actually exists (placeholder until Tim drops it).
    let ambientAudio = resolved.ambientAudio;
    if (ambientAudio) {
      try {
        const probe = await fetch(ambientAudio, { method: "HEAD", cache: "no-store" });
        if (!probe.ok) ambientAudio = undefined;
      } catch {
        ambientAudio = undefined;
      }
    }

    return { ...resolved, ambientAudio };
  } catch {
    return null;
  }
}
