import { Magnetic } from "./Reveal";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { Menu, X } from "lucide-react";
import { useEffect, useState } from "react";

const links = [
  { label: "Work", href: "#work" },
  { label: "About", href: "#about" },
  { label: "Services", href: "#services" },
  { label: "Why Me", href: "#why" },
  { label: "Experience", href: "#experience" },
  { label: "Reviews", href: "#reviews" },
  { label: "Contact", href: "#contact" },
];

const sectionIds = ["work", "about", "services", "why", "experience", "reviews", "contact"];

export function Nav() {
  const { scrollY } = useScroll();
  const opacity = useTransform(scrollY, [0, 120], [0.5, 1]);
  const [active, setActive] = useState<string>("");
  const [hidden, setHidden] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let last = window.scrollY;
    return scrollY.on("change", (v) => {
      if (Math.abs(v - last) < 4) return;
      const goingDown = v > last && v > 220;
      last = v;
      setHidden((prev) => (prev !== goingDown ? goingDown : prev));
    });
  }, [scrollY]);

  useEffect(() => {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setActive(e.target.id);
        });
      },
      { rootMargin: "-45% 0px -50% 0px", threshold: 0 },
    );
    sectionIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 768) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [mobileOpen]);

  return (
    <motion.header
      initial={{ y: -30, opacity: 0 }}
      animate={{ y: hidden && !mobileOpen ? -110 : 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="fixed left-1/2 top-[max(0.85rem,env(safe-area-inset-top))] z-50 w-[calc(100%-1.5rem)] max-w-5xl -translate-x-1/2 sm:top-6 sm:w-[calc(100%-2rem)]"
    >
      <motion.div
        style={{ opacity }}
        className="glass flex items-center justify-between rounded-full px-4 py-2.5 sm:px-6 sm:py-3"
      >
        <a
          href="#top"
          onClick={() => setMobileOpen(false)}
          className="font-display text-lg font-bold tracking-tight sm:text-xl"
        >
          Granth<span className="text-muted-foreground">.</span>
        </a>
        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => {
            const id = l.href.slice(1);
            const isActive = active === id;
            return (
              <a
                key={l.href}
                href={l.href}
                className="group relative rounded-full px-3 py-1.5 text-[0.72rem] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
              >
                {isActive && (
                  <motion.span
                    layoutId="nav-active"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-white/10"
                  />
                )}
                <span className="relative z-10">{l.label}</span>
              </a>
            );
          })}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <Magnetic strength={0.35}>
            <motion.a
              href="#contact"
              onClick={() => setMobileOpen(false)}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="group relative inline-flex min-h-[36px] items-center gap-1.5 overflow-hidden rounded-full bg-foreground px-3.5 py-2 text-[0.65rem] font-semibold uppercase text-background sm:px-4 sm:text-[0.7rem]"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-black/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              <span className="relative">Let's Talk</span>
            </motion.a>
          </Magnetic>
          <button
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-foreground transition-colors active:bg-white/15 md:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            id="mobile-nav-menu"
            aria-label="Mobile Navigation"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="liquid-glass-modal mt-2 rounded-3xl p-2 md:hidden"
          >
            <div className="grid grid-cols-2 gap-1">
              {links.map((l) => {
                const id = l.href.slice(1);
                const isActive = active === id;
                return (
                  <a
                    key={l.href}
                    href={l.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center justify-between rounded-2xl px-4 py-2.5 text-xs uppercase tracking-[0.18em] transition-colors ${
                      isActive
                        ? "bg-white/12 font-semibold text-foreground"
                        : "text-muted-foreground active:bg-white/[0.08] active:text-foreground"
                    }`}
                  >
                    <span>{l.label}</span>
                    {isActive && <span className="h-1.5 w-1.5 rounded-full bg-foreground" />}
                  </a>
                );
              })}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
