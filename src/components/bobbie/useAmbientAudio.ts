"use client";

import { useEffect, useRef, useState } from "react";
import { TIMING } from "./photos";

type RampTarget = "mute" | "envelope";

/**
 * Dual-gain via Web Audio GainNodes (required on iOS — HTMLAudioElement.volume
 * is often ignored / ineffective for mute toggles after unlock).
 * effective = ambientVolume * muteGain * envelope
 */
function makeWebAudioController(
  audio: HTMLAudioElement,
  ctx: AudioContext,
  master: GainNode,
) {
  let muteGain = 1;
  let envelope = 0;
  let muteRampId: number | null = null;
  let envelopeRampId: number | null = null;

  const apply = () => {
    const next = TIMING.ambientVolume * muteGain * envelope;
    master.gain.value = Math.min(1, Math.max(0, next));
  };

  const cancel = (which: RampTarget) => {
    if (which === "mute" && muteRampId !== null) {
      cancelAnimationFrame(muteRampId);
      muteRampId = null;
    }
    if (which === "envelope" && envelopeRampId !== null) {
      cancelAnimationFrame(envelopeRampId);
      envelopeRampId = null;
    }
  };

  const ramp = (
    which: RampTarget,
    to: number,
    durationMs: number,
    onDone?: () => void,
  ) => {
    cancel(which);
    const from = which === "mute" ? muteGain : envelope;
    const start = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / Math.max(1, durationMs));
      const value = from + (to - from) * t;
      if (which === "mute") muteGain = value;
      else envelope = value;
      apply();
      if (t < 1) {
        const id = requestAnimationFrame(tick);
        if (which === "mute") muteRampId = id;
        else envelopeRampId = id;
      } else {
        if (which === "mute") muteRampId = null;
        else envelopeRampId = null;
        onDone?.();
      }
    };

    const id = requestAnimationFrame(tick);
    if (which === "mute") muteRampId = id;
    else envelopeRampId = id;
  };

  return {
    apply,
    ctx,
    setMuteGainInstant(v: number) {
      cancel("mute");
      muteGain = v;
      apply();
    },
    setEnvelopeInstant(v: number) {
      cancel("envelope");
      envelope = v;
      apply();
    },
    rampMute(to: number, durationMs: number) {
      ramp("mute", to, durationMs);
    },
    rampEnvelope(to: number, durationMs: number, onDone?: () => void) {
      ramp("envelope", to, durationMs, onDone);
    },
    get muteGain() {
      return muteGain;
    },
    get envelope() {
      return envelope;
    },
    async unlock() {
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
    },
    dispose() {
      cancel("mute");
      cancel("envelope");
      try {
        void ctx.close();
      } catch {
        /* already closed */
      }
    },
  };
}

type VolumeController = ReturnType<typeof makeWebAudioController>;

/**
 * Local ambient only (manifest ambientAudio).
 * Mute fades gain without pausing; song fades in/out around each loop.
 * Uses Web Audio so mute/unmute works on iOS Safari / mobile Chrome.
 */
export function useAmbientAudio(src?: string) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volRef = useRef<VolumeController | null>(null);
  const unlockedRef = useRef(false);
  const fadingOutRef = useRef(false);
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
    fadingOutRef.current = false;
    unlockedRef.current = false;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      setMissing(true);
      return;
    }

    const audio = new Audio(src);
    audio.loop = false;
    audio.preload = "auto";
    audio.crossOrigin = "anonymous";
    // Keep element volume at 1 — gain is driven by Web Audio master.
    audio.volume = 1;

    const ctx = new AudioCtx();
    const master = ctx.createGain();
    master.gain.value = 0;
    const source = ctx.createMediaElementSource(audio);
    source.connect(master);
    master.connect(ctx.destination);

    const vol = makeWebAudioController(audio, ctx, master);
    vol.setMuteGainInstant(mutedRef.current ? 0 : 1);
    vol.setEnvelopeInstant(0);
    volRef.current = vol;
    audioRef.current = audio;

    const fadeIn = () => {
      fadingOutRef.current = false;
      vol.setEnvelopeInstant(0);
      if (!mutedRef.current) {
        vol.rampEnvelope(1, TIMING.songFadeMs);
      } else {
        vol.setEnvelopeInstant(1);
      }
    };

    const restartLoop = () => {
      fadingOutRef.current = false;
      audio.currentTime = 0;
      void audio.play().then(
        () => {
          setNeedsGesture(false);
          fadeIn();
        },
        () => setNeedsGesture(true),
      );
    };

    const onTimeUpdate = () => {
      const duration = audio.duration;
      if (!Number.isFinite(duration) || duration <= 0) return;
      const remaining = duration - audio.currentTime;
      if (
        remaining <= TIMING.songFadeMs / 1000 &&
        remaining > 0 &&
        !fadingOutRef.current
      ) {
        fadingOutRef.current = true;
        vol.rampEnvelope(0, Math.max(200, remaining * 1000));
      }
    };

    const onEnded = () => {
      restartLoop();
    };

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);

    const tryPlay = async () => {
      try {
        await vol.unlock();
        await audio.play();
        unlockedRef.current = true;
        setNeedsGesture(false);
        fadeIn();
      } catch {
        setNeedsGesture(true);
      }
    };

    void tryPlay();

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      vol.dispose();
      audio.pause();
      audio.src = "";
      audioRef.current = null;
      volRef.current = null;
    };
  }, [src]);

  useEffect(() => {
    if (!needsGesture) return;

    const start = async () => {
      const audio = audioRef.current;
      const vol = volRef.current;
      if (!audio || !vol) return;
      try {
        await vol.unlock();
        await audio.play();
        unlockedRef.current = true;
        setNeedsGesture(false);
        fadingOutRef.current = false;
        vol.setEnvelopeInstant(0);
        if (!mutedRef.current) {
          vol.rampEnvelope(1, TIMING.songFadeMs);
        } else {
          vol.setEnvelopeInstant(1);
        }
      } catch {
        /* keep hint until a later gesture works */
      }
    };

    // Capture phase so Mute / Refresh taps also unlock audio on first interaction.
    window.addEventListener("pointerdown", start, { capture: true });
    window.addEventListener("touchend", start, { capture: true });
    window.addEventListener("keydown", start);
    return () => {
      window.removeEventListener("pointerdown", start, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("touchend", start, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("keydown", start);
    };
  }, [needsGesture]);

  async function toggleMute() {
    const audio = audioRef.current;
    const vol = volRef.current;
    if (!vol) return;

    // Unlock AudioContext + element on the same user gesture (mobile mute fix).
    try {
      await vol.unlock();
      if (audio?.paused) {
        await audio.play();
        unlockedRef.current = true;
        setNeedsGesture(false);
        if (vol.envelope < 0.05) {
          vol.setEnvelopeInstant(mutedRef.current ? 1 : 0);
          if (!mutedRef.current) vol.rampEnvelope(1, TIMING.songFadeMs);
          else vol.setEnvelopeInstant(1);
        }
      }
    } catch {
      setNeedsGesture(true);
    }

    setMuted((wasMuted) => {
      const nextMuted = !wasMuted;
      // Mute only — never seek/restart; envelope keeps song position.
      vol.rampMute(nextMuted ? 0 : 1, TIMING.muteFadeMs);
      return nextMuted;
    });
  }

  return { muted, toggleMute, needsGesture, missing };
}
