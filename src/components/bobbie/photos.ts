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

export function pickMedia(
  count: number,
  excludeIds: Set<string> = new Set(),
  pool: TributeMedia[] = MEDIA_POOL,
) {
  const available = pool.filter((p) => !excludeIds.has(p.id));
  const source = available.length >= count ? available : pool;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, count);
}

/** @deprecated Use pickMedia */
export const pickPhotos = pickMedia;

export function objectPosition(media?: Pick<TributeMedia, "focusX" | "focusY">) {
  const x = typeof media?.focusX === "number" ? media.focusX * 100 : 50;
  const y = typeof media?.focusY === "number" ? media.focusY * 100 : 42;
  return `${x}% ${y}%`;
}
