export type BobbieCommentNotifyInput = {
  name: string;
  message: string;
  commentId?: string;
};

export type BobbieCommentNotifyResult =
  | { ok: true; id?: string }
  | { ok: false; reason: string };

const TRIBUTE_URL = "https://bobbie.thequietachievr.com/bobbie";
const DEFAULT_TO = "bobbietribute@thequietachievr.com";
const DEFAULT_FROM = "Bobbie Tribute <bobbietribute@thequietachievr.com>";

/**
 * Email Tim when a new Bobbie comment is saved.
 * Uses Resend (same stack as Quiet Achiever newsletter). Missing API key = no-op failure.
 */
export async function notifyBobbieComment(
  input: BobbieCommentNotifyInput,
): Promise<BobbieCommentNotifyResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { ok: false, reason: "RESEND_API_KEY is not set" };
  }

  const to = (process.env.BOBBIE_NOTIFY_EMAIL ?? DEFAULT_TO).trim();
  const from = (process.env.BOBBIE_NOTIFY_FROM ?? DEFAULT_FROM).trim();
  const author = input.name.trim();
  const body = input.message.trim();

  const subject = `New Bobbie comment from ${author}`;
  const text = [
    `${author} left a comment on Bobbie:`,
    "",
    body,
    "",
    `Open tribute: ${TRIBUTE_URL}`,
    input.commentId ? `Comment id: ${input.commentId}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  const html = `
    <p><strong>${escapeHtml(author)}</strong> left a comment on Bobbie:</p>
    <blockquote style="margin:12px 0;padding:12px 16px;border-left:3px solid #ccc;white-space:pre-wrap;">${escapeHtml(body)}</blockquote>
    <p><a href="${TRIBUTE_URL}">Open tribute</a></p>
  `.trim();

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text,
        html,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!res.ok) {
      return {
        ok: false,
        reason:
          payload.message ||
          payload.name ||
          `Resend HTTP ${res.status}`,
      };
    }

    return { ok: true, id: payload.id };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "Resend request failed",
    };
  }
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
