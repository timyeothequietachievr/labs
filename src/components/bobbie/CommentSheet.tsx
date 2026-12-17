"use client";

import { useEffect, useRef, useState } from "react";
import { loadComments, type BobbieComment } from "./comments-store";

type CommentSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Bump to reload after a new comment. */
  refreshToken?: number;
  /** Fired when the sheet opens — used to clear unread. */
  onOpened?: () => void;
};

function formatWhen(ts: number) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

/** Read-only all-comments view (chat bubble). Compose stays on Leave a comment. */
export function CommentSheet({
  open,
  onClose,
  refreshToken = 0,
  onOpened,
}: CommentSheetProps) {
  const [comments, setComments] = useState<BobbieComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onOpenedRef = useRef(onOpened);
  onOpenedRef.current = onOpened;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      onOpenedRef.current?.();
    }
    wasOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void loadComments()
      .then((list) => {
        if (!cancelled) setComments(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setComments([]);
          setError(err instanceof Error ? err.message : "Failed to load comments");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, refreshToken]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="bobbie-sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bobbie-comments-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="bobbie-sheet-panel">
        <header className="bobbie-sheet-header">
          <div>
            <h2 id="bobbie-comments-title">All comments</h2>
            <p>Notes left for Bobbie.</p>
          </div>
          <button
            type="button"
            className="bobbie-sheet-close"
            onClick={onClose}
            aria-label="Close comments"
          >
            ×
          </button>
        </header>

        <div className="bobbie-sheet-list">
          {loading ? (
            <p className="bobbie-sheet-empty">Loading comments…</p>
          ) : error ? (
            <p className="bobbie-sheet-empty">{error}</p>
          ) : comments.length === 0 ? (
            <p className="bobbie-sheet-empty">
              No comments yet. Use Leave a comment to add the first.
            </p>
          ) : (
            <ul>
              {comments.map((c) => (
                <li key={c.id} className="bobbie-sheet-item">
                  <div className="bobbie-sheet-item-meta">
                    <strong>{c.name}</strong>
                    <time dateTime={new Date(c.createdAt).toISOString()}>
                      {formatWhen(c.createdAt)}
                    </time>
                  </div>
                  <p>{c.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
