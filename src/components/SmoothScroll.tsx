import { useEffect } from "react";
import Lenis from "lenis";

/**
 * Crisp, zero-latency inertial scrolling on desktop fine pointers.
 * - Uses native 120Hz touch inertia on mobile/coarse pointers (zero idle RAF loop).
 * - Respects prefers-reduced-motion.
 * - Intercepts in-page hash links so anchors glide instead of jumping.
 */
export function SmoothScroll() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const isTouchOrCoarse = window.matchMedia("(pointer: coarse), (hover: none)").matches;

    let lenis: Lenis | null = null;
    let raf = 0;

    if (!reduced && !isTouchOrCoarse) {
      lenis = new Lenis({
        lerp: 0.11,
        smoothWheel: true,
        wheelMultiplier: 0.95,
        touchMultiplier: 1.5,
        syncTouch: false,
        autoRaf: false,
      });

      const loop = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }

    const onClick = (e: globalThis.MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.(
        'a[href^="#"]',
      ) as HTMLAnchorElement | null;
      if (!target) return;
      const hash = target.getAttribute("href");
      if (!hash || hash === "#") return;
      const el = document.querySelector(hash) as HTMLElement | null;
      if (!el) return;
      e.preventDefault();
      if (lenis) {
        lenis.scrollTo(el, { offset: -90, duration: 1.1 });
      } else {
        const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 80);
        window.scrollTo({ top, behavior: reduced ? "auto" : "smooth" });
      }
    };
    document.addEventListener("click", onClick);

    return () => {
      document.removeEventListener("click", onClick);
      if (raf) cancelAnimationFrame(raf);
      lenis?.destroy();
    };
  }, []);

  return null;
}
