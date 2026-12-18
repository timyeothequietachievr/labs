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
  /** Localhost admin: show delete controls. */
  allowDelete?: boolean;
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
function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" width="18" height="18">
      <path
        fill="currentColor"
        d="M9.75 3.75h4.5a.75.75 0 0 1 .75.75v1.5h3.75a.75.75 0 0 1 0 1.5h-.66l-.72 11.1A2.25 2.25 0 0 1 15.13 21H8.87a2.25 2.25 0 0 1-2.24-2.1l-.72-11.1H5.25a.75.75 0 0 1 0-1.5H9V4.5a.75.75 0 0 1 .75-.75Zm.75 2.25h3v.75h-3V6Zm-1.6 3.15.58 9h5.04l.58-9H8.9Z"
      />
    </svg>
  );
}

export function CommentSheet({
  open,
  onClose,
  refreshToken = 0,
  onOpened,
  allowDelete = false,
}: CommentSheetProps) {
  const [comments, setComments] = useState<BobbieComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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

  async function handleDelete(id: string) {
    if (!allowDelete || deletingId) return;
    const ok = window.confirm("Delete this comment permanently?");
    if (!ok) return;
    setDeletingId(id);
    setError(null);
    try {
      const res = await fetch("/api/bobbie/admin/comments", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Delete failed (${res.status})`);
      }
      setComments((list) => list.filter((c) => c.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete comment");
    } finally {
      setDeletingId(null);
    }
  }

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
                    <div className="bobbie-sheet-item-actions">
                      <time dateTime={new Date(c.createdAt).toISOString()}>
                        {formatWhen(c.createdAt)}
                      </time>
                      {allowDelete ? (
                        <button
                          type="button"
                          className="bobbie-sheet-delete"
                          onClick={() => void handleDelete(c.id)}
                          disabled={deletingId === c.id}
                          aria-label={`Delete comment from ${c.name}`}
                          title="Delete comment"
                        >
                          <TrashIcon />
                        </button>
                      ) : null}
                    </div>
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
