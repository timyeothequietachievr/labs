"use client";

import { useEffect, useRef, useState } from "react";
import { CollageTile } from "./CollageTile";
import { CommentOverlay } from "./CommentOverlay";
import {
  MEDIA_POOL,
  TILE_LAYOUTS,
  TIMING,
  loadSampleManifest,
  pickMedia,
  type TributeMedia,
} from "./photos";
import { useAmbientAudio } from "./useAmbientAudio";
import "./bobbie.css";

/** Deterministic first paint (SSR + hydration), then reshuffle on mount. */
function ssrSlots(): TributeMedia[] {
  return MEDIA_POOL.slice(0, TILE_LAYOUTS.length);
}

export function BobbieTribute() {
  const [pool, setPool] = useState<TributeMedia[]>(MEDIA_POOL);
  const [slots, setSlots] = useState<TributeMedia[]>(ssrSlots);
  const [swapTokens, setSwapTokens] = useState(() =>
    TILE_LAYOUTS.map(() => 0),
  );
  const [commentOpen, setCommentOpen] = useState(false);
  const [ambientSrc, setAmbientSrc] = useState<string | undefined>(undefined);
  const { muted, toggleMute, needsGesture } = useAmbientAudio(ambientSrc);
  const slotsRef = useRef(slots);
  const poolRef = useRef(pool);
  slotsRef.current = slots;
  poolRef.current = pool;

  useEffect(() => {
    let cancelled = false;

    void loadSampleManifest().then((sample) => {
      if (cancelled) return;
      const nextPool = sample?.items?.length ? sample.items : MEDIA_POOL;
      setPool(nextPool);
      if (sample?.ambientAudio) setAmbientSrc(sample.ambientAudio);
      setSlots(pickMedia(TILE_LAYOUTS.length, new Set(), nextPool));
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let index = 0;

    const tick = () => {
      if (cancelled) return;

      const current = slotsRef.current;
      const used = new Set(current.map((m) => m.id));
      const [next] = pickMedia(1, used, poolRef.current);
      if (!next) return;

      const target = index % TILE_LAYOUTS.length;
      index += 1;

      setSlots((prev) => {
        const copy = [...prev];
        copy[target] = next;
        return copy;
      });
      setSwapTokens((prev) => {
        const copy = [...prev];
        copy[target] += 1;
        return copy;
      });
    };

    const id = window.setInterval(tick, TIMING.autoSwapMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  function refreshAll() {
    const used = new Set<string>();
    const nextSlots = TILE_LAYOUTS.map(() => {
      const [picked] = pickMedia(1, used, poolRef.current);
      if (picked) used.add(picked.id);
      return picked ?? pickMedia(1, new Set(), poolRef.current)[0];
    });

    nextSlots.forEach((_, i) => {
      window.setTimeout(() => {
        setSlots((prev) => {
          const copy = [...prev];
          copy[i] = nextSlots[i];
          return copy;
        });
        setSwapTokens((prev) => {
          const copy = [...prev];
          copy[i] += 1;
          return copy;
        });
      }, i * TIMING.refreshStaggerMs);
    });
  }

  return (
    <div className="bobbie-shell">
      <h1 className="bobbie-title">Bobbie</h1>

      <div className="bobbie-collage" aria-hidden={commentOpen}>
        {TILE_LAYOUTS.map((layout, i) => (
          <CollageTile
            key={layout.id}
            layout={layout}
            media={slots[i]}
            swapToken={swapTokens[i]}
          />
        ))}
      </div>

      {needsGesture ? (
        <p className="bobbie-audio-hint">Tap anywhere to start the music</p>
      ) : null}

      <div className="bobbie-chrome">
        <button
          type="button"
          className="bobbie-btn"
          onClick={toggleMute}
          aria-pressed={muted}
        >
          {muted ? "Unmute" : "Mute"}
        </button>
        <button type="button" className="bobbie-btn" onClick={refreshAll}>
          Refresh
        </button>
        <button
          type="button"
          className="bobbie-btn bobbie-btn-primary"
          onClick={() => setCommentOpen(true)}
        >
          Leave a comment
        </button>
      </div>

      <CommentOverlay open={commentOpen} onClose={() => setCommentOpen(false)} />
    </div>
  );
}
