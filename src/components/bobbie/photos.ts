/**
 * Tribute media model (v1 placeholders + future real assets).
 *
 * Accepted ingest formats (later):
 * - Stills: .heic, .jpeg/.jpg, .png
 * - Clips: movie/video files (muted loop in collage; site ambient audio is separate)
 *
 * HEIC: browsers poorly support HEIC — convert HEIC → JPEG/WebP on upload to R2
 * during ingest. Do not rely on client-side HEIC decoding in the collage.
 */

export type TributeMediaKind = "image" | "video";

export type TributeMedia = {
  id: string;
  kind: TributeMediaKind;
  src: string;
  alt: string;
  orientation: "portrait" | "landscape";
  /** Optional poster for video tiles (image URL). */
  poster?: string;
};

/** Placeholder pool — public CDN stills for now. Videos wire in when Tim supplies clips. */
export const MEDIA_POOL: TributeMedia[] = [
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
  /**
   * Sample muted looping clip so the collage path is exercised in v1.
   * Real tribute clips replace this during media-pack ingest.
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
];

/** @deprecated Use MEDIA_POOL — kept as alias during prototype. */
export const PHOTO_POOL = MEDIA_POOL;

export type TileLayout = {
  id: string;
  top: string;
  left: string;
  width: string;
  height: string;
  z: number;
  kenBurns: "ne" | "nw" | "se" | "sw" | "in" | "out";
};

/** Irregular collage slots — denser center, breathing room at edges. */
export const TILE_LAYOUTS: TileLayout[] = [
  { id: "t1", top: "3%", left: "2%", width: "26%", height: "38%", z: 2, kenBurns: "se" },
  { id: "t2", top: "5%", left: "30%", width: "34%", height: "28%", z: 3, kenBurns: "nw" },
  { id: "t3", top: "4%", left: "66%", width: "30%", height: "42%", z: 2, kenBurns: "sw" },
  { id: "t4", top: "36%", left: "4%", width: "22%", height: "34%", z: 4, kenBurns: "ne" },
  { id: "t5", top: "35%", left: "28%", width: "38%", height: "36%", z: 5, kenBurns: "in" },
  { id: "t6", top: "48%", left: "68%", width: "28%", height: "30%", z: 3, kenBurns: "out" },
  { id: "t7", top: "72%", left: "3%", width: "32%", height: "24%", z: 2, kenBurns: "ne" },
  { id: "t8", top: "73%", left: "38%", width: "24%", height: "22%", z: 4, kenBurns: "sw" },
  { id: "t9", top: "80%", left: "64%", width: "32%", height: "16%", z: 3, kenBurns: "nw" },
];

export const TIMING = {
  fadeMs: 900,
  kenBurnsSec: 28,
  autoSwapMs: 5200,
  muteFadeMs: 700,
  refreshStaggerMs: 110,
  ambientVolume: 0.32,
} as const;

export const AMBIENT_AUDIO_SRC =
  "https://assets.mixkit.co/music/preview/mixkit-serene-view-443.mp3";

export function pickMedia(count: number, excludeIds: Set<string> = new Set()) {
  const available = MEDIA_POOL.filter((p) => !excludeIds.has(p.id));
  const source = available.length >= count ? available : MEDIA_POOL;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

/** @deprecated Use pickMedia */
export const pickPhotos = pickMedia;
