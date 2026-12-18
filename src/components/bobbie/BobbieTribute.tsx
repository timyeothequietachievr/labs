"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CollageTile } from "./CollageTile";
import { CommentOverlay } from "./CommentOverlay";
import { CommentSheet } from "./CommentSheet";
import { MediaLightbox, type ExpandOrigin } from "./MediaLightbox";
import {
  countUnreadComments,
  loadComments,
  setCommentsLastSeen,
} from "./comments-store";
import {
  MOBILE_TILE_LAYOUTS,
  NARROW_LAYOUT_MQ,
  TILE_LAYOUTS,
  TIMING,
  loadSampleManifest,
  orderRefreshIndices,
  pickMedia,
  pickSwapMedia,
  type TileLayout,
  type TributeMedia,
} from "./photos";
import { useAmbientAudio } from "./useAmbientAudio";
import {
  trackAudioToggle,
  trackCommentSubmitted,
  trackCommentsOpened,
  trackPhotoExpanded,
  trackRefreshAll,
} from "@/lib/bobbie/analytics";
import "./bobbie.css";

type LoadState = "loading" | "ready" | "empty";

function ChatBubbleIcon() {
  return (
    <svg
      className="bobbie-chat-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M4.5 4.75h15a1.75 1.75 0 0 1 1.75 1.75v8.5A1.75 1.75 0 0 1 19.5 16.75H12l-4.2 3.15a.75.75 0 0 1-1.2-.6v-2.55H4.5A1.75 1.75 0 0 1 2.75 15V6.5A1.75 1.75 0 0 1 4.5 4.75Z"
      />
    </svg>
  );
}

/** Sound-on speaker (waves). */
function SpeakerOnIcon() {
  return (
    <svg
      className="bobbie-mute-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M4.5 9.25h3.05L12 5.8a.75.75 0 0 1 1.25.56v11.28a.75.75 0 0 1-1.25.56l-4.45-3.45H4.5A1.75 1.75 0 0 1 2.75 13V11A1.75 1.75 0 0 1 4.5 9.25Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M15.35 9.2a3.4 3.4 0 0 1 0 5.6"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M17.55 7.15a6.1 6.1 0 0 1 0 9.7"
      />
    </svg>
  );
}

/** Muted speaker (slash). */
function SpeakerOffIcon() {
  return (
    <svg
      className="bobbie-mute-icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M4.5 9.25h3.05L12 5.8a.75.75 0 0 1 1.25.56v11.28a.75.75 0 0 1-1.25.56l-4.45-3.45H4.5A1.75 1.75 0 0 1 2.75 13V11A1.75 1.75 0 0 1 4.5 9.25Z"
      />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        d="M16.2 8.4 20.1 15.6"
      />
    </svg>
  );
}

