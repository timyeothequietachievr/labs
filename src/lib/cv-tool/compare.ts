export type CompareKind = "h1" | "h2" | "h3" | "h4" | "bullet" | "p";

export type CompareLine = {
  kind: CompareKind;
  text: string;
  bold: boolean[];
  formats?: string[];
  marker?: string;
};

type Token = {
  value: string;
  line: number;
  start: number;
  end: number;
};

export type CompareSegment = {
  type: "same" | "added" | "deleted" | "format" | "moved";
  text: string;
  bold: boolean;
  format?: string;
  title?: string;
};

export type CompareItem =
  | {
      type: "line";
      kind: CompareKind;
      marker?: string;
      segments: CompareSegment[];
      notes: string[];
      moved: boolean;
    }
  | { type: "deleted"; line: CompareLine };

export const KIND_LABEL: Record<CompareKind, string> = {
  h1: "Title",
  h2: "Section heading",
  h3: "Subheading",
  h4: "Subheading",
  bullet: "Bullet",
  p: "Paragraph",
};

export function parseCompareLines(markdown: string): CompareLine[] {
  const out: CompareLine[] = [];
  for (const raw of markdown.replace(/\r/g, "").split("\n")) {
    if (!raw.trim()) continue;
    let kind: CompareKind = "p";
    let content = raw;
    let marker: string | undefined;
    const heading = raw.match(/^(#{1,6})\s+(.+)$/);
    const bullet = raw.match(/^\s*[-*+•]\s+(.*)$/);
    const numbered = raw.match(/^\s*(\d+[.)])\s+(.*)$/);
    if (bullet) {
      kind = "bullet";
      content = bullet[1];
    } else if (numbered) {
      kind = "bullet";
      content = numbered[2];
      marker = numbered[1];
    } else if (heading) {
      const level = heading[1].length;
      kind = level === 1 ? "h1" : level === 2 ? "h2" : level === 3 ? "h3" : "h4";
      content = heading[2];
    } else if (raw.startsWith("> ")) {
      content = raw.slice(2);
    }
    let text = "";
    const bold: boolean[] = [];
    const formats: string[] = [];
    const parse = (value: string, isBold = false, style: string[] = []) => {
      const pattern =
        /(\*\*[^*]+(?:\*(?!\*)[^*]*)*\*\*|~~[^~]+~~|`[^`]+`|<u>.*?<\/u>|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\)|(?<![\p{L}\p{N}_])_[^_\n]+_(?![\p{L}\p{N}_])|(?<![\p{L}\p{N}*])\*[^*\n]+\*(?![\p{L}\p{N}*]))/gu;
      const add = (part: string) => {
        text += part;
        for (let i = 0; i < part.length; i++) {
          bold.push(isBold);
          formats.push(style.join(" "));
        }
      };
      let last = 0;
      for (const match of value.matchAll(pattern)) {
        const index = match.index ?? 0;
        add(value.slice(last, index));
        const token = match[0];
        if (token.startsWith("**")) parse(token.slice(2, -2), true, style);
        else if (token.startsWith("~~")) parse(token.slice(2, -2), isBold, [...style, "strike"]);
        else if (token.startsWith("`")) {
          text += token.slice(1, -1);
          for (let i = 1; i < token.length - 1; i++) {
            bold.push(isBold);
            formats.push([...style, "code"].join(" "));
          }
        } else if (token.startsWith("<u>")) parse(token.slice(3, -4), isBold, [...style, "underline"]);
        else if (token.startsWith("[")) {
          const link = token.match(/^\[([^\]]+)\]\((.+)\)$/)!;
          parse(link[1], isBold, [...style, "link"]);
        } else parse(token.slice(1, -1), isBold, [...style, "italic"]);
        last = index + token.length;
      }
      add(value.slice(last));
    };
    parse(content);
    const trimmed = text.trimEnd();
    out.push({
      kind,
      text: trimmed,
      bold: bold.slice(0, trimmed.length),
      formats: formats.slice(0, trimmed.length),
      ...(marker ? { marker } : {}),
    });
  }
  return out;
}

