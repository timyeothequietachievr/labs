import type { ChangeBucket, RuleSource } from "./types";

const BY_ID: Record<string, string> = {
  "c-single": "Single column",
  "c-contact": "Print contact",
  "c-order": "Roles",
  "c-edu": "Education last",
  "c-clean": "Extraction noise",
  "c-dup": "Repeated lines",
  "q-summary": "Professional summary",
  "q-roles": "Roles",
  "q-role-count": "Roles",
  "q-contact": "Contact details",
  "q-portfolio": "Case-study URL",
  "q-empty": "Load CV",
  "q-need-baseline": "Baseline first",
  "j-structure": "Baseline structure",
  "preview-telstra-title": "Most senior title",
  "preview-telstra-lead": "Leadership heading",
};

function changeType(bucket: ChangeBucket | "answer") {
  if (bucket === "answer") return "Need to answer";
  if (bucket === "check") return "Check these";
  return "Done for you";
}

/** Short name of the baseline rule behind a change or question. */
export function heuristicName(id: string, text: string) {
  if (BY_ID[id]) return BY_ID[id];
  if (id.startsWith("c-group-")) return "Project name";
  if (id.startsWith("c-bold-")) return "Source bold";
  if (id.startsWith("c-dates-")) return "Role dates";
  if (id.startsWith("c-dup-")) return "Repeated lines";
  if (id.startsWith("q-metric-")) return "Missing scale";
  if (id.startsWith("q-gap-")) return "Skills";

  const value = text.toLowerCase();
  if (/dollar value|revenue gained|money saved/.test(value)) return "Missing dollar value";
  if (/\bstandard\b/.test(value)) return "Standard";
  if (/most senior title|title she finished|title he finished|title they finished/.test(value)) return "Most senior title";
  if (/leadership line|leadership heading|led team of/.test(value)) return "Leadership heading";
  if (/action then result|then the result/.test(value)) return "Action then result";
  if (/project name|project bullet|named client work/.test(value)) return "Project name";
  if (/\bskills\b|competenc/.test(value)) return "Skills";
  if (/short education|education to one line|compress.+education/.test(value)) return "Short education";
  if (/what changed|did .+ ship|what outcome|what was the .+ result/.test(value)) return "Action then result";
  if (/scale|how much|how many|duration|squads|adoption|outcome|click-through/.test(value)) return "Missing scale";
  return "";
}

/** Eyebrow on a change box. Tailored Jobbie items keep "Jobbie recommends". */
export function changeEyebrow(
  source: RuleSource,
  id: string,
  text: string,
  bucket: ChangeBucket | "answer",
) {
  if (source === "jobbie") return "Jobbie recommends";
  return heuristicName(id, text) || changeType(bucket);
}
