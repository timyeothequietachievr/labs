/**
 * Bobbie tribute media manifest.
 *
 * Swap path for real samples:
 * 1. Drop web-ready files under `public/bobbie/samples/`
 * 2. Publish `public/bobbie/samples/manifest.json` (see manifest.example.json)
 * 3. On load, the collage prefers that manifest over PLACEHOLDER_MANIFEST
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
};

/** Entries as written in public/bobbie/samples/manifest.json */
export type SampleManifestFile = {
  version?: number;
  /** Optional ambient track under /bobbie/samples/ */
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
  }>;
};

/** Public folder base for the local / Tim sample pack. */
export const BOBBIE_SAMPLES_BASE = "/bobbie/samples";

export const SAMPLES_MANIFEST_URL = `${BOBBIE_SAMPLES_BASE}/manifest.json`;

export function sampleSrc(relativePath: string): string {
  const clean = relativePath.replace(/^\/+/, "");
  return `${BOBBIE_SAMPLES_BASE}/${clean}`;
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
    }));

  return {
    items,
    ambientAudio: raw.ambientAudio
      ? sampleSrc(raw.ambientAudio)
      : undefined,
  };
}

/**
 * CDN placeholders used until `public/bobbie/samples/manifest.json` exists.
 * Keep ids stable so a future local pack can mirror them if useful.
 */
export const PLACEHOLDER_MANIFEST: TributeMedia[] = [
  {
    id: "u-mountain",
    kind: "image",
    src: "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1400&q=80",
    alt: "Sunlit mountain valley",
    orientation: "landscape",
  },
  {
    id: "u-dog-field",
    kind: "image",
    src: "https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=900&q=80",
    alt: "Two dogs running through a field",
    orientation: "portrait",
  },
  {
    id: "u-forest-path",
    kind: "image",
    src: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?auto=format&fit=crop&w=1400&q=80",
    alt: "Sunlight through forest trees",
    orientation: "landscape",
  },
  {
    id: "u-coast",
    kind: "image",
    src: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1400&q=80",
    alt: "Tropical shoreline",
    orientation: "landscape",
  },
  {
    id: "u-golden-hour",
    kind: "image",
    src: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1400&q=80",
    alt: "Hills at golden hour",
    orientation: "landscape",
  },
  /**
   * Kept early in the pool so SSR / first paint can include a muted video tile.
   * Real tribute clips replace this via /bobbie/samples/manifest.json.
   */
  {
    id: "sample-clip",
    kind: "video",
    src: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    poster:
      "https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=900&q=80",
    alt: "Soft flower clip placeholder",
    orientation: "portrait",
  },
  {
    id: "u-portrait-soft",
    kind: "image",
    src: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=900&q=80",
    alt: "Soft portrait in warm light",
    orientation: "portrait",
  },
  {
    id: "u-lake",
    kind: "image",
    src: "https://images.unsplash.com/photo-1439066615861-d1af74d74000?auto=format&fit=crop&w=1400&q=80",
    alt: "Quiet lake reflection",
    orientation: "landscape",
  },
  {
    id: "u-hands",
    kind: "image",
    src: "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=900&q=80",
    alt: "Hands held together",
    orientation: "portrait",
  },
  {
    id: "u-meadow",
    kind: "image",
    src: "https://images.unsplash.com/photo-1469474968028-56623f02e42e?auto=format&fit=crop&w=1400&q=80",
    alt: "Person walking a meadow ridge",
    orientation: "landscape",
  },
  {
    id: "u-cat",
    kind: "image",
    src: "https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&w=900&q=80",
    alt: "Cat looking toward the camera",
    orientation: "portrait",
  },
  {
    id: "u-kitchen",
    kind: "image",
    src: "https://images.unsplash.com/photo-1556910103-1c02745aae4d?auto=format&fit=crop&w=1400&q=80",
    alt: "Warm kitchen table scene",
    orientation: "landscape",
  },
  {
    id: "u-child-laugh",
    kind: "image",
    src: "https://images.unsplash.com/photo-1503454537195-1dcabb73ffb9?auto=format&fit=crop&w=900&q=80",
    alt: "Child laughing outdoors",
    orientation: "portrait",
  },
  {
    id: "u-garden",
    kind: "image",
    src: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=1400&q=80",
    alt: "Garden path with flowers",
    orientation: "landscape",
  },
  {
    id: "u-books",
    kind: "image",
    src: "https://images.unsplash.com/photo-1512820790803-83ca734da794?auto=format&fit=crop&w=900&q=80",
    alt: "Stack of well-loved books",
    orientation: "portrait",
  },
  {
    id: "p-porch",
    kind: "image",
    src: "https://picsum.photos/id/29/900/1200",
    alt: "Mountain overlook placeholder",
    orientation: "portrait",
  },
  {
    id: "p-bridge",
    kind: "image",
    src: "https://picsum.photos/id/1015/1400/900",
    alt: "Valley bridge placeholder",
    orientation: "landscape",
  },
];

/** Active default until a local samples manifest loads. */
export const MEDIA_POOL = PLACEHOLDER_MANIFEST;

export const PLACEHOLDER_AMBIENT_AUDIO_SRC =
  "https://assets.mixkit.co/music/preview/mixkit-serene-view-443.mp3";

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
    return resolved;
  } catch {
    return null;
  }
}
