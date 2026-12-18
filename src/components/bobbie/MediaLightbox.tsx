"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TributeMedia } from "./photos";
import { objectPosition } from "./photos";
import { trackPhotoClosed } from "@/lib/bobbie/analytics";

export type ExpandOrigin = {
  left: number;
  top: number;
  width: number;
  height: number;
  slotId: string;
};

type MediaLightboxProps = {
  media: TributeMedia;
  origin: ExpandOrigin;
  onClose: () => void;
};

const OPEN_MS = 480;
const CLOSE_MS = 420;

function readSlotRect(slotId: string): ExpandOrigin | null {
  const el = document.querySelector(
    `.bobbie-tile[data-slot="${CSS.escape(slotId)}"]`,
  );
  if (!(el instanceof HTMLElement)) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return null;
  return {
    left: r.left,
    top: r.top,
    width: r.width,
    height: r.height,
    slotId,
  };
}

/**
 * Origin-aware maximize: zooms from the collage tile to full viewport,
 * and zooms back into that same tile (shared-element style).
 */
export function MediaLightbox({ media, origin, onClose }: MediaLightboxProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLButtonElement | null>(null);
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef(false);
  const openedAtRef = useRef(
    typeof performance !== "undefined" ? performance.now() : Date.now(),
  );
  const [phase, setPhase] = useState<"opening" | "open" | "closing">("opening");

  const focus = objectPosition(media);
  const focusStyle = {
    objectFit: "cover" as const,
    objectPosition: focus,
  };

  const applyRect = useCallback((rect: ExpandOrigin) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.position = "fixed";
    stage.style.left = `${rect.left}px`;
    stage.style.top = `${rect.top}px`;
    stage.style.width = `${rect.width}px`;
    stage.style.height = `${rect.height}px`;
    stage.style.right = "auto";
    stage.style.bottom = "auto";
    stage.style.borderRadius = "0";
  }, []);

  const applyFullscreen = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.style.left = "0px";
    stage.style.top = "0px";
    stage.style.width = "100vw";
    stage.style.height = "100vh";
    stage.style.height = "100dvh";
  }, []);

  // Open: start at tile, then zoom to fullscreen.
  useEffect(() => {
    const stage = stageRef.current;
    const backdrop = backdropRef.current;
    if (!stage || !backdrop) return;

    applyRect(origin);
    backdrop.style.opacity = "0";
    // Force layout so the transition starts from the tile.
    void stage.getBoundingClientRect();

    requestAnimationFrame(() => {
      stage.style.transition = `left ${OPEN_MS}ms cubic-bezier(0.22, 1, 0.36, 1), top ${OPEN_MS}ms cubic-bezier(0.22, 1, 0.36, 1), width ${OPEN_MS}ms cubic-bezier(0.22, 1, 0.36, 1), height ${OPEN_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      backdrop.style.transition = `opacity ${OPEN_MS * 0.85}ms ease-out`;
      applyFullscreen();
      backdrop.style.opacity = "1";
    });

    const done = window.setTimeout(() => setPhase("open"), OPEN_MS + 20);
    return () => window.clearTimeout(done);
  }, [origin, applyRect, applyFullscreen]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || media.kind !== "video") return;
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {
      /* muted loop usually ok */
    });
  }, [media]);

  const beginClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setPhase("closing");

    const viewedMs =
      (typeof performance !== "undefined" ? performance.now() : Date.now()) -
      openedAtRef.current;
    trackPhotoClosed(media, origin.slotId, viewedMs);

    const stage = stageRef.current;
    const backdrop = backdropRef.current;
    if (!stage || !backdrop) {
      onClose();
      return;
    }

    const target = readSlotRect(origin.slotId) ?? origin;
    stage.style.transition = `left ${CLOSE_MS}ms cubic-bezier(0.4, 0, 0.2, 1), top ${CLOSE_MS}ms cubic-bezier(0.4, 0, 0.2, 1), width ${CLOSE_MS}ms cubic-bezier(0.4, 0, 0.2, 1), height ${CLOSE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`;
    backdrop.style.transition = `opacity ${CLOSE_MS * 0.75}ms ease-in`;
    applyRect(target);
    backdrop.style.opacity = "0";

    window.setTimeout(() => onClose(), CLOSE_MS + 30);
  }, [origin, onClose, applyRect, media]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") beginClose();
    }
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [beginClose]);

  return (
    <div
      ref={backdropRef}
      className={`bobbie-lightbox bobbie-lightbox--${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label={media.alt || "Expanded photo"}
      onClick={beginClose}
    >
      <button
        ref={stageRef}
        type="button"
        className="bobbie-lightbox-stage"
        onClick={(event) => {
          event.stopPropagation();
          beginClose();
        }}
        aria-label="Close expanded photo"
      >
        {media.kind === "video" ? (
          <video
            ref={videoRef}
            className="bobbie-lightbox-media"
            src={media.src}
            poster={media.poster}
            muted
            loop
            playsInline
            autoPlay
            preload="metadata"
            style={focusStyle}
          />
        ) : (
          <Image
            src={media.src}
            alt={media.alt}
            fill
            sizes="100vw"
            quality={90}
            className="bobbie-lightbox-media"
            priority
            style={focusStyle}
          />
        )}
      </button>
      <p className="bobbie-lightbox-hint" aria-hidden={phase !== "open"}>
        Tap to return
      </p>
    </div>
  );
}