function tokenize(lines: CompareLine[]): Token[] {
  const tokens: Token[] = [];
  lines.forEach((line, index) => {
    const pattern = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(line.text))) {
      tokens.push({
        value: match[0],
        line: index,
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  });
  return tokens;
}

/** Return matching index pairs from a longest common subsequence. */
function common<T>(a: T[], b: T[], equal: (x: T, y: T) => boolean): Array<[number, number]> {
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && equal(a[prefix], b[prefix])) prefix++;
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    equal(a[a.length - 1 - suffix], b[b.length - 1 - suffix])
  ) {
    suffix++;
  }
  const result: Array<[number, number]> = [];
  for (let i = 0; i < prefix; i++) result.push([i, i]);

  const n = a.length - prefix - suffix;
  const m = b.length - prefix - suffix;
  if (n && m) {
    const width = m + 1;
    if ((n + 1) * width <= 12_000_000) {
      const table = n < 65535 && m < 65535 ? new Uint16Array((n + 1) * width) : new Uint32Array((n + 1) * width);
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          table[i * width + j] = equal(a[prefix + i], b[prefix + j])
            ? table[(i + 1) * width + j + 1] + 1
            : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (equal(a[prefix + i], b[prefix + j])) {
          result.push([prefix + i, prefix + j]);
          i++;
          j++;
        } else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) {
          i++;
        } else {
          j++;
        }
      }
    } else {
      // Bound memory for unusually large documents while still marking every difference.
      let j = 0;
      for (let i = 0; i < n && j < m; i++) {
        const limit = Math.min(m, j + 100);
        for (let k = j; k < limit; k++) {
          if (equal(a[prefix + i], b[prefix + k])) {
            result.push([prefix + i, prefix + k]);
            j = k + 1;
            break;
          }
        }
      }
    }
  }
  for (let i = 0; i < suffix; i++) result.push([a.length - suffix + i, b.length - suffix + i]);
  return result;
}

function tokenBold(lines: CompareLine[], token: Token) {
  return lines[token.line].bold.slice(token.start, token.end).every(Boolean);
}

