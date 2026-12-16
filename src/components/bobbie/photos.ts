export type {
  TributeMedia,
  TributeMediaKind,
  SampleManifestFile,
} from "./media-manifest";

export {
  BOBBIE_SAMPLES_BASE,
  SAMPLES_MANIFEST_URL,
  PLACEHOLDER_MANIFEST,
  PLACEHOLDER_AMBIENT_AUDIO_SRC,
  MEDIA_POOL,
  sampleSrc,
  resolveSampleManifest,
  loadSampleManifest,
} from "./media-manifest";

import type { TributeMedia } from "./media-manifest";
import { MEDIA_POOL, PLACEHOLDER_AMBIENT_AUDIO_SRC } from "./media-manifest";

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

/** Fallback ambient until samples manifest supplies ambientAudio. */
export const AMBIENT_AUDIO_SRC = PLACEHOLDER_AMBIENT_AUDIO_SRC;

export function pickMedia(
  count: number,
  excludeIds: Set<string> = new Set(),
  pool: TributeMedia[] = MEDIA_POOL,
) {
  const available = pool.filter((p) => !excludeIds.has(p.id));
  const source = available.length >= count ? available : pool;
  const shuffled = [...source].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, count);

  // When filling the collage, keep at least one muted clip visible if the pool has video.
  if (count > 1) {
    const poolVideo = pool.find(
      (p) => p.kind === "video" && !excludeIds.has(p.id),
    );
    const hasVideo = picked.some((p) => p.kind === "video");
    if (poolVideo && !hasVideo) {
      picked[picked.length - 1] = poolVideo;
    }
  }

  return picked;
}

/** @deprecated Use pickMedia */
export const pickPhotos = pickMedia;
