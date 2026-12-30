import { createFileRoute, Link, redirect } from "@tanstack/react-router";

const TARGET = "/guide/hiring-a-youtube-thumbnail-designer";

export const Route = createFileRoute("/guide/hiring-a-youtube-editor")({
  beforeLoad: () => {
    throw redirect({
      to: TARGET,
      replace: true,
    });
  },
  head: () => ({
    meta: [
      { title: "Redirecting to YouTube Thumbnail Designer Guide | Granth Agrawal" },
      { name: "robots", content: "noindex, follow" },
    ],
    links: [{ rel: "canonical", href: `https://grvnth.xyz${TARGET}` }],
  }),
  component: LegacyGuideRedirect,
});

function LegacyGuideRedirect() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 text-center text-foreground">
      <div className="max-w-md">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">
          Moved Guide
        </p>
        <h1 className="mt-4 font-display text-3xl font-bold tracking-tight">
          Granth Agrawal focuses exclusively on YouTube Thumbnail Design.
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Continue to our guide on hiring a specialist YouTube thumbnail designer.
        </p>
        <Link
          to="/guide/hiring-a-youtube-thumbnail-designer"
          className="mt-6 inline-flex items-center rounded-full bg-foreground px-6 py-3 text-sm font-medium text-background transition-opacity hover:opacity-90"
        >
          Open Thumbnail Guide
        </Link>
      </div>
    </main>
  );
}
