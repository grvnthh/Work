import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { Background } from "@/components/Background";
import { CursorGlow } from "@/components/CursorGlow";
import { FloatingWhatsApp } from "@/components/FloatingWhatsApp";
import { Loader } from "@/components/Loader";
import { Marquee } from "@/components/Marquee";
import { Nav } from "@/components/Nav";
import { ScrollProgress } from "@/components/ScrollProgress";
import { SmoothScroll } from "@/components/SmoothScroll";
import { About } from "@/components/sections/About";
import { Contact } from "@/components/sections/Contact";
import { Experience } from "@/components/sections/Experience";
import { Footer } from "@/components/sections/Footer";
import { Hero } from "@/components/sections/Hero";
import { Services } from "@/components/sections/Services";
import { Showcase } from "@/components/sections/Showcase";
import { Stats } from "@/components/sections/Stats";
import { Testimonials } from "@/components/sections/Testimonials";
import { WhyMe } from "@/components/sections/WhyMe";
import { getRequestOrigin } from "@/lib/origin.functions";

const title = "Granth Agrawal — YouTube Thumbnail Designer";
const description =
  "Hire Granth Agrawal — YouTube thumbnail designer with 250+ projects and 100+ clients across Gaming, Technology, Finance, Education, Commentary, Documentary, Vlogs & Entertainment.";
const keywords =
  "Granth Agrawal, YouTube thumbnail designer, freelance thumbnail designer, high-CTR thumbnails, Gaming thumbnails, Tech thumbnails, Finance thumbnails, Documentary thumbnails, Commentary thumbnails, YouTube content packaging, India";
const fallbackOrigin = "https://grvnth.xyz";
const ogImage =
  "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/f9366531-10df-4651-93d6-aa81fc4de01a/id-preview-65a11b99--ea7c0c67-b7a4-40a8-86d3-21e462d14eb6.lovable.app-1781748410661.png";

