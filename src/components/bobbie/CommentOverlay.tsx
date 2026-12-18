"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { addComment } from "./comments-store";

type CommentOverlayProps = {
  open: boolean;
  onClose: () => void;
  onSubmitted?: () => void;
};

export function CommentOverlay({ open, onClose, onSubmitted }: CommentOverlayProps) {
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => nameRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [open]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function resetForm() {
    setSubmitted(false);
    setSaving(false);
    setError(null);
    setName("");
    setMessage("");
    setWebsite("");
  }

  function handleClose() {
    resetForm();
    onCloseRef.current();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        resetForm();
        onCloseRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    const nextMessage = message.trim();
    if (!nextName || !nextMessage || saving) return;
    setSaving(true);
    setError(null);
    try {
      await addComment({
        name: nextName,
        message: nextMessage,
        website,
      });
      setSubmitted(true);
      onSubmitted?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save comment");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="bobbie-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bobbie-comment-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) handleClose();
      }}
    >
      <div className="bobbie-overlay-panel">
        <h2 id="bobbie-comment-title">Leave a comment</h2>

        {submitted ? (
          <>
            <p className="bobbie-thanks">Thank you — your note is saved.</p>
            <div className="bobbie-overlay-actions">
              <button type="button" className="bobbie-btn bobbie-btn-primary" onClick={handleClose}>
                Close
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="bobbie-field">
              <label htmlFor="bobbie-comment-name">Your name</label>
              <input
                ref={nameRef}
                id="bobbie-comment-name"
                name="name"
                autoComplete="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                disabled={saving}
              />
            </div>
            <div className="bobbie-field">
              <label htmlFor="bobbie-comment-message">Message</label>
              <textarea
                id="bobbie-comment-message"
                name="message"
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                required
                disabled={saving}
              />
            </div>
            {/* Honeypot — visually hidden; leave empty */}
            <div className="bobbie-hp" aria-hidden="true">
              <label htmlFor="bobbie-comment-website">Website</label>
              <input
                id="bobbie-comment-website"
                name="website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </div>
            {error ? <p className="bobbie-form-error">{error}</p> : null}
            <div className="bobbie-overlay-actions">
              <button type="button" className="bobbie-btn" onClick={handleClose} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="bobbie-btn bobbie-btn-primary" disabled={saving}>
                {saving ? "Sending…" : "Send"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
