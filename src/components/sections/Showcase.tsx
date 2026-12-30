import { ArrowUpRight, ExternalLink, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { isPdfSource, isVideoSource, MediaImage } from "@/components/MediaImage";
import { Reveal } from "@/components/Reveal";
import {
  expandCanvasProjects,
  getDefaultDimensionsForMediaType,
  resolveCanvasMediaType,
  type PortfolioCanvasProject,
} from "@/data/portfolioProjects";
import {
  buildResolvedCanvasItemsFromStore,
  loadSynchronizedCmsState,
  readLocalCmsStore,
} from "@/lib/cms-storage";

function isProjectVideo(project: PortfolioCanvasProject): boolean {
  return (
    project.mediaType === "video" || Boolean(project.videoUrl) || isVideoSource(project.imageUrl)
  );
}

function isProjectPdf(project: PortfolioCanvasProject): boolean {
  return !isProjectVideo(project) && (project.mediaType === "pdf" || isPdfSource(project.imageUrl));
}

function isThumbnailItem(project: PortfolioCanvasProject): boolean {
  if (isProjectVideo(project) || isProjectPdf(project)) return false;
  if (/thumbnail/i.test(project.title || "") || Boolean(project.category?.trim())) return true;
  if (project.width > 0 && project.height > 0) {
    const ratio = project.width / project.height;
    return ratio >= 1.6 && ratio <= 1.95;
  }
  return false;
}

interface ShowcaseItemCardProps {
  project: PortfolioCanvasProject;
  onOpenImage: (project: PortfolioCanvasProject) => void;
}

const ShowcaseItemCard = memo(
  function ShowcaseItemCard({ project, onOpenImage }: ShowcaseItemCardProps) {
    const defaults = getDefaultDimensionsForMediaType(resolveCanvasMediaType(project));
    const safeWidth = project.width > 0 ? project.width : defaults.width;
    const safeHeight = project.height > 0 ? project.height : defaults.height;

    return (
      <article
        style={{
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
        }}
        onClick={() => onOpenImage(project)}
        className="group relative cursor-pointer overflow-hidden rounded-2xl border border-white/10 bg-neutral-950 transition-colors duration-200 hover:border-white/25"
      >
        <div
          style={{
            aspectRatio: `${safeWidth} / ${safeHeight}`,
          }}
          className="relative w-full overflow-hidden bg-neutral-950"
        >
          <MediaImage
            src={project.imageUrl}
            alt={project.title || "YouTube thumbnail design by Granth Agrawal"}
            maxRenderDimension={960}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
          />

          {(project.title?.trim() || project.category?.trim()) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3.5 opacity-0 transition-opacity duration-300 group-hover:opacity-100 sm:p-4">
              <div className={project.externalUrl ? "pr-12" : ""}>
                {project.category?.trim() && (
                  <span className="mb-1.5 inline-flex max-w-full truncate rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[0.58rem] uppercase tracking-[0.2em] text-white/95 backdrop-blur-md">
                    {project.category.trim()}
                  </span>
                )}
                {project.title?.trim() && (
                  <p className="line-clamp-1 font-display text-sm font-semibold tracking-tight text-white">
                    {project.title}
                  </p>
                )}
              </div>
            </div>
          )}

          {project.externalUrl && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-end bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3.5 sm:p-4">
              <a
                href={project.externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                title="Open project link"
                aria-label="Open project link"
                className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/75 text-white/80 backdrop-blur-md transition-colors hover:border-white/40 hover:text-white sm:h-9 sm:w-9"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
          )}
        </div>
      </article>
    );
  },
  (prev, next) =>
    prev.onOpenImage === next.onOpenImage &&
    prev.project.id === next.project.id &&
    prev.project.title === next.project.title &&
    prev.project.category === next.project.category &&
    prev.project.imageUrl === next.project.imageUrl &&
    prev.project.mediaType === next.project.mediaType &&
    prev.project.width === next.project.width &&
    prev.project.height === next.project.height &&
    prev.project.description === next.project.description &&
    prev.project.externalUrl === next.project.externalUrl,
);

