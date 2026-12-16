export type BobbieComment = {
  id: string;
  name: string;
  message: string;
  createdAt: number;
};

const STORAGE_KEY = "bobbie-tribute-comments-v1";

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function loadComments(): BobbieComment[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as BobbieComment[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((c) => c?.id && c?.name && c?.message && typeof c.createdAt === "number")
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function saveComments(comments: BobbieComment[]) {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(comments));
  } catch {
    /* quota / private mode — ignore for prototype */
  }
}

export function addComment(input: {
  name: string;
  message: string;
}): BobbieComment[] {
  const next: BobbieComment = {
    id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: input.name.trim(),
    message: input.message.trim(),
    createdAt: Date.now(),
  };
  const list = [next, ...loadComments()];
  saveComments(list);
  return list;
}
