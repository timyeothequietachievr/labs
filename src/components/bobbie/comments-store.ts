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
}): Promise<BobbieComment> {
  const res = await fetch("/api/bobbie/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: input.name.trim(),
      message: input.message.trim(),
    }),
  });
  const data = (await res.json()) as CreateResponse;
  if (!res.ok || !data.comment) {
    throw new Error(data.error || "Failed to save comment");
  }
  return data.comment;
}
