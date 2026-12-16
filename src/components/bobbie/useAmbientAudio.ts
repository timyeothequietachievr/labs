"use client";

import { useEffect, useRef, useState } from "react";
import { TIMING } from "./photos";

function rampVolume(
  audio: HTMLAudioElement,
  to: number,
  durationMs: number,
  cancelRef: { id: number | null },
) {
  if (cancelRef.id !== null) {
    cancelAnimationFrame(cancelRef.id);
    cancelRef.id = null;
  }

  const from = audio.volume;
  const start = performance.now();

  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    audio.volume = from + (to - from) * t;
    if (t < 1) {
      cancelRef.id = requestAnimationFrame(tick);
    } else {
      cancelRef.id = null;
    }
  };

  cancelRef.id = requestAnimationFrame(tick);
}

/**
 * Local ambient only (manifest ambientAudio).
 * Mute fades volume to 0 but keeps playback; unmute fades back from current position.
 */
export function useAmbientAudio(src?: string) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rampRef = useRef<{ id: number | null }>({ id: null });
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [needsGesture, setNeedsGesture] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!src) {
      setNeedsGesture(false);
      setMissing(true);
      return;
    }

    setMissing(false);
    const audio = new Audio(src);
    audio.loop = true;
    audio.preload = "auto";
    // Soft fade-in on first start; stay at 0 if already muted.
    audio.volume = 0;
    audioRef.current = audio;

    const tryPlay = () => {
      void audio.play().then(
        () => {
          setNeedsGesture(false);
          if (!mutedRef.current) {
            rampVolume(audio, TIMING.ambientVolume, TIMING.muteFadeMs, rampRef.current);
          }
        },
        () => setNeedsGesture(true),
      );
    };

    tryPlay();

    return () => {
      if (rampRef.current.id !== null) {
        cancelAnimationFrame(rampRef.current.id);
      }
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    if (!needsGesture) return;

    const start = () => {
      const audio = audioRef.current;
      if (!audio) return;
      void audio.play().then(
        () => {
          setNeedsGesture(false);
          if (!mutedRef.current) {
            rampVolume(audio, TIMING.ambientVolume, TIMING.muteFadeMs, rampRef.current);
          }
        },
        () => {
          /* keep hint until a later gesture works */
        },
      );
    };

    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
    };
  }, [needsGesture]);

  function toggleMute() {
    const audio = audioRef.current;
    setMuted((wasMuted) => {
      const nextMuted = !wasMuted;
      if (audio) {
        // Never pause/restart — only fade volume; playback continues muted.
        rampVolume(
          audio,
          nextMuted ? 0 : TIMING.ambientVolume,
          TIMING.muteFadeMs,
          rampRef.current,
        );
        if (audio.paused) {
          void audio.play().catch(() => undefined);
        }
      }
      return nextMuted;
    });
  }

  return { muted, toggleMute, needsGesture, missing };
}