export const Route = createFileRoute("/")({
  loader: async () => {
    const origin = await getRequestOrigin();
    return {
      origin,
    };
  },
  head: ({ loaderData }) => {
    const origin = loaderData?.origin ?? fallbackOrigin;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "keywords", content: keywords },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: `${origin}/` },
        { property: "og:type", content: "website" },
        { property: "og:image", content: ogImage },
        {
          property: "og:image:alt",
          content: "Granth Agrawal — YouTube Thumbnail Designer",
        },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: ogImage },
      ],
      links: [{ rel: "canonical", href: `${origin}/` }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Person",
                "@id": `${origin}/#granth-agrawal`,
                name: "Granth Agrawal",
                url: `${origin}/`,
                image: ogImage,
                jobTitle: "YouTube Thumbnail Designer",
                description,
                email: "mailto:work@grvnth.xyz",
                telephone: "+91-9549946123",
                address: {
                  "@type": "PostalAddress",
                  addressCountry: "IN",
                },
                sameAs: ["https://line.me/ti/p/~grvnth"],
                knowsAbout: [
                  "YouTube Thumbnail Design",
                  "Content Packaging",
                  "Visual Storytelling",
                  "Composition & Framing",
                  "Attention Hierarchy",
                  "Color & Contrast Grading",
                  "Gaming Thumbnails",
                  "Technology Thumbnails",
                  "Finance Thumbnails",
                  "Education Thumbnails",
                  "Commentary Thumbnails",
                  "Documentary Thumbnails",
                  "Vlog Thumbnails",
                  "Entertainment Thumbnails",
                  "Adobe Photoshop",
                  "Affinity",
                  "Adobe Illustrator",
                  "Figma",
                  "Canva",
                ],
                knowsLanguage: ["English", "Hindi", "Japanese", "Assamese"],
                makesOffer: [
                  {
                    "@type": "Offer",
                    itemOffered: {
                      "@type": "Service",
                      name: "YouTube Thumbnail Design",
                      description:
                        "Strategic YouTube thumbnail design tailored across Gaming, Technology, Finance, Education, Commentary, Documentary, Vlogs, and Entertainment channels.",
                    },
                  },
                ],
              },
              {
                "@type": "ProfessionalService",
                "@id": `${origin}/#studio`,
                name: "Granth Agrawal — YouTube Thumbnail Designer",
                url: `${origin}/`,
                image: ogImage,
                description,
                founder: { "@id": `${origin}/#granth-agrawal` },
                email: "work@grvnth.xyz",
                telephone: "+91-9549946123",
                priceRange: "₹10,000 - ₹1,00,000+",
                areaServed: "Worldwide",
                address: {
                  "@type": "PostalAddress",
                  addressCountry: "IN",
                },
              },
              {
                "@type": "WebSite",
                "@id": `${origin}/#website`,
                url: `${origin}/`,
                name: "Granth Agrawal — YouTube Thumbnail Designer",
                description,
                inLanguage: "en",
                publisher: { "@id": `${origin}/#granth-agrawal` },
              },
              {
                "@type": "ProfilePage",
                "@id": `${origin}/#profile-page`,
                url: `${origin}/`,
                name: title,
                description,
                isPartOf: { "@id": `${origin}/#website` },
                mainEntity: { "@id": `${origin}/#granth-agrawal` },
                speakable: {
                  "@type": "SpeakableSpecification",
                  cssSelector: [
                    "#top h1",
                    "#about",
                    "#services",
                    "#why",
                    "#experience",
                    "#contact",
                  ],
                },
              },
              {
                "@type": "FAQPage",
                "@id": `${origin}/#faq`,
                mainEntity: [
                  {
                    "@type": "Question",
                    name: "Who is Granth Agrawal and what does he specialize in?",
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: "Granth Agrawal is a dedicated YouTube thumbnail designer based in India with 2+ years of experience, 250+ completed projects, and 100+ clients. He focuses exclusively on designing high-attention YouTube thumbnails across Gaming, Technology, Finance, Education, Commentary, Documentary, Vlogs, and Entertainment.",
                    },
                  },
                  {
                    "@type": "Question",
                    name: "How can I contact or hire Granth Agrawal for YouTube thumbnails?",
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: "You can hire Granth Agrawal by emailing work@grvnth.xyz, messaging on WhatsApp at +91 95499 46123 or LINE (ID: grvnth), or submitting your video topic, working title, niche, and raw assets through the contact form. Inquiries receive a reply within 24 hours.",
                    },
                  },
                  {
                    "@type": "Question",
                    name: "What tools and approach does Granth Agrawal use to design YouTube thumbnails?",
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: "Granth Agrawal designs thumbnails using Adobe Photoshop, Affinity, Adobe Illustrator, Figma, and Canva — prioritizing visual storytelling, composition, attention hierarchy, color contrast, title synergy, and mobile feed legibility.",
                    },
                  },
                  {
                    "@type": "Question",
                    name: "What budgets are available for YouTube thumbnail design?",
                    acceptedAnswer: {
                      "@type": "Answer",
                      text: "Project budgets are structured cleanly into tiers (< ₹10k, ₹10k–₹50k, ₹50k–₹1L, ₹1L+, or ongoing custom retainers) to support both individual uploads and recurring channel schedules.",
                    },
                  },
                ],
              },
            ],
          }),
        },
      ],
    };
  },
  component: Index,
});

function Index() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem("grvnth_loader_shown") === "1") {
        setLoading(false);
        return;
      }
    } catch {
      // Ignore storage errors
    }

    const t = setTimeout(() => {
      setLoading(false);
      try {
        window.sessionStorage.setItem("grvnth_loader_shown", "1");
      } catch {
        // Ignore storage errors
      }
    }, 1100);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="relative grain min-h-screen overflow-x-hidden bg-background text-foreground">
      <AnimatePresence>{loading && <Loader key="loader" />}</AnimatePresence>

      <SmoothScroll />
      <Background />
      <CursorGlow />
      <ScrollProgress />
      <Nav />

      <main className="relative z-10">
        <Hero />
        <Marquee />
        <Showcase />
        <About />
        <Services />
        <Stats />
        <WhyMe />
        <Experience />
        <Testimonials />
        <Contact />
      </main>

      <Footer />
      <FloatingWhatsApp />
    </div>
  );
}
