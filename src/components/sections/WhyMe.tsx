import { motion } from "framer-motion";
import { Reveal, StaggerGroup, StaggerItem, TextReveal } from "../Reveal";

const steps = [
  {
    title: "Topic & Title Sync",
    detail:
      "Reviewing your video idea and working title so the thumbnail extends the hook instead of repeating text.",
  },
  {
    title: "Concept & Composition",
    detail:
      "Blocking silhouettes, focal points, and three-plane depth so the main story reads in under half a second.",
  },
  {
    title: "Subject & Lighting Pass",
    detail:
      "Clean subject cutouts, expressive retouching, rim light shaping, and believable integration into the scene.",
  },
  {
    title: "Color & Contrast Control",
    detail:
      "Disciplined color separation and luminance contrast that pull eyes away from surrounding feed thumbnails.",
  },
  {
    title: "Minimal Typography",
    detail:
      "Zero cluttered paragraphs — sharp, restrained display type used only when words multiply curiosity.",
  },
  {
    title: "Mobile Feed Audit",
    detail:
      "Side-by-side legibility checks at tiny mobile card sizes across dark and light YouTube themes before delivery.",
  },
];

export function WhyMe() {
  return (
    <section id="why" className="relative px-5 py-28 sm:py-40">
      <div className="mx-auto max-w-6xl">
        <Reveal>
          <p className="font-mono text-[0.65rem] uppercase tracking-[0.4em] text-muted-foreground">
            ⟶ Thumbnail Process
          </p>
        </Reveal>
        <h2 className="mt-6 max-w-3xl font-display text-[2.5rem] font-bold leading-[1.05] tracking-[-0.03em] sm:text-6xl md:text-7xl">
          <TextReveal text="How every click" delay={0.05} />
          <TextReveal
            text="is built."
            delay={0.25}
            className="italic font-semibold text-muted-foreground"
          />
        </h2>

        <StaggerGroup
          stagger={0.08}
          delay={0.15}
          className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {steps.map((step, i) => (
            <StaggerItem key={step.title}>
              <motion.div
                whileHover={{ y: -6, transition: { type: "spring", stiffness: 260, damping: 18 } }}
                className="glass sheen hover-lift group flex h-full flex-col rounded-2xl p-6"
              >
                <div className="flex items-center gap-4">
                  <div className="glass-strong relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full">
                    <span className="font-display text-sm font-bold">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold tracking-tight transition-colors duration-500 group-hover:text-foreground">
                    {step.title}
                  </h3>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{step.detail}</p>
              </motion.div>
            </StaggerItem>
          ))}
        </StaggerGroup>
      </div>
    </section>
  );
}
