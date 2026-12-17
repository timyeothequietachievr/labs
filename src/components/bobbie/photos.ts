export type {
  TributeMedia,
  TributeMediaKind,
  SampleManifestFile,
} from "./media-manifest";

export {
  BOBBIE_SAMPLES_BASE,
  LOCAL_SAMPLES_BASE,
  SAMPLES_MANIFEST_URL,
  AMBIENT_AUDIO_RELATIVE,
  MEDIA_POOL,
  getMediaBase,
  getManifestUrl,
  sampleSrc,
  resolveSampleManifest,
  loadSampleManifest,
} from "./media-manifest";

import type { TributeMedia } from "./media-manifest";
import { MEDIA_POOL } from "./media-manifest";

/** @deprecated Use MEDIA_POOL */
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

/**
 * Full-bleed collage slots — slight overlaps so tiles abut with no black gutters.
 * Positions use negative bleed so media reaches viewport edges.
 */
export const TILE_LAYOUTS: TileLayout[] = [
  { id: "t1", top: "-1%", left: "-1%", width: "36%", height: "48%", z: 2, kenBurns: "se" },
  { id: "t2", top: "-1%", left: "32%", width: "38%", height: "36%", z: 3, kenBurns: "nw" },
  { id: "t3", top: "-1%", left: "66%", width: "36%", height: "46%", z: 2, kenBurns: "sw" },
  { id: "t4", top: "32%", left: "-1%", width: "30%", height: "40%", z: 4, kenBurns: "ne" },
  { id: "t5", top: "30%", left: "26%", width: "46%", height: "42%", z: 5, kenBurns: "in" },
  { id: "t6", top: "40%", left: "68%", width: "34%", height: "36%", z: 3, kenBurns: "out" },
  { id: "t7", top: "68%", left: "-1%", width: "38%", height: "34%", z: 2, kenBurns: "ne" },
  { id: "t8", top: "68%", left: "34%", width: "34%", height: "34%", z: 4, kenBurns: "sw" },
  { id: "t9", top: "72%", left: "64%", width: "38%", height: "30%", z: 3, kenBurns: "nw" },
];

/**
 * Narrow / mobile: fewer, taller overlapping tiles that cover 100vw × 100dvh
 * with no letterboxing. Desktop TILE_LAYOUTS stay unchanged above 720px.
 */
export const MOBILE_TILE_LAYOUTS: TileLayout[] = [
  { id: "m1", top: "-2%", left: "-3%", width: "62%", height: "46%", z: 2, kenBurns: "se" },
  { id: "m2", top: "-2%", left: "48%", width: "58%", height: "40%", z: 3, kenBurns: "nw" },
  { id: "m3", top: "34%", left: "-3%", width: "60%", height: "42%", z: 4, kenBurns: "ne" },
  { id: "m4", top: "28%", left: "45%", width: "62%", height: "46%", z: 5, kenBurns: "in" },
  { id: "m5", top: "66%", left: "-3%", width: "58%", height: "40%", z: 3, kenBurns: "sw" },
  { id: "m6", top: "62%", left: "44%", width: "62%", height: "44%", z: 4, kenBurns: "out" },
];

export const NARROW_LAYOUT_MQ = "(max-width: 720px)";

export const TIMING = {
  fadeMs: 900,
  kenBurnsSec: 28,
  autoSwapMs: 5200,
  muteFadeMs: 700,
  /** Song start/end envelope (separate from mute fade). */
  songFadeMs: 2800,
  refreshStaggerMs: 110,
  ambientVolume: 0.32,
  /** Full collage refresh cadence (manual Refresh also resets this). */
  fullRefreshMs: 120_000,
} as const;

/** Steady-state max videos on the collage (never fill every tile with video). */
export const COLLAGE_VIDEO_CAP = 3;
/**
 * Brief allowance while one tile is mid-swap / fade (outgoing video may still
 * paint while another video lands). Steady state stays at COLLAGE_VIDEO_CAP.
 */
export const COLLAGE_VIDEO_SWAP_BURST = 4;

function shuffle<T>(items: T[]): T[] {
  return [...items].sort(() => Math.random() - 0.5);
}

function isVideo(media?: TributeMedia | null): boolean {
  return media?.kind === "video";
}

/**
 * Fill N collage slots: prefer Live/video up to `maxVideos`, rest stills.
 * Never returns more videos than the cap (even if the pool is video-heavy).
 */
