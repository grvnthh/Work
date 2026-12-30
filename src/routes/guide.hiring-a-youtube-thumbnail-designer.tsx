import { createFileRoute, Link } from "@tanstack/react-router";

const CANONICAL = "https://grvnth.xyz/guide/hiring-a-youtube-thumbnail-designer";
const TITLE = "How to Hire a YouTube Thumbnail Designer";
const DESCRIPTION =
  "What separates a specialist YouTube thumbnail designer from a general graphic designer — packaging psychology, visual hierarchy, mobile legibility, and how to evaluate a portfolio.";
const OG_IMAGE =
  "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/f9366531-10df-4651-93d6-aa81fc4de01a/id-preview-65a11b99--ea7c0c67-b7a4-40a8-86d3-21e462d14eb6.lovable.app-1781748410661.png";

export const Route = createFileRoute("/guide/hiring-a-youtube-thumbnail-designer")({
  head: () => ({
    meta: [
      { title: `${TITLE} | Granth Agrawal` },
      { name: "description", content: DESCRIPTION },
      {
        name: "keywords",
        content:
          "hire YouTube thumbnail designer, YouTube thumbnail design, click-worthy thumbnails, YouTube content packaging, thumbnail visual hierarchy, Granth Agrawal",
      },
      { property: "og:title", content: `${TITLE} | Granth Agrawal` },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "article" },
      { property: "og:url", content: CANONICAL },
      { property: "og:image", content: OG_IMAGE },
      { property: "article:author", content: "Granth Agrawal" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: `${TITLE} | Granth Agrawal` },
      { name: "twitter:description", content: DESCRIPTION },
      { name: "twitter:image", content: OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: CANONICAL }],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Article",
              "@id": `${CANONICAL}#article`,
              headline: TITLE,
              description: DESCRIPTION,
              image: OG_IMAGE,
              inLanguage: "en",
              datePublished: "2026-01-15T00:00:00Z",
              dateModified: "2026-12-30T00:00:00Z",
              author: {
                "@type": "Person",
                name: "Granth Agrawal",
                url: "https://grvnth.xyz/",
                email: "mailto:work@grvnth.xyz",
                jobTitle: "YouTube Thumbnail Designer",
              },
              publisher: {
                "@type": "Person",
                name: "Granth Agrawal",
                url: "https://grvnth.xyz/",
              },
              mainEntityOfPage: CANONICAL,
              speakable: {
                "@type": "SpeakableSpecification",
                cssSelector: ["article h1", "article h2", "article p"],
              },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: "Home",
                  item: "https://grvnth.xyz/",
                },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: TITLE,
                  item: CANONICAL,
                },
              ],
            },
            {
              "@type": "FAQPage",
              "@id": `${CANONICAL}#faq`,
              mainEntity: [
                {
                  "@type": "Question",
                  name: "How is a YouTube thumbnail designer different from a general graphic designer?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "A general graphic designer optimizes layouts for print, posters, or brand systems meant to be studied closely. A YouTube thumbnail designer optimizes for split-second feed decisions — balancing mobile readability, attention hierarchy, contrast, expression, and title synergy against competing videos.",
                  },
                },
                {
                  "@type": "Question",
                  name: "What should I look for in a YouTube thumbnail designer's portfolio?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "Look for thumbnails that remain clear when shrunk to mobile size, clear focal separation between foreground subjects and background, restrained text that adds curiosity rather than repeating the video title, and visual versatility tuned to your niche audience.",
                  },
                },
                {
                  "@type": "Question",
                  name: "How does title and thumbnail synergy work?",
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: "The title and thumbnail form a single packaging unit. Instead of copying the title word-for-word onto the image, a strong thumbnail shows the visual stake, emotion, or contrast while the title frames the full story.",
                  },
                },
              ],
            },
          ],
        }),
      },
    ],
  }),
  component: YouTubeThumbnailHiringGuide,
});

