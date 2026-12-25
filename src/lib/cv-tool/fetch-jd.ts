import { fetchJobDescriptionText } from "@/lib/job-search/enrich-jd";

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"');
}

function htmlToText(html: string) {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<h1\b[^>]*>/gi, "\n# ")
      .replace(/<h2\b[^>]*>/gi, "\n## ")
      .replace(/<h3\b[^>]*>/gi, "\n### ")
      .replace(/<\/(p|div|h[1-6]|li|tr|br|hr)[^>]*>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}

function jobPostingFromHtml(html: string) {
  const blocks = [
    ...html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
    ),
  ];
  for (const block of blocks) {
    try {
      const parsed = JSON.parse(block[1]) as
        | { "@type"?: string; title?: string; description?: string }
        | Array<{ "@type"?: string; title?: string; description?: string }>;
      const items = Array.isArray(parsed) ? parsed : [parsed];
      const job = items.find((item) => item["@type"] === "JobPosting");
      if (!job?.description) continue;
      const body = htmlToText(job.description);
      if (body.length < 120) continue;
      const title = job.title ? `${job.title}\n\n` : "";
      return `${title}${body}`.slice(0, 40000);
    } catch {
      // Ignore malformed structured data and keep looking.
    }
  }
  return null;
}

export async function fetchCvJobDescription(url: string) {
  const plain = await fetchJobDescriptionText(url);

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "QuietAchieverCvTool/1.0 (+https://labs.thequietachievr.com)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return plain;
    const html = await res.text();
    const structured = jobPostingFromHtml(html);
    const headed = htmlToText(html);
    if (structured && structured.length >= 120) return structured;
    if (headed.length >= 400) return headed.slice(0, 40000);
    return plain;
  } catch {
    return plain;
  }
}
