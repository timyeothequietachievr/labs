"use client";

import { useEffect, useState } from "react";
import { loadComments, type BobbieComment } from "./comments-store";

type CommentSheetProps = {
  open: boolean;
  onClose: () => void;
  /** Bump to re-read localStorage after a new comment. */
  refreshToken?: number;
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
export function CommentSheet({ open, onClose, refreshToken = 0 }: CommentSheetProps) {
  const [comments, setComments] = useState<BobbieComment[]>([]);

  useEffect(() => {
    if (!open) return;
    setComments(loadComments());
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
            <p>Notes left for Bobbie (saved on this device for now).</p>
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
          {comments.length === 0 ? (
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
