"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ChangesFilterControl, ChangesList, useChangeGroups } from "@/components/cv-tool/ChangesList";
import { JdReview } from "@/components/cv-tool/JdReview";
import { KeywordPill, PriorityTitle } from "@/components/cv-tool/JdKeywordText";
import {
  boldKeywordsInMarkdown,
  keywordKey,
  unboldKeywordsInMarkdown,
  type CvKeyword,
  type KeywordPriority,
} from "@/lib/cv-tool/keywords";
import { CvMarkdown } from "@/lib/cv-tool/markdown";
import {
  clampKeywordsWidth,
  KEYWORDS_WIDTH_DEFAULT,
  KEYWORDS_WIDTH_MAX,
  KEYWORDS_WIDTH_MIN,
  readCvToolMemory,
  writeCvToolMemory,
} from "@/lib/cv-tool/memory";
import type { ChangesFilter } from "@/lib/cv-tool/change-groups";
import type { ChangeItem, QuestionItem, TailorResult } from "@/lib/cv-tool/types";

type ExportStatus = {
  wired: boolean;
  message: string;
};

function PaneToggle({
  open,
  label,
  onToggle,
}: {
  open: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[4px] text-charcoal hover:bg-white"
      aria-expanded={open}
      aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
      title={open ? `Collapse ${label}` : `Expand ${label}`}
      onClick={onToggle}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-90" : ""}`} fill="none">
        <path d="M6 3.5 11 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

function CopyIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
      <rect x="5.5" y="5.5" width="8" height="8" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10.5 5.5V3.7A1.2 1.2 0 0 0 9.3 2.5H3.7A1.2 1.2 0 0 0 2.5 3.7v5.6A1.2 1.2 0 0 0 3.7 10.5H5.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none">
      <path
        d="M10.6 2.9a1.4 1.4 0 0 1 2 2L5.3 12.2 2.5 13l.8-2.8 7.3-7.3Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M9.5 4l2.5 2.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function CvToolApp({
  email,
  notionStatus,
}: {
  email: string;
  notionStatus: ExportStatus;
}) {
  const [jdUrl, setJdUrl] = useState(
    "https://jobs.ashbyhq.com/lightspeedhq/878dbbdc-8977-4f8a-8040-431da25eb956",
  );
  const [jd, setJd] = useState("");
  const [sourceCv, setSourceCv] = useState("");
  const [baseline, setBaseline] = useState("");
  const [after, setAfter] = useState("");
  const [mode, setMode] = useState<"source" | "baseline" | "tailored">("source");
  const [changes, setChanges] = useState<ChangeItem[]>([]);
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [rejected, setRejected] = useState<string[]>([]);
  const [tailorMeta, setTailorMeta] = useState<TailorResult | null>(null);
  const [status, setStatus] = useState("");
  const [exportFormat, setExportFormat] = useState("notion");
  const [busy, setBusy] = useState(false);
  const [memoryReady, setMemoryReady] = useState(false);
  const [copiedAfter, setCopiedAfter] = useState(false);
  const [keywords, setKeywords] = useState<CvKeyword[]>([]);
  const [highlights, setHighlights] = useState<CvKeyword[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [jdEditing, setJdEditing] = useState(false);
  const [beforeOpen, setBeforeOpen] = useState(true);
  const [afterOpen, setAfterOpen] = useState(true);
  const [changesOpen, setChangesOpen] = useState(true);
  const [keywordsOpen, setKeywordsOpen] = useState(true);
  const [keywordsWidth, setKeywordsWidth] = useState(KEYWORDS_WIDTH_DEFAULT);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const [changesFilter, setChangesFilter] = useState<ChangesFilter>("all");
  const [editedCv, setEditedCv] = useState("");
  const [afterEditing, setAfterEditing] = useState(false);
  const [afterDraft, setAfterDraft] = useState("");
  const copiedTimer = useRef<number | null>(null);
  const keywordsRowRef = useRef<HTMLDivElement>(null);
  const keywordsDrag = useRef<{ startX: number; startWidth: number; maxWidth: number } | null>(null);

  const afterMarkdown = mode === "source" ? "" : after;
  const afterIsEdit = Boolean(editedCv) && after === editedCv;

  useLayoutEffect(() => {
    const saved = readCvToolMemory();
    if (saved) {
      setJdUrl(saved.jdUrl);
      setJd(saved.jd);
      setSourceCv(saved.sourceCv);
      setBaseline(saved.baseline);
      setAfter(saved.after);
      setMode(saved.mode);
      setChanges(saved.changes);
      setQuestions(saved.questions);
      setRejected(saved.rejected);
      setTailorMeta(saved.tailorMeta);
      setExportFormat(saved.exportFormat);
      setKeywords(saved.keywords);
      setHighlights(saved.highlights);
      setDismissed(saved.dismissed);
      setBeforeOpen(!saved.sourceCv.trim());
      setAfterOpen(true);
      setKeywordsOpen(saved.keywordsOpen);
      setKeywordsWidth(saved.keywordsWidth);
      setChangesFilter(saved.changesFilter);
      setEditedCv(saved.editedCv);
    }
    setMemoryReady(true);
  }, []);

  useEffect(() => {
    if (!memoryReady) return;
    writeCvToolMemory({
      jdUrl,
      jd,
      sourceCv,
      baseline,
      after,
      mode,
      changes,
      questions,
      rejected,
      tailorMeta,
      exportFormat,
      keywords,
      highlights,
      dismissed,
      keywordsOpen,
      keywordsWidth,
      changesFilter,
      editedCv,
    });
  }, [
    memoryReady,
    jdUrl,
    jd,
    sourceCv,
    baseline,
    after,
    mode,
    changes,
    questions,
    rejected,
    tailorMeta,
    exportFormat,
    keywords,
    highlights,
    dismissed,
    keywordsOpen,
    keywordsWidth,
    changesFilter,
    editedCv,
  ]);

  useEffect(() => {
    return () => {
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!memoryReady || !jd.trim()) return;
    void refreshKeywords(jd, jdUrl);
    // Restore keywords for a saved job description that predates the keyword library.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memoryReady]);

  const paneClass =
    "flex min-h-0 flex-col border border-paper-200 bg-paper-soft/80";

  const shownKeywordsWidth = dragWidth ?? keywordsWidth;

  function keywordsMaxWidth() {
    const row = keywordsRowRef.current?.clientWidth ?? 0;
    // Leave room for the drawer strip, the handle, and a readable job description.
    return Math.max(KEYWORDS_WIDTH_MIN, Math.min(KEYWORDS_WIDTH_MAX, row - 28 - 6 - 180));
  }

  function startKeywordsResize(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    keywordsDrag.current = {
      startX: event.clientX,
      startWidth: keywordsWidth,
      maxWidth: Math.max(keywordsWidth, keywordsMaxWidth()),
    };
    setDragWidth(keywordsWidth);
  }

  function moveKeywordsResize(event: React.PointerEvent<HTMLDivElement>) {
    const drag = keywordsDrag.current;
    if (!drag) return;
    const next = clampKeywordsWidth(drag.startWidth + event.clientX - drag.startX);
    setDragWidth(Math.min(next, drag.maxWidth));
  }

  function endKeywordsResize(event: React.PointerEvent<HTMLDivElement>) {
    if (!keywordsDrag.current) return;
    keywordsDrag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (dragWidth !== null) setKeywordsWidth(dragWidth);
    setDragWidth(null);
  }

  function nudgeKeywordsWidth(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 48 : 16;
    let next: number | null = null;
    if (event.key === "ArrowLeft") next = keywordsWidth - step;
    if (event.key === "ArrowRight") next = keywordsWidth + step;
    if (event.key === "Home") next = KEYWORDS_WIDTH_MIN;
    if (event.key === "End") next = keywordsMaxWidth();
    if (next === null) return;
    event.preventDefault();
    setKeywordsWidth(Math.min(clampKeywordsWidth(next), Math.max(keywordsWidth, keywordsMaxWidth())));
  }

  async function loadFixture(kind: "cv" | "jd") {
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch(`/api/cv-tool/fixture?kind=${kind}`);
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Could not load the fixture.");
        return;
      }
      if (kind === "cv") {
        setSourceCv(data.text);
        setEditedCv("");
        setAfterEditing(false);
        setBaseline("");
        setAfter("");
        setMode("source");
        setChanges([]);
        setQuestions([]);
        setTailorMeta(null);
        setStatus("Loaded Tim CV from the Project store.");
      } else {
        setJd(data.text);
        if (data.url) setJdUrl(data.url);
        setJdEditing(false);
        await refreshKeywords(data.text, data.url || jdUrl);
        setStatus("Loaded the sample Lightspeed job description.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function fetchJd() {
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/cv-tool/fetch-jd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: jdUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Job URL fetch failed.");
        return;
      }
      setJd(data.text);
      setJdEditing(false);
      await refreshKeywords(data.text, jdUrl);
      setStatus(data.message || "Fetched the job description from the URL.");
    } finally {
      setBusy(false);
    }
  }

  async function runBaseline() {
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/cv-tool/baseline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cv: editedCv.trim() ? editedCv : sourceCv }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Baseline failed.");
        return;
      }
      setBaseline(data.markdown);
      setAfter(
        keywords.length
          ? boldKeywordsInMarkdown(
              data.markdown,
              keywords.map((keyword) => keyword.text),
            )
          : data.markdown,
      );
      setMode("baseline");
      setChanges(data.changes || []);
      setQuestions(data.questions || []);
      setRejected(data.rejected || []);
      setTailorMeta(null);
      setBeforeOpen(false);
      setAfterOpen(true);
      setAfterEditing(false);
      setStatus(
        editedCv.trim()
          ? "Baseline ready from your saved After CV edit. This is the source of truth for any later tailor."
          : "Baseline ready. This is the source of truth for any later tailor.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function runTailor() {
    if (!baseline) {
      setStatus("Run the baseline first. Tailoring starts from that baseline.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/cv-tool/tailor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseline,
          jd,
          sourceCv,
          keywords: keywords.map((keyword) => keyword.text),
        }),
      });
      const data = (await res.json()) as TailorResult & { error?: string };
      if (!res.ok) {
        setStatus(data.error || "Tailor failed.");
        return;
      }
      setAfter(data.markdown);
      setMode("tailored");
      setChanges(data.changes || []);
      setQuestions(data.questions || []);
      setTailorMeta(data);
      setStatus(data.summary);
    } finally {
      setBusy(false);
    }
  }

  async function runExport() {
    const markdown = afterMarkdown || baseline;
    if (!markdown) {
      setStatus("Run the baseline before exporting.");
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/cv-tool/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: exportFormat,
          markdown,
          title: "CV baseline",
        }),
      });
      if (exportFormat === "markdown" || exportFormat === "pdf") {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setStatus(data.message || "Export failed.");
          return;
        }
        const blob = await res.blob();
        const href = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = href;
        link.download = exportFormat === "pdf" ? "cv-baseline.pdf" : "cv-baseline.md";
        link.click();
        URL.revokeObjectURL(href);
        setStatus(
          exportFormat === "pdf"
            ? "Downloaded the CV PDF."
            : "Downloaded Markdown.",
        );
        return;
      }
      const data = await res.json();
      setStatus(data.message || "Export did not complete.");
    } finally {
      setBusy(false);
    }
  }

  function applyKeywordMarks(nextKeywords: CvKeyword[], removed: string[] = []) {
    setAfter((current) => {
      if (!current) return current;
      const cleared = removed.length ? unboldKeywordsInMarkdown(current, removed) : current;
      return boldKeywordsInMarkdown(
        cleared,
        nextKeywords.map((keyword) => keyword.text),
      );
    });
  }

  async function refreshKeywords(nextJd: string, url: string) {
    if (!nextJd.trim()) {
      setKeywords([]);
      return;
    }
    const res = await fetch("/api/cv-tool/keywords", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, jd: nextJd, save: true }),
    });
    const data = await res.json();
    if (!res.ok) return;
    const nextKeywords = (data.keywords || []) as CvKeyword[];
    setKeywords(nextKeywords);
    setDismissed(Array.isArray(data.dismissed) ? data.dismissed : []);
    setHighlights(nextKeywords.filter((keyword) => keyword.source === "highlight"));
    applyKeywordMarks(nextKeywords);
    if (data.ambiguous && data.message) setStatus(data.message);
  }

  async function saveKeywords(nextKeywords: CvKeyword[], nextDismissed: string[], removed: string[] = []) {
    setKeywords(nextKeywords);
    setDismissed(nextDismissed);
    setHighlights(nextKeywords.filter((keyword) => keyword.source === "highlight"));
    applyKeywordMarks(nextKeywords, removed);
    const res = await fetch("/api/cv-tool/keywords", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: jdUrl,
        jd,
        keywords: nextKeywords,
        dismissed: nextDismissed,
        replace: true,
        save: true,
      }),
    });
    const data = await res.json();
    if (data.ambiguous && data.message) setStatus(data.message);
  }

  async function setKeywordPriority(text: string, priority: KeywordPriority | null) {
    const cleaned = text.replace(/\s+/g, " ").trim();
    if (!cleaned || !jd.toLowerCase().includes(cleaned.toLowerCase())) {
      setStatus("Highlight text that appears in the job description.");
      return;
    }
    const key = keywordKey(cleaned);
    if (!priority) {
      const nextKeywords = keywords.filter((keyword) => keywordKey(keyword.text) !== key);
      const nextDismissed = [...new Set([...dismissed, cleaned])];
      await saveKeywords(nextKeywords, nextDismissed, [cleaned]);
      setStatus(`Removed "${cleaned}" as a keyword.`);
      return;
    }
    const existing = keywords.find((keyword) => keywordKey(keyword.text) === key);
    const nextKeywords = existing
      ? keywords.map((keyword) =>
          keywordKey(keyword.text) === key
            ? { ...keyword, text: cleaned, priority, source: "highlight" as const }
            : keyword,
        )
      : [...keywords, { text: cleaned, priority, source: "highlight" as const }];
    const nextDismissed = dismissed.filter((item) => keywordKey(item) !== key);
    await saveKeywords(nextKeywords, nextDismissed);
    setStatus(priority === 1 ? `Saved "${cleaned}" as Priority 1.` : `Saved "${cleaned}" as Priority 2.`);
  }

  async function removeKeyword(text: string) {
    await setKeywordPriority(text, null);
  }

  function startAfterEdit() {
    setAfterDraft(afterMarkdown);
    setAfterEditing(true);
    setAfterOpen(true);
  }

  function cancelAfterEdit() {
    setAfterEditing(false);
    setAfterDraft("");
  }

  function saveAfterEdit() {
    const next = afterDraft.replace(/\r/g, "");
    if (!next.trim()) return;
    setAfter(next);
    setEditedCv(next);
    if (mode === "source") setMode("baseline");
    setAfterEditing(false);
    setAfterDraft("");
    setStatus("Saved your After CV edit. The next baseline run starts from this edited copy.");
  }

  function forgetAfterEdit() {
    setEditedCv("");
    setStatus("The next baseline run starts from the Before CV.");
  }

  async function copyAfterCv() {
    const text = afterMarkdown;
    if (!text) {
      setStatus("Run the baseline before copying the after CV.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAfter(true);
      setStatus("Copied the after CV.");
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopiedAfter(false), 1600);
    } catch {
      setStatus("The browser blocked copying the after CV.");
    }
  }

  function printAfter() {
    const markdown = afterMarkdown || baseline;
    if (!markdown) {
      setStatus("Run the baseline before printing.");
      return;
    }
    const win = window.open("", "_blank");
    if (!win) {
      setStatus("The browser blocked the print window.");
      return;
    }
    const html = markdown
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\n/g, "<br/>");
    win.document.write(
      `<html><head><title>CV print</title><style>body{font-family:Georgia,serif;padding:32px;line-height:1.45}strong{font-weight:700}</style></head><body>${html}</body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  }

  const changeGroups = useChangeGroups(after || baseline, changes, questions);

  return (
    <div className="labs-shell min-h-screen">
      <header className="border-b border-paper-200 bg-paper-soft/70 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow text-warm-500">Quiet Achiever · Labs</p>
            <h1 className="font-display text-2xl text-charcoal">CV tool</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs text-warm-500">{email}</p>
            <Link
              href="/cv-tool/keyword-prototypes"
              className="h-9 rounded-[4px] border border-charcoal px-3 text-sm font-semibold leading-9"
            >
              Prototypes
            </Link>
            <button
              type="button"
              className="h-9 rounded-[4px] border border-charcoal px-3 text-sm font-semibold"
              onClick={() => loadFixture("cv")}
              disabled={busy}
            >
              Load Tim CV
            </button>
            <button
              type="button"
              className="h-9 rounded-[4px] border border-charcoal px-3 text-sm font-semibold"
              onClick={() => loadFixture("jd")}
              disabled={busy}
            >
              Load sample JD
            </button>
            <button
              type="button"
              className="h-9 rounded-[4px] bg-ember px-3 text-sm font-semibold text-paper"
              onClick={runBaseline}
              disabled={busy}
            >
              Run baseline
            </button>
            <button
              type="button"
              className="h-9 rounded-[4px] bg-ink px-3 text-sm font-semibold text-paper disabled:opacity-50"
              onClick={runTailor}
              disabled={busy || !baseline}
            >
              Tailor from baseline
            </button>
            <label className="flex items-center gap-2 text-sm">
              Export
              <select
                className="h-9 rounded-[4px] border border-paper-200 bg-white px-2"
                value={exportFormat}
                onChange={(event) => setExportFormat(event.target.value)}
              >
                <option value="notion">Notion career page</option>
                <option value="pdf">PDF</option>
                <option value="markdown">Markdown</option>
              </select>
            </label>
            <button
              type="button"
              className="h-9 rounded-[4px] border border-charcoal px-3 text-sm font-semibold"
              onClick={runExport}
              disabled={busy}
            >
              Export
            </button>
            <button
              type="button"
              className="h-9 rounded-[4px] border border-charcoal px-3 text-sm font-semibold"
              onClick={printAfter}
            >
              Print view
            </button>
            <form action="/api/cv-tool/logout" method="post">
              <button type="submit" className="h-9 px-2 text-sm underline">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <p className="mt-2 text-sm text-warm-700">
          {status ||
            "Baseline first. Tailor is optional and starts from the baseline. Missing facts stay questions."}
        </p>
        <p className="mt-1 text-xs text-warm-500">
          Notion: {notionStatus.message} PDF download uses the ATS resume layout. Google Docs is not offered. Edits stay in this browser after reload.
        </p>
      </header>

      <div className="flex h-[calc(100vh-9rem)] items-stretch gap-0 p-3">
        <div className="grid min-h-0 min-w-0 flex-1 gap-3 lg:grid-cols-2">
        <section className={`${paneClass} h-full`}>
          <div className="border-b border-paper-200 px-3 py-2">
            <p className="eyebrow text-warm-500">Job description</p>
            <div className="mt-2 flex gap-2">
              <input
                className="h-9 min-w-0 flex-1 rounded-[4px] border border-paper-200 bg-white px-2 text-sm"
                value={jdUrl}
                onChange={(event) => setJdUrl(event.target.value)}
                placeholder="Job URL"
              />
              <button
                type="button"
                className="h-9 rounded-[4px] border border-charcoal px-2 text-sm font-semibold"
                onClick={fetchJd}
                disabled={busy}
              >
                Fetch
              </button>
            </div>
          </div>
          <div
            ref={keywordsRowRef}
            className="flex min-h-0 flex-1 flex-col md:flex-row"
            data-side-rail="review"
            data-keywords-open={keywordsOpen}
            style={{ "--kw-width": `${shownKeywordsWidth}px` } as CSSProperties}
          >
            <aside
              aria-label="Keywords"
              aria-hidden={!keywordsOpen}
              inert={!keywordsOpen}
              data-keywords-panel
              className={`min-h-0 shrink-0 overflow-hidden border-b border-paper-200 md:border-b-0 ${
                keywordsOpen ? "md:w-(--kw-width)" : "pointer-events-none opacity-0 max-md:hidden md:w-0"
              } ${dragWidth === null ? "md:transition-[width,opacity] md:duration-200 md:ease-out" : ""}`}
            >
              <div className="h-full overflow-auto p-3 md:w-(--kw-width)">
              <p className="eyebrow text-warm-500">Keywords</p>
              <p className="mt-3">
                <PriorityTitle priority={1} />
              </p>
              {keywords.filter((keyword) => keyword.priority === 1).length === 0 ? (
                <p className="mt-1 text-sm text-warm-500">No Priority 1 keywords yet.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {keywords
                    .filter((keyword) => keyword.priority === 1)
                    .map((keyword) => (
                      <li key={`p1-${keyword.text}`} className="flex items-center gap-1.5">
                        <KeywordPill
                          text={keyword.text}
                          priority={1}
                          onRemove={() => void removeKeyword(keyword.text)}
                        />
                        <button
                          type="button"
                          className="ml-auto h-6 shrink-0 rounded-[4px] border border-charcoal px-1.5 text-[11px] font-semibold"
                          onClick={() => void setKeywordPriority(keyword.text, 2)}
                        >
                          P2
                        </button>
                      </li>
                    ))}
                </ul>
              )}
              <p className="mt-4">
                <PriorityTitle priority={2} />
              </p>
              {keywords.filter((keyword) => keyword.priority === 2).length === 0 ? (
                <p className="mt-1 text-sm text-warm-500">No Priority 2 keywords yet.</p>
              ) : (
                <ul className="mt-1 space-y-1">
                  {keywords
                    .filter((keyword) => keyword.priority === 2)
                    .map((keyword) => (
                      <li key={`p2-${keyword.text}`} className="flex items-center gap-1.5">
                        <KeywordPill
                          text={keyword.text}
                          priority={2}
                          onRemove={() => void removeKeyword(keyword.text)}
                        />
                        <button
                          type="button"
                          className="ml-auto h-6 shrink-0 rounded-[4px] border border-charcoal px-1.5 text-[11px] font-semibold"
                          onClick={() => void setKeywordPriority(keyword.text, 1)}
                        >
                          P1
                        </button>
                      </li>
                    ))}
                </ul>
              )}
              </div>
            </aside>
            {keywordsOpen ? (
              <div
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize Keywords"
                aria-valuemin={KEYWORDS_WIDTH_MIN}
                aria-valuemax={KEYWORDS_WIDTH_MAX}
                aria-valuenow={shownKeywordsWidth}
                tabIndex={0}
                title="Drag to resize Keywords"
                data-keywords-resize
                className={`hidden w-1.5 shrink-0 cursor-col-resize touch-none outline-none transition-colors hover:bg-ember/40 focus-visible:bg-ember/40 md:block ${
                  dragWidth === null ? "bg-paper-200" : "bg-ember/60"
                }`}
                onPointerDown={startKeywordsResize}
                onPointerMove={moveKeywordsResize}
                onPointerUp={endKeywordsResize}
                onPointerCancel={endKeywordsResize}
                onKeyDown={nudgeKeywordsWidth}
              />
            ) : null}
            <button
              type="button"
              onClick={() => setKeywordsOpen((open) => !open)}
              className={`hidden w-7 shrink-0 flex-col items-center justify-center gap-2 border-r border-paper-200 text-warm-600 transition-colors hover:bg-ember/10 hover:text-ember md:flex ${
                keywordsOpen ? "bg-paper-100/90" : "bg-paper-soft/95"
              }`}
              title={keywordsOpen ? "Hide Keywords drawer" : "Show Keywords drawer"}
              aria-label={keywordsOpen ? "Hide Keywords drawer" : "Show Keywords drawer"}
              aria-expanded={keywordsOpen}
            >
              <span className="text-xs font-semibold" aria-hidden>
                {keywordsOpen ? "‹" : "›"}
              </span>
              <span
                className="text-[10px] font-semibold tracking-wider2 uppercase"
                style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
              >
                {keywordsOpen ? "Hide" : "Keywords"}
              </span>
            </button>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-paper-200 px-3 py-1">
                <button
                  type="button"
                  className="text-xs underline"
                  onClick={() => setJdEditing((value) => !value)}
                >
                  {jdEditing ? "Show formatted job description" : "Edit job description"}
                </button>
              </div>
              {jdEditing || !jd.trim() ? (
                <textarea
                  className="min-h-0 flex-1 resize-none bg-transparent p-3 font-reading text-[13px] leading-relaxed outline-none"
                  value={jd}
                  onChange={(event) => setJd(event.target.value)}
                  onBlur={() => {
                    setJdEditing(false);
                    void refreshKeywords(jd, jdUrl);
                  }}
                  placeholder="Fetch a URL, load the sample JD, or paste the job description."
                />
              ) : (
                <JdReview jd={jd} keywords={keywords} onKeywordPriority={setKeywordPriority} />
              )}
            </div>
          </div>
        </section>

        <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <section className={`${paneClass} ${beforeOpen ? "min-h-0 flex-1" : "shrink-0"}`}>
          <div className="flex items-center gap-1.5 border-b border-paper-200 px-3 py-2">
            <PaneToggle open={beforeOpen} label="Before CV" onToggle={() => setBeforeOpen((open) => !open)} />
            <p className="eyebrow text-warm-500">Before CV</p>
          </div>
          {beforeOpen ? (
            <>
              <label className="mt-2 block px-3 text-xs text-warm-500">
                Upload a .txt or .md CV
                <input
                  className="mt-1 block w-full text-xs"
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    setSourceCv(await file.text());
                    setEditedCv("");
                    setAfterEditing(false);
                    setBaseline("");
                    setAfter("");
                    setMode("source");
                    setBeforeOpen(true);
                  }}
                />
              </label>
              <textarea
                className="min-h-[12rem] flex-1 resize-none bg-transparent p-3 font-reading text-[13px] leading-relaxed outline-none"
                value={sourceCv}
                onChange={(event) => setSourceCv(event.target.value)}
                placeholder="Paste a CV, or load Tim CV from the Project store."
              />
            </>
          ) : null}
        </section>

        <section className={`${paneClass} ${afterOpen ? "min-h-0 flex-1" : "shrink-0"}`} data-panel="after-cv">
          <div className="border-b border-paper-200 px-3 py-2">
            <div className="flex items-center gap-1.5">
              <PaneToggle open={afterOpen} label="After CV" onToggle={() => setAfterOpen((open) => !open)} />
              <p className="eyebrow text-warm-500">
                After CV{" "}
                {afterIsEdit
                  ? "· your edit"
                  : mode === "tailored"
                    ? "· tailored"
                    : mode === "baseline"
                      ? "· baseline"
                      : ""}
              </p>
              <button
                type="button"
                className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-warm-500 hover:bg-white hover:text-charcoal disabled:opacity-40"
                onClick={copyAfterCv}
                disabled={!afterMarkdown}
                aria-label={copiedAfter ? "Copied after CV" : "Copy after CV"}
                title={copiedAfter ? "Copied" : "Copy after CV"}
              >
                <CopyIcon />
              </button>
              <button
                type="button"
                className={`inline-flex h-6 w-6 items-center justify-center rounded-[4px] hover:bg-white hover:text-charcoal disabled:opacity-40 ${
                  afterEditing ? "bg-white text-ember" : "text-warm-500"
                }`}
                onClick={startAfterEdit}
                disabled={!afterMarkdown || afterEditing}
                aria-label="Edit after CV"
                aria-pressed={afterEditing}
                title="Edit after CV"
              >
                <EditIcon />
              </button>
              {copiedAfter ? (
                <span className="text-xs font-semibold text-ember" role="status">
                  Copied
                </span>
              ) : null}
              {afterEditing ? (
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    className="h-7 rounded-[4px] border border-charcoal px-2.5 text-xs font-semibold text-charcoal"
                    onClick={cancelAfterEdit}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="h-7 rounded-[4px] bg-ember px-2.5 text-xs font-semibold text-paper disabled:opacity-50"
                    onClick={saveAfterEdit}
                    disabled={!afterDraft.trim()}
                  >
                    Save
                  </button>
                </div>
              ) : null}
            </div>
            {afterMarkdown || editedCv ? (
              <p className="mt-1 text-xs text-warm-700" data-baseline-input={editedCv ? "edited" : "before"}>
                Next baseline runs from{" "}
                <span className="font-semibold text-charcoal">
                  {editedCv ? "your saved After CV edit" : "the Before CV"}
                </span>
                {editedCv ? (
                  <>
                    {" · "}
                    <button type="button" className="underline hover:text-ember" onClick={forgetAfterEdit}>
                      Use the Before CV instead
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          {afterOpen ? (
            <div className="flex min-h-0 flex-1 flex-col">
              {afterEditing ? (
                <textarea
                  className="min-h-[12rem] flex-1 resize-none bg-white/60 p-3 font-mono text-[12.5px] leading-relaxed text-charcoal outline-none"
                  value={afterDraft}
                  onChange={(event) => setAfterDraft(event.target.value)}
                  aria-label="Edit after CV Markdown"
                  spellCheck
                  autoFocus
                />
              ) : afterMarkdown ? (
                <div className="min-h-0 flex-1 overflow-auto p-3" aria-label="After CV">
                  <CvMarkdown markdown={afterMarkdown} />
                </div>
              ) : (
                <p className="p-3 text-sm text-warm-500">Run the baseline to see the after CV.</p>
              )}
            </div>
          ) : null}
        </section>
        </div>
        </div>

        {changesOpen ? (
          <button
            type="button"
            onClick={() => setChangesOpen(false)}
            className="sticky top-0 z-20 flex h-[calc(100vh-7.5rem)] w-7 shrink-0 flex-col items-center justify-center gap-2 border-l border-paper-200 bg-paper-100/90 text-warm-600 transition-colors hover:bg-ember/10 hover:text-ember"
            title="Hide drawer"
            aria-label="Hide drawer"
            aria-expanded={true}
          >
            <span className="text-xs font-semibold" aria-hidden>
              ›
            </span>
            <span
              className="text-[10px] font-semibold tracking-wider2 uppercase"
              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
            >
              Hide
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setChangesOpen(true)}
            className="sticky top-0 z-20 flex h-[calc(100vh-7.5rem)] w-7 shrink-0 flex-col items-center justify-center gap-2 border-l border-paper-200 bg-paper-soft/95 text-warm-600 transition-colors hover:bg-ember/10 hover:text-ember"
            title="Show Changes drawer"
            aria-label="Show Changes drawer"
            aria-expanded={false}
          >
            <span className="text-xs font-semibold" aria-hidden>
              ‹
            </span>
            <span
              className="text-[10px] font-semibold tracking-wider2 uppercase"
              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
            >
              Changes
            </span>
          </button>
        )}

        <aside
          aria-hidden={!changesOpen}
          className={`flex min-h-[28rem] min-w-0 flex-col border border-paper-200 bg-paper-soft/80 ${
            changesOpen ? "w-[22rem] shrink-0" : "pointer-events-none w-0 overflow-hidden border-0 opacity-0"
          }`}
        >
          <div className="space-y-2 border-b border-paper-200 px-3 py-2">
            <p className="eyebrow text-warm-500">Changes</p>
            <ChangesFilterControl filter={changesFilter} counts={changeGroups.counts} onFilter={setChangesFilter} />
          </div>
          <div className="min-h-0 flex-1 space-y-4 overflow-auto p-3">
            {tailorMeta ? (
              <div className="border border-paper-200 bg-white/70 p-2 text-sm">
                <p className="font-semibold text-charcoal">
                  Score {tailorMeta.score.toFixed(1)} / 5
                </p>
                <p className="mt-1 text-xs text-warm-700">{tailorMeta.scoreNote}</p>
                <p className="mt-1 text-xs text-warm-700">
                  Fact check ({tailorMeta.factCheck.verdict}): {tailorMeta.factCheck.notes}
                </p>
              </div>
            ) : null}
            <ChangesList groups={changeGroups.groups} counts={changeGroups.counts} filter={changesFilter} />
            {changesFilter === "all" && rejected.length ? (
              <div>
                <p className="text-sm font-semibold text-charcoal">Not added</p>
                <ul className="mt-2 list-disc pl-4 text-xs text-warm-700">
                  {rejected.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {changesFilter === "all" && tailorMeta?.strengths.length ? (
              <div>
                <p className="text-sm font-semibold text-charcoal">Strengths</p>
                <ul className="mt-1 list-disc pl-4 text-xs text-warm-700">
                  {tailorMeta.strengths.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {changesFilter === "all" && tailorMeta?.gaps.length ? (
              <div>
                <p className="text-sm font-semibold text-charcoal">Gaps</p>
                <ul className="mt-1 list-disc pl-4 text-xs text-warm-700">
                  {tailorMeta.gaps.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
