export type BobbieComment = {
  id: string;
  name: string;
  message: string;
  createdAt: number;
  approved?: boolean;
};

type CommentsResponse = {
  comments?: BobbieComment[];
  error?: string;
};

type CreateResponse = {
  comment?: BobbieComment;
  error?: string;
};

export async function loadComments(): Promise<BobbieComment[]> {
  const res = await fetch("/api/bobbie/comments", { cache: "no-store" });
  const data = (await res.json()) as CommentsResponse;
  if (!res.ok) {
    throw new Error(data.error || "Failed to load comments");
  }
  return Array.isArray(data.comments) ? data.comments : [];
}

export async function addComment(input: {
  name: string;
  message: string;
  /** Honeypot — must stay empty for real users. */
  website?: string;
}): Promise<BobbieComment> {
  const res = await fetch("/api/bobbie/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name.trim(),
      message: input.message.trim(),
      website: input.website ?? "",
    }),
  });
  const data = (await res.json()) as CreateResponse;
  if (!res.ok || !data.comment) {
    throw new Error(data.error || "Failed to save comment");
  }
  return data.comment;
}

const LAST_SEEN_KEY = "bobbie-comments-last-seen";

export function getCommentsLastSeen(): number {
  if (typeof window === "undefined") return 0;
  const raw = window.localStorage.getItem(LAST_SEEN_KEY);
  const n = raw ? Number(raw) : 0;
  return Number.isFinite(n) ? n : 0;
}

export function setCommentsLastSeen(ts: number = Date.now()) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LAST_SEEN_KEY, String(ts));
}

export function countUnreadComments(
  comments: BobbieComment[],
  lastSeen: number = getCommentsLastSeen(),
): number {
  if (!lastSeen) return comments.length > 0 ? comments.length : 0;
  return comments.filter((c) => c.createdAt > lastSeen).length;
}
