/**
 * Reads the structure of a CV written in Markdown headings: the contact header,
 * its sections, and each role with its employer and dates.
 */

const POINT =
  String.raw`(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+|(?:0?[1-9]|1[0-2])\/)?(?:19|20)\d{2}`;
const OPEN = String.raw`present|current|now|ongoing|today`;
const ONE_RANGE = String.raw`${POINT}\s*(?:[-–—]|\bto\b)\s*(?:${POINT}|(?:${OPEN})\b)`;
const RANGE = String.raw`${ONE_RANGE}(?:\s*[,;]\s*${ONE_RANGE})*(?:\s*\([^)]*\))?`;
const WHOLE_RANGE = new RegExp(`^\\(?\\s*(${RANGE})\\s*\\)?$`, "i");
const TRAILING_RANGE = new RegExp(String.raw`^(.+?)\s*(?:[—–|,:·•]|-|\(|\[)\s*(${RANGE})\s*[)\]]?$`, "i");

export function stripEmphasis(value: string) {
  return value
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/(^|[^\p{L}\p{N}_])_([^_\n]+)_(?=$|[^\p{L}\p{N}_])/gu, "$1$2")
    .replace(/<\/?u>/g, "")
    .trim();
}

function plainHeading(value: string) {
  return stripEmphasis(value).replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}

export function headingKey(value: string) {
  return plainHeading(value).toLowerCase().replace(/:$/, "").trim();
}

export type SectionKind = "experience" | "education" | "summary" | "other";

const SUMMARY_HEADING =
  /^(?:(?:professional|career|executive|personal|profile|leadership|candidate|career objective|my)\s+)?(?:summary|profile|bio|biography)(?:\s+(?:statement|summary))?(?:\s+of\s+(?:qualifications|experience|skills))?$|^(?:about(?: me)?|personal statement|career objective|professional overview|career overview)$/;

export function isSummaryHeading(title: string) {
  return SUMMARY_HEADING.test(headingKey(title));
}

export function sectionKind(title: string): SectionKind | null {
  const k = headingKey(title);
  if (/^(?:(?:work|working|professional|relevant|career|employment)\s+)?(?:experience|employment|employment history|work history|career history)(?:\s*\(.*\))?$/.test(k)) {
    return "experience";
  }
  if (/^(?:education|education\s+(?:and|&)\s+.+|academic background|qualifications|education and training)$/.test(k)) {
    return "education";
  }
  if (SUMMARY_HEADING.test(k)) return "summary";
  if (
    /^(?:skills|core skills|key skills|technical skills|expertise|competencies|core competencies|tools|software(?: and os)?|languages|writing|author|public speaking|speaking|projects|selected projects|certifications|certificates|awards|awards and recognition|publications|volunteering|volunteer experience|interests|references|achievements|portfolio|case studies|contact|contact details|additional information|professional development|training|memberships|activities|what motivates me\??)$/.test(k)
  ) {
    return "other";
  }
  return null;
}

const SUBHEADING =
  /^(?:(?:key|main|selected|notable|major|core|primary)\s+)?(?:responsibilities|achievements|highlights|projects|impact|results|outcomes|learnings|duties|overview|accomplishments|contributions|initiatives|scope|clients|skills|tools|tech(?:nology|nologies)?|tech stack|skills used|tools used|what i did)$/;

export function isRoleSubheading(title: string) {
  const text = splitTenure(title)?.text || title;
  return SUBHEADING.test(headingKey(text));
}

export function dateLine(value: string): string {
  return plainHeading(value).match(WHOLE_RANGE)?.[1].trim() || "";
}

export function splitTenure(value: string): { text: string; dates: string } | null {
  const whole = dateLine(value);
  if (whole) return { text: "", dates: whole };
  const m = plainHeading(value).match(TRAILING_RANGE);
  return m ? { text: m[1].trim(), dates: m[2].trim() } : null;
}

/* Telling a job title from an employer. */

