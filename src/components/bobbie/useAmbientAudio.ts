"use client";

import { useEffect, useRef, useState } from "react";
import { TIMING } from "./photos";

function rampGain(
  gain: GainNode,
  to: number,
  durationMs: number,
  ctx: AudioContext,
  cancelRef: { id: number | null },
) {
  if (cancelRef.id !== null) {
    cancelAnimationFrame(cancelRef.id);
    cancelRef.id = null;
  }

  const from = gain.gain.value;
  const start = performance.now();

  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / durationMs);
    gain.gain.setValueAtTime(from + (to - from) * t, ctx.currentTime);
    if (t < 1) {
      cancelRef.id = requestAnimationFrame(tick);
    } else {
      cancelRef.id = null;
    }
  };

  cancelRef.id = requestAnimationFrame(tick);
}

function rampHtmlVolume(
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
 * Soft Web Audio pad — works when hotlinked CDN audio is blocked (ORB/CORS).
 * Replaced automatically when sample pack supplies ambientAudio.
 */
function startPad(
  ctx: AudioContext,
  master: GainNode,
) {
  const freqs = [110, 164.81, 220];
  const oscillators = freqs.map((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = i === 0 ? "sine" : "triangle";
    osc.frequency.value = freq;
    g.gain.value = i === 0 ? 0.22 : 0.08;
    osc.connect(g);
    g.connect(master);
    osc.start();
    return osc;
  });

  return () => {
    for (const osc of oscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        /* already stopped */
      }
    }
  };
}

export function useAmbientAudio(srcOverride?: string) {
  const htmlRef = useRef<HTMLAudioElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const stopPadRef = useRef<(() => void) | null>(null);
  const rampRef = useRef<{ id: number | null }>({ id: null });
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [needsGesture, setNeedsGesture] = useState(false);
  const [usingFile, setUsingFile] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const cleanup = () => {
      if (rampRef.current.id !== null) {
        cancelAnimationFrame(rampRef.current.id);
        rampRef.current.id = null;
      }
      stopPadRef.current?.();
      stopPadRef.current = null;
      if (htmlRef.current) {
        htmlRef.current.pause();
        htmlRef.current.src = "";
        htmlRef.current = null;
      }
      if (ctxRef.current) {
        void ctxRef.current.close().catch(() => undefined);
        ctxRef.current = null;
      }
      gainRef.current = null;
    };

    cleanup();

    const target = mutedRef.current ? 0 : TIMING.ambientVolume;

    async function startFile(src: string) {
      const audio = new Audio(src);
      audio.loop = true;
      audio.preload = "auto";
      audio.volume = target;
      htmlRef.current = audio;

      await new Promise<void>((resolve, reject) => {
        const onError = () => reject(new Error("audio load failed"));
        audio.addEventListener("canplaythrough", () => resolve(), { once: true });
        audio.addEventListener("error", onError, { once: true });
        audio.load();
      });

      if (cancelled) return;
      await audio.play();
      if (cancelled) return;
      setUsingFile(true);
      setNeedsGesture(false);
    }

    async function startSynth() {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = target * 0.35;
      master.connect(ctx.destination);
      ctxRef.current = ctx;
      gainRef.current = master;
      stopPadRef.current = startPad(ctx, master);
      setUsingFile(false);

      if (ctx.state === "suspended") {
        setNeedsGesture(true);
      } else {
        setNeedsGesture(false);
      }
    }

    void (async () => {
      if (srcOverride) {
        try {
          await startFile(srcOverride);
          return;
        } catch {
          /* fall through to synth pad */
        }
      }
      if (cancelled) return;
      try {
        await startSynth();
      } catch {
        setNeedsGesture(true);
      }
    })();

    return () => {
      cancelled = true;
      cleanup();
    };
  }, [srcOverride]);

  useEffect(() => {
    if (!needsGesture) return;

    const start = () => {
      const ctx = ctxRef.current;
      if (ctx?.state === "suspended") {
        void ctx.resume().then(() => setNeedsGesture(false));
      }
      const audio = htmlRef.current;
      if (audio) {
        void audio.play().then(
          () => setNeedsGesture(false),
          () => undefined,
        );
      }
    };

    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
    return () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
    };
  }, [needsGesture]);

  function toggleMute() {
    setMuted((wasMuted) => {
      const nextMuted = !wasMuted;
      const to = nextMuted ? 0 : TIMING.ambientVolume;

      if (htmlRef.current && usingFile) {
        rampHtmlVolume(htmlRef.current, to, TIMING.muteFadeMs, rampRef.current);
        if (htmlRef.current.paused) {
          void htmlRef.current.play().catch(() => undefined);
        }
      } else if (gainRef.current && ctxRef.current) {
        rampGain(
          gainRef.current,
          to * 0.35,
          TIMING.muteFadeMs,
          ctxRef.current,
          rampRef.current,
        );
        if (ctxRef.current.state === "suspended") {
          void ctxRef.current.resume();
        }
      }

      return nextMuted;
    });
  }

  return { muted, toggleMute, needsGesture };
}
