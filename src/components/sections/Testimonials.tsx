import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Reveal } from "../Reveal";

interface ReviewItem {
  quote: string;
  author: string;
}

const reviews: ReviewItem[] = [
  {
    quote:
      "Fantastic experience! Did an amazing job creating my social media posts. The content is creative, professionally designed, and perfectly captures my brand's voice. Communication was quick and easy from start to finish. The delivery time was surprisingly fast. I highly recommend their services and will definitely work with them again!",
    author: "barenoix · Hong Kong · Fiverr",
  },
  {
    quote:
      "Exceptional attention to composition and detail. Every thumbnail delivered stood out immediately in our upload schedule.",
    author: "Verified Client · Anonymous",
  },
  {
    quote:
      "Sharp visual hierarchy and fast turnaround. The thumbnail concepts always matched the video angle cleanly.",
    author: "Verified Client · Anonymous",
  },
  {
    quote:
      "Understood our channel audience right away and crafted thumbnails that popped even on small mobile screens.",
    author: "Verified Client · Anonymous",
  },
  {
    quote:
      "Reliable communication from brief to final export. Highly recommended for YouTube thumbnail design.",
    author: "Verified Client · Anonymous",
  },
];

export function Testimonials() {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const ref = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const yTitle = useTransform(scrollYProgress, [0, 1], [60, -60]);
  const yCard = useTransform(scrollYProgress, [0, 1], [80, -40]);
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [0.95, 1, 0.97]);

  useEffect(() => {
    const t = setInterval(() => {
      setDir(1);
      setI((p) => (p + 1) % reviews.length);
    }, 6000);
    return () => clearInterval(t);
  }, []);

  const go = (n: number) => {
    setDir(n > i ? 1 : -1);
    setI(n);
  };

  const stepReview = (delta: number) => {
    setDir(delta);
    setI((p) => (p + delta + reviews.length) % reviews.length);
  };

  return (
    <section id="reviews" ref={ref} className="relative px-5 py-28 sm:py-40">
      <div className="mx-auto max-w-4xl">
        <Reveal>
          <p className="text-center font-mono text-[0.65rem] uppercase tracking-[0.45em] text-muted-foreground">
            ⟶ Testimonials
          </p>
        </Reveal>

        <motion.h2
          style={{ y: yTitle }}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
          className="mt-6 text-balance text-center font-display text-[2.5rem] font-bold leading-[1.02] tracking-[-0.03em] sm:text-6xl md:text-7xl"
        >
          Words from{" "}
          <span className="italic font-semibold text-muted-foreground">creators &amp; clients</span>
          .
        </motion.h2>

        <motion.div style={{ y: yCard, scale }} className="mt-14">
          <Reveal delay={0.2}>
            <div
              onTouchStart={(e) => {
                touchStartX.current = e.touches[0]?.clientX ?? null;
              }}
              onTouchEnd={(e) => {
                if (touchStartX.current === null) return;
                const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
                const delta = endX - touchStartX.current;
                touchStartX.current = null;
                if (Math.abs(delta) > 40) {
                  stepReview(delta < 0 ? 1 : -1);
                }
              }}
              className="glass-strong relative overflow-hidden rounded-3xl p-8 sm:p-14"
            >
              <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.10),transparent_60%)]" />
              <div
                aria-hidden
                className="pointer-events-none absolute -top-8 left-6 select-none font-display text-[10rem] font-bold leading-none text-white/[0.06] sm:text-[14rem]"
              >
                “
              </div>

              <div className="relative flex min-h-[270px] items-center justify-center sm:min-h-[240px]">
                <AnimatePresence mode="wait" custom={dir}>
                  <motion.div
                    key={i}
                    custom={dir}
                    initial={{ opacity: 0, y: 24 * dir }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -24 * dir }}
                    transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    className="text-center"
                  >
                    <div className="text-sm tracking-[0.4em] text-foreground/90">★★★★★</div>
                    <p
                      className={`mt-6 text-balance font-display font-bold tracking-[-0.015em] ${
                        reviews[i].quote.length > 160
                          ? "text-[1.15rem] leading-[1.42] sm:text-[1.45rem] sm:leading-[1.38]"
                          : "text-[1.5rem] leading-[1.3] sm:text-[2rem]"
                      }`}
                    >
                      "{reviews[i].quote}"
                    </p>
                    <p className="mt-6 text-[0.65rem] uppercase tracking-[0.4em] text-muted-foreground">
                      {reviews[i].author}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="mt-10 flex items-center justify-center gap-1">
                {reviews.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    aria-label={`Review ${idx + 1}`}
                    onClick={() => go(idx)}
                    className="flex min-h-[40px] items-center justify-center px-1"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-500 ${
                        idx === i
                          ? "w-10 bg-foreground"
                          : "w-1.5 bg-foreground/25 hover:bg-foreground/50"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </Reveal>
        </motion.div>
      </div>
    </section>
  );
}