export function pickMedia(
  count: number,
  excludeIds: Set<string> = new Set(),
  pool: TributeMedia[] = MEDIA_POOL,
  maxVideos: number = COLLAGE_VIDEO_CAP,
) {
  if (count <= 0) return [];

  const available = pool.filter((p) => !excludeIds.has(p.id));
  const source = available.length > 0 ? available : pool;

  const videos = shuffle(source.filter((p) => p.kind === "video"));
  const stills = shuffle(source.filter((p) => p.kind !== "video"));

  const videoTake = Math.min(maxVideos, videos.length, count);
  const picked: TributeMedia[] = videos.slice(0, videoTake);
  const used = new Set(picked.map((p) => p.id));

  const takeStills = (from: TributeMedia[]) => {
    for (const item of from) {
      if (picked.length >= count) break;
      if (used.has(item.id)) continue;
      picked.push(item);
      used.add(item.id);
    }
  };

  takeStills(stills);

  // Recycle stills from the full pool if the available slice ran dry.
  if (picked.length < count) {
    takeStills(shuffle(pool.filter((p) => p.kind !== "video")));
  }

  // Last resort: any unused non-video — do not exceed the video cap.
  if (picked.length < count) {
    takeStills(
      shuffle(pool.filter((p) => !used.has(p.id) && p.kind !== "video")),
    );
  }

  return shuffle(picked).slice(0, count);
}

/**
 * Pick one replacement for a single tile. Prefers video while under the
 * steady cap; refuses a 5th+ video. Allows a brief 4th when the outgoing
 * tile is already video (fade overlap / swap-out).
 */
export function pickSwapMedia(
  slots: (TributeMedia | undefined)[],
  targetIndex: number,
  pool: TributeMedia[] = MEDIA_POOL,
): TributeMedia | undefined {
  const used = new Set(
    slots.filter(Boolean).map((m) => (m as TributeMedia).id),
  );
  const otherVideos = slots.reduce((n, m, i) => {
    if (i === targetIndex) return n;
    return n + (isVideo(m) ? 1 : 0);
  }, 0);
  const outgoingIsVideo = isVideo(slots[targetIndex]);

  // After swap: otherVideos + (incoming video ? 1 : 0)
  // Steady ≤3; briefly ≤4 only when swapping a video out (fade still shows it).
  const maxVideosAfter = outgoingIsVideo
    ? COLLAGE_VIDEO_SWAP_BURST
    : COLLAGE_VIDEO_CAP;
  const allowVideo = otherVideos + 1 <= maxVideosAfter;

  const available = pool.filter((p) => !used.has(p.id));
  const source = available.length > 0 ? available : pool;

  if (allowVideo) {
    const videos = shuffle(source.filter((p) => p.kind === "video"));
    if (videos[0]) return videos[0];
  }

  const stills = shuffle(source.filter((p) => p.kind !== "video"));
  if (stills[0]) return stills[0];

  // Pool exhausted of stills — only return a video if still under the cap.
  if (allowVideo) {
    const videos = shuffle(pool.filter((p) => p.kind === "video"));
    return videos[0];
  }
  return shuffle(pool.filter((p) => p.kind !== "video"))[0];
}

/**
 * Order slot indices so refresh stagger sheds videos before adding new ones,
 * keeping on-screen video count near the cap (≤ burst) mid-refresh.
 */
export function orderRefreshIndices(
  current: (TributeMedia | undefined)[],
  next: (TributeMedia | undefined)[],
): number[] {
  const indices = next.map((_, i) => i);
  const rank = (i: number) => {
    const wasVideo = isVideo(current[i]);
    const willVideo = isVideo(next[i]);
    if (wasVideo && !willVideo) return 0; // drop video first
    if (!wasVideo && !willVideo) return 1;
    if (wasVideo && willVideo) return 2;
    return 3; // still → video last
  };
  return indices.sort((a, b) => rank(a) - rank(b) || a - b);
}

/** @deprecated Use pickMedia */
export const pickPhotos = pickMedia;

export function objectPosition(media?: Pick<TributeMedia, "focusX" | "focusY">) {
  const x = typeof media?.focusX === "number" ? media.focusX * 100 : 50;
  const y = typeof media?.focusY === "number" ? media.focusY * 100 : 42;
  return `${x}% ${y}%`;
}
