import { isChangesFilter, type ChangesFilter } from "@/lib/cv-tool/change-groups";
import type { CvKeyword } from "@/lib/cv-tool/keywords";
import type {
  ChangeItem,
  ConfirmedReview,
  QuestionItem,
  TailoredVersion,
  TailorResult,
} from "@/lib/cv-tool/types";

export const CV_TOOL_MEMORY_KEY = "labs.cv-tool.memory.v1";

export type CvReimport = { id: string; url: string };

export const KEYWORDS_WIDTH_MIN = 176;
export const KEYWORDS_WIDTH_MAX = 448;
export const KEYWORDS_WIDTH_DEFAULT = 256;

export function clampKeywordsWidth(width: number) {
  return Math.round(Math.min(KEYWORDS_WIDTH_MAX, Math.max(KEYWORDS_WIDTH_MIN, width)));
}

export type CvToolMemory = {
  jdUrl: string;
  cvNotionUrl?: string;
  jd: string;
  sourceCv: string;
  baseline: string;
  after: string;
  mode: "source" | "baseline" | "tailored";
  changes: ChangeItem[];
  questions: QuestionItem[];
  rejected: string[];
  tailorMeta: TailorResult | null;
  keywords: CvKeyword[];
  highlights: CvKeyword[];
  dismissed: string[];
  keywordsOpen: boolean;
  keywordsWidth: number;
  changesFilter: ChangesFilter;
  editedCv: string;
  tailored: TailoredVersion | null;
  baselineReviewed: boolean;
  baselineConfirmed: ConfirmedReview[];
  legacyTailored?: boolean;
  baselineLayout?: number;
};

function isMode(value: unknown): value is CvToolMemory["mode"] {
  return value === "source" || value === "baseline" || value === "tailored";
}

export function readCvToolMemory(): CvToolMemory | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CV_TOOL_MEMORY_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CvToolMemory>;
    if (!parsed || typeof parsed !== "object") return null;
    return {
      jdUrl: typeof parsed.jdUrl === "string" ? parsed.jdUrl : "",
      cvNotionUrl: typeof parsed.cvNotionUrl === "string" ? parsed.cvNotionUrl : "",
      jd: typeof parsed.jd === "string" ? parsed.jd : "",
      sourceCv: typeof parsed.sourceCv === "string" ? parsed.sourceCv : "",
      baseline: typeof parsed.baseline === "string" ? parsed.baseline : "",
      after: typeof parsed.after === "string" ? parsed.after : "",
      mode: isMode(parsed.mode) ? parsed.mode : "source",
      changes: Array.isArray(parsed.changes) ? parsed.changes : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      rejected: Array.isArray(parsed.rejected) ? parsed.rejected : [],
      tailorMeta: parsed.tailorMeta ?? null,
      keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
      dismissed: Array.isArray(parsed.dismissed) ? parsed.dismissed : [],
      keywordsOpen: typeof parsed.keywordsOpen === "boolean" ? parsed.keywordsOpen : true,
      keywordsWidth:
        typeof parsed.keywordsWidth === "number" && Number.isFinite(parsed.keywordsWidth)
          ? clampKeywordsWidth(parsed.keywordsWidth)
          : KEYWORDS_WIDTH_DEFAULT,
      changesFilter: isChangesFilter(parsed.changesFilter) ? parsed.changesFilter : "all",
      editedCv: typeof parsed.editedCv === "string" ? parsed.editedCv : "",
      tailored:
        parsed.tailored && typeof parsed.tailored === "object" && typeof parsed.tailored.markdown === "string"
          ? {
              markdown: parsed.tailored.markdown,
              changes: Array.isArray(parsed.tailored.changes) ? parsed.tailored.changes : [],
              questions: Array.isArray(parsed.tailored.questions) ? parsed.tailored.questions : [],
              confirmed: Array.isArray(parsed.tailored.confirmed) ? parsed.tailored.confirmed : [],
              meta: parsed.tailored.meta ?? null,
              reviewed: Boolean(parsed.tailored.reviewed),
            }
          : parsed.mode === "tailored" && typeof parsed.after === "string" && parsed.after
            ? {
                markdown: parsed.after,
                changes: Array.isArray(parsed.changes) ? parsed.changes : [],
                questions: Array.isArray(parsed.questions) ? parsed.questions : [],
                confirmed: [],
                meta: parsed.tailorMeta ?? null,
                reviewed: false,
              }
            : null,
      baselineReviewed: parsed.baselineReviewed === true,
      baselineConfirmed: Array.isArray(parsed.baselineConfirmed) ? parsed.baselineConfirmed : [],
      baselineLayout: typeof parsed.baselineLayout === "number" ? parsed.baselineLayout : undefined,
      legacyTailored: parsed.tailored === undefined && parsed.mode === "tailored",
    };
  } catch {
    return null;
  }
}

export function writeCvToolMemory(memory: CvToolMemory) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CV_TOOL_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // Quota or private-mode failures should not block editing.
  }
}
