"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ChangesFilterControl, ChangesList, useChangeGroups } from "@/components/cv-tool/ChangesList";
import { JdReview } from "@/components/cv-tool/JdReview";
import { CvLoader } from "@/components/cv-tool/CvLoader";
import { CvCompareModal } from "@/components/cv-tool/CvCompareModal";
import { CvExportButton } from "@/components/cv-tool/CvExportButton";
import { KeywordPill, PriorityTitle } from "@/components/cv-tool/JdKeywordText";
import {
  boldKeywordsInMarkdown,
  keywordKey,
  unboldKeywordsInMarkdown,
  type CvKeyword,
  type KeywordPriority,
} from "@/lib/cv-tool/keywords";
import { CvSectionView } from "@/components/cv-tool/CvSectionView";
import { CvMarkdown } from "@/lib/cv-tool/markdown";
import { formatJobDescription } from "@/lib/cv-tool/job-description-text";
import {
  locateEditedSection,
  locateSection,
  replaceSection,
  sectionDraft,
  type FocusItem,
  type SectionTarget,
} from "@/lib/cv-tool/section-focus";
import {
  clampKeywordsWidth,
  CV_TOOL_MEMORY_KEY,
  type CvReimport,
  KEYWORDS_WIDTH_DEFAULT,
  KEYWORDS_WIDTH_MAX,
  KEYWORDS_WIDTH_MIN,
  readCvToolMemory,
  writeCvToolMemory,
  type CvToolMemory,
} from "@/lib/cv-tool/memory";
import type { ChangesFilter } from "@/lib/cv-tool/change-groups";
import { BASELINE_LAYOUT, migrateSavedCvs } from "@/lib/cv-tool/baseline-migration";
import {
  applyProjectOnlyPreview,
  applyRolePreviewMarkdown,
  dropPreviewQuestions,
  isRolePreview,
  mergePreviewReview,
  previewMatches,
  type RolePreview,
} from "@/lib/cv-tool/role-preview";
import { reviewBaseline, reviewFingerprint } from "@/lib/cv-tool/review";
import type {
  BaselineResult,
  ChangeItem,
  ConfirmedReview,
  CvReview,
  QuestionItem,
  TailoredVersion,
  TailorResult,
} from "@/lib/cv-tool/types";

type ReviewedVersion = "baseline" | "tailored";

/** Font family declared in globals.css for the CV tool. */
const PRINT_FONT = "CV Atkinson Hyperlegible";

