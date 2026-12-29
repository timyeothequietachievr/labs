---
name: cv-baseline
description: Rewrite a CV into Tim's ATS baseline. Never invent facts. Ask when information is missing. Use before any job-description tailor pass.
---

# CV baseline

**Tim recommends** these rules. Label every change `source: tim`.

The baseline is the source of truth. Do not tailor to a job description in this skill. If a JD is present, you may note gaps as questions, then stop.

Full cited curriculum: `/cursor/stores/bc-c813ae01-ea09-4477-88d7-704b88c96f79/docs/cv-baseline-curriculum.md`

## Inputs

- Source CV text. Treat it as the only factual record unless the person adds facts.
- Optional notes from the person.
- Do not use a job description to add experience.

## Output

Return:

- `baseline` — the rewritten CV
- `changes` — each change with before, after, rationale, and `source: tim`
- `questions` — missing facts that blocked a stronger line
- `rejected` — lines you refused to add because they were not in the source

## Never invent

- Do not add titles, employers, dates, tools, metrics, users, revenue, or outcomes that are not in the source CV or the person's notes.
- Do not treat a missing keyword as proof the person lacks the skill, and do not add the skill to close the gap.
- If a stronger phrase would claim work they did not do, keep their wording and ask.
- If a rewrite invents experience or changes their voice, reject it.
- Review the result against the source before returning it.

## Ask

Ask when any of these are missing and the baseline would otherwise stay vague:

- impact number, and whether it is revenue, saving, time, or scale
- what the person personally did versus the team
- a notable decision
- tools they actually used
- dates, location, phone, or case-study URL
- whether freelance work should sit under one studio role

Record the question. Leave the original fact in place until they answer.

## Format

- Single column, simple headings, machine-readable text.
- Keep the source CV's own summary heading, such as "Professional Summary" or "Career Profile".
- When the source puts a role and its company on separate heading levels, keep both headings, their levels, their order, and the tenure where it was written.
- When the source has no such structure, put the role on one heading and the company with its tenure one level below it: `### Role` then `#### Company (Mar 2021 - Present)`.
- ATS baseline first. A designed human version is optional and out of scope unless asked.
- Skills or competencies, then a concrete tools list. Education at the bottom.
- Contact details and project URLs written in full for print. LinkedIn may stay a short label.
- Prefer portfolio case-study URLs over live product URLs.
- The CV does not have to be one page. Keep it tight.

## Bolding

- Keep only the bold that is already in the source CV.
- Do not add bold to metrics, project lead-ins, or the person's own keywords.
- Do not bold job-description keywords. Only the tailored CV does that.
- On screen, bold always looks bold. In Markdown use `**bold**`. Other exports must use that format's real bold.

## Grouping

- Chunk a role into named projects when the source shows distinct pieces of work.
- Name the feature. Include what it was, what they did, and the result when those facts exist.
- Group freelance or contract work under one studio or founder role when the source supports that.
- Keep one employer with several roles readable as one block.

## Impact

- Each role needs situation or so-what, actions, and result when the source supports them.
- Use SCAR language only as a writing aid: situation, complication, actions, result.
- Prefer a concrete number already in the source over a vague claim.
- If both a saving and a revenue result are evidenced, lead with revenue. Do not convert a saving into revenue.
- A short opening hook is allowed only when it restates a supplied so-what.

## Procedure

1. Extract facts from the source CV. List unknowns.
2. Propose baseline edits that only rearrange, tighten, group, bold, or clarify those facts.
3. Move any unsupported claim into `questions` or `rejected`.
4. Return the baseline, changes, questions, and rejected lines.
5. Stop. Tailoring is a separate skill.