function YouTubeThumbnailHiringGuide() {
  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <article className="mx-auto max-w-3xl px-5 py-24 sm:py-32">
        <p className="font-mono text-[0.65rem] uppercase tracking-[0.4em] text-muted-foreground">
          ⟶ Guide · For creators
        </p>
        <h1 className="mt-6 font-display text-[2.25rem] font-bold leading-[1.05] tracking-[-0.03em] sm:text-5xl md:text-6xl">
          How to hire a YouTube thumbnail designer{" "}
          <span className="italic font-semibold text-muted-foreground">
            (and why packaging is its own craft)
          </span>
          .
        </h1>
        <p className="mt-6 text-base leading-relaxed text-muted-foreground sm:text-lg">
          A great video never earns watch time if the viewer scrolls right past the browse feed. The
          designers who consistently help channels earn clicks are not treating thumbnails like tiny
          posters — they are engineering packaging built around split-second composition, contrast,
          and audience psychology.
        </p>

        <section className="mt-14 space-y-4">
          <h2 className="font-display text-3xl font-bold tracking-tight">The short version</h2>
          <p className="leading-relaxed text-foreground/90">
            A specialist <strong>YouTube thumbnail designer</strong> designs for one context: a
            crowded feed competing for half a second of human attention. Every lighting choice,
            silhouette, expression tweak, and background blur exists to guide the eye cleanly to
            what is at stake.
          </p>
          <p className="leading-relaxed text-foreground/90">
            Hand a YouTube frame to someone trained only on flyers or brand identity decks and you
            often get busy collage layouts that turn unreadable the moment they shrink onto a phone
            screen.
          </p>
        </section>

        <section className="mt-14 space-y-4">
          <h2 className="font-display text-3xl font-bold tracking-tight">
            What a specialist thumbnail designer actually optimizes
          </h2>
          <ul className="list-disc space-y-2 pl-6 text-foreground/90">
            <li>
              <strong>Attention hierarchy.</strong> Defining one unmistakable hero subject, one
              secondary tension point, and zero visual clutter competing for focus.
            </li>
            <li>
              <strong>Title and thumbnail synergy.</strong> Treating both as a pair so text inside
              the image deepens curiosity instead of repeating your title verbatim.
            </li>
            <li>
              <strong>Color and luminance separation.</strong> Controlling highlights, rim light,
              and muted backgrounds so subjects snap cleanly in both dark mode and light mode.
            </li>
            <li>
              <strong>Niche audience fluency.</strong> Understanding what sparks curiosity
              differently across Gaming, Technology, Finance, Education, Commentary, Documentary,
              Vlogs, and Entertainment.
            </li>
            <li>
              <strong>Mobile-first scale discipline.</strong> Verifying legibility, expression read,
              and shape clarity when scaled down to small home-feed cards.
            </li>
          </ul>
        </section>

        <section className="mt-14 space-y-4">
          <h2 className="font-display text-3xl font-bold tracking-tight">
            How to evaluate a portfolio before hiring
          </h2>
          <ol className="list-decimal space-y-3 pl-6 text-foreground/90">
            <li>
              <strong>Shrink the portfolio to 15% scale.</strong> Can you still understand the
              story, emotion, and contrast without reading tiny details?
            </li>
            <li>
              <strong>Count the focal elements.</strong> Strong packaging stays around two or three
              clear elements. Crowded thumbnails slow down comprehension.
            </li>
            <li>
              <strong>Check depth and lighting believability.</strong> Look at how subjects sit
              inside the environment rather than floating as harsh cutouts.
            </li>
            <li>
              <strong>Look for range tailored to audience mood.</strong> A Gaming challenge upload
              and a Finance or Documentary essay demand completely different pacing and visual tone.
            </li>
          </ol>
        </section>

        <section className="mt-16 rounded-3xl border border-white/10 bg-white/[0.03] p-8 sm:p-10">
          <h2 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Need YouTube thumbnails built to earn attention?
          </h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            I design dedicated YouTube thumbnails across Gaming, Technology, Finance, Education,
            Commentary, Documentary, Vlogs, and Entertainment. Share your topic, title idea, or raw
            assets and let&apos;s package your next upload.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to="/"
              hash="contact"
              className="inline-flex items-center rounded-full bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90"
            >
              Start a project
            </Link>
            <Link
              to="/"
              hash="services"
              className="inline-flex items-center rounded-full border border-white/15 px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-white/5"
            >
              Explore niches
            </Link>
          </div>
        </section>
      </article>
    </div>
  );
}
