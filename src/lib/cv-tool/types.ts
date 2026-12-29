export type RuleSource = "tim" | "jobbie";

export type ChangeBucket = "check" | "done";

export type ChangeItem = {
  id: string;
  label: string;
  detail: string;
  source: RuleSource;
  section?: string;
  bucket?: ChangeBucket;
};

export type QuestionItem = {
  id: string;
  question: string;
  source: RuleSource;
  section?: string;
};

export type BaselineResult = {
  markdown: string;
  changes: ChangeItem[];
  questions: QuestionItem[];
  rejected: string[];
};

export type ConfirmedReview = { id: string; fingerprint: string };

export type CvReview = {
  changes: ChangeItem[];
  questions: QuestionItem[];
  confirmed: ConfirmedReview[];
};

export type TailoredVersion = CvReview & {
  markdown: string;
  meta: TailorResult | null;
  reviewed: boolean;
};

export type TailorResult = {
  markdown: string;
  changes: ChangeItem[];
  questions: QuestionItem[];
  strengths: string[];
  gaps: string[];
  score: number;
  scoreNote: string;
  factCheck: {
    verdict: "pass" | "warn" | "block";
    notes: string;
  };
  summary: string;
};
