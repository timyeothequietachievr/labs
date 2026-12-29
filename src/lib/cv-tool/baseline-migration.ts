import { buildBaseline } from "./baseline";
import { cvOutline, stripEmphasis, type Outline, type OutlineRole } from "./cv-structure";
import { boldKeywordsInMarkdown } from "./keywords";
import type { CvToolMemory } from "./memory";
import { reviewBaseline, reviewFingerprint, reviewTailored } from "./review";
import type { ChangeItem, ConfirmedReview, CvReview, QuestionItem } from "./types";

/** Version of the baseline heading layout stored with the browser session. */
export const BASELINE_LAYOUT = 2;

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
  let next = buildBaseline(source).markdown;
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

/** Brings CVs saved by the earlier baseline up to date once, keeping the user's edits. */
export function migrateSavedCvs(memory: CvToolMemory): CvToolMemory {
  if (memory.baselineLayout === BASELINE_LAYOUT) return memory;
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
