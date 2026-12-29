import { buildBaseline } from "./baseline";
import { cvOutline, stripEmphasis, type Outline, type OutlineRole } from "./cv-structure";
import { boldSpans, removeBold, unwrapBold, type BoldSpan } from "./inline-emphasis";
import { boldKeywordsInMarkdown, keywordKey } from "./keywords";
import type { CvToolMemory } from "./memory";
import { reviewBaseline, reviewFingerprint, reviewTailored } from "./review";
import { phrases } from "./tailor";
import { escapeRegExp } from "./text";
import type { ChangeItem, ConfirmedReview, CvReview, QuestionItem } from "./types";

/** Version of the baseline saved with the browser session: 2 kept source headings, 3 keeps only source bold. */
export const BASELINE_LAYOUT = 3;

type Renames = Map<string, string>;

const clean = (value: string) => stripEmphasis(value).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const bare = (value: string) => value.replace(/^#+\s+/, "");
const levelOf = (line: string) => line.match(/^(#{1,6})\s+\S/)?.[1].length || 0;
const textKey = (lines: string[]) => lines.map((line) => line.replace(/\*\*/g, "").replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");

function roleKey(role: OutlineRole) {
  const names = [role.title, role.org].filter(Boolean).sort();
  return `${names.join("\u0000")}\u0001${clean(role.dates)}`;
}

function allRoles(outline: Outline) {
  return outline.sections.flatMap((section) => section.roles);
}

function shift(line: string, by: number, min = 1) {
  const level = levelOf(line);
  if (!level || !by) return line;
  return `${"#".repeat(Math.max(min, Math.min(6, level + by)))} ${bare(line)}`;
}

function trimBlank(lines: string[]) {
  let a = 0;
  let b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b);
}

type Target = { role: OutlineRole; group: number; outer: string[]; outerIntro: string[]; header: string[]; innerLevel: number };

function targetsOf(outline: Outline): Target[] {
  const { lines } = outline;
  const targets: Target[] = [];
  let group = -1;
  let outer: string[] = [];
  let intro: string[] = [];
  for (const role of allRoles(outline)) {
    const withDate = (index: number) =>
      role.dateLines.includes(index + 1) ? [lines[index], lines[index + 1]] : [lines[index]];
    if (!role.paired) {
      group++;
      targets.push({ role, group, outer: [], outerIntro: [], header: withDate(role.headingLines[0]), innerLevel: levelOf(lines[role.start]) });
      continue;
    }
    if (role.headingLines.length === 2) {
      group++;
      outer = withDate(role.headingLines[0]);
      intro = trimBlank(lines.slice(role.headingLines[0] + outer.length, role.headingLines[1]));
    }
    const inner = role.headingLines[role.headingLines.length - 1];
    targets.push({ role, group, outer, outerIntro: intro, header: withDate(inner), innerLevel: levelOf(lines[inner]) });
  }
  return targets;
}

type Plan = {
  before: Outline;
  after: Outline;
  map: Map<string, Target>;
  summaries: string[];
};

function planFor(source: string, wrap = false): Plan | null {
  if (!source.trim()) return null;
  const old = buildBaseline(source, true).markdown;
  let next = buildBaseline(source, false, true).markdown;
  if (wrap) {
    const planned = cvOutline(next).sections.find((section) => section.kind === "experience");
    next = next
      .split("\n")
      .map((line, i) => {
        const moved = i === 0 ? line : shift(line, 1);
        return planned && !planned.explicit && i === planned.start ? `## Experience\n\n${moved}` : moved;
      })
      .join("\n");
  }
  if (!old.trim() || !next.trim() || old === next) return null;
  const before = cvOutline(old);
  const after = cvOutline(next);
  const targets = new Map(targetsOf(after).map((target) => [roleKey(target.role), target]));
  const map = new Map<string, Target>();
  for (const role of allRoles(before)) {
    const target = targets.get(roleKey(role));
    if (target) map.set(roleKey(role), target);
  }
  const oldSummaries = before.sections.filter((section) => section.kind === "summary");
  const newSummaries = after.sections.filter((section) => section.kind === "summary");
  const summaries = oldSummaries.length === newSummaries.length ? newSummaries.map((section) => section.heading) : [];
  return { before, after, map, summaries };
}

/** Moves one saved CV to the new heading layout. Text that the user changed is carried over as written. */
function rewrite(saved: string, plan: Plan, keywords: string[], wrapPlan: () => Plan | null): { markdown: string; labels: Renames } {
  const unchanged = { markdown: saved, labels: new Map<string, string>() };
  if (!saved.trim()) return unchanged;
  const outline = cvOutline(saved.replace(/\r/g, ""));
  const { lines } = outline;
  if (outline.sectionLevel !== 2 || allRoles(outline).some((role) => role.paired)) return unchanged;
  const matched = allRoles(outline).filter((role) => plan.map.has(roleKey(role)));
  const hasOldSummary = plan.summaries.length > 0 && outline.sections.some((s) => clean(s.heading) === "Summary");
  const related = matched.length > 0 || (clean(lines[outline.nameLine] || "") === clean(plan.before.lines[plan.before.nameLine] || ""));
  if (!related || (!matched.length && !hasOldSummary)) return unchanged;

  const hasBold = (role: OutlineRole) => [...role.headingLines, ...role.dateLines].some((i) => lines[i].includes("**"));
  const mark = (block: string[], on: boolean) => (on && keywords.length ? boldKeywordsInMarkdown(block.join("\n"), keywords).split("\n") : block);

  const level = plan.after.sectionLevel;
  const by = level - 2;
  const afterExperience = plan.after.sections.find((section) => section.kind === "experience");
  const labels: Renames = new Map();
  const out: string[] = [];
  let summaryIndex = 0;

  const oldRoles = new Map(allRoles(plan.before).map((role) => [roleKey(role), role]));

  /** How far a role's subheadings move so they sit at their new depth. */
  const subShift = (target: Target, key: string) => {
    for (const candidate of [key, ...[...plan.map].filter(([, t]) => t).map(([k]) => k)]) {
      const t = candidate === key ? target : plan.map.get(candidate);
      const oldSub = oldRoles.get(candidate)?.body.find((line) => levelOf(line));
      const newSub = oldSub && t?.role.body.find((line) => levelOf(line) && clean(bare(line)) === clean(bare(oldSub)));
      if (oldSub && newSub) {
        const delta = levelOf(newSub) - levelOf(oldSub);
        if (candidate === key || 4 + delta > target.innerLevel) return delta;
      }
    }
    return Math.max(0, target.innerLevel + 1 - 4);
  };

  out.push(...lines.slice(0, outline.headerEnd));

  for (const section of outline.sections) {
    let heading = lines[section.start];
    if (clean(section.heading) === "Summary" && plan.summaries[summaryIndex]) {
      const next = plan.summaries[summaryIndex++];
      heading = mark([`## ${next}`], heading.includes("**"))[0];
      labels.set(section.label, next);
    }
    const headingOut = shift(heading, by);

    if (section.kind !== "experience" || !afterExperience) {
      out.push(headingOut, ...lines.slice(section.start + 1, section.end).map((line) => shift(line, by)));
      continue;
    }

    const intro = lines.slice(section.start + 1, section.bodyEnd);
    const oldSection = plan.before.sections.find((s) => s.kind === "experience");
    const roles = section.roles.map((role) => ({ role, key: roleKey(role), target: plan.map.get(roleKey(role)) }));
    const complete =
      roles.every((entry) => entry.target) &&
      oldSection &&
      oldSection.roles.length === roles.length &&
      textKey(intro) === textKey(plan.before.lines.slice(oldSection.start + 1, oldSection.bodyEnd));
    const movedIntros = complete && [...plan.map.values()].some((t) => t.outerIntro.length);
    const dropHeading = !afterExperience.explicit;
    if (dropHeading && (!roles.every((entry) => entry.target) || intro.some((l) => l.trim()))) {
      // A role the user rewrote needs an Experience heading to stay part of that section.
      const wrapped = wrapPlan();
      return wrapped ? rewrite(saved, wrapped, keywords, wrapPlan) : unchanged;
    }
    if (!dropHeading) out.push(headingOut);
    if (movedIntros) {
      const rest = trimBlank(plan.after.lines.slice(afterExperience.start + 1, afterExperience.bodyEnd));
      if (rest.length) out.push("", ...mark(rest, intro.some((l) => l.includes("**"))));
      out.push("");
    } else if (!dropHeading) out.push(...intro);

    const outerShift = plan.after.roleLevel - 3;
    const seen = new Set<number>();
    let previous = -1;
    for (const { role, key, target } of roles) {
      const bodyStart = (role.dateLines[0] ?? role.start) + 1;
      const body = lines.slice(bodyStart, role.end);
      if (!target) {
        previous = -1;
        out.push(...lines.slice(role.start, role.end).map((line) => shift(line, outerShift)));
        continue;
      }
      labels.set(role.label, target.role.label);
      const bold = hasBold(role);
      if (target.outer.length && previous !== target.group) {
        out.push(...mark(target.outer, bold), "");
        if (movedIntros && target.outerIntro.length && !seen.has(target.group)) {
          out.push(...mark(target.outerIntro, intro.some((l) => l.includes("**"))), "");
        }
      }
      previous = target.group;
      seen.add(target.group);
      out.push(...mark(target.header, bold));
      if (target.role.paired && body[0]?.trim()) out.push("");
      const delta = subShift(target, key);
      out.push(...body.map((line) => shift(line, delta, Math.min(6, target.innerLevel + 1))));
    }
  }

  const markdown = out.join("\n");
  // Only accept a result the reader understands the same way.
  const check = cvOutline(markdown);
  if (allRoles(check).length !== allRoles(outline).length || check.sections.length !== outline.sections.length) return unchanged;
  return { markdown, labels };
}

function renameId(id: string, labels: Renames) {
  for (const prefix of ["q-metric-", "c-dates-", "c-group-", "c-bold-", "j-bold-"]) {
    if (!id.startsWith(prefix)) continue;
    for (const [from, to] of labels) if (id === prefix + slug(from)) return prefix + slug(to);
  }
  return id;
}

function renameItems<T extends ChangeItem | QuestionItem>(items: T[], labels: Renames): T[] {
  return items.map((item) => {
    const from = item.section;
    const to = from ? labels.get(from) || [...labels].find(([old]) => clean(old) === clean(from))?.[1] : undefined;
    if (!from || !to || from === to) return item;
    // Missing-summary prompts keep their fixed section name.
    if (item.id === "q-summary") return item;
    const next = { ...item, id: renameId(item.id, labels), section: to } as T & { question?: string; detail?: string };
    if (typeof next.question === "string") next.question = next.question.split(from).join(to);
    if (typeof next.detail === "string") next.detail = next.detail.split(from).join(to);
    return next;
  });
}

function renameConfirmations(
  confirmed: ConfirmedReview[],
  before: string,
  after: string,
  labels: Renames,
  review: (markdown: string) => CvReview,
): ConfirmedReview[] {
  if (!confirmed.length) return confirmed;
  const items = (r: CvReview): (ChangeItem | QuestionItem)[] => [...r.changes, ...r.questions];
  const oldItems = items(review(before));
  const newItems = new Map(items(review(after)).map((item) => [item.id, item]));
  return confirmed.map((entry) => {
    const id = renameId(entry.id, labels);
    const old = oldItems.find((item) => item.id === entry.id);
    const next = newItems.get(id);
    return old && next && entry.fingerprint === reviewFingerprint(before, old)
      ? { id, fingerprint: reviewFingerprint(after, next) }
      : entry;
  });
}

/** Brings CVs saved in the earlier heading layout up to date. */
function migrateHeadings(memory: CvToolMemory): CvToolMemory {
  if ((memory.baselineLayout || 0) >= 2) return memory;
  const done = { ...memory, baselineLayout: BASELINE_LAYOUT };
  try {
    if (memory.legacyTailored || !/^##\s/m.test(memory.baseline + "\n" + memory.after)) return done;
    const plan = planFor(memory.sourceCv);
    if (!plan) return done;
    const keywords = memory.keywords.map((keyword) => keyword.text);
    const wrapPlan = () => planFor(memory.sourceCv, true);
    const base = rewrite(memory.baseline, plan, keywords, wrapPlan);
    const after = memory.after === memory.baseline ? base : rewrite(memory.after, plan, keywords, wrapPlan);
    const edited = memory.editedCv === memory.after ? after : rewrite(memory.editedCv, plan, keywords, wrapPlan);
    done.baseline = base.markdown;
    done.after = after.markdown;
    done.editedCv = edited.markdown;
    if (after.markdown !== memory.after) {
      done.changes = renameItems(memory.changes, after.labels);
      done.questions = renameItems(memory.questions, after.labels);
      done.baselineConfirmed = renameConfirmations(memory.baselineConfirmed, memory.after, after.markdown, after.labels, (md) => reviewBaseline(md));
    }
    const tailored = memory.tailored;
    if (tailored) {
      const moved = rewrite(tailored.markdown, plan, keywords, wrapPlan);
      if (moved.markdown !== tailored.markdown) {
        const input = { jd: memory.jd, sourceCv: memory.sourceCv, keywords };
        const changes = renameItems(tailored.changes, moved.labels);
        const questions = renameItems(tailored.questions, moved.labels);
        done.tailored = {
          ...tailored,
          markdown: moved.markdown,
          changes,
          questions,
          confirmed: renameConfirmations(tailored.confirmed, tailored.markdown, moved.markdown, moved.labels, (md) =>
            reviewTailored({ ...input, markdown: md, baseline: md === tailored.markdown ? memory.baseline : base.markdown }),
          ),
          meta: tailored.meta ? { ...tailored.meta, markdown: rewrite(tailored.meta.markdown, plan, keywords, wrapPlan).markdown } : null,
        };
      }
    }
    return done;
  } catch {
    return { ...memory, baselineLayout: BASELINE_LAYOUT };
  }
}

type Generated = { earlier: string; current: string };

const lineKey = (line: string) => removeBold(line).replace(/\s+/g, " ").trim();

/** Pairs each line the earlier baseline wrote with the same line as written now. */
function generatedLines(source: string): Map<string, Generated[]> {
  const map = new Map<string, Generated[]>();
  for (const legacy of [false, true]) {
    const earlier = buildBaseline(source, legacy, true).markdown.split("\n").filter((line) => line.trim());
    const current = buildBaseline(source, legacy, false).markdown.split("\n").filter((line) => line.trim());
    const byKey = new Map<string, string[]>();
    for (const line of current) byKey.set(lineKey(line), [...(byKey.get(lineKey(line)) || []), line]);
    const seen = new Map<string, number>();
    const found = new Map<string, Generated[]>();
    for (const line of earlier) {
      const key = lineKey(line);
      const n = seen.get(key) || 0;
      seen.set(key, n + 1);
      const match = byKey.get(key)?.[n];
      if (match !== undefined) found.set(key, [...(found.get(key) || []), { earlier: line, current: match }]);
    }
    for (const [key, list] of found) if (!map.has(key)) map.set(key, list);
  }
  return map;
}

const spanKey = (span: BoldSpan) => `${span.at}:${span.text}`;

function coveredBy(line: string) {
  const spans = boldSpans(line);
  return (span: BoldSpan) => spans.some((other) => other.at < span.at + span.text.length && span.at < other.at + other.text.length);
}

/** Keywords the tool bolded everywhere they occur, which is how it marked them. */
function markedKeywords(saved: string, candidates: string[]) {
  return candidates.filter((term) => {
    const key = keywordKey(term);
    if (!key) return false;
    const re = new RegExp(`\\*\\*${escapeRegExp(term)}\\*\\*`, "i");
    return re.test(saved) && boldKeywordsInMarkdown(saved, [term]) === saved;
  });
}

type BoldFix = { generated: Map<string, Generated[]>; candidates: string[]; untouched?: string };

/**
 * Removes bold that earlier versions added to a baseline. Only ** markers change;
 * wording and any bold the tool cannot have added are kept.
 */
function fixBold(saved: string, { generated, candidates, untouched }: BoldFix): string {
  if (!saved.trim()) return saved;
  const stored = new Map<string, string[]>();
  for (const line of untouched?.split("\n") || []) stored.set(lineKey(line), [...(stored.get(lineKey(line)) || []), line]);
  const keywords = markedKeywords(saved, candidates);
  const keywordKeys = new Set(keywords.map(keywordKey));
  const seen = new Map<string, number>();

  return saved
    .split("\n")
    .map((line) => {
      const key = lineKey(line);
      const n = seen.get(key) || 0;
      seen.set(key, n + 1);
      const options = generated.get(key) || [];
      const option = options[n] || (options.length && options.every((o) => o.current === options[0].current) ? options[0] : undefined);
      const original = stored.get(key)?.[n] ?? stored.get(key)?.[0];
      // Lines the user never edited were written entirely by the tool.
      const base = original ?? option?.earlier;
      const sameText = (value: string) => removeBold(value).trim() === removeBold(line).trim();
      if (base !== undefined && sameText(base) && (!option || sameText(option.current))) {
        const target = option && (!original || original.trim() === option.earlier.trim()) ? option.current : base;
        const asWritten = line.trim();
        const generatedForm =
          asWritten === base.trim() ||
          asWritten === boldKeywordsInMarkdown(base, candidates).trim() ||
          (option && (asWritten === option.earlier.trim() || asWritten === boldKeywordsInMarkdown(option.earlier, candidates).trim()));
        if (generatedForm && target !== base) {
          const indent = line.match(/^\s*/)![0];
          const tail = line.slice(line.trimEnd().length);
          return indent + target.trim() + tail;
        }
        const keep = coveredBy(target);
        const added = new Set(boldSpans(base).concat(option ? boldSpans(option.earlier) : []).map(spanKey));
        return unwrapBold(line, (span) => !keep(span) && (original !== undefined || added.has(spanKey(span)) || keywordKeys.has(keywordKey(span.text))));
      }
      return unwrapBold(line, (span) => keywordKeys.has(keywordKey(span.text)));
    })
    .join("\n");
}

const asksForBold = (item: ChangeItem) => /^c-bold/.test(item.id) || (/^c-group/.test(item.id) && /in bold/.test(item.detail));

function migrateBold(memory: CvToolMemory): CvToolMemory {
  const done = { ...memory, baselineLayout: BASELINE_LAYOUT };
  const tailored = memory.tailored;
  if (tailored && tailored.changes.some(asksForBold)) {
    done.tailored = { ...tailored, changes: tailored.changes.filter((item) => !asksForBold(item)) };
  }
  done.changes = memory.changes.filter((item) => !asksForBold(item));
  done.baselineConfirmed = memory.baselineConfirmed.filter((entry) => !/^c-bold/.test(entry.id));
  if (!memory.sourceCv.trim() || !(memory.baseline || memory.after || memory.editedCv)) return done;

  const generated = generatedLines(memory.sourceCv);
  const shown = (memory.after || memory.baseline || memory.editedCv).split("\n");
  // Without any line in common with CV: Original there is nothing reliable to compare with.
  if (!shown.some((line) => line.trim() && generated.has(lineKey(line)))) return done;
  const candidates = [
    ...new Map(
      [...memory.keywords.map((k) => k.text), ...memory.highlights.map((k) => k.text), ...memory.dismissed, ...phrases(memory.jd)]
        .map((term) => [keywordKey(term), term.trim()] as const)
        .filter(([key]) => key),
    ).values(),
  ];
  const untouched = !memory.baselineReviewed && !memory.editedCv.trim() && memory.baseline ? memory.baseline : undefined;
  if (untouched !== undefined && !memory.legacyTailored && untouched === buildBaseline(memory.sourceCv, false, true).markdown) {
    // This baseline was never edited, so rebuild it as the tool writes it now.
    const rebuilt = buildBaseline(memory.sourceCv, false, false).markdown;
    if (removeBold(memory.after) === removeBold(untouched)) {
      done.baseline = rebuilt;
      done.after = rebuilt;
      done.baselineConfirmed = renameConfirmations(done.baselineConfirmed, memory.after, rebuilt, new Map(), (md) => reviewBaseline(md));
      return done;
    }
  }
  const fix: BoldFix = { generated, candidates, untouched };
  done.baseline = fixBold(memory.baseline, fix);
  done.after = memory.legacyTailored ? memory.after : fixBold(memory.after, fix);
  done.editedCv = fixBold(memory.editedCv, fix);
  if (done.after !== memory.after && done.baselineConfirmed.length) {
    done.baselineConfirmed = renameConfirmations(done.baselineConfirmed, memory.after, done.after, new Map(), (md) => reviewBaseline(md));
  }
  return done;
}

/** Brings CVs saved by an earlier baseline up to date once, keeping the user's edits. */
export function migrateSavedCvs(memory: CvToolMemory): CvToolMemory {
  if (memory.baselineLayout === BASELINE_LAYOUT) return memory;
  const moved = migrateHeadings(memory);
  try {
    return migrateBold(moved);
  } catch {
    return { ...moved, baselineLayout: BASELINE_LAYOUT };
  }
}
