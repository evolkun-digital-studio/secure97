"use client";

import Lenis from "lenis";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Smooth public pages and section links while keeping admin scrolling native. */
export function SmoothScroll() {
  const pathname = usePathname();
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");

  useEffect(() => {
    if (isAdmin) return;

    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let frame = 0;

    // IDs may contain characters that are invalid in a CSS selector.
    const hashTarget = (hash: string) => {
      try {
        return document.getElementById(decodeURIComponent(hash.slice(1)));
      } catch {
        return null;
      }
    };

    const scrollToHash = () => {
      const target = hashTarget(window.location.hash);
      if (target && lenis) {
        lenis.resize();
        lenis.scrollTo(target);
      }
    };

    const configure = () => {
      cancelAnimationFrame(frame);
      lenis?.destroy();
      lenis = null;
      if (motionPreference.matches) return;

      lenis = new Lenis({
        lerp: 0.085,
        wheelMultiplier: 0.9,
        smoothWheel: true,
        autoRaf: true,
        allowNestedScroll: true,
      });
      frame = requestAnimationFrame(scrollToHash);
    };

    // Capture before Next Link performs its native hash jump. Its click handler
    // still runs so mobile navigation can close normally.
    const onClick = (event: MouseEvent) => {
      if (!lenis || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.composedPath().find(
        (node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement,
      );
      if (!anchor || anchor.hasAttribute("download") ||
          (anchor.target && anchor.target !== "_self")) return;

      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin ||
          url.pathname !== window.location.pathname ||
          url.search !== window.location.search || !url.hash) return;
      const target = hashTarget(url.hash);
      if (!target) return;

      event.preventDefault();
      if (url.hash !== window.location.hash) {
        window.history.pushState(null, "", url.href);
      }
      lenis.resize();
      lenis.scrollTo(target);
    };

    configure();
    document.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", scrollToHash);
    motionPreference.addEventListener("change", configure);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("hashchange", scrollToHash);
      motionPreference.removeEventListener("change", configure);
      lenis?.destroy();
    };
  }, [pathname, isAdmin]);

  return null;
}