function ThumbnailPreviewModal({
  project,
  onClose,
}: {
  project: PortfolioCanvasProject | null;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!project) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [project, onClose]);

  if (!project) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={project.title || "Thumbnail preview"}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md sm:p-8"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-strong relative w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-neutral-950/95 p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            {project.category?.trim() && (
              <div className="mb-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono text-[0.6rem] uppercase tracking-[0.2em] text-foreground/90">
                  {project.category.trim()}
                </span>
              </div>
            )}
            <h3 className="truncate font-display text-lg font-bold text-foreground sm:text-xl">
              {project.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-foreground transition-colors hover:border-white/35 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-auto flex max-h-[68vh] w-full items-center justify-center overflow-hidden">
          <MediaImage
            src={project.imageUrl}
            alt={project.title || "YouTube thumbnail preview"}
            maxRenderDimension={1600}
            className="max-h-[68vh] w-auto max-w-full rounded-2xl border border-white/10 bg-black object-contain"
          />
        </div>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            {project.description?.trim() ? (
              <>
                <p className="mb-1 font-mono text-[0.6rem] uppercase tracking-[0.25em] text-muted-foreground">
                  How It Was Made
                </p>
                <p className="whitespace-pre-line text-xs leading-relaxed text-foreground/90 sm:text-sm">
                  {project.description.trim()}
                </p>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Designed for high-contrast feed visibility, clear subject hierarchy, and mobile
                readability.
              </p>
            )}
          </div>
          <a
            href="#contact"
            onClick={onClose}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-xs font-semibold text-background transition-opacity hover:opacity-90"
          >
            <span>Request similar</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

function areProjectListsEqual(a: PortfolioCanvasProject[], b: PortfolioCanvasProject[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const p1 = a[i];
    const p2 = b[i];
    if (
      p1.id !== p2.id ||
      p1.title !== p2.title ||
      p1.category !== p2.category ||
      p1.description !== p2.description ||
      p1.imageUrl !== p2.imageUrl ||
      p1.videoUrl !== p2.videoUrl ||
      p1.mediaType !== p2.mediaType ||
      p1.width !== p2.width ||
      p1.height !== p2.height ||
      p1.externalUrl !== p2.externalUrl ||
      (p1.extraMedia?.length ?? 0) !== (p2.extraMedia?.length ?? 0)
    ) {
      return false;
    }
  }
  return true;
}

export function Showcase() {
  const [cmsProjects, setCmsProjects] = useState<PortfolioCanvasProject[]>(() => {
    return buildResolvedCanvasItemsFromStore(null).items;
  });
  const [activeImageProject, setActiveImageProject] = useState<PortfolioCanvasProject | null>(null);

  useEffect(() => {
    let active = true;

    const updateProjectsIfChanged = (nextItems: PortfolioCanvasProject[]) => {
      setCmsProjects((prev) => (areProjectListsEqual(prev, nextItems) ? prev : nextItems));
    };

    const localStore = readLocalCmsStore();
    const resolvedLocal = buildResolvedCanvasItemsFromStore(localStore).items;
    if (resolvedLocal.length > 0) {
      updateProjectsIfChanged(resolvedLocal);
    }

    const syncFromStore = async () => {
      try {
        const synced = await loadSynchronizedCmsState({ readOnly: true });
        if (active && synced?.items) {
          updateProjectsIfChanged(synced.items);
        }
      } catch {
        // Keep local store state
      }
    };

    void syncFromStore();

    const handleLocalUpdate = (event: Event) => {
      const custom = event as CustomEvent<
        PortfolioCanvasProject[] | { items?: PortfolioCanvasProject[]; store?: unknown }
      >;
      if (Array.isArray(custom.detail)) {
        updateProjectsIfChanged(custom.detail);
      } else if (custom.detail && Array.isArray(custom.detail.items)) {
        updateProjectsIfChanged(custom.detail.items);
      } else {
        const latest = buildResolvedCanvasItemsFromStore(readLocalCmsStore());
        updateProjectsIfChanged(latest.items);
      }
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key && event.key.includes("showcase_cms_store")) {
        const latest = buildResolvedCanvasItemsFromStore(readLocalCmsStore());
        updateProjectsIfChanged(latest.items);
      }
    };

    const handleFocusOrVisible = () => {
      if (document.visibilityState === "visible") {
        void syncFromStore();
      }
    };

    window.addEventListener("canvas-cms-updated", handleLocalUpdate);
    window.addEventListener("canvas-cms-server-synced", handleLocalUpdate);
    window.addEventListener("storage", handleStorageEvent);
    window.addEventListener("focus", handleFocusOrVisible);
    document.addEventListener("visibilitychange", handleFocusOrVisible);

    const pollInterval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncFromStore();
      }
    }, 15000);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel("grvnth_showcase_cms_channel_v8");
        channel.onmessage = (msg) => {
          if (msg.data?.items && Array.isArray(msg.data.items)) {
            updateProjectsIfChanged(msg.data.items as PortfolioCanvasProject[]);
          } else if (msg.data?.store) {
            const resolved = buildResolvedCanvasItemsFromStore(msg.data.store);
            updateProjectsIfChanged(resolved.items);
          } else {
            const latest = buildResolvedCanvasItemsFromStore(readLocalCmsStore());
            updateProjectsIfChanged(latest.items);
          }
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      active = false;
      window.clearInterval(pollInterval);
      window.removeEventListener("canvas-cms-updated", handleLocalUpdate);
      window.removeEventListener("canvas-cms-server-synced", handleLocalUpdate);
      window.removeEventListener("storage", handleStorageEvent);
      window.removeEventListener("focus", handleFocusOrVisible);
      document.removeEventListener("visibilitychange", handleFocusOrVisible);
      if (channel) {
        try {
          channel.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, []);

  const thumbnailItems = useMemo(
    () => expandCanvasProjects(cmsProjects).filter((item) => isThumbnailItem(item)),
    [cmsProjects],
  );

  const handleOpenImage = useCallback((project: PortfolioCanvasProject) => {
    setActiveImageProject(project);
  }, []);

  return (
    <section id="work" className="relative py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        <div className="mb-12">
          <Reveal>
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.24em] text-muted-foreground">
              01 / Selected Thumbnails
            </p>
          </Reveal>
          <Reveal delay={0.05}>
            <h2 className="font-display text-4xl font-bold tracking-tight text-foreground sm:text-5xl md:text-6xl">
              Thumbnail Showcase
            </h2>
          </Reveal>
          <Reveal delay={0.08}>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
              High-contrast YouTube packaging built across Gaming, Tech, Finance, Education,
              Commentary, Documentary, Vlogs &amp; Entertainment — click any frame to inspect it at
              full scale.
            </p>
          </Reveal>
        </div>

        {thumbnailItems.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-neutral-950/50 px-6 py-20 text-center">
            <p className="font-display text-base font-medium text-foreground/80">
              No thumbnail works published yet.
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              New YouTube thumbnails will appear here automatically once uploaded.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {thumbnailItems.map((project) => (
              <ShowcaseItemCard key={project.id} project={project} onOpenImage={handleOpenImage} />
            ))}
          </div>
        )}
      </div>
      <ThumbnailPreviewModal
        project={activeImageProject}
        onClose={() => setActiveImageProject(null)}
      />
    </section>
  );
}
