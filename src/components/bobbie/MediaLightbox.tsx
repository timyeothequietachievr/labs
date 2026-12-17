"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import type { TributeMedia } from "./photos";
import { objectPosition } from "./photos";

type MediaLightboxProps = {
  media: TributeMedia;
  onClose: () => void;
};

/**
 * Full-viewport maximize for a collage tile. Tap media or press Escape to restore.
 */
export function MediaLightbox({ media, onClose }: MediaLightboxProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const focus = objectPosition(media);
  const focusStyle = {
    objectFit: "cover" as const,
    objectPosition: focus,
  };

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || media.kind !== "video") return;
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {
      /* muted loop usually ok */
    });
  }, [media]);

  return (
    <div
      className="bobbie-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={media.alt || "Expanded photo"}
      onClick={onClose}
    >
      <button
        type="button"
        className="bobbie-lightbox-stage"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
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
      <p className="bobbie-lightbox-hint">Tap to return</p>
    </div>
  );
}
