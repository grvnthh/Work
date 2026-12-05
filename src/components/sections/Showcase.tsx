import { ChevronLeft, ChevronRight, ExternalLink, FileText, Volume2, VolumeX } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  isPdfSource,
  isVideoSource,
  MediaImage,
  PdfPreview,
  PdfViewerModal,
  preloadPdfEngine,
  SilentAutoPlayVideo,
} from "@/components/MediaImage";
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

function resolveProjectVideoUrl(project: PortfolioCanvasProject): string | undefined {
  if (project.videoUrl) return project.videoUrl;
  if (isVideoSource(project.imageUrl)) return project.imageUrl;
  return undefined;
}

function isProjectVideo(project: PortfolioCanvasProject): boolean {
  return project.mediaType === "video" || Boolean(resolveProjectVideoUrl(project));
}

function isProjectPdf(project: PortfolioCanvasProject): boolean {
  return !isProjectVideo(project) && (project.mediaType === "pdf" || isPdfSource(project.imageUrl));
}

interface ShowcaseItemCardProps {
  project: PortfolioCanvasProject;
  isSoundOn: boolean;
  onToggleSound: (id: string) => void;
  onOpenPdf: (project: PortfolioCanvasProject, initialPage?: number) => void;
}

const ShowcaseItemCard = memo(
  function ShowcaseItemCard({
    project,
    isSoundOn,
    onToggleSound,
    onOpenPdf,
  }: ShowcaseItemCardProps) {
    const videoSrc = resolveProjectVideoUrl(project);
    const isVideo = isProjectVideo(project);
    const isPdf = isProjectPdf(project);
    const defaults = getDefaultDimensionsForMediaType(resolveCanvasMediaType(project));
    const safeWidth = project.width > 0 ? project.width : defaults.width;
    const safeHeight = project.height > 0 ? project.height : defaults.height;
    const [pdfPage, setPdfPage] = useState(1);
    const [pdfPages, setPdfPages] = useState(1);
    const [detectedPdfRatio, setDetectedPdfRatio] = useState<number | null>(null);

    useEffect(() => {
      setPdfPage(1);
      setPdfPages(1);
      setDetectedPdfRatio(null);
    }, [project.imageUrl]);

    const hasDefaultPdfDimensions =
      (project.width === 270 && project.height === 360) ||
      (project.width === 310 && project.height === 310) ||
      project.width <= 0 ||
      project.height <= 0;

    const aspectRatioValue =
      isPdf && detectedPdfRatio && hasDefaultPdfDimensions
        ? `${detectedPdfRatio}`
        : `${safeWidth} / ${safeHeight}`;

    return (
      <article
        style={{
          transform: "translateZ(0)",
          backfaceVisibility: "hidden",
        }}
        onClick={
          isPdf
            ? () => onOpenPdf(project, pdfPage)
            : isVideo
              ? () => onToggleSound(project.id)
              : undefined
        }
        className={`group relative mb-6 break-inside-avoid overflow-hidden rounded-2xl border border-white/10 bg-neutral-950 transition-colors duration-200 hover:border-white/25 ${
          isVideo || isPdf ? "cursor-pointer" : ""
        }`}
      >
        <div
          style={{
            aspectRatio: aspectRatioValue,
          }}
          className="relative w-full overflow-hidden bg-neutral-950"
        >
          {isVideo && videoSrc ? (
            <SilentAutoPlayVideo
              src={videoSrc}
              alt=""
              soundEnabled={isSoundOn}
              className="h-full w-full object-cover"
            />
          ) : isPdf ? (
            <PdfPreview
              src={project.imageUrl}
              alt={project.title}
              pageNumber={pdfPage}
              onDocumentLoad={(info) => {
                setPdfPages(info.numPages);
                setDetectedPdfRatio(info.aspectRatio);
              }}
              className="h-full w-full"
            />
          ) : (
            <MediaImage
              src={project.imageUrl}
              alt=""
              maxRenderDimension={960}
              className="h-full w-full object-cover"
            />
          )}

          {(isVideo || isPdf || project.externalUrl) && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-end gap-3 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-3.5 sm:p-4">
              <div className="pointer-events-auto flex shrink-0 items-center gap-2">
                {project.externalUrl && (
                  <a
                    href={project.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="Open project link"
                    aria-label="Open project link"
                    className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-black/75 text-white/80 backdrop-blur-md transition-colors hover:border-white/40 hover:text-white sm:h-9 sm:w-9"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}

                {isPdf && pdfPages > 1 && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex min-h-[38px] items-center gap-0.5 rounded-xl border border-white/15 bg-black/75 p-1 text-white/90 backdrop-blur-md"
                  >
                    <button
                      type="button"
                      disabled={pdfPage <= 1}
                      onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous PDF page"
                      className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-white/15 disabled:opacity-35"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="px-1 font-mono text-[0.68rem] text-white/80">
                      {pdfPage}/{pdfPages}
                    </span>
                    <button
                      type="button"
                      disabled={pdfPage >= pdfPages}
                      onClick={() => setPdfPage((p) => Math.min(pdfPages, p + 1))}
                      aria-label="Next PDF page"
                      className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-white/15 disabled:opacity-35"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {isPdf && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenPdf(project, pdfPage);
                    }}
                    aria-label="View PDF document"
                    className="flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-black/75 px-3 py-2 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:border-white/40 hover:bg-black/90"
                  >
                    <FileText className="h-3.5 w-3.5 text-white/75" />
                    <span>{pdfPages > 1 ? "Expand" : "View PDF"}</span>
                  </button>
                )}

                {isVideo && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleSound(project.id);
                    }}
                    aria-label={isSoundOn ? "Mute sound" : "Play sound"}
                    className={`flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium backdrop-blur-md transition-all ${
                      isSoundOn
                        ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-200 shadow-lg"
                        : "border-white/15 bg-black/75 text-white/90 hover:border-white/40 hover:bg-black/90"
                    }`}
                  >
                    {isSoundOn ? (
                      <>
                        <Volume2 className="h-3.5 w-3.5 text-emerald-300" />
                        <span>Sound On</span>
                      </>
                    ) : (
                      <>
                        <VolumeX className="h-3.5 w-3.5 text-white/75" />
                        <span>Play Sound</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  },
  (prev, next) =>
    prev.isSoundOn === next.isSoundOn &&
    prev.onToggleSound === next.onToggleSound &&
    prev.onOpenPdf === next.onOpenPdf &&
    prev.project.id === next.project.id &&
    prev.project.imageUrl === next.project.imageUrl &&
    prev.project.videoUrl === next.project.videoUrl &&
    prev.project.mediaType === next.project.mediaType &&
    prev.project.width === next.project.width &&
    prev.project.height === next.project.height &&
    prev.project.externalUrl === next.project.externalUrl,
);

function areProjectListsEqual(a: PortfolioCanvasProject[], b: PortfolioCanvasProject[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const p1 = a[i];
    const p2 = b[i];
    if (
      p1.id !== p2.id ||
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
  const [filter, setFilter] = useState<"all" | "video" | "image" | "pdf">("all");
  const [unmutedItemId, setUnmutedItemId] = useState<string | null>(null);
  const [activePdfState, setActivePdfState] = useState<{
    project: PortfolioCanvasProject;
    initialPage: number;
  } | null>(null);

  useEffect(() => {
    let active = true;

    const updateProjectsIfChanged = (nextItems: PortfolioCanvasProject[]) => {
      setCmsProjects((prev) => (areProjectListsEqual(prev, nextItems) ? prev : nextItems));
    };

    // Sync from local storage on client mount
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

    // Periodic lightweight sync when tab is visible so changes made in a separate browser context/iframe appear automatically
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

  const allItems = useMemo(() => expandCanvasProjects(cmsProjects), [cmsProjects]);

  const videoCount = useMemo(
    () => allItems.filter((item) => isProjectVideo(item)).length,
    [allItems],
  );
  const pdfCount = useMemo(
    () => allItems.filter((item) => isProjectPdf(item)).length,
    [allItems],
  );
  const imageCount = useMemo(
    () => allItems.filter((item) => !isProjectVideo(item) && !isProjectPdf(item)).length,
    [allItems],
  );

  useEffect(() => {
    if (pdfCount > 0) {
      preloadPdfEngine();
    }
  }, [pdfCount]);

  const filteredItems = useMemo(() => {
    if (filter === "video") {
      return allItems.filter((item) => isProjectVideo(item));
    }
    if (filter === "pdf") {
      return allItems.filter((item) => isProjectPdf(item));
    }
    if (filter === "image") {
      return allItems.filter((item) => !isProjectVideo(item) && !isProjectPdf(item));
    }
    return allItems;
  }, [allItems, filter]);

  const handleToggleSound = useCallback((id: string) => {
    setUnmutedItemId((prev) => (prev === id ? null : id));
  }, []);

  const handleOpenPdf = useCallback((project: PortfolioCanvasProject, initialPage = 1) => {
    setActivePdfState({ project, initialPage });
  }, []);

  return (
    <section id="work" className="relative py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-6 md:px-10">
        {/* Section Header */}
        <div className="mb-12 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <Reveal>
              <p className="mb-3 font-mono text-xs uppercase tracking-[0.24em] text-muted-foreground">
                01 / Selected Works
              </p>
            </Reveal>
            <Reveal delay={0.05}>
              <h2 className="font-display text-4xl font-bold tracking-tight text-foreground sm:text-5xl md:text-6xl">
                Showcase
              </h2>
            </Reveal>
          </div>

          {allItems.length > 0 && (
            <Reveal delay={0.1}>
              <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-neutral-900/70 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setFilter("all")}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    filter === "all"
                      ? "bg-white text-black"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  All ({allItems.length})
                </button>
                {videoCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("video")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      filter === "video"
                        ? "bg-white text-black"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Videos ({videoCount})
                  </button>
                )}
                {imageCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("image")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      filter === "image"
                        ? "bg-white text-black"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Graphics ({imageCount})
                  </button>
                )}
                {pdfCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter("pdf")}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      filter === "pdf"
                        ? "bg-white text-black"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    PDFs ({pdfCount})
                  </button>
                )}
              </div>
            </Reveal>
          )}
        </div>

        {/* Normal Masonry / Responsive Showcase Grid */}
        {filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-neutral-950/50 px-6 py-20 text-center">
            <p className="font-display text-base font-medium text-foreground/80">
              No showcase works published yet.
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground">
              New videos, graphics, and PDFs will appear here automatically as soon as they are
              uploaded.
            </p>
          </div>
        ) : (
          <div className="columns-1 gap-6 sm:columns-2 lg:columns-3">
            {filteredItems.map((project) => (
              <ShowcaseItemCard
                key={project.id}
                project={project}
                isSoundOn={unmutedItemId === project.id}
                onToggleSound={handleToggleSound}
                onOpenPdf={handleOpenPdf}
              />
            ))}
          </div>
        )}
      </div>
      <PdfViewerModal
        src={activePdfState?.project.imageUrl ?? null}
        title={activePdfState?.project.title}
        initialPage={activePdfState?.initialPage}
        onClose={() => setActivePdfState(null)}
      />
    </section>
  );
}
