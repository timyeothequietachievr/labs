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
  const [submitted, setSubmitted] = useState(false);
  const nameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(() => nameRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [open]);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function handleClose() {
    setSubmitted(false);
    setName("");
    setMessage("");
    onCloseRef.current();
  }

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSubmitted(false);
        setName("");
        setMessage("");
        onCloseRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextName = name.trim();
    const nextMessage = message.trim();
    if (!nextName || !nextMessage) return;
    addComment({ name: nextName, message: nextMessage });
    setSubmitted(true);
    onSubmitted?.();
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
        <p>A quiet place for a note.</p>

        {submitted ? (
          <>
            <p className="bobbie-thanks">Thank you — your note is saved on this device.</p>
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
              />
            </div>
            <div className="bobbie-overlay-actions">
              <button type="button" className="bobbie-btn" onClick={handleClose}>
                Cancel
              </button>
              <button type="submit" className="bobbie-btn bobbie-btn-primary">
                Send
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