function similarity(a: CompareLine, b: CompareLine) {
  const words = (line: CompareLine) =>
    new Set((line.text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter((word) => word.length > 1));
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  x.forEach((word) => {
    if (y.has(word)) shared++;
  });
  return (2 * shared) / (x.size + y.size);
}

export function compareCvs(leftText: string, rightText: string) {
  const left = parseCompareLines(leftText);
  const right = parseCompareLines(rightText);
  const a = tokenize(left);
  const b = tokenize(right);

  const aByLine: number[][] = left.map(() => []);
  const bByLine: number[][] = right.map(() => []);
  a.forEach((token, i) => aByLine[token.line].push(i));
  b.forEach((token, i) => bByLine[token.line].push(i));

  // Anchor on identical lines, then compare the words between those anchors.
  const anchors = common(left, right, (x, y) => x.text === y.text);
  const leftToRight = new Map<number, number>();
  const rightToLeft = new Map<number, number>();
  const movedLeft = new Set<number>();
  const movedRight = new Map<number, number>();

  function pair(i: number, j: number) {
    leftToRight.set(i, j);
    rightToLeft.set(j, i);
  }

  const anchorLeft = new Set(anchors.map(([i]) => i));
  const anchorRight = new Set(anchors.map(([, j]) => j));

  // Recognise complete lines that moved elsewhere in the CV.
  right.forEach((line, j) => {
    if (anchorRight.has(j)) return;
    const i = left.findIndex(
      (candidate, index) => !anchorLeft.has(index) && !movedLeft.has(index) && candidate.text === line.text,
    );
    if (i >= 0) {
      movedLeft.add(i);
      movedRight.set(j, i);
    }
  });

  // Also recognise moved lines whose wording changed only slightly, such as added contact labels.
  right.forEach((line, j) => {
    if (anchorRight.has(j) || movedRight.has(j)) return;
    let best = -1;
    let bestScore = 0;
    left.forEach((candidate, i) => {
      if (anchorLeft.has(i) || movedLeft.has(i)) return;
      const score = similarity(candidate, line);
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    });
    if (best < 0 || bestScore < 0.6) return;

    // Only treat it as moved when another anchored or identical line separates the order.
    const crosses = anchors.some(([li, rj]) => (best < li && j > rj) || (best > li && j < rj));
    const crossesMoved = Array.from(movedRight.entries()).some(
      ([rj, li]) => (best < li && j > rj) || (best > li && j < rj),
    );
    if (crosses || crossesMoved) {
      movedLeft.add(best);
      movedRight.set(j, best);
    }
  });

  const allAnchors: Array<[number, number]> = [[-1, -1], ...anchors, [left.length, right.length]];
  for (let k = 0; k < allAnchors.length - 1; k++) {
    const [li, rj] = allAnchors[k];
    const [nextLi, nextRj] = allAnchors[k + 1];
    if (li >= 0) {
      aByLine[li].forEach((token, index) => pair(token, bByLine[rj][index]));
    }
    const leftTokens: number[] = [];
    const rightTokens: number[] = [];
    for (let i = li + 1; i < nextLi; i++) {
      if (!movedLeft.has(i)) leftTokens.push(...aByLine[i]);
    }
    for (let j = rj + 1; j < nextRj; j++) {
      if (!movedRight.has(j)) rightTokens.push(...bByLine[j]);
    }
    for (const [x, y] of common(leftTokens, rightTokens, (x, y) => a[x].value === b[y].value)) {
      pair(leftTokens[x], rightTokens[y]);
    }
  }

  movedRight.forEach((i, j) => {
    const lt = aByLine[i];
    const rt = bByLine[j];
    for (const [x, y] of common(lt, rt, (x, y) => a[x].value === b[y].value)) {
      pair(lt[x], rt[y]);
    }
  });

  // Match remaining phrases that moved or were combined into another line.
  // Only unmatched tokens are considered, so removed duplicates remain visible as removals.
  const relocatedLeft = new Set<number>();
  const relocatedRight = new Set<number>();
  let li = 0;
  while (li < a.length) {
    if (leftToRight.has(li)) {
      li++;
      continue;
    }
    let end = li + 1;
    while (end < a.length && !leftToRight.has(end) && a[end].line === a[li].line) end++;

    let cursor = li;
    while (cursor < end) {
      let bestStart = -1;
      let bestRight = -1;
      let bestLength = 0;
      for (let start = cursor; start < end; start++) {
        for (let j = 0; j < b.length; j++) {
          if (rightToLeft.has(j) || a[start].value !== b[j].value) continue;
          let length = 0;
          while (
            start + length < end &&
            j + length < b.length &&
            !rightToLeft.has(j + length) &&
            b[j + length].line === b[j].line &&
            a[start + length].value === b[j + length].value
          ) {
            length++;
          }
          if (length > bestLength) {
            bestLength = length;
            bestStart = start;
            bestRight = j;
          }
        }
      }
      if (bestLength === 0) break;
      const phrase = a.slice(bestStart, bestStart + bestLength);
      const meaningful = phrase.filter((token) => /[\p{L}\p{N}]/u.test(token.value));
      const significant =
        meaningful.length >= 2 ||
        (meaningful.length === 1 && meaningful[0].value.length >= 5);
      if (!significant) {
        cursor = bestStart + 1;
        continue;
      }
      for (let k = 0; k < bestLength; k++) {
        pair(bestStart + k, bestRight + k);
        relocatedLeft.add(bestStart + k);
        relocatedRight.add(bestRight + k);
      }
      cursor = bestStart + bestLength;
    }
    li = end;
  }

  // Recompute neighbours so relocated phrases do not affect where removed text appears.
  const orderedMatch = (i: number) =>
    leftToRight.has(i) && !movedLeft.has(a[i].line) && !relocatedLeft.has(i);

  type Deletion = { tokens: number[]; wholeLine: boolean };
  const inlineBefore = new Map<number, Deletion[]>();
  const inlineAfter = new Map<number, Deletion[]>();
  const blockBefore = new Map<number, CompareLine[]>();

  function add<K, V>(map: Map<K, V[]>, key: K, value: V) {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  }

  // Find the next and previous matched right-hand token for each left token.
  const nextRight: Array<number | null> = new Array(a.length).fill(null);
  const previousRight: Array<number | null> = new Array(a.length).fill(null);
  let next: number | null = null;
  for (let i = a.length - 1; i >= 0; i--) {
    nextRight[i] = next;
    if (orderedMatch(i)) next = leftToRight.get(i)!;
  }
  let previous: number | null = null;
  for (let i = 0; i < a.length; i++) {
    previousRight[i] = previous;
    if (orderedMatch(i)) previous = leftToRight.get(i)!;
  }

  left.forEach((line, i) => {
    const indices = aByLine[i];
    const deleted = indices.filter((index) => !leftToRight.has(index));
    if (!deleted.length) return;

    const movedTo = Array.from(movedRight.entries()).find(([, li]) => li === i)?.[0];

    if (deleted.length === indices.length) {
      const following = nextRight[indices[indices.length - 1]];
      const preceding = previousRight[indices[0]];
      let position = right.length;
      if (following !== null) {
        const followingLine = b[following].line;
        position = followingLine;
        // If the following match is inside a line, place the removed line before that line
        // unless the preceding match belongs to the same right-hand line.
        if (preceding !== null && b[preceding].line === followingLine && b[following].start > b[bByLine[followingLine][0]].start) {
          position = followingLine + 1;
        }
      }
      add(blockBefore, position, line);
      return;
    }

    let group: number[] = [];
    const flush = () => {
      if (!group.length) return;
      const first = group[0];
      const last = group[group.length - 1];
      let following: number | null = null;
      let preceding: number | null = null;
      for (let k = last + 1; k < a.length && a[k].line === i; k++) {
        if (leftToRight.has(k)) {
          following = leftToRight.get(k)!;
          break;
        }
      }
      for (let k = first - 1; k >= 0 && a[k].line === i; k--) {
        if (leftToRight.has(k)) {
          preceding = leftToRight.get(k)!;
          break;
        }
      }
      const deletion = { tokens: group, wholeLine: false };
      if (following !== null) {
        // Put a replacement before the newly added words on the same right-hand line.
        let position = following;
        if (preceding !== null && b[preceding].line === b[following].line) {
          position = preceding + 1;
        } else {
          while (
            position > 0 &&
            b[position - 1].line === b[following].line &&
            !rightToLeft.has(position - 1)
          ) {
            position--;
          }
        }
        add(inlineBefore, position, deletion);
      } else if (preceding !== null) {
        add(inlineAfter, preceding, deletion);
      } else if (movedTo !== undefined) {
        add(inlineBefore, bByLine[movedTo][0], deletion);
      }
      group = [];
    };
    deleted.forEach((index, k) => {
      if (k > 0 && index !== deleted[k - 1] + 1) flush();
      group.push(index);
    });
    flush();
  });

  const items: CompareItem[] = [];

  function deletionSegments(deletion: Deletion): CompareSegment[] {
    const first = a[deletion.tokens[0]];
    const last = a[deletion.tokens[deletion.tokens.length - 1]];
    const line = left[first.line];
    const out: CompareSegment[] = [];
    for (let i = first.start; i < last.end; i++) {
      const bold = line.bold[i];
      const format = line.formats?.[i] || "";
      const prev = out[out.length - 1];
      if (prev && prev.bold === bold && (prev.format || "") === format) prev.text += line.text[i];
      else out.push({ type: "deleted", text: line.text[i], bold, ...(format ? { format } : {}) });
    }
    return out;
  }

  right.forEach((line, j) => {
    for (const removed of blockBefore.get(j) || []) items.push({ type: "deleted", line: removed });

    const segments: CompareSegment[] = [];
    const notes: string[] = [];
    const moved = movedRight.has(j);
    if (moved) notes.push("Moved");

    function push(segment: CompareSegment) {
      if (!segment.text) return;
      const prev = segments[segments.length - 1];
      if (prev && prev.type === segment.type && prev.bold === segment.bold && (prev.format || "") === (segment.format || "") && prev.title === segment.title) {
        prev.text += segment.text;
      } else {
        segments.push({ ...segment });
      }
    }

    const indices = bByLine[j];
    const kinds = new Map<CompareKind, number>();
    for (const index of indices) {
      const source = rightToLeft.get(index);
      if (source !== undefined) {
        const kind = left[a[source].line].kind;
        kinds.set(kind, (kinds.get(kind) || 0) + 1);
      }
    }
    let previousKind: CompareKind | null = null;
    let most = 0;
    kinds.forEach((count, kind) => {
      if (count > most) {
        most = count;
        previousKind = kind;
      }
    });
    if (previousKind && KIND_LABEL[previousKind] !== KIND_LABEL[line.kind]) {
      notes.push(`Was ${KIND_LABEL[previousKind as CompareKind].toLowerCase()}`);
    }

    const whollyAdded = indices.length > 0 && indices.every((index) => !rightToLeft.has(index));
    if (whollyAdded) notes.push("Added");

    let cursor = 0;
    const appendGap = (end: number) => {
      while (cursor < end) {
        const bold = line.bold[cursor];
        const format = line.formats?.[cursor] || "";
        const prev = segments[segments.length - 1];
        let type: CompareSegment["type"] = "same";
        let title: string | undefined;
        // Join highlighted words across the whitespace between them.
        if (prev && (prev.type === "added" || prev.type === "format" || prev.type === "moved")) {
          const nextToken = indices.find((index) => index >= 0 && b[index].start >= end);
          if (nextToken !== undefined && classify(nextToken).type === prev.type) {
            type = prev.type;
            title = prev.title;
          }
        }
        push({ type, text: line.text[cursor], bold, title, ...(format ? { format } : {}) });
        cursor++;
      }
    };

    function classify(index: number): { type: CompareSegment["type"]; title?: string } {
      const token = b[index];
      const sourceIndex = rightToLeft.get(index);
      if (sourceIndex === undefined) return { type: "added" };
      const source = a[sourceIndex];
      if (relocatedRight.has(index)) return { type: "moved", title: "Moved" };
      const before = tokenBold(left, source);
      const after = tokenBold(right, token);
      if (before !== after) {
        return { type: "format", title: after ? "Bold added" : "Bold removed" };
      }
      return { type: "same" };
    }

    function insertDeletion(deletion: Deletion) {
      const prev = segments[segments.length - 1];
      if (prev && !/\s$/.test(prev.text)) push({ type: "same", text: " ", bold: false });
      deletionSegments(deletion).forEach(push);
    }

    indices.forEach((index, k) => {
      const token = b[index];
      appendGap(token.start);
      const before = inlineBefore.get(index) || [];
      before.forEach((deletion) => {
        insertDeletion(deletion);
        push({ type: "same", text: " ", bold: false });
      });

      const kind = classify(index);
      for (let c = token.start; c < token.end; c++) {
        const format = line.formats?.[c] || "";
        push({ type: kind.type, text: line.text[c], bold: line.bold[c], title: kind.title, ...(format ? { format } : {}) });
      }
      cursor = token.end;

      const after = inlineAfter.get(index) || [];
      after.forEach((deletion) => {
        insertDeletion(deletion);
        if (k < indices.length - 1 && b[indices[k + 1]].start === token.end) {
          push({ type: "same", text: " ", bold: false });
        }
      });

      // Show changes to spacing within a line.
      if (k < indices.length - 1) {
        const nextIndex = indices[k + 1];
        const sourceIndex = rightToLeft.get(index);
        const nextSource = rightToLeft.get(nextIndex);
        if (
          sourceIndex !== undefined &&
          nextSource === sourceIndex + 1 &&
          a[sourceIndex].line === a[nextSource].line &&
          !inlineAfter.has(index) &&
          !inlineBefore.has(nextIndex)
        ) {
          const oldSpace = left[a[sourceIndex].line].text.slice(a[sourceIndex].end, a[nextSource].start);
          const newSpace = line.text.slice(token.end, b[nextIndex].start);
          if (oldSpace !== newSpace) {
            if (newSpace) {
              push({ type: "format", text: newSpace, bold: line.bold[cursor], title: "Spacing changed" });
              cursor = b[nextIndex].start;
            }
            if (!notes.includes("Spacing changed")) notes.push("Spacing changed");
          }
        }
      }
    });
    appendGap(line.text.length);
    items.push({ type: "line", kind: line.kind, segments, notes, moved, ...(line.marker ? { marker: line.marker } : {}) });
  });

  for (const removed of blockBefore.get(right.length) || []) items.push({ type: "deleted", line: removed });

  let changed = 0;
  let removed = 0;
  for (const item of items) {
    if (item.type === "deleted") removed++;
    else if (item.notes.length || item.segments.some((segment) => segment.type !== "same")) changed++;
  }
  return { left, items, changed, removed };
}
