import { cvSections, SECTION_SKILLS, SECTION_WHOLE_CV } from "./change-groups";
import type { ChangeItem, QuestionItem, TailorResult } from "./types";
import { factCheckText } from "./factcheck";
import { escapeRegExp } from "./text";
import { boldOutsideFormatting } from "./inline-emphasis";

const SEEDS = [
  "product design",
  "design leadership",
  "design systems",
  "design system",
  "user research",
  "stakeholder",
  "workshops",
  "workshop",
  "design operations",
  "prototyping",
  "mentoring",
  "critique",
  "critiques",
  "career framework",
  "design quality",
  "roadmap",
  "b2b",
  "saas",
  "hiring",
];

export function phrases(jd: string): string[] {
  const found = new Set<string>();
  const lower = jd.toLowerCase();
  for (const seed of SEEDS) {
    if (lower.includes(seed)) found.add(seed);
  }
  return [...found];
}

function boldExisting(markdown: string, terms: string[]): { text: string; bolded: string[] } {
  let text = markdown;
  const bolded: string[] = [];
  const ordered = [...terms].sort((a, b) => b.length - a.length);
  for (const term of ordered) {
    const re = new RegExp(`(?<!\\*)\\b(${escapeRegExp(term)})\\b(?!\\*)`, "gi");
    if (re.test(text)) {
      text = boldOutsideFormatting(text, term);
      bolded.push(term);
    }
  }
  return { text, bolded };
}

function scoreOverlap(cv: string, jd: string) {
  const terms = phrases(jd);
  const lower = cv.toLowerCase();
  const hits = terms.filter((term) => lower.includes(term));
  const score = terms.length ? Math.round((hits.length / terms.length) * 50) / 10 : 0;
  return { terms, hits, score: Math.min(5, score) };
}

export function tailorBaseline(baseline: string, jd: string, sourceCv: string): TailorResult {
  const changes: ChangeItem[] = [];
  const questions: QuestionItem[] = [];

  if (!baseline.trim()) {
    return {
      markdown: "",
      changes: [],
      questions: [
        {
          id: "q-need-baseline",
          question: "Run the baseline first. Tailoring starts from that baseline.",
          source: "tim",
        },
      ],
      strengths: [],
      gaps: [],
      score: 0,
      scoreNote: "No baseline to tailor.",
      factCheck: { verdict: "pass", notes: "No tailored CV yet." },
      summary: "Tailor skipped because the baseline is empty.",
    };
  }

  if (!jd.trim()) {
    return {
      markdown: baseline,
      changes: [],
      questions: [
        {
          id: "q-need-jd",
          question: "Fetch or paste a job description before tailoring.",
          source: "jobbie",
        },
      ],
      strengths: [],
      gaps: [],
      score: 0,
      scoreNote: "No job description.",
      factCheck: { verdict: "pass", notes: "No tailored CV yet." },
      summary: "Tailor skipped because the job description is empty.",
    };
  }

  const { terms, hits, score } = scoreOverlap(baseline, jd);
  const missing = terms.filter((term) => !baseline.toLowerCase().includes(term));
  const { text, bolded } = boldExisting(baseline, hits);

  for (const section of cvSections(text)) {
    const body = section.lines.join("\n").toLowerCase();
    const inSection = bolded.filter((term) => body.includes(`**${term.toLowerCase()}`));
    if (!inSection.length) continue;
    changes.push({
      id: `j-bold-${section.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      label: "Bolded job-description words already in this section",
      detail: `Bolded: ${inSection.slice(0, 12).join(", ")}. The wording stayed the baseline wording.`,
      source: "jobbie",
      section: section.label,
      bucket: "done",
    });
  }

  changes.push({
    id: "j-structure",
    label: "Kept Tim's baseline structure",
    detail:
      "Tailor did not reorder sections or invent experience. Tim's baseline remains the source of truth.",
    source: "tim",
    section: SECTION_WHOLE_CV,
    bucket: "done",
  });

  const strengths = hits.slice(0, 6).map((term) => `Baseline already mentions ${term}.`);
  const gaps = missing.slice(0, 6).map(
    (term) => `Job description mentions ${term}, and the baseline does not. Not added.`,
  );

  for (const term of missing.slice(0, 6)) {
    questions.push({
      id: `q-gap-${term.replace(/[^a-z0-9]+/g, "-")}`,
      question: `The job description asks for "${term}". If you have done this, say so in your own words. The tool will not add it from the job description alone.`,
      source: "tim",
      section: SECTION_SKILLS,
    });
  }

  const checked = factCheckText(text, `${sourceCv}\n${baseline}`);
  if (checked.verdict !== "pass") {
    questions.push({
      id: "q-fact",
      question: `${checked.notes} Confirm or remove any number that is not in the source CV.`,
      source: "jobbie",
      section: SECTION_WHOLE_CV,
    });
  }

  const band =
    score >= 4.5
      ? "strong apply"
      : score >= 4
        ? "worth applying"
        : score >= 3.5
          ? "marginal"
          : "weak";

  return {
    markdown: text,
    changes,
    questions,
    strengths,
    gaps,
    score,
    scoreNote: `Heuristic overlap score ${score.toFixed(1)} / 5 (${band}). Not a language-model score.`,
    factCheck: { verdict: checked.verdict, notes: checked.notes },
    summary: `Tailored from the baseline by bolding ${bolded.length} job-description terms already supported by the CV. No new facts were added.`,
  };
}
