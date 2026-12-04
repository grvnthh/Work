import { Magnetic } from "./Reveal";
import { motion, useScroll, useTransform } from "framer-motion";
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

  return (
    <motion.header
      initial={{ y: -30, opacity: 0 }}
      animate={{ y: hidden ? -200 : 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="fixed left-1/2 top-[max(0.75rem,env(safe-area-inset-top))] z-50 w-[calc(100%-1.5rem)] max-w-5xl -translate-x-1/2 sm:top-6 sm:w-[calc(100%-2rem)]"
    >
      <motion.div
        style={{ opacity, backgroundColor: "rgba(9, 9, 11, 0.65)" }}
        className="glass flex flex-wrap items-center justify-between gap-y-1.5 rounded-2xl px-3.5 py-2 sm:px-5 md:flex-nowrap md:rounded-full md:px-5 md:py-2.5 lg:px-6 lg:py-3"
      >
        <a href="#top" className="font-display text-xl font-bold tracking-tight">
          Granth<span className="text-muted-foreground">.</span>
        </a>
        <nav
          aria-label="Primary Navigation"
          className="order-3 flex w-full flex-wrap items-center justify-center gap-x-1 gap-y-1 border-t border-white/10 pt-1.5 md:order-none md:w-auto md:flex-nowrap md:gap-x-0.5 md:border-t-0 md:pt-0 lg:gap-x-1"
        >
          {links.map((l) => {
            const id = l.href.slice(1);
            const isActive = active === id;
            return (
              <a
                key={l.href}
                href={l.href}
                className={`group relative shrink-0 whitespace-nowrap rounded-full px-2 py-1 text-[0.64rem] uppercase tracking-[0.13em] transition-colors sm:px-2.5 sm:text-[0.68rem] md:px-1.5 md:py-1.5 md:text-[0.62rem] md:tracking-[0.12em] lg:px-3 lg:text-[0.72rem] lg:tracking-[0.2em] ${
                  isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"
                }`}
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
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="group relative inline-flex items-center gap-1.5 overflow-hidden rounded-full bg-foreground px-3.5 py-2 text-[0.62rem] font-semibold uppercase text-background sm:px-4 sm:text-[0.7rem]"
            >
              <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-black/30 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
              <span className="relative">Let's Talk</span>
            </motion.a>
          </Magnetic>
        </div>
      </motion.div>
    </motion.header>
  );
}
