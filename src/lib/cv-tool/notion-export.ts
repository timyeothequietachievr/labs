const NOTION_VERSION = "2022-06-28";

function token() {
  return (
    process.env.NOTION_INTEGRATION_TOKEN ||
    process.env.NOTION_API_KEY ||
    process.env.NOTION_TOKEN ||
    null
  );
}

function parentPageId() {
  return process.env.CV_TOOL_NOTION_PARENT_PAGE_ID || null;
}

export function notionExportStatus() {
  if (!token()) {
    return {
      wired: false,
      message:
        "Notion export is not wired. Set NOTION_INTEGRATION_TOKEN and CV_TOOL_NOTION_PARENT_PAGE_ID, and share the parent page with the integration.",
    };
  }
  if (!parentPageId()) {
    return {
      wired: false,
      message:
        "Notion export is not wired. CV_TOOL_NOTION_PARENT_PAGE_ID is missing, so a career page cannot be created.",
    };
  }
  return { wired: true, message: "Notion career-page export is configured." };
}

function chunks(markdown: string) {
  const blocks = [];
  const paragraphs = markdown.split(/\n{2,}/);
  for (const paragraph of paragraphs) {
    const text = paragraph.slice(0, 1900);
    if (!text.trim()) continue;
    blocks.push({
      object: "block",
      type: "paragraph",
      paragraph: {
        rich_text: [{ type: "text", text: { content: text } }],
      },
    });
    if (blocks.length >= 90) break;
  }
  return blocks;
}

export async function createNotionCareerPage(title: string, markdown: string) {
  const status = notionExportStatus();
  if (!status.wired) {
    return { ok: false as const, wired: false, message: status.message };
  }

  const res = await fetch("https://api.notion.com/v1/pages", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token()}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      parent: { page_id: parentPageId() },
      properties: {
        title: {
          title: [{ type: "text", text: { content: title.slice(0, 200) } }],
        },
      },
      children: chunks(markdown),
    }),
  });

  if (!res.ok) {
    const detail = await res.text();
    return {
      ok: false as const,
      wired: true,
      message: `Notion did not create the page (${res.status}). ${detail.slice(0, 240)}`,
    };
  }

  const data = (await res.json()) as { id?: string; url?: string };
  return {
    ok: true as const,
    wired: true,
    message: "Created a Notion career page.",
    url: data.url || "",
    pageId: data.id || "",
  };
}