function useNarrowLayout() {
  const [narrow, setNarrow] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia(NARROW_LAYOUT_MQ);
    const apply = () => setNarrow(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  return narrow;
}

type BobbieTributeProps = {
  /** Localhost `/admin` only — enables comment delete controls. */
  adminMode?: boolean;
};

export function BobbieTribute({ adminMode = false }: BobbieTributeProps) {
  const narrow = useNarrowLayout();
  const layouts: TileLayout[] = narrow ? MOBILE_TILE_LAYOUTS : TILE_LAYOUTS;
  const layoutsRef = useRef(layouts);
  layoutsRef.current = layouts;

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [pool, setPool] = useState<TributeMedia[]>([]);
  const [slots, setSlots] = useState<(TributeMedia | undefined)[]>(() =>
    TILE_LAYOUTS.map(() => undefined),
  );
  const [swapTokens, setSwapTokens] = useState(() =>
    TILE_LAYOUTS.map(() => 0),
  );
  const [composeOpen, setComposeOpen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [expanded, setExpanded] = useState<{
    media: TributeMedia;
    origin: ExpandOrigin;
  } | null>(null);
  const [commentsToken, setCommentsToken] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [ambientSrc, setAmbientSrc] = useState<string | undefined>(undefined);
  const [refreshEpoch, setRefreshEpoch] = useState(0);
  const [ringProgress, setRingProgress] = useState(0);
  const { muted, toggleMute, needsGesture, missing } =
    useAmbientAudio(ambientSrc);
  const slotsRef = useRef(slots);
  const poolRef = useRef(pool);
  slotsRef.current = slots;
  poolRef.current = pool;

  const overlayOpen = composeOpen || listOpen || !!expanded;

  const refreshUnread = useCallback(async () => {
    try {
      const list = await loadComments();
      setUnreadCount(countUnreadComments(list));
    } catch {
      /* badge is best-effort */
    }
  }, []);

  useEffect(() => {
    if (loadState !== "ready") return;
    void refreshUnread();
    const id = window.setInterval(() => void refreshUnread(), 60_000);
    return () => window.clearInterval(id);
  }, [loadState, commentsToken, refreshUnread]);

  function openCommentsList() {
    if (!adminMode) trackCommentsOpened("list");
    setComposeOpen(false);
    setListOpen(true);
    setCommentsLastSeen(Date.now());
    setUnreadCount(0);
  }

  const refreshAll = useCallback(() => {
    if (poolRef.current.length === 0) return;
    const currentLayouts = layoutsRef.current;
    // Cap videos in the new pack (prefer Live clips, rest stills).
    const nextSlots = pickMedia(
      currentLayouts.length,
      new Set(),
      poolRef.current,
    );
    // Shed videos before introducing new ones so stagger stays near the cap.
    const order = orderRefreshIndices(slotsRef.current, nextSlots);

    order.forEach((slotIndex, step) => {
      window.setTimeout(() => {
        setSlots((prev) => {
          const copy = [...prev];
          copy[slotIndex] = nextSlots[slotIndex];
          return copy;
        });
        setSwapTokens((prev) => {
          const copy = [...prev];
          copy[slotIndex] += 1;
          return copy;
        });
      }, step * TIMING.refreshStaggerMs);
    });

    setRefreshEpoch((n) => n + 1);
  }, []);

  function handleExpand(media: TributeMedia, origin: ExpandOrigin) {
    if (!adminMode) trackPhotoExpanded(media, origin.slotId);
    setExpanded({ media, origin });
  }

  function handleToggleMute() {
    if (!adminMode) trackAudioToggle(!muted);
    toggleMute();
  }

  function handleRefreshAll() {
    if (!adminMode) trackRefreshAll();
    refreshAll();
  }

  useEffect(() => {
    let cancelled = false;

    void loadSampleManifest().then((sample) => {
      if (cancelled) return;
      if (!sample?.items?.length) {
        setPool([]);
        setSlots(layoutsRef.current.map(() => undefined));
        setLoadState("empty");
        return;
      }
      setPool(sample.items);
      if (sample.ambientAudio) setAmbientSrc(sample.ambientAudio);
      setSlots(pickMedia(layoutsRef.current.length, new Set(), sample.items));
      setSwapTokens(layoutsRef.current.map(() => 0));
      setLoadState("ready");
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // When crossing the narrow breakpoint, repack slots for the active layout count.
  // Crops still use each media item's focusX/focusY via CollageTile object-position.
  useEffect(() => {
    if (loadState !== "ready" || pool.length === 0) return;
    setSlots(pickMedia(layouts.length, new Set(), pool));
    setSwapTokens(layouts.map(() => 0));
    setRefreshEpoch((n) => n + 1);
  }, [narrow, layouts.length, loadState, pool]);

  useEffect(() => {
    if (loadState !== "ready" || expanded) return;

    let cancelled = false;
    let index = 0;

    const tick = () => {
      if (cancelled) return;

      const current = slotsRef.current;
      const target = index % layoutsRef.current.length;
      index += 1;

      const next = pickSwapMedia(current, target, poolRef.current);
      if (!next) return;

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
  }, [loadState, narrow, expanded]);

  // 120s circular countdown (full → empty) → auto full refresh; manual Refresh resets.
  useEffect(() => {
    if (loadState !== "ready" || expanded) return;

    let cancelled = false;
    const started = performance.now();
    setRingProgress(1);
    let raf = 0;

    const tick = () => {
      if (cancelled) return;
      const elapsed = performance.now() - started;
      const remaining = Math.max(0, 1 - elapsed / TIMING.fullRefreshMs);
      setRingProgress(remaining);
      if (remaining <= 0) {
        refreshAll();
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [loadState, refreshEpoch, refreshAll, expanded]);

  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  // dashoffset 0 = full ring; circumference = empty — depletes as remaining falls.
  const ringOffset = ringCircumference * (1 - ringProgress);

  return (
    <div className="bobbie-shell">
      <header className="bobbie-brand">
        <h1 className="bobbie-title">Bobbie</h1>
        <p className="bobbie-years">2014 - 2026</p>
      </header>
      {adminMode ? (
        <p className="bobbie-admin-banner">Admin · localhost delete</p>
      ) : null}

      {loadState === "loading" ? (
        <p className="bobbie-status" role="status">
          Loading Bobbie photos…
        </p>
      ) : null}

      {loadState === "empty" ? (
        <div className="bobbie-status bobbie-status-error" role="alert">
          <p>No Bobbie sample photos found.</p>
          <p>
            Add files under <code>public/bobbie/samples/</code> and a{" "}
            <code>manifest.json</code>. Demo stock images are disabled.
          </p>
        </div>
      ) : null}

      {loadState === "ready" ? (
        <>
          <div className="bobbie-collage" aria-hidden={overlayOpen}>
            {layouts.map((layout, i) => (
              <CollageTile
                key={layout.id}
                layout={layout}
                media={slots[i]}
                swapToken={swapTokens[i] ?? 0}
                onExpand={handleExpand}
                isLightboxSource={expanded?.origin.slotId === layout.id}
              />
            ))}
          </div>

          {needsGesture ? (
            <p className="bobbie-audio-hint">Tap anywhere to start the music</p>
          ) : null}
          {!needsGesture && missing ? (
            <p className="bobbie-audio-hint">Add ambient.mp3 to play music</p>
          ) : null}

          <div className="bobbie-chrome" aria-hidden={overlayOpen}>
            <button
              type="button"
              className="bobbie-btn bobbie-chrome-mute"
              onClick={handleToggleMute}
              aria-pressed={muted}
              aria-label={muted ? "Unmute" : "Mute"}
              title={muted ? "Unmute" : "Mute"}
            >
              {muted ? <SpeakerOffIcon /> : <SpeakerOnIcon />}
            </button>

            <button
              type="button"
              className="bobbie-refresh"
              onClick={handleRefreshAll}
              aria-label="Refresh all"
            >
              <svg className="bobbie-refresh-ring" viewBox="0 0 56 56" aria-hidden="true">
                <circle
                  className="bobbie-refresh-ring-track"
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  fill="none"
                />
                <circle
                  className="bobbie-refresh-ring-progress"
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  fill="none"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  transform="rotate(-90 28 28)"
                />
              </svg>
              <span className="bobbie-refresh-label">Refresh all</span>
            </button>

            <div className="bobbie-chrome-end">
              <button
                type="button"
                className="bobbie-btn bobbie-btn-primary"
                onClick={() => {
                  if (!adminMode) trackCommentsOpened("compose");
                  setListOpen(false);
                  setComposeOpen(true);
                }}
              >
                Leave a comment
              </button>
              <button
                type="button"
                className="bobbie-chat"
                onClick={openCommentsList}
                aria-label={
                  unreadCount > 0
                    ? `View all comments, ${unreadCount} unread`
                    : "View all comments"
                }
              >
                <ChatBubbleIcon />
                {unreadCount > 0 ? (
                  <span className="bobbie-chat-badge" aria-hidden="true">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </button>
            </div>
          </div>
        </>
      ) : null}

      <CommentOverlay
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSubmitted={() => {
          if (!adminMode) trackCommentSubmitted();
          setCommentsToken((n) => n + 1);
          void refreshUnread();
        }}
      />
      <CommentSheet
        open={listOpen}
        onClose={() => setListOpen(false)}
        refreshToken={commentsToken}
        allowDelete={adminMode}
        onOpened={() => {
          setCommentsLastSeen(Date.now());
          setUnreadCount(0);
        }}
      />
      {expanded ? (
        <MediaLightbox
          media={expanded.media}
          origin={expanded.origin}
          onClose={() => setExpanded(null)}
        />
      ) : null}
    </div>
  );
}
