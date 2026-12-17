import { getSupabase, useSupabaseStore } from "@/lib/job-search/supabase";

export type BobbieCommentRow = {
  id: string;
  name: string;
  body: string;
  created_at: string;
  approved: boolean;
};

export type BobbieComment = {
  id: string;
  name: string;
  message: string;
  createdAt: number;
  approved?: boolean;
};

function mapRow(row: BobbieCommentRow): BobbieComment {
  return {
    id: row.id,
    name: row.name,
    message: row.body,
    createdAt: new Date(row.created_at).getTime(),
    approved: row.approved,
  };
}

export function bobbieCommentsConfigured() {
  return useSupabaseStore();
}

export async function listBobbieComments(opts?: {
  includeUnapproved?: boolean;
}): Promise<BobbieComment[]> {
  const sb = getSupabase();
  let query = sb
    .from("bobbie_comments")
    .select("id, name, body, created_at, approved")
    .order("created_at", { ascending: false })
    .limit(200);

  if (!opts?.includeUnapproved) {
    query = query.eq("approved", true);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data as BobbieCommentRow[]).map(mapRow);
}

export async function createBobbieComment(input: {
  name: string;
  message: string;
}): Promise<BobbieComment> {
  const name = input.name.trim();
  const body = input.message.trim();
  if (!name || !body) {
    throw new Error("Name and message are required");
  }
  if (name.length > 80) throw new Error("Name is too long");
  if (body.length > 2000) throw new Error("Message is too long");

  const sb = getSupabase();
  const { data, error } = await sb
    .from("bobbie_comments")
    .insert({
      name,
      body,
      approved: true,
    })
    .select("id, name, body, created_at, approved")
    .single();

  if (error) throw error;
  return mapRow(data as BobbieCommentRow);
}

export async function deleteBobbieComment(id: string): Promise<void> {
  const commentId = id.trim();
  if (!commentId) throw new Error("Comment id is required");

  const sb = getSupabase();
  const { error } = await sb.from("bobbie_comments").delete().eq("id", commentId);
  if (error) throw error;
}
