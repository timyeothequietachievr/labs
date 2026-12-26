import { readFile } from "node:fs/promises";
import path from "node:path";

const DEFAULT_ROOT =
  "/cursor/stores/bc-c813ae01-ea09-4477-88d7-704b88c96f79/internal/fixtures";

export function fixtureRoot() {
  return process.env.CV_FIXTURE_ROOT || DEFAULT_ROOT;
}

async function readIfPresent(rel: string) {
  try {
    return await readFile(path.join(fixtureRoot(), rel), "utf8");
  } catch {
    return null;
  }
}

export async function loadTimCvFixture() {
  return readIfPresent("tim/tim-resume-RAM.extracted.txt");
}

export async function loadSampleJdFixture() {
  return readIfPresent("jds/lightspeed-senior-manager-product-design.md");
}