const JOB =
  /\b(?:designer|engineer|developer|manager|director|lead|leader|head|chief|consultant|analyst|architect|specialist|officer|owner|founder|cofounder|ceo|cto|cpo|coo|cfo|cmo|cdo|cio|vp|svp|evp|gm|president|partner|principal|coordinator|co-ordinator|administrator|associate|assistant|executive|scientist|researcher|strategist|writer|editor|copywriter|producer|programmer|intern|internship|trainee|graduate|apprentice|advisor|adviser|coach|mentor|teacher|lecturer|tutor|professor|fellow|accountant|lawyer|solicitor|paralegal|recruiter|marketer|representative|supervisor|technician|operator|artist|illustrator|photographer|animator|planner|buyer|contractor|freelance|freelancer|evangelist|advocate|ambassador|generalist|controller|auditor|nurse|practitioner|therapist|facilitator|chairperson|chairman|member|volunteer|uxer|scrum master|technologist|tester|curator|agent|maker|translator|instructor|inspector|clerk|receptionist|cashier|broker|banker|trader|economist|statistician|actuary|pharmacist|doctor|physician|surgeon|psychologist|counsellor|counselor|worker|chef|attendant|concierge|driver|electrician|entrepreneur|investor|senior|junior|deputy|liaison|secretary|treasurer|librarian|journalist|reporter|investigator|surveyor|drafter|assembler|merchandiser|stylist|guard|expert)\b/gi;
const COMPANY =
  /\b(?:pty|ltd|limited|inc|incorporated|llc|llp|gmbh|corp|corporation|company|group|holdings|university|college|institute|bank|council|department|government|agency|agencies|foundation|hospital|health|consulting|labs?|studios?|ventures|partners|solutions|technologies|systems|services|industries|international|australia|global|worldwide|networks?|media|capital|sydney|melbourne|brisbane|perth|adelaide|canberra|london|singapore|remote|nsw|vic|qld|usa|uk)\b|\.com|\.io|\.org|\.net/gi;

function jobScore(text: string) {
  const head = text.split(/\s+[—–|·•-]\s+|,/)[0];
  const count = (re: RegExp, value: string) => (value.match(re) || []).length;
  return count(JOB, head) * 2 + count(JOB, text) - count(COMPANY, text) - (text !== head ? 1 : 0);
}

function looksLikeJobTitle(text: string) {
  return (text.split(/\s+[—–|·•-]\s+|,/)[0].match(JOB) || []).length > 0;
}

/** Positive when `first` reads more like a job title than `second`. */
export function titleLeaning(first: string, second: string) {
  return jobScore(first) - jobScore(second);
}

/** Splits a one-line "Role — Company" heading, putting the job title first whichever way round it was written. */
export function splitCombinedHeading(text: string): { title: string; org: string } {
  const parts = text.split(/\s+[—–|]\s+|\s+at\s+|\s+@\s+/i).map((part) => part.trim());
  if (parts.length < 2) return { title: text.trim(), org: "" };
  const rest = parts.slice(1).join(" — ");
  const verbJoins = !/\s+[—–|]\s+/.test(text);
  if (!verbJoins && titleLeaning(parts[0], rest) < 0) {
    return { title: parts[1], org: [parts[0], ...parts.slice(2)].join(" — ") };
  }
  return { title: parts[0], org: rest };
}

/** The convention for CVs without their own role and company headings: role, then company and tenure below it. */
export function conventionalRoleHeadings(
  level: number,
  title: string,
  org: string,
  dates: string,
  companyFirst = false,
  innerLevel = level + 1,
): string[] {
  const outer = "#".repeat(Math.min(6, level));
  const inner = "#".repeat(Math.min(6, innerLevel));
  if (!title || !org) return [`${outer} ${title || org}`, ...(dates ? [dates] : [])];
  const second = companyFirst ? title : org;
  return [
    `${outer} ${companyFirst ? org : title}`,
    "",
    `${inner} ${second}${dates ? ` (${dates})` : ""}`,
  ];
}

/* Heading trees. */

export type HeadingNode = {
  level: number;
  title: string;
  /** Index of the heading line; -1 for the text before the first heading. */
  line: number;
  content: string[];
};

