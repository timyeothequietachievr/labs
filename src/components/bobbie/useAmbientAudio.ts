"use client";

import { useEffect, useRef, useState } from "react";
import { TIMING } from "./photos";

type RampTarget = "mute" | "envelope";

/**
 * Dual-gain model:
 * - muteGain: 1 → 0 on Mute (playback continues; unmute restores)
 * - envelope: song fade-in/out each loop
 * effective volume = ambientVolume * muteGain * envelope
 */
function makeVolumeController(audio: HTMLAudioElement) {
  let muteGain = 1;
  let envelope = 0;
  let muteRampId: number | null = null;
  let envelopeRampId: number | null = null;

  const apply = () => {
    const next = TIMING.ambientVolume * muteGain * envelope;
    audio.volume = Math.min(1, Math.max(0, next));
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
      const t = Math.min(1, (now - start) / durationMs);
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
    dispose() {
      cancel("mute");
      cancel("envelope");
    },
  };
}

type VolumeController = ReturnType<typeof makeVolumeController>;

/**
 * Local ambient only (manifest ambientAudio).
 * Mute fades volume without pausing; song fades in/out around each loop.
 */
export function useAmbientAudio(src?: string) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const volRef = useRef<VolumeController | null>(null);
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

    const audio = new Audio(src);
    // Manual loop so we can fade out before restart and fade in again.
    audio.loop = false;
    audio.preload = "auto";
    audio.volume = 0;

    const vol = makeVolumeController(audio);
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
        // Stay silent while muted, but envelope ready for unmute mid-track.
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

    const tryPlay = () => {
      void audio.play().then(
        () => {
          setNeedsGesture(false);
          fadeIn();
        },
        () => setNeedsGesture(true),
      );
    };

    tryPlay();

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

    const start = () => {
      const audio = audioRef.current;
      const vol = volRef.current;
      if (!audio || !vol) return;
      void audio.play().then(
        () => {
          setNeedsGesture(false);
          fadingOutRef.current = false;
          vol.setEnvelopeInstant(0);
          if (!mutedRef.current) {
            vol.rampEnvelope(1, TIMING.songFadeMs);
          } else {
            vol.setEnvelopeInstant(1);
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
    const vol = volRef.current;
    setMuted((wasMuted) => {
      const nextMuted = !wasMuted;
      if (vol) {
        // Mute only — never seek/restart; envelope keeps song position.
        vol.rampMute(nextMuted ? 0 : 1, TIMING.muteFadeMs);
      }
      if (audio?.paused) {
        void audio.play().catch(() => undefined);
      }
      return nextMuted;
    });
  }

  return { muted, toggleMute, needsGesture, missing };
}
