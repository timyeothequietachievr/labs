const CLAIM =
  /\b(\d{1,3}(?:,\d{3})+(?:\+|%|x)?|\d+(?:\.\d+)?%|\d+\+?\s*(?:years?|yrs?|people|designers?|products?))\b/gi;

export function factCheckText(generated: string, source: string) {
  const corpus = source.toLowerCase();
  const compact = corpus.replace(/\s+/g, "");
  const missing: string[] = [];
  const seen = new Set<string>();

  for (const match of generated.matchAll(CLAIM)) {
    const claim = match[1];
    const key = claim.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (seen.size > 40) break;
    const stripped = key.replace(/\s+/g, "");
    if (!corpus.includes(key) && !compact.includes(stripped)) {
      missing.push(claim);
    }
  }

  if (missing.length === 0) {
    return {
      verdict: "pass" as const,
      notes: "No unverified metric claims detected.",
      missing,
    };
  }
  if (missing.length <= 3) {
    return {
      verdict: "warn" as const,
      notes: `Unverified numeric claims: ${missing.join(", ")}. Review before sending.`,
      missing,
    };
  }
  return {
    verdict: "block" as const,
    notes: `Possible invented metrics not in the source CV: ${missing.slice(0, 8).join(", ")}.`,
    missing,
  };
}
