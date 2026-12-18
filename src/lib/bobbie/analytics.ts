import posthog from "posthog-js";
import type { TributeMedia } from "@/components/bobbie/photos";

function ready() {
  return (
    typeof window !== "undefined" &&
    Boolean(posthog.__loaded) &&
    !window.location.pathname.startsWith("/admin")
  );
}

function photoName(media: TributeMedia) {
  const fromAlt = media.alt?.trim();
  if (fromAlt) return fromAlt;
  const file = media.src.split("/").pop()?.split("?")[0];
  return file || media.id;
}

export function mediaProps(media: TributeMedia, slotId?: string) {
  return {
    photo_id: media.id,
    photo_name: photoName(media),
    photo_kind: media.kind,
    photo_src: media.src,
    slot_id: slotId,
  };
}

export function trackBobbieEvent(
  event: string,
  properties?: Record<string, string | number | boolean | undefined | null>,
) {
  if (!ready()) return;
  posthog.capture(event, {
    surface: "bobbie",
    ...properties,
  });
}

export function trackPhotoExpanded(media: TributeMedia, slotId: string) {
  trackBobbieEvent("bobbie_photo_expanded", mediaProps(media, slotId));
}

export function trackPhotoClosed(
  media: TributeMedia,
  slotId: string,
  viewedMs: number,
) {
  trackBobbieEvent("bobbie_photo_closed", {
    ...mediaProps(media, slotId),
    viewed_ms: Math.round(viewedMs),
  });
}

export function trackAudioToggle(nextMuted: boolean) {
  trackBobbieEvent(nextMuted ? "bobbie_audio_muted" : "bobbie_audio_unmuted", {
    muted: nextMuted,
  });
}

export function trackCommentsOpened(source: "compose" | "list") {
  trackBobbieEvent("bobbie_comments_opened", { source });
}

export function trackCommentSubmitted() {
  trackBobbieEvent("bobbie_comment_submitted");
}

export function trackRefreshAll() {
  trackBobbieEvent("bobbie_refresh_all");
}
