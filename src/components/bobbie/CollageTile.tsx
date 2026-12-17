"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { ExpandOrigin } from "./MediaLightbox";
import type { TileLayout, TributeMedia } from "./photos";
import { TIMING, objectPosition } from "./photos";

type CollageTileProps = {
  layout: TileLayout;
  media?: TributeMedia;
  swapToken: number;
  onExpand?: (media: TributeMedia, origin: ExpandOrigin) => void;
  /** When true, tile media is hidden under the zooming lightbox clone. */
  isLightboxSource?: boolean;
};

export function CollageTile({
  layout,
  media,
  swapToken,
  onExpand,
  isLightboxSource = false,
}: CollageTileProps) {
  const [visible, setVisible] = useState(false);
  const [display, setDisplay] = useState<TributeMedia | undefined>(media);
  const [kbKey, setKbKey] = useState(0);
  const pendingRef = useRef<TributeMedia | null>(null);
  const firstPaint = useRef(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const tileRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!media) {
      setDisplay(undefined);
      setVisible(false);
      return;
    }

    if (firstPaint.current) {
      firstPaint.current = false;
      setDisplay(media);
      requestAnimationFrame(() => setVisible(true));
      return;
    }

    pendingRef.current = media;
    setVisible(false);

    const timer = window.setTimeout(() => {
      const next = pendingRef.current;
      if (!next) return;
      setDisplay(next);
      setKbKey((k) => k + 1);
      requestAnimationFrame(() => setVisible(true));
    }, TIMING.fadeMs);

    return () => window.clearTimeout(timer);
  }, [media, swapToken]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !display || display.kind !== "video") return;
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {
      /* autoplay may wait for gesture; muted loops usually succeed */
    });
  }, [display, kbKey]);

  if (!display) {
    return (
      <article
        ref={tileRef}
        className="bobbie-tile"
        data-slot={layout.id}
        style={{
          top: layout.top,
          left: layout.left,
          width: layout.width,
          height: layout.height,
          zIndex: layout.z,
        }}
      />
    );
  }

  const focus = objectPosition(display);
  const focusStyle = {
    objectFit: "cover" as const,
    objectPosition: focus,
  };

  function handleExpand() {
    const el = tileRef.current;
    if (!el || !onExpand || !display) return;
    const r = el.getBoundingClientRect();
    onExpand(display, {
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      slotId: layout.id,
    });
  }

  return (
    <article
      ref={tileRef}
      className={`bobbie-tile bobbie-tile--expandable${
        isLightboxSource ? " is-lightbox-source" : ""
      }`}
      data-slot={layout.id}
      data-kind={display.kind}
      data-focus={focus}
      style={{
        top: layout.top,
        left: layout.left,
        width: layout.width,
        height: layout.height,
        zIndex: layout.z,
        // CSS var backup for img/video descendants if Next strips inline on wrapper
        ["--bobbie-focus" as string]: focus,
      }}
    >
      <button
        type="button"
        className="bobbie-tile-hit"
        onClick={handleExpand}
        aria-label={`Expand ${display.alt || "photo"}`}
      >
        <div className={`bobbie-tile-fade${visible ? " is-visible" : ""}`}>
          <div
            key={kbKey}
            className={`bobbie-tile-kb bobbie-kb-${layout.kenBurns}${
              display.kind === "video"
                ? " bobbie-tile-kb--video"
                : " bobbie-tile-kb--still"
            }`}
          >
            {display.kind === "video" ? (
              <video
                ref={videoRef}
                className="bobbie-tile-media"
                src={display.src}
                poster={display.poster}
                muted
                loop
                playsInline
                autoPlay
                preload="metadata"
                aria-hidden="true"
                style={focusStyle}
              />
            ) : (
              <Image
                src={display.src}
                alt=""
                fill
                sizes="(max-width: 720px) 95vw, 60vw"
                quality={85}
                className="bobbie-tile-media"
                priority={layout.id === "t5" || layout.id === "m4"}
                style={focusStyle}
              />
            )}
          </div>
        </div>
      </button>
    </article>
  );
}
