"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

const UPCOMING = ["Export to Notion artefacts page", "Export to Markdown"];
const MENU_WIDTH = 320;
const MENU_HEIGHT = 110;

/** Split button modeled on Jobbie's Shortlist control: Export PDF plus a menu of other formats. */
export function CvExportButton({
  label,
  disabled,
  exporting,
  onExportPdf,
}: {
  label: string;
  disabled: boolean;
  exporting: boolean;
  onExportPdf: () => void;
}) {
  const [position, setPosition] = useState<CSSProperties | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const off = disabled || exporting;
  const open = position !== null && !off;

  useEffect(() => {
    if (!open) return;
    const close = () => setPosition(null);
    const onDown = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close();
      toggle.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggleMenu() {
    if (open || !root.current) {
      setPosition(null);
      return;
    }
    const rect = root.current.getBoundingClientRect();
    const width = Math.min(MENU_WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8)) - rect.left;
    // A collapsed panel sits near the bottom of the window, so open upward there.
    const below = rect.bottom + MENU_HEIGHT + 8 <= window.innerHeight || rect.top < MENU_HEIGHT + 8;
    setPosition(below ? { left, width, top: "calc(100% + 4px)" } : { left, width, bottom: "calc(100% + 4px)" });
  }

  const button =
    "h-7 border border-charcoal bg-white text-xs font-semibold text-charcoal enabled:hover:bg-paper-soft disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div ref={root} role="group" aria-label={`Export ${label}`} className="relative inline-flex shrink-0">
      <button
        type="button"
        disabled={off}
        onClick={onExportPdf}
        aria-label={exporting ? `Exporting PDF of ${label}` : `Export PDF of ${label}`}
        className={`${button} rounded-l-[4px] px-2.5`}
      >
        {exporting ? "Exporting…" : "Export PDF"}
      </button>
      <button
        ref={toggle}
        type="button"
        disabled={off}
        onClick={toggleMenu}
        aria-label={`More export options for ${label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className={`${button} rounded-r-[4px] border-l-0 px-2`}
      >
        ▾
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={`Export options for ${label}`}
          style={position}
          className="absolute z-30 rounded-[4px] border border-paper-200 bg-white p-1 shadow-sm"
        >
          {UPCOMING.map((item) => (
            <button
              key={item}
              type="button"
              role="menuitem"
              disabled
              className="flex w-full cursor-not-allowed items-center justify-between gap-3 rounded-[4px] px-3 py-2 text-left text-sm font-semibold text-warm-500"
            >
              <span>{item}</span>
              <span className="shrink-0 rounded-full bg-paper-100 px-2 py-0.5 text-[11px] font-semibold text-warm-700">
                Coming soon
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