const VERSION_LABEL: Record<ReviewedVersion, string> = {
  baseline: "CV: Baseline edits",
  tailored: "CV: Tailored to JD",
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
  reimport = null,
}: {
  email: string;
  reimport?: CvReimport | null;
}) {
  const [jdUrl, setJdUrl] = useState(
    "https://jobs.ashbyhq.com/lightspeedhq/878dbbdc-8977-4f8a-8040-431da25eb956",
  );
  const [cvNotionUrl, setCvNotionUrl] = useState("");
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
  const [exporting, setExporting] = useState<ReviewedVersion | null>(null);
  const [busy, setBusy] = useState(false);
  const [memoryReady, setMemoryReady] = useState(false);
  const [keywords, setKeywords] = useState<CvKeyword[]>([]);
  const [highlights, setHighlights] = useState<CvKeyword[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [jdEditing, setJdEditing] = useState(false);
  const [beforeOpen, setBeforeOpen] = useState(true);
  const [afterOpen, setAfterOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(true);
  const [keywordsOpen, setKeywordsOpen] = useState(true);
  const [keywordsWidth, setKeywordsWidth] = useState(KEYWORDS_WIDTH_DEFAULT);
  const [dragWidth, setDragWidth] = useState<number | null>(null);
  const [changesFilter, setChangesFilter] = useState<ChangesFilter>("all");
  const [editedCv, setEditedCv] = useState("");
  const [editingVersion, setEditingVersion] = useState<ReviewedVersion | null>(null);
  const [afterDraft, setAfterDraft] = useState("");
  const [tailored, setTailored] = useState<TailoredVersion | null>(null);
  const [tailoredOpen, setTailoredOpen] = useState(false);
  const [baselineReviewed, setBaselineReviewed] = useState(false);
  const [baselineConfirmed, setBaselineConfirmed] = useState<ConfirmedReview[]>([]);
  const [focusedChange, setFocusedChange] = useState<(FocusItem & { version: ReviewedVersion; nonce: number }) | null>(null);
  const [sectionEdit, setSectionEdit] = useState<{ target: SectionTarget; source: string } | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [sourceEditing, setSourceEditing] = useState(false);
  const [copiedVersion, setCopiedVersion] = useState<ReviewedVersion | null>(null);
  const copiedTimer = useRef<number | null>(null);
  const rolePreview = useRef<RolePreview | null>(null);
  const keywordsRowRef = useRef<HTMLDivElement>(null);
  const keywordsDrag = useRef<{ startX: number; startWidth: number; maxWidth: number } | null>(null);

  const afterMarkdown = mode === "source" ? "" : after;
  const reviewedVersion: ReviewedVersion = mode === "tailored" && tailored ? "tailored" : "baseline";
  const reviewedMarkdown =
    reviewedVersion === "tailored" && tailored ? tailored.markdown : afterMarkdown;

  useLayoutEffect(() => {
    const stored = readCvToolMemory();
    const saved = stored ? migrateSavedCvs(stored) : null;
    if (stored && saved && (saved.after !== stored.after || saved.tailored?.markdown !== stored.tailored?.markdown)) {
      try {
        const backup = window.localStorage.getItem(CV_TOOL_MEMORY_KEY);
        if (backup) window.localStorage.setItem(`labs.cv-tool.memory.backup.layout-${BASELINE_LAYOUT}`, backup);
      } catch {
        // The update only rewrites headings and bold markers, so a full store does not block it.
      }
      setStatus(
        (stored.baselineLayout || 0) >= 2
          ? "Removed bold the tool had added to CV: Baseline edits, so it keeps the bold from CV: Original. Your edits were kept."
          : "Updated this CV's headings and bold to match CV: Original. Your edits were kept.",
      );
    }
    if (saved) {
      setJdUrl(saved.jdUrl);
      setCvNotionUrl(saved.cvNotionUrl || "");
      setJd(formatJobDescription(saved.jd));
      setSourceCv(saved.sourceCv);
      setBaseline(saved.baseline);
      setAfter(saved.after);
      setMode(saved.mode);
      setChanges(saved.changes);
      setQuestions(saved.questions);
      setRejected(saved.rejected);
      setTailorMeta(saved.tailorMeta);
      setKeywords(saved.keywords);
      setHighlights(saved.highlights);
      setDismissed(saved.dismissed);
      const restoredTailored = saved.mode === "tailored" && Boolean(saved.tailored) && !saved.legacyTailored;
      const restoredBaseline = !restoredTailored && saved.mode !== "source" && Boolean(saved.legacyTailored ? saved.baseline : saved.after);
      setBeforeOpen(!restoredTailored && !restoredBaseline);
      setAfterOpen(restoredBaseline);
      setKeywordsOpen(saved.keywordsOpen);
      setKeywordsWidth(saved.keywordsWidth);
      setChangesFilter(saved.changesFilter);
      setEditedCv(saved.editedCv);
      setTailored(saved.tailored);
      setTailoredOpen(restoredTailored);
      setBaselineReviewed(saved.baselineReviewed);
      setBaselineConfirmed(saved.baselineConfirmed);
      if (saved.legacyTailored) {
        // Older memory stored the tailored CV in the single After CV panel.
        const restored = saved.baseline;
        setAfter(restored);
        setTailorMeta(null);
        setRejected([]);
        if (restored) {
          const review = reviewBaseline(restored);
          setChanges(review.changes);
          setQuestions(review.questions);
          setBaselineReviewed(true);
        } else {
          setChanges([]);
          setQuestions([]);
        }
      }
    }
    setMemoryReady(true);
  }, []);

  useEffect(() => {
    if (!memoryReady) return;
    writeCvToolMemory({
      jdUrl,
      cvNotionUrl,
      jd,
      sourceCv,
      baseline,
      after,
      mode,
      changes,
      questions,
      rejected,
      tailorMeta,
      keywords,
      highlights,
      dismissed,
      keywordsOpen,
      keywordsWidth,
      changesFilter,
      editedCv,
      tailored,
      baselineReviewed,
      baselineConfirmed,
      baselineLayout: BASELINE_LAYOUT,
    });
  }, [
    memoryReady,
    jdUrl,
    cvNotionUrl,
    jd,
    sourceCv,
    baseline,
    after,
    mode,
    changes,
    questions,
    rejected,
    tailorMeta,
    keywords,
    highlights,
    dismissed,
    keywordsOpen,
    keywordsWidth,
    changesFilter,
    editedCv,
    tailored,
    baselineReviewed,
    baselineConfirmed,
  ]);

  useEffect(() => {
    if (!memoryReady) return;
    let cancelled = false;

    async function applyPreview() {
      try {
        const res = await fetch("/api/cv-tool/role-preview", { cache: "no-store" });
        if (!res.ok) return;
        const preview = (await res.json()) as unknown;
        if (!isRolePreview(preview) || cancelled) return;
        rolePreview.current = preview;
        const doneKey = `labs.cv-tool.role-preview.${preview.id}`;
        const revisionKey = preview.revision ? `${doneKey}.${preview.revision}` : "";
        const alreadyApplied = Boolean(window.localStorage.getItem(doneKey));
        if (alreadyApplied && (!revisionKey || window.localStorage.getItem(revisionKey))) return;
        const current = readCvToolMemory();
        if (!current?.after.trim()) return;
        if (!previewMatches(current.cvNotionUrl || "", current.after, preview)) return;
        if (reimport?.id && !window.localStorage.getItem(`labs.cv-tool.reimport.${reimport.id}`)) return;

        if (alreadyApplied) {
          const nextAfter = applyProjectOnlyPreview(current.after, preview);
          const nextBaseline = current.baseline ? applyProjectOnlyPreview(current.baseline, preview) : nextAfter;
          const nextEdited = current.editedCv ? applyProjectOnlyPreview(current.editedCv, preview) : nextAfter;
          setBaseline(nextBaseline);
          setAfter(nextAfter);
          setEditedCv(nextEdited);
          setQuestions(dropPreviewQuestions(current.questions, preview));
          if (revisionKey) window.localStorage.setItem(revisionKey, "done");
          setStatus(
            "Dollar value and standard questions now apply only to project bullets. Responsibility bullets keep their scale questions. The earlier backup was left as it was.",
          );
          return;
        }

        const backupKey = `labs.cv-tool.memory.backup.${preview.id}`;
        if (!window.localStorage.getItem(backupKey)) {
          const raw = window.localStorage.getItem(CV_TOOL_MEMORY_KEY);
          if (raw) window.localStorage.setItem(backupKey, raw);
        }

        const nextAfter = applyRolePreviewMarkdown(current.after, preview);
        const nextBaseline = current.baseline ? applyRolePreviewMarkdown(current.baseline, preview) : nextAfter;
        const nextEdited = current.editedCv ? applyRolePreviewMarkdown(current.editedCv, preview) : nextAfter;
        const held = mergePreviewReview(current.changes, current.questions, preview, current.baselineConfirmed);
        setBaseline(nextBaseline);
        setAfter(nextAfter);
        setEditedCv(nextEdited);
        setChanges(held.changes);
        setQuestions(held.questions);
        setMode("baseline");
        setBeforeOpen(false);
        setAfterOpen(true);
        setTailoredOpen(false);
        window.localStorage.setItem(doneKey, "done");
        if (revisionKey) window.localStorage.setItem(revisionKey, "done");
        setStatus(
          "Applied the proposed Telstra Health, ROI and GraysOnline rewrites for review. The previous baseline was saved as a backup. IDP wording was left as it was.",
        );
      } catch {
        // The saved CV stays as it is if the one-off preview cannot be read.
      }
    }

    void applyPreview();
    return () => {
      cancelled = true;
    };
  }, [memoryReady, reimport?.id]);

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

  function clearGeneratedVersions() {
    setFocusedChange(null);
    setSectionEdit(null);
    setEditedCv("");
    setEditingVersion(null);
    setAfterDraft("");
    setBaseline("");
    setAfter("");
    setMode("source");
    setChanges([]);
    setQuestions([]);
    setRejected([]);
    setTailorMeta(null);
    setTailored(null);
    setBeforeOpen(true);
    setAfterOpen(false);
    setTailoredOpen(false);
    setBaselineReviewed(false);
    setBaselineConfirmed([]);
  }

  const reimportId = reimport?.id;
  const reimportUrl = reimport?.url;
  useEffect(() => {
    if (!memoryReady || !reimportId || !reimportUrl) return;
    const doneKey = `labs.cv-tool.reimport.${reimportId}`;
    const backupKey = `labs.cv-tool.memory.backup.${reimportId}`;
    let cancelled = false;

    async function post(path: string, body: unknown) {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not reimport the CV.");
      return data;
    }

    async function refresh() {
      let previous: string | null = null;
      let started = false;
      try {
        if (window.localStorage.getItem(doneKey)) return;
        previous = window.localStorage.getItem(backupKey);
        if (previous === null) {
          previous = window.localStorage.getItem(CV_TOOL_MEMORY_KEY) || "";
          window.localStorage.setItem(backupKey, previous);
        }
        started = true;
        setBusy(true);
        setSourceCv("");
        clearGeneratedVersions();
        setCvNotionUrl(reimportUrl!);
        setStatus("Cleared CV: Original. Reimporting the CV from Notion…");

        const imported = await post("/api/cv-tool/fetch-cv", { url: reimportUrl });
        if (cancelled) return;
        if (typeof imported.text !== "string" || !imported.text.trim()) {
          throw new Error("No CV text was found in Notion.");
        }
        setSourceCv(imported.text);
        setStatus("Reimported the CV from Notion. Running the baseline…");

        const result = (await post("/api/cv-tool/baseline", { cv: imported.text })) as BaselineResult & {
          error?: string;
        };
        if (cancelled) return;
        if (!result.markdown?.trim()) throw new Error("The baseline did not create a CV.");
        setBaseline(result.markdown);
        setAfter(result.markdown);
        setMode("baseline");
        setChanges(result.changes || []);
        setQuestions(result.questions || []);
        setRejected(result.rejected || []);
        setBeforeOpen(false);
        setAfterOpen(true);
        setTailoredOpen(false);
        window.localStorage.setItem(doneKey, "done");
        setStatus("Reimported the CV from Notion and ran the baseline. The previous CV was saved as a backup.");
      } catch (error) {
        if (cancelled) return;
        if (started && previous) {
          try {
            const old = JSON.parse(previous) as Partial<CvToolMemory>;
            setSourceCv(old.sourceCv || "");
            setCvNotionUrl(old.cvNotionUrl || "");
            setBaseline(old.baseline || "");
            setAfter(old.after || "");
            setMode(old.mode || "source");
            setChanges(old.changes || []);
            setQuestions(old.questions || []);
            setRejected(old.rejected || []);
            setTailorMeta(old.tailorMeta || null);
            setEditedCv(old.editedCv || "");
            setTailored(old.tailored || null);
            setBaselineReviewed(Boolean(old.baselineReviewed));
            setBaselineConfirmed(old.baselineConfirmed || []);
            const tailoredRestored = old.mode === "tailored" && Boolean(old.tailored);
            const baselineRestored = !tailoredRestored && old.mode !== "source" && Boolean(old.after);
            setBeforeOpen(!tailoredRestored && !baselineRestored);
            setAfterOpen(baselineRestored);
            setTailoredOpen(tailoredRestored);
          } catch {
            // The backup remains in browser storage.
          }
        }
        const message = error instanceof Error ? error.message : "Could not reimport the CV.";
        setStatus(`${message} ${started ? "The previous CV was restored." : "The saved CV was kept."} Reload to try again.`);
      } finally {
        if (!cancelled && started) setBusy(false);
      }
    }

    void refresh();
    return () => {
      cancelled = true;
    };
    // Run once when the saved browser session is restored.
  }, [memoryReady, reimportId, reimportUrl]);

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
        clearGeneratedVersions();
        setStatus("Loaded Tim CV from the Project store.");
      } else {
        setJd(formatJobDescription(data.text));
        if (data.url) setJdUrl(data.url);
        setJdEditing(false);
        await refreshKeywords(formatJobDescription(data.text), data.url || jdUrl);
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
      const text = formatJobDescription(data.text);
      setJd(text);
      setJdEditing(false);
      await refreshKeywords(text, jdUrl);
      setStatus(data.message || "Fetched the job description from the URL.");
    } catch {
      setStatus("Job URL fetch failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function requestReview(
    version: ReviewedVersion,
    markdown: string,
  ): Promise<CvReview & { meta?: TailorResult }> {
    const res = await fetch("/api/cv-tool/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version,
        markdown,
        baseline,
        jd,
        sourceCv,
        keywords: keywords.map((keyword) => keyword.text),
        confirmed: version === "tailored" ? tailored?.confirmed || [] : baselineConfirmed,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not check the saved CV.");
    return data;
  }

  function remainingStatus(version: ReviewedVersion, review: CvReview) {
    const count = review.changes.length + review.questions.length;
    return count
      ? `Saved ${VERSION_LABEL[version]} and checked it again. ${count} ${count === 1 ? "change remains" : "changes remain"}.`
      : `Saved ${VERSION_LABEL[version]} and checked it again. No changes remain.`;
  }

  async function saveAndReview(version: ReviewedVersion, markdown: string) {
    setBusy(true);
    setStatus("");
    try {
      const review = await requestReview(version, markdown);
      let heldChanges = review.changes;
      let heldQuestions = review.questions;
      if (version === "baseline") {
        const preview = rolePreview.current;
        const held =
          preview && previewMatches(cvNotionUrl, markdown, preview)
            ? mergePreviewReview(review.changes, review.questions, preview, review.confirmed)
            : { changes: review.changes, questions: review.questions };
        heldChanges = held.changes;
        heldQuestions = preview ? dropPreviewQuestions(held.questions, preview) : held.questions;
        setAfter(markdown);
        setBaseline(markdown);
        setEditedCv(markdown);
        setChanges(heldChanges);
        setQuestions(heldQuestions);
        setRejected([]);
        setTailorMeta(null);
        setBaselineReviewed(true);
        setBaselineConfirmed(review.confirmed);
      } else {
        setTailored({
          markdown,
          changes: review.changes,
          questions: review.questions,
          confirmed: review.confirmed,
          meta: review.meta || null,
          reviewed: true,
        });
      }
      setMode(version);
      setEditingVersion(null);
      setSectionEdit(null);
      setAfterDraft("");
      setStatus(
        remainingStatus(
          version,
          version === "baseline" ? { ...review, changes: heldChanges, questions: heldQuestions } : review,
        ),
      );
      return true;
    } catch (error) {
      setStatus(
        `${error instanceof Error ? error.message : "Could not check the saved CV."} Your edit is still open in the editor.`,
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function runBaseline() {
    if (!sourceCv.trim()) {
      setStatus("Load or paste a CV into CV: Original before running the baseline.");
      return;
    }
    if (editedCv.trim()) {
      setBeforeOpen(false);
      setAfterOpen(true);
      setTailoredOpen(false);
      await saveAndReview("baseline", editedCv);
      return;
    }
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/cv-tool/baseline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cv: sourceCv }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus(data.error || "Baseline failed.");
        return;
      }
      setBaseline(data.markdown);
      setAfter(data.markdown);
      setMode("baseline");
      setChanges(data.changes || []);
      setQuestions(data.questions || []);
      setRejected(data.rejected || []);
      setTailorMeta(null);
      setBaselineReviewed(false);
      setBaselineConfirmed([]);
      setBeforeOpen(false);
      setAfterOpen(true);
      setTailoredOpen(false);
      setEditingVersion(null);
      setSectionEdit(null);
      setFocusedChange(null);
      setStatus("Baseline ready. This is the source of truth for any later tailor.");
    } finally {
      setBusy(false);
    }
  }

  async function runTailor() {
    if (!baseline.trim() || !afterMarkdown.trim()) {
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
      if (!data.markdown) {
        setStatus(data.summary || "Tailor did not create a CV.");
        return;
      }
      const carriedQuestions = questions.filter(
        (question) => !data.questions.some((item) => item.id === question.id),
      );
      setTailored({
        markdown: data.markdown,
        changes: [
          ...changes.filter((change) => change.bucket === "check"),
          ...(data.changes || []),
        ],
        questions: [...carriedQuestions, ...(data.questions || [])],
        confirmed: baselineConfirmed,
        meta: data,
        reviewed: false,
      });
      setMode("tailored");
      setTailoredOpen(true);
      setAfterOpen(false);
      setBeforeOpen(false);
      setEditingVersion(null);
      setSectionEdit(null);
      setFocusedChange(null);
      setStatus(data.summary);
    } finally {
      setBusy(false);
    }
  }

  async function exportPdf(version: ReviewedVersion) {
    const markdown = version === "tailored" ? tailored?.markdown || "" : afterMarkdown;
    if (!markdown.trim()) return;
    const label = VERSION_LABEL[version];
    setBusy(true);
    setExporting(version);
    setStatus("");
    try {
      const res = await fetch("/api/cv-tool/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          format: "pdf",
          markdown,
          title: version === "tailored" ? "CV tailored to JD" : "CV baseline",
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setStatus(data.message || data.error || `Could not export ${label} as a PDF.`);
        return;
      }
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `cv-${version}.pdf`;
      link.click();
      URL.revokeObjectURL(href);
      setStatus(`Downloaded ${label} as a PDF.`);
    } catch {
      setStatus(`Could not export ${label} as a PDF. Try again.`);
    } finally {
      setExporting(null);
      setBusy(false);
    }
  }

  // Keyword bold belongs only to CV: Tailored to JD.
  function applyKeywordMarks(
    nextKeywords: CvKeyword[],
    removed: string[] = [],
    preserveSaved = false,
  ) {
    const mark = (current: string) => {
      const cleared = removed.length ? unboldKeywordsInMarkdown(current, removed, baseline) : current;
      return boldKeywordsInMarkdown(
        cleared,
        nextKeywords.map((keyword) => keyword.text),
      );
    };
    setTailored((current) => {
      if (!current || (preserveSaved && current.reviewed)) return current;
      return { ...current, markdown: mark(current.markdown) };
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
    applyKeywordMarks(nextKeywords, [], true);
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

  function expandVersion(version: "source" | ReviewedVersion) {
    setBeforeOpen(version === "source");
    setAfterOpen(version === "baseline");
    setTailoredOpen(version === "tailored");
    if (version === "tailored" && tailored) setMode("tailored");
    if (version === "baseline" && afterMarkdown) setMode("baseline");
  }

  function startVersionEdit(version: ReviewedVersion) {
    if (editingVersion && editingVersion !== version) {
      setStatus(`Save or cancel your edit to ${VERSION_LABEL[editingVersion]} first.`);
      return;
    }
    setAfterDraft(version === "tailored" ? tailored?.markdown || "" : afterMarkdown);
    setEditingVersion(version);
    setMode(version);
    expandVersion(version);
  }

  function showChangeSection(item: FocusItem) {
    const version = reviewedVersion;
    if (editingVersion) {
      if (sectionEdit && focusedChange && editingVersion === version && focusedChange.id === item.id) {
        setFocusedChange({ ...focusedChange, nonce: focusedChange.nonce + 1 });
      } else {
        setStatus(`Save or cancel your edit to ${VERSION_LABEL[editingVersion]} first.`);
      }
      return;
    }
    if (!reviewedMarkdown) return;
    expandVersion(version);
    setFocusedChange((current) => ({ ...item, version, nonce: (current?.nonce || 0) + 1 }));
  }

  function startSectionEdit(version: ReviewedVersion) {
    if (!focusedChange || focusedChange.version !== version || busy) return;
    if (editingVersion) {
      setStatus(`Save or cancel your edit to ${VERSION_LABEL[editingVersion]} first.`);
      return;
    }
    const markdown = version === "tailored" ? tailored?.markdown || "" : afterMarkdown;
    const target = locateSection(markdown, focusedChange.section, focusedChange.id);
    setSectionEdit({ target, source: markdown });
    setAfterDraft(sectionDraft(markdown, target));
    setEditingVersion(version);
    setMode(version);
  }

  function cancelAfterEdit() {
    setEditingVersion(null);
    setSectionEdit(null);
    setAfterDraft("");
  }

  function saveAfterEdit() {
    if (!editingVersion || busy) return;
    if (sectionEdit) {
      const version = editingVersion;
      const current = version === "tailored" ? tailored?.markdown || "" : afterMarkdown;
      const target = sectionEdit.target;
      if (current !== sectionEdit.source) {
        setStatus("This CV changed while you were editing the section. Cancel and open the section again.");
        return;
      }
      const next = replaceSection(current, target, afterDraft);
      if (!next.trim()) return;
      const draft = afterDraft;
      void saveAndReview(version, next).then((saved) => {
        if (!saved) return;
        const { section } = locateEditedSection(current, target, next, draft);
        setFocusedChange((focus) =>
          focus && focus.version === version ? { ...focus, section, detail: "" } : focus,
        );
      });
      return;
    }
    const next = afterDraft.replace(/\r/g, "");
    if (!next.trim()) return;
    void saveAndReview(editingVersion, next);
  }

  function confirmReviewItem(id: string) {
    const version = reviewedVersion;
    const markdown = reviewedMarkdown;
    const list =
      version === "tailored" && tailored
        ? { changes: tailored.changes, questions: tailored.questions, confirmed: tailored.confirmed }
        : { changes, questions, confirmed: baselineConfirmed };
    const item =
      list.changes.find((change) => change.id === id) ||
      list.questions.find((question) => question.id === id);
    if (!item) return;
    const confirmed = [
      ...list.confirmed.filter((entry) => entry.id !== id),
      { id, fingerprint: reviewFingerprint(markdown, item) },
    ];
    const nextChanges = list.changes.filter((change) => change.id !== id);
    const nextQuestions = list.questions.filter((question) => question.id !== id);
    if (version === "tailored") {
      setTailored((current) =>
        current
          ? { ...current, changes: nextChanges, questions: nextQuestions, confirmed }
          : current,
      );
    } else {
      setChanges(nextChanges);
      setQuestions(nextQuestions);
      setBaselineConfirmed(confirmed);
    }
    setFocusedChange((focus) =>
      focus && focus.version === version && focus.id === id ? { ...focus, bucket: "done" } : focus,
    );
    const count = nextChanges.filter((change) => change.bucket !== "done").length + nextQuestions.length;
    setStatus(
      count
        ? `Marked as reviewed in ${VERSION_LABEL[version]}. ${count} ${count === 1 ? "change remains" : "changes remain"}.`
        : `Marked as reviewed in ${VERSION_LABEL[version]}. No changes remain.`,
    );
  }

  function forgetAfterEdit() {
    setEditedCv("");
    setStatus("The next baseline run starts from CV: Original.");
  }

  async function copyVersion(version: ReviewedVersion) {
    const text = version === "tailored" ? tailored?.markdown || "" : afterMarkdown;
    if (!text) {
      setStatus(`There is no ${VERSION_LABEL[version]} to copy yet.`);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedVersion(version);
      setStatus(`Copied ${VERSION_LABEL[version]}.`);
      if (copiedTimer.current) window.clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopiedVersion(null), 1600);
    } catch {
      setStatus(`The browser blocked copying ${VERSION_LABEL[version]}.`);
    }
  }

  function printAfter() {
    const markdown = reviewedMarkdown || baseline;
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
    const faces: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          if (rule instanceof CSSFontFaceRule && rule.style.getPropertyValue("font-family").includes(PRINT_FONT)) {
            faces.push(rule.cssText);
          }
        }
      } catch {
        // Stylesheets from other origins cannot be read and hold none of these fonts.
      }
    }
    win.document.write(
      `<html><head><title>CV print</title><style>${faces.join("")}body{font-family:"${PRINT_FONT}",sans-serif;padding:32px;line-height:1.45}strong{font-weight:700}</style></head><body>${html}</body></html>`,
    );
    win.document.close();
    win.focus();
    void Promise.all([win.document.fonts.load(`16px "${PRINT_FONT}"`), win.document.fonts.load(`bold 16px "${PRINT_FONT}"`)])
      .catch(() => undefined)
      .then(() => win.print());
  }

  const showingTailored = reviewedVersion === "tailored" && tailored !== null;
  const noReviewedVersion =
    beforeOpen || (tailoredOpen && !tailored) || (afterOpen && !afterMarkdown);
  const shownChanges = useMemo(
    () => (noReviewedVersion ? [] : showingTailored && tailored ? tailored.changes : changes),
    [noReviewedVersion, showingTailored, tailored, changes],
  );
  const shownQuestions = useMemo(
    () => (noReviewedVersion ? [] : showingTailored && tailored ? tailored.questions : questions),
    [noReviewedVersion, showingTailored, tailored, questions],
  );
  const shownTailorMeta = noReviewedVersion ? null : showingTailored && tailored ? tailored.meta : tailorMeta;
  const shownReviewed = showingTailored && tailored ? tailored.reviewed : baselineReviewed;
  const changeGroups = useChangeGroups(
    showingTailored && tailored ? tailored.markdown : after || baseline,
    shownChanges,
    shownQuestions,
  );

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
          PDF download uses the ATS resume layout. Google Docs is not offered. Edits stay in this browser after reload.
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
                  className="min-h-0 flex-1 resize-none bg-transparent p-3 font-reading text-[15px] leading-relaxed outline-none"
                  value={jd}
                  onChange={(event) => setJd(event.target.value)}
                  onBlur={() => {
                    const text = formatJobDescription(jd);
                    if (text !== jd) setJd(text);
                    setJdEditing(false);
                    void refreshKeywords(text, jdUrl);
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
            <PaneToggle open={beforeOpen} label="CV: Original" onToggle={() => {
              if (beforeOpen) setBeforeOpen(false);
              else expandVersion("source");
            }} />
            <p className="eyebrow normal-case tracking-normal text-warm-500">CV: Original</p>
            {beforeOpen && /^#{1,6}\s+\S/m.test(sourceCv) ? (
              <button
                type="button"
                className="ml-auto text-xs underline"
                disabled={busy}
                onClick={() => setSourceEditing((value) => !value)}
              >
                {sourceEditing ? "Show formatted CV" : "Edit original"}
              </button>
            ) : null}
          </div>
          {beforeOpen ? (
            <>
              <CvLoader
                notionUrl={cvNotionUrl}
                onNotionUrl={setCvNotionUrl}
                busy={busy || editingVersion !== null}
                onBusy={setBusy}
                onLoad={(text, message) => {
                  setSourceCv(text);
                  setSourceEditing(false);
                  clearGeneratedVersions();
                  setBeforeOpen(true);
                  setStatus(message);
                }}
              />
              {!sourceEditing && /^#{1,6}\s+\S/m.test(sourceCv) ? (
                <div className="min-h-[12rem] flex-1 overflow-auto p-3" aria-label="CV: Original">
                  <CvMarkdown markdown={sourceCv} />
                </div>
              ) : (
                <textarea
                  className="min-h-[12rem] flex-1 resize-none bg-transparent p-3 font-reading text-[15px] leading-relaxed outline-none"
                  aria-label="CV: Original"
                  value={sourceCv}
                  readOnly={busy}
                  onChange={(event) => {
                    setSourceCv(event.target.value);
                    setSourceEditing(true);
                  }}
                  placeholder="Paste a CV, or load Tim CV from the Project store."
                />
              )}
            </>
          ) : null}
        </section>

        {(["baseline", "tailored"] as const).map((version) => {
          const label = VERSION_LABEL[version];
          const markdown = version === "tailored" ? tailored?.markdown || "" : afterMarkdown;
          const open = version === "tailored" ? tailoredOpen : afterOpen;
          const editing = editingVersion === version;
          const copied = copiedVersion === version;
          const selected = Boolean(markdown) && reviewedVersion === version;
          return (
            <section
              key={version}
              className={`${paneClass} ${open ? "min-h-0 flex-1" : "shrink-0"} ${selected ? "ring-1 ring-warm-500" : ""}`}
              data-panel={version === "tailored" ? "tailored-cv" : "after-cv"}
              data-reviewing={selected ? "true" : "false"}
            >
              <div className="border-b border-paper-200 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <PaneToggle
                    open={open}
                    label={label}
                    onToggle={() => {
                      if (!open) expandVersion(version);
                      else if (version === "tailored") setTailoredOpen(false);
                      else setAfterOpen(false);
                    }}
                  />
                  <p className="eyebrow normal-case tracking-normal text-warm-500">{label}</p>
                  <button
                    type="button"
                    className={`h-7 shrink-0 rounded-[4px] px-2.5 text-xs font-semibold text-paper disabled:cursor-not-allowed disabled:opacity-50 ${
                      version === "baseline" ? "bg-ember" : "bg-ink"
                    }`}
                    onClick={(event) => {
                      event.stopPropagation();
                      if (version === "baseline") void runBaseline();
                      else void runTailor();
                    }}
                    disabled={
                      busy ||
                      editingVersion !== null ||
                      (version === "baseline"
                        ? !sourceCv.trim()
                        : !baseline.trim() || !afterMarkdown.trim())
                    }
                  >
                    {version === "baseline" ? "Run baseline" : "Tailor from baseline"}
                  </button>
                  {version === "tailored" ? (
                    <button
                      type="button"
                      className="h-7 shrink-0 rounded-[4px] border border-charcoal bg-white px-2.5 text-xs font-semibold text-charcoal hover:bg-paper-soft disabled:cursor-not-allowed disabled:opacity-50"
                      aria-haspopup="dialog"
                      disabled={!afterMarkdown.trim() && !tailored?.markdown.trim()}
                      onClick={(event) => {
                        event.stopPropagation();
                        setCompareOpen(true);
                      }}
                    >
                      Compare...
                    </button>
                  ) : null}
                  <CvExportButton
                    label={label}
                    disabled={!markdown.trim() || (busy && exporting !== version)}
                    exporting={exporting === version}
                    onExportPdf={() => void exportPdf(version)}
                  />
                  <button
                    type="button"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-warm-500 hover:bg-white hover:text-charcoal disabled:opacity-40"
                    onClick={() => void copyVersion(version)}
                    disabled={!markdown}
                    aria-label={copied ? `Copied ${label}` : `Copy ${label}`}
                    title={copied ? "Copied" : `Copy ${label}`}
                  >
                    <CopyIcon />
                  </button>
                  <button
                    type="button"
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-[4px] hover:bg-white hover:text-charcoal disabled:opacity-40 ${
                      editing ? "bg-white text-ember" : "text-warm-500"
                    }`}
                    onClick={() => startVersionEdit(version)}
                    disabled={!markdown || editing || busy}
                    aria-label={`Edit ${label}`}
                    aria-pressed={editing}
                    title={`Edit ${label}`}
                  >
                    <EditIcon />
                  </button>
                  {copied ? (
                    <span className="text-xs font-semibold text-ember" role="status">
                      Copied
                    </span>
                  ) : null}
                  {editing && !sectionEdit ? (
                    <div className="ml-auto flex items-center gap-1.5">
                      <button
                        type="button"
                        className="h-7 rounded-[4px] border border-charcoal px-2.5 text-xs font-semibold text-charcoal disabled:opacity-50"
                        onClick={cancelAfterEdit}
                        disabled={busy}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="h-7 rounded-[4px] bg-ember px-2.5 text-xs font-semibold text-paper disabled:opacity-50"
                        onClick={saveAfterEdit}
                        disabled={!afterDraft.trim() || busy}
                      >
                        Save
                      </button>
                    </div>
                  ) : null}
                </div>
                {version === "baseline" && (afterMarkdown || editedCv) ? (
                  <p className="mt-1 text-xs text-warm-700" data-baseline-input={editedCv ? "edited" : "before"}>
                    Next baseline runs from{" "}
                    <span className="font-semibold text-charcoal">
                      {editedCv ? "your saved CV: Baseline edits" : "CV: Original"}
                    </span>
                    {editedCv ? (
                      <>
                        {" · "}
                        <button type="button" className="underline hover:text-ember" onClick={forgetAfterEdit}>
                          Use CV: Original instead
                        </button>
                      </>
                    ) : null}
                  </p>
                ) : null}
                {version === "tailored" && tailored ? (
                  <p className="mt-1 text-xs text-warm-700">
                    Starts from CV: Baseline edits.
                  </p>
                ) : null}
              </div>
              {open ? (
                <div className="flex min-h-0 flex-1 flex-col">
                  {editing && !sectionEdit ? (
                    <textarea
                      className="min-h-[12rem] flex-1 resize-none bg-white/60 p-3 font-mono text-[14.5px] leading-relaxed text-charcoal outline-none"
                      value={afterDraft}
                      onChange={(event) => setAfterDraft(event.target.value)}
                      aria-label={`Edit ${label} Markdown`}
                      spellCheck
                      autoFocus
                      readOnly={busy}
                    />
                  ) : markdown ? (
                    <CvSectionView
                      markdown={markdown}
                      label={label}
                      focus={focusedChange?.version === version ? focusedChange : null}
                      changes={shownChanges}
                      questions={shownQuestions}
                      editing={editing && sectionEdit !== null}
                      draft={afterDraft}
                      busy={busy}
                      onEdit={() => startSectionEdit(version)}
                      onDraft={setAfterDraft}
                      onSave={saveAfterEdit}
                      onCancel={cancelAfterEdit}
                    />
                  ) : (
                    <p className="p-3 text-sm text-warm-500">
                      {version === "tailored"
                        ? "Tailor from baseline to create this version."
                        : "Run the baseline to create this version."}
                    </p>
                  )}
                </div>
              ) : null}
            </section>
          );
        })}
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
          data-changes-version={beforeOpen ? "source" : tailoredOpen ? "tailored" : afterOpen ? "baseline" : reviewedVersion}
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
            {shownTailorMeta ? (
              <div className="border border-paper-200 bg-white/70 p-2 text-sm">
                <p className="font-semibold text-charcoal">
                  Score {shownTailorMeta.score.toFixed(1)} / 5
                </p>
                <p className="mt-1 text-xs text-warm-700">{shownTailorMeta.scoreNote}</p>
                <p className="mt-1 text-xs text-warm-700">
                  Fact check ({shownTailorMeta.factCheck.verdict}): {shownTailorMeta.factCheck.notes}
                </p>
              </div>
            ) : null}
            <ChangesList
              groups={changeGroups.groups}
              counts={changeGroups.counts}
              filter={changesFilter}
              onConfirm={confirmReviewItem}
              onSelect={showChangeSection}
              selectedId={focusedChange?.version === reviewedVersion ? focusedChange.id : undefined}
              emptyMessage={
                beforeOpen && (afterMarkdown || tailored)
                  ? "CV: Original has no review changes. Expand CV: Baseline edits or CV: Tailored to JD to see its changes."
                  : tailoredOpen && !tailored
                    ? "Tailor from baseline to see changes for CV: Tailored to JD."
                    : shownReviewed
                      ? `No changes remain in ${VERSION_LABEL[reviewedVersion]}.`
                      : "Run the baseline to see changes and questions."
              }
            />
            {changesFilter === "all" && !noReviewedVersion && !showingTailored && rejected.length ? (
              <div>
                <p className="text-sm font-semibold text-charcoal">Not added</p>
                <ul className="mt-2 list-disc pl-4 text-xs text-warm-700">
                  {rejected.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {changesFilter === "all" && shownTailorMeta?.strengths.length ? (
              <div>
                <p className="text-sm font-semibold text-charcoal">Strengths</p>
                <ul className="mt-1 list-disc pl-4 text-xs text-warm-700">
                  {shownTailorMeta.strengths.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {changesFilter === "all" && shownTailorMeta?.gaps.length ? (
              <div>
                <p className="text-sm font-semibold text-charcoal">Gaps</p>
                <ul className="mt-1 list-disc pl-4 text-xs text-warm-700">
                  {shownTailorMeta.gaps.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </aside>
      </div>
      {compareOpen ? (
        <CvCompareModal
          original={sourceCv}
          baseline={afterMarkdown}
          tailored={tailored?.markdown || ""}
          hasUnsavedEdits={editingVersion !== null}
          onClose={() => setCompareOpen(false)}
        />
      ) : null}
    </div>
  );
}
