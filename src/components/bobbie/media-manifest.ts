/**
 * Bobbie tribute media manifest.
 *
 * Local: drop web-ready files under `public/bobbie/samples/` + manifest.json.
 * Remote (R2 later): set NEXT_PUBLIC_BOBBIE_MEDIA_BASE (and optional
 * NEXT_PUBLIC_BOBBIE_MANIFEST_URL). Relative `file` paths resolve against that base.
 * Never fall back to Unsplash/Picsum/stock.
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

/** Entries as written in public/bobbie/samples/manifest.json (or remote). */
export type SampleManifestFile = {
  version?: number;
  /**
   * Optional CDN / R2 origin for relative `file` paths.
   * Falls back to NEXT_PUBLIC_BOBBIE_MEDIA_BASE, then `/bobbie/samples`.
   */
  mediaBase?: string;
  /** Optional ambient track (relative to mediaBase, or absolute URL) */
  ambientAudio?: string;
  items: Array<{
    id: string;
    kind: TributeMediaKind;
    /** Filename/path relative to mediaBase, or absolute https URL */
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

/** Default local public folder when no env / manifest mediaBase is set. */
export const LOCAL_SAMPLES_BASE = "/bobbie/samples";

/** Default ambient relative path (prefer .m4a when present). */
export const AMBIENT_AUDIO_RELATIVE = "audio/ambient.m4a";

function trimSlash(s: string) {
  return s.replace(/\/+$/, "");
}

/** Resolved media origin for relative paths (env wins over default local). */
export function getMediaBase(manifestBase?: string): string {
  const fromManifest = manifestBase?.trim();
  if (fromManifest) return trimSlash(fromManifest);
  const fromEnv = process.env.NEXT_PUBLIC_BOBBIE_MEDIA_BASE?.trim();
  if (fromEnv) return trimSlash(fromEnv);
  return LOCAL_SAMPLES_BASE;
}

export function getManifestUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_BOBBIE_MANIFEST_URL?.trim();
  if (fromEnv) return fromEnv;
  return `${getMediaBase()}/manifest.json`;
}

/** @deprecated Use getMediaBase() / LOCAL_SAMPLES_BASE */
export const BOBBIE_SAMPLES_BASE = LOCAL_SAMPLES_BASE;

/** @deprecated Use getManifestUrl() */
export const SAMPLES_MANIFEST_URL = `${LOCAL_SAMPLES_BASE}/manifest.json`;

export function sampleSrc(relativePath: string, mediaBase?: string): string {
  const clean = relativePath.trim();
  if (/^https?:\/\//i.test(clean)) return clean;
  const base = getMediaBase(mediaBase);
  return `${base}/${clean.replace(/^\/+/, "")}`;
}

function clamp01(n: number | undefined, fallback: number): number {
  if (typeof n !== "number" || Number.isNaN(n)) return fallback;
  return Math.min(1, Math.max(0, n));
}

export function resolveSampleManifest(
  raw: SampleManifestFile,
): { items: TributeMedia[]; ambientAudio?: string; mediaBase: string } {
  const mediaBase = getMediaBase(raw.mediaBase);
  const items = (raw.items ?? [])
    .filter((item) => item?.file && item?.id && item?.kind)
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      src: sampleSrc(item.file, mediaBase),
      alt: item.alt ?? item.id,
      orientation: item.orientation ?? "landscape",
      poster: item.poster ? sampleSrc(item.poster, mediaBase) : undefined,
      focusX: clamp01(item.focusX, 0.5),
      focusY: clamp01(item.focusY, 0.38),
    }));

  const ambientRelative = raw.ambientAudio?.trim() || AMBIENT_AUDIO_RELATIVE;

  return {
    items,
    ambientAudio: sampleSrc(ambientRelative, mediaBase),
    mediaBase,
  };
}

/**
 * Empty until a samples manifest loads.
 * Intentionally no CDN / Unsplash / Picsum placeholders.
 */
export const MEDIA_POOL: TributeMedia[] = [];

export async function loadSampleManifest(): Promise<{
  items: TributeMedia[];
  ambientAudio?: string;
  mediaBase: string;
} | null> {
  try {
    const res = await fetch(getManifestUrl(), { cache: "no-store" });
    if (!res.ok) return null;
    const raw = (await res.json()) as SampleManifestFile;
    const resolved = resolveSampleManifest(raw);
    if (!resolved.items.length) return null;

    // Only wire ambient if the file actually exists (local or remote).
    let ambientAudio = resolved.ambientAudio;
    if (ambientAudio) {
      try {
        const probe = await fetch(ambientAudio, {
          method: "HEAD",
          cache: "no-store",
        });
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