export function parseHeadingNodes(lines: string[]): HeadingNode[] {
  const nodes: HeadingNode[] = [{ level: 0, title: "", line: -1, content: [] }];
  let fence = false;
  lines.forEach((raw, index) => {
    const line = raw.replace(/\r$/, "");
    if (/^\s*```/.test(line)) fence = !fence;
    const heading = !fence ? line.match(/^(#{1,6})\s+(.+?)\s*$/) : null;
    if (heading) nodes.push({ level: heading[1].length, title: heading[2].trim(), line: index, content: [] });
    else nodes[nodes.length - 1].content.push(line);
  });
  return nodes;
}

export function subtreeEnd(nodes: HeadingNode[], index: number, limit = nodes.length) {
  let end = index + 1;
  while (end < limit && nodes[end].level > nodes[index].level) end++;
  return end;
}

function directChildren(nodes: HeadingNode[], index: number, end: number) {
  const children: number[] = [];
  for (let i = index + 1; i < end; i = subtreeEnd(nodes, i, end)) children.push(i);
  return children;
}

export type Tenure = { text: string; dates: string; consumed: number };

/** Dates written in a heading, or alone on the first line under it. */
export function nodeTenure(node: HeadingNode): Tenure {
  const inTitle = splitTenure(node.title);
  if (inTitle?.text) return { ...inTitle, consumed: -1 };
  const text = plainHeading(node.title);
  const index = node.content.findIndex((line) => line.trim());
  const dates = index >= 0 ? dateLine(node.content[index]) : "";
  return { text, dates, consumed: dates ? index : -1 };
}

function hasBody(node: HeadingNode, tenure: Tenure) {
  return node.content.some((line, index) => index !== tenure.consumed && line.trim());
}

function datedBelow(nodes: HeadingNode[], index: number, end: number) {
  for (let i = index + 1; i < end; i++) {
    if (!isRoleSubheading(nodes[i].title) && nodeTenure(nodes[i]).dates) return true;
  }
  return false;
}

export function containsDatedRole(nodes: HeadingNode[], index: number, end: number) {
  return (!isRoleSubheading(nodes[index].title) && Boolean(nodeTenure(nodes[index]).dates)) || datedBelow(nodes, index, end);
}

/**
 * Returns the child headings that complete `index` as a role and company pair.
 * Empty when the heading stands alone.
 */
export function pairChildren(nodes: HeadingNode[], index: number, end: number, inExperience: boolean): number[] {
  const node = nodes[index];
  const own = nodeTenure(node);
  const children = directChildren(nodes, index, end).filter((child) => !isRoleSubheading(nodes[child].title));
  if (!children.length) return [];
  const dated = children.filter((child) => nodeTenure(nodes[child]).dates);
  if (!own.dates) {
    if (dated.length) return dated;
    if (datedBelow(nodes, index, end)) return [];
  } else if (dated.length) {
    // An employer with its overall tenure above separately dated roles.
    return dated.length > 1 && titleLeaning(own.text, nodeTenure(nodes[dated[0]]).text) < 0 ? dated : [];
  }
  if (!inExperience || hasBody(node, own)) return [];
  // Two adjacent headings with nothing between them form a pair when exactly one of them is a likely partner.
  const first = index + 1;
  if (first !== children[0]) return [];
  const child = nodeTenure(nodes[first]);
  if (/\s—\s/.test(own.text)) return [];
  const looksLikeJob = (text: string) => looksLikeJobTitle(text);
  return looksLikeJob(own.text) !== looksLikeJob(child.text) ? [first] : [];
}

/** Decides for each pair whether the outer heading is the job title. Unclear pairs follow the rest of the CV. */
export function outerIsTitle(pairs: { outer: string; inner: string }[]): boolean[] {
  const leans = pairs.map((pair) => titleLeaning(pair.outer, pair.inner));
  const overall = leans.reduce((sum, lean) => sum + Math.sign(lean), 0);
  return leans.map((lean) => (lean || overall) >= 0);
}

export type RoleGroup = {
  outer: number;
  end: number;
  members: { inner: number; end: number }[];
};

/** Walks a run of experience headings and returns each top-level group. */
export function roleGroups(
  nodes: HeadingNode[],
  start: number,
  end: number,
  inExperience: boolean,
  onWrapper?: (node: HeadingNode) => void,
): RoleGroup[] {
  const groups: RoleGroup[] = [];
  let i = start;
  while (i < end) {
    const stop = subtreeEnd(nodes, i, end);
    const children = pairChildren(nodes, i, stop, inExperience);
    if (!children.length && !nodeTenure(nodes[i]).dates && datedBelow(nodes, i, stop)) {
      // Skip a grouping heading that wraps deeper role and company pairs.
      onWrapper?.(nodes[i]);
      groups.push(...roleGroups(nodes, i + 1, stop, inExperience, onWrapper));
      i = stop;
      continue;
    }
    const members = children.map((child, n) => ({
      inner: child,
      end: n + 1 < children.length ? children[n + 1] : stop,
    }));
    groups.push({ outer: i, end: stop, members });
    i = stop;
  }
  return groups;
}

export type OutlineRole = {
  label: string;
  title: string;
  org: string;
  dates: string;
  /** Role and company were given separately. */
  split: boolean;
  paired: boolean;
  /** Line index where this role's block starts. */
  start: number;
  end: number;
  headingLines: number[];
  dateLines: number[];
  body: string[];
};

export type OutlineSection = {
  label: string;
  heading: string;
  kind: SectionKind | null;
  start: number;
  /** First line that belongs to a role, or `end`. */
  bodyEnd: number;
  end: number;
  /** False when top-level role headings have no Experience heading above them. */
  explicit: boolean;
  roles: OutlineRole[];
};

export type Outline = {
  lines: string[];
  nameLine: number;
  headerEnd: number;
  sectionLevel: number;
  roleLevel: number;
  companyFirst: boolean;
  sections: OutlineSection[];
};

function combined(text: string) {
  const [title, ...rest] = text.split(/\s+—\s+/);
  const org = rest.join(" — ").trim();
  return org ? { title: title.trim(), org } : { title: "", org: text.trim() };
}

export function cvOutline(markdown: string): Outline {
  const lines = markdown.split("\n");
  const nodes = parseHeadingNodes(lines);
  const lineOf = (index: number) => (index < nodes.length ? nodes[index].line : lines.length);

  let first = 1;
  let nameLine = -1;
  const top = nodes[1];
  if (top && top.level === 1) {
    const kind = sectionKind(top.title);
    if (!kind || kind === "other") {
      nameLine = top.line;
      first = 2;
    }
  }
  const levels = nodes.slice(first).map((node) => node.level);
  let shallowest = levels.length ? Math.min(...levels) : 2;
  // A stray H1 inside an ordinary "## Experience" CV does not move the section level.
  const known = (level: number) =>
    nodes.slice(first).some((node) => node.level === level && ["experience", "summary", "education"].includes(sectionKind(node.title) || ""));
  if (shallowest === 1 && !known(1) && nodes.some((node) => node.level === 2 && sectionKind(node.title) === "experience")) shallowest = 2;
  const sectionLevel = shallowest > 2 && !nodes.slice(first).some((node) => sectionKind(node.title)) ? 2 : shallowest;

  const sections: OutlineSection[] = [];
  const outline: Outline = {
    lines,
    nameLine,
    headerEnd: lines.length,
    sectionLevel,
    roleLevel: Math.min(6, sectionLevel + 1),
    companyFirst: false,
    sections,
  };

  type Pending = { section: OutlineSection; groups: RoleGroup[] };
  const pending: Pending[] = [];
  const implicit =
    sectionLevel === 1 &&
    !nodes.slice(first).some((node) => node.level === 1 && sectionKind(node.title) === "experience");
  if (implicit && nodes.slice(first).some((node, n) => node.level === 1 && isImplicitGroup(nodes, n + first))) {
    outline.roleLevel = 1;
  }

  let i = first;
  while (i < nodes.length) {
    const node = nodes[i];
    if (node.level > sectionLevel) {
      i++;
      continue;
    }
    const end = subtreeEnd(nodes, i);
    if (outline.roleLevel === 1 && isImplicitGroup(nodes, i)) {
      let section = sections[sections.length - 1];
      if (!section || section.explicit) {
        section = { label: "Experience", heading: "", kind: "experience", start: node.line, bodyEnd: node.line, end: 0, explicit: false, roles: [] };
        sections.push(section);
        pending.push({ section, groups: [] });
      }
      section.end = lineOf(end);
      pending[pending.length - 1].groups.push(...roleGroups(nodes, i, end, false));
      i = end;
      continue;
    }
    const kind = sectionKind(node.title);
    const heading = node.title.trim();
    const section: OutlineSection = {
      label: kind === "experience" ? "Experience" : headingKey(heading) === "education" ? "Education" : heading,
      heading,
      kind,
      start: node.line,
      bodyEnd: lineOf(end),
      end: lineOf(end),
      explicit: true,
      roles: [],
    };
    sections.push(section);
    if (kind === "experience" && i + 1 < end) {
      const roleLevel = Math.min(...nodes.slice(i + 1, end).map((child) => child.level));
      outline.roleLevel = roleLevel;
      const groups = roleGroups(nodes, i + 1, end, true);
      section.bodyEnd = groups.length ? lineOf(groups[0].outer) : section.end;
      pending.push({ section, groups });
    }
    i = end;
  }
  if (sections.length) outline.headerEnd = sections[0].start;

  const allGroups = pending.flatMap((entry) => entry.groups);
  const paired = allGroups.filter((group) => group.members.length);
  const orientations = outerIsTitle(
    paired.map((group) => ({
      outer: nodeTenure(nodes[group.outer]).text,
      inner: nodeTenure(nodes[group.members[0].inner]).text,
    })),
  );
  outline.companyFirst = orientations.filter((value) => !value).length > orientations.length / 2;
  const orientation = new Map(paired.map((group, n) => [group, orientations[n]]));

  const make = (
    startNode: number,
    endNode: number,
    outer: HeadingNode,
    inner: HeadingNode | null,
    titleFirst: boolean,
    headed: number[],
  ): OutlineRole => {
    const a = nodeTenure(outer);
    const b = inner ? nodeTenure(inner) : null;
    const dates = b?.dates || a.dates;
    const dateLines: number[] = [];
    if (a.consumed >= 0 && headed.includes(outer.line)) dateLines.push(outer.line + 1 + a.consumed);
    if (inner && b && b.consumed >= 0) dateLines.push(inner.line + 1 + b.consumed);
    const start = lineOf(startNode);
    const end = lineOf(endNode);
    const body: string[] = [];
    for (let n = start; n < end; n++) if (!headed.includes(n) && !dateLines.includes(n)) body.push(lines[n]);
    const { title, org } = b ? (titleFirst ? { title: a.text, org: b.text } : { title: b.text, org: a.text }) : combined(a.text);
    return {
      label: title ? `${title}, ${org}` : org,
      title,
      org,
      dates,
      split: Boolean(title && org),
      paired: Boolean(inner),
      start,
      end,
      headingLines: headed,
      dateLines,
      body,
    };
  };

  for (const { section, groups } of pending) {
    for (const group of groups) {
      const outer = nodes[group.outer];
      if (!group.members.length) {
        section.roles.push(make(group.outer, group.end, outer, null, true, [outer.line]));
        continue;
      }
      group.members.forEach((member, n) => {
        const inner = nodes[member.inner];
        section.roles.push(
          make(n === 0 ? group.outer : member.inner, member.end, outer, inner, orientation.get(group) ?? true, n === 0 ? [outer.line, inner.line] : [inner.line]),
        );
      });
    }
  }
  return outline;
}

/** A top-level heading that holds a role directly, used when a CV keeps its employers at H1. */
export function isImplicitGroup(nodes: HeadingNode[], index: number) {
  const node = nodes[index];
  if (node.level !== 1 || sectionKind(node.title)) return false;
  return containsDatedRole(nodes, index, subtreeEnd(nodes, index));
}
