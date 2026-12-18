"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import posthog from "posthog-js";

const POSTHOG_KEY =
  process.env.NEXT_PUBLIC_POSTHOG_KEY ||
  "phc_vvzGombu49viAehfCEQd9fKbnSHo6dWoDFMaPGiSMgYc";
const POSTHOG_HOST =
  process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

/** Dedupes React Strict Mode remounts for the same URL. */
let lastCapturedPageviewKey: string | null = null;

function getElementLabel(element: Element) {
  return (
    element.getAttribute("aria-label") ||
    element.getAttribute("title") ||
    element.textContent?.replace(/\s+/g, " ").trim().slice(0, 140) ||
    element.tagName.toLowerCase()
  );
}

function captureRoutePageview(pathname: string, search: string) {
  if (!POSTHOG_KEY || !POSTHOG_HOST || !posthog.__loaded) return;
  // Never track the localhost admin surface.
  if (pathname.startsWith("/admin")) return;

  const key = search ? `${pathname}?${search}` : pathname;
  if (lastCapturedPageviewKey === key) return;
  lastCapturedPageviewKey = key;

  const locationSearch = search ? `?${search}` : "";
  const currentUrl =
    window.location.pathname === pathname &&
    window.location.search === locationSearch
      ? window.location.href
      : `${window.location.origin}${pathname}${locationSearch}`;

  posthog.capture("$pageview", {
    $current_url: currentUrl,
    path: pathname,
    search,
    title: document.title,
    surface: "bobbie",
  });
}

function BobbiePostHogInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    if (!POSTHOG_KEY || !POSTHOG_HOST || posthog.__loaded) return;

    posthog.init(POSTHOG_KEY, {
      api_host: POSTHOG_HOST,
      autocapture: true,
      capture_pageview: false,
      capture_pageleave: true,
      persistence: "localStorage+cookie",
      person_profiles: "identified_only",
      loaded: (client) => {
        client.register({
          surface: "bobbie",
          app: "bobbie-tribute",
        });
        if (process.env.NODE_ENV === "development") {
          client.debug();
        }
      },
    });
  }, []);

  useEffect(() => {
    captureRoutePageview(pathname, search);
  }, [pathname, search]);

  useEffect(() => {
    if (!POSTHOG_KEY || !POSTHOG_HOST) return;

    const handleClick = (event: MouseEvent) => {
      if (window.location.pathname.startsWith("/admin")) return;
      const target = event.target;
      if (!(target instanceof Element)) return;

      const element = target.closest("a, button, [role='button']");
      if (!element || !posthog.__loaded) return;

      posthog.capture("ui_click", {
        surface: "bobbie",
        label: getElementLabel(element),
        tag: element.tagName.toLowerCase(),
        href: element instanceof HTMLAnchorElement ? element.href : undefined,
        id: element.id || undefined,
        path: window.location.pathname,
        page_title: document.title,
      });
    };

    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  return children;
}

/** Client analytics for `/bobbie` only — do not mount on `/admin`. */
export function BobbiePostHog({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <BobbiePostHogInner>{children}</BobbiePostHogInner>
    </Suspense>
  );
}
