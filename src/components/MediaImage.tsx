import type { ImgHTMLAttributes, SyntheticEvent, VideoHTMLAttributes } from "react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, X } from "lucide-react";
import { isPdfUrl, isVideoUrl } from "@/data/portfolioProjects";
import {
  extractMediaKeyFromUrl,
  getCachedObjectUrlForMedia,
  getMediaObjectUrlFromIdb,
  normalizeCmsMediaUrl,
} from "@/lib/cms-storage";
import { cn } from "@/lib/utils";

const PDFJS_VERSION = "4.10.38";
const PDFJS_CDN_SOURCES = [
  {
    mod: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs`,
    worker: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`,
    cmaps: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
    fonts: `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/standard_fonts/`,
  },
  {
    mod: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/build/pdf.min.mjs`,
    worker: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/build/pdf.worker.min.mjs`,
    cmaps: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/cmaps/`,
    fonts: `https://unpkg.com/pdfjs-dist@${PDFJS_VERSION}/standard_fonts/`,
  },
  {
    mod: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.min.mjs`,
    worker: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/pdf.worker.min.mjs`,
    cmaps: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/cmaps/`,
    fonts: `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VERSION}/standard_fonts/`,
  },
] as const;

const AVAILABLE_THUMB_FILES = new Set([
  "demo-thumbnail-16x9.webp",
  "reel-cover-1.webp",
  "reel-cover-2.webp",
  "reel-cover-3.webp",
  "showcase-album-2.webp",
  "showcase-album-3.webp",
  "showcase-flyer-1.webp",
  "showcase-flyer-6.webp",
  "showcase-logo-12.webp",
  "showcase-logo-14.webp",
  "showcase-logo-16.webp",
  "showcase-logo-18-noxx.webp",
  "showcase-logo-18-yurane.webp",
  "showcase-logo-19-grab-gadgets.webp",
  "showcase-logo-21-create-for-me.webp",
  "showcase-logo-23-make-the-vibes.webp",
  "showcase-logo-24-leader-lessons.webp",
  "showcase-logo-25-gradient-mark.webp",
  "showcase-logo-6.webp",
  "showcase-logo-8.webp",
  "showcase-poster-13.webp",
  "showcase-poster-14.webp",
  "showcase-poster-15.webp",
  "showcase-poster-17.webp",
  "showcase-poster-18.webp",
]);

// Single shared IntersectionObserver to automatically play videos only when near/in viewport
// and pause offscreen videos so the browser never decodes dozens of hidden streams at once.
let sharedVideoObserver: IntersectionObserver | null = null;
const observedVideos = new WeakSet<HTMLVideoElement>();
const activePlayingVideos = new Set<HTMLVideoElement>();
const MAX_CONCURRENT_CANVAS_VIDEOS = 6;
let canvasVideosSuspended = false;

function attemptPlayVideo(video: HTMLVideoElement, soundEnabled: boolean): void {
  if (canvasVideosSuspended || video.dataset.pausedPreview === "true") {
    return;
  }

  video.dataset.soundEnabled = soundEnabled ? "true" : "false";
  video.defaultMuted = !soundEnabled;
  video.muted = !soundEnabled;
  if (soundEnabled) {
    video.volume = 1;
  }

  if (
    !soundEnabled &&
    !activePlayingVideos.has(video) &&
    activePlayingVideos.size >= MAX_CONCURRENT_CANVAS_VIDEOS
  ) {
    return;
  }

  activePlayingVideos.add(video);
  if (!video.paused) return;

  const p = video.play();
  if (p && typeof p.catch === "function") {
    p.catch(() => {
      if (soundEnabled) {
        // Fall back to muted autoplay if browser policy blocks unmuted playback
        video.defaultMuted = true;
        video.muted = true;
        video.play().catch(() => {
          activePlayingVideos.delete(video);
        });
      } else {
        activePlayingVideos.delete(video);
      }
    });
  }
}

export function setCanvasVideosSuspended(suspended: boolean): void {
  if (canvasVideosSuspended === suspended) return;
  canvasVideosSuspended = suspended;
  if (suspended) {
    for (const video of activePlayingVideos) {
      if (!video.paused) {
        video.pause();
      }
    }
  } else {
    let count = 0;
    for (const video of Array.from(activePlayingVideos)) {
      if (count < MAX_CONCURRENT_CANVAS_VIDEOS) {
        if (video.paused) {
          attemptPlayVideo(video, video.dataset.soundEnabled === "true");
        }
        count++;
      } else {
        activePlayingVideos.delete(video);
        if (!video.paused) {
          video.pause();
        }
      }
    }
  }
}

export function isCanvasVideosSuspended(): boolean {
  return canvasVideosSuspended;
}

function getSharedVideoObserver(): IntersectionObserver | null {
  if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
    return null;
  }
  if (!sharedVideoObserver) {
    sharedVideoObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const video = entry.target as HTMLVideoElement;
          if (!entry.isIntersecting) {
            video.dataset.isIntersecting = "false";
            activePlayingVideos.delete(video);
            if (!video.paused) {
              video.pause();
            }
          }
        }
        for (const entry of entries) {
          const video = entry.target as HTMLVideoElement;
          if (entry.isIntersecting) {
            video.dataset.isIntersecting = "true";
            if (canvasVideosSuspended || video.dataset.pausedPreview === "true") {
              if (!video.paused) {
                video.pause();
              }
              continue;
            }
            attemptPlayVideo(video, video.dataset.soundEnabled === "true");
          }
        }
      },
      {
        rootMargin: "200px",
        threshold: 0.01,
      },
    );
  }
  return sharedVideoObserver;
}

export function isVideoSource(src?: string | null): boolean {
  return isVideoUrl(src);
}

export function isPdfSource(src?: string | null): boolean {
  return isPdfUrl(src);
}

function useResolvedMediaState(src?: string | null): { url: string; isResolving: boolean } {
  const normalized = normalizeCmsMediaUrl(src);
  const key = extractMediaKeyFromUrl(normalized);
  const needsAsyncResolution = Boolean(
    key && (normalized.includes("local=") || normalized.includes("inquiry=")),
  );
  const isUnresolvedLocalCmsUrl = Boolean(
    key && key.startsWith("cms-") && normalized.includes("local="),
  );

  const [state, setState] = useState<{ url: string; isResolving: boolean }>(() => {
    if (!normalized) return { url: "", isResolving: false };
    if (isUnresolvedLocalCmsUrl) {
      return { url: "", isResolving: true };
    }
    return { url: normalized, isResolving: false };
  });

  useEffect(() => {
    if (!normalized) {
      setState({ url: "", isResolving: false });
      return;
    }

    const immediate = getCachedObjectUrlForMedia(normalized);
    if (immediate) {
      setState((prev) =>
        prev.url === immediate && !prev.isResolving ? prev : { url: immediate, isResolving: false },
      );
      return;
    }

    // If this is already a direct https:// signed URL, /media/ asset, blob:, or data: URL,
    // use it directly and NEVER trigger IndexedDB / Cloud lookups or swap src mid-download.
    if (!key || !needsAsyncResolution) {
      setState((prev) =>
        prev.url === normalized && !prev.isResolving
          ? prev
          : { url: normalized, isResolving: false },
      );
      return;
    }

    // If this is a local=/api/drive-media URL whose IndexedDB/Cloud URL is not yet in memory cache,
    // wait for IndexedDB/Cloud resolution first so the browser never fires a doomed 404 on Frame 0.
    if (isUnresolvedLocalCmsUrl) {
      setState((prev) => (prev.isResolving ? prev : { url: "", isResolving: true }));
    } else {
      setState((prev) =>
        prev.url === normalized && !prev.isResolving
          ? prev
          : { url: normalized, isResolving: false },
      );
    }

    let active = true;
    void getMediaObjectUrlFromIdb(key).then((resolvedUrl) => {
      if (!active) return;
      if (resolvedUrl) {
        setState((prev) => {
          if (prev.url === resolvedUrl && !prev.isResolving) return prev;
          return { url: resolvedUrl, isResolving: false };
        });
      } else {
        setState((prev) =>
          prev.url === normalized && !prev.isResolving
            ? prev
            : { url: normalized, isResolving: false },
        );
      }
    });

    return () => {
      active = false;
    };
  }, [normalized, key, needsAsyncResolution, isUnresolvedLocalCmsUrl]);

  return state;
}

export function useResolvedMediaUrl(src?: string | null): string {
  const { url } = useResolvedMediaState(src);
  return url;
}

export interface SilentAutoPlayVideoProps extends Omit<
  VideoHTMLAttributes<HTMLVideoElement>,
  "src" | "muted" | "autoPlay"
> {
  src: string;
  poster?: string;
  alt?: string;
  pausedPreview?: boolean;
  soundEnabled?: boolean;
  onVideoError?: () => void;
}

/**
 * Renders an HTML5 video that automatically plays in a loop when visible in viewport,
 * with optional inline sound toggle.
 */
export const SilentAutoPlayVideo = memo(function SilentAutoPlayVideo({
  src,
  poster,
  alt,
  className,
  loop = true,
  playsInline = true,
  preload = "auto",
  pausedPreview = false,
  soundEnabled = false,
  onVideoError,
  ...props
}: SilentAutoPlayVideoProps) {
  const { url: resolvedSrc, isResolving } = useResolvedMediaState(src);
  const { url: resolvedPoster } = useResolvedMediaState(poster);
  const [overrideSrc, setOverrideSrc] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);

  const activeVideoSrc = overrideSrc || resolvedSrc;
  const effectivePreload = pausedPreview ? "metadata" : preload;

  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      const prev = videoRef.current;
      if (prev && prev !== node) {
        activePlayingVideos.delete(prev);
        if (observedVideos.has(prev)) {
          getSharedVideoObserver()?.unobserve(prev);
          observedVideos.delete(prev);
        }
      }

      videoRef.current = node;
      if (node) {
        node.dataset.pausedPreview = pausedPreview ? "true" : "false";
        node.dataset.soundEnabled = soundEnabled ? "true" : "false";
        node.defaultMuted = !soundEnabled;
        node.muted = !soundEnabled;
        node.volume = 1;
        node.playsInline = playsInline;
        if (pausedPreview || canvasVideosSuspended) {
          if (!node.paused) {
            node.pause();
          }
          return;
        }
        const obs = getSharedVideoObserver();
        if (obs) {
          obs.observe(node);
          observedVideos.add(node);
        }
        if (node.dataset.isIntersecting !== "false") {
          attemptPlayVideo(node, soundEnabled);
        }
      }
    },
    [pausedPreview, playsInline, soundEnabled],
  );

  useEffect(() => {
    setOverrideSrc(null);
    setFailed(false);
  }, [resolvedSrc]);

  useEffect(() => {
    const node = videoRef.current;
    if (!node) return;
    node.dataset.pausedPreview = pausedPreview ? "true" : "false";
    node.dataset.soundEnabled = soundEnabled ? "true" : "false";
    node.defaultMuted = !soundEnabled;
    node.muted = !soundEnabled;
    node.playsInline = playsInline;
    if (pausedPreview || canvasVideosSuspended) {
      activePlayingVideos.delete(node);
      if (!node.paused) {
        node.pause();
      }
      return;
    }
    const obs = getSharedVideoObserver();
    if (obs && !observedVideos.has(node)) {
      obs.observe(node);
      observedVideos.add(node);
    }
    if (node.dataset.isIntersecting !== "false") {
      attemptPlayVideo(node, soundEnabled);
    }
  }, [activeVideoSrc, pausedPreview, playsInline, soundEnabled]);

  useEffect(() => {
    return () => {
      const node = videoRef.current;
      if (node) {
        activePlayingVideos.delete(node);
        if (observedVideos.has(node)) {
          getSharedVideoObserver()?.unobserve(node);
          observedVideos.delete(node);
        }
      }
    };
  }, []);

  if (isResolving || !activeVideoSrc) {
    return (
      <div
        aria-hidden="true"
        className={cn("min-h-[120px] min-w-[120px] bg-white/[0.04]", className)}
      />
    );
  }

  if (failed) {
    if (resolvedPoster && !isVideoSource(poster)) {
      return (
        <img
          src={resolvedPoster}
          alt={alt ?? "Video preview"}
          className={className}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      );
    }
    return (
      <div
        role="img"
        aria-label={alt ?? "Video preview"}
        className={cn(
          "flex items-center justify-center bg-muted/30 px-4 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        <span>Media unavailable</span>
      </div>
    );
  }

  const safePoster =
    resolvedPoster && !isVideoSource(poster)
      ? getOptimizedMediaUrl(resolvedPoster, 720)
      : undefined;

  return (
    <video
      {...props}
      ref={setVideoNode}
      src={activeVideoSrc}
      poster={safePoster}
      aria-label={alt}
      autoPlay={!pausedPreview}
      muted={!soundEnabled}
      loop={loop}
      playsInline={playsInline}
      preload={effectivePreload}
      draggable={props.draggable ?? false}
      onDragStart={(e) => {
        e.preventDefault();
        props.onDragStart?.(e);
      }}
      style={{
        transform: "translate3d(0, 0, 0)",
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        ...props.style,
      }}
      className={className}
      onLoadedMetadata={(e) => {
        const node = e.currentTarget;
        if (node.paused && !safePoster && node.currentTime === 0) {
          try {
            node.currentTime = 0.001;
          } catch {
            // Ignore seek error
          }
        }
        props.onLoadedMetadata?.(e);
      }}
      onLoadedData={(e) => {
        setFailed(false);
        const node = e.currentTarget;
        if (!pausedPreview && !canvasVideosSuspended && node.dataset.isIntersecting !== "false") {
          attemptPlayVideo(node, soundEnabled);
        }
        props.onLoadedData?.(e);
      }}
      onError={(e) => {
        const key = extractMediaKeyFromUrl(src);
        if (key) {
          void getMediaObjectUrlFromIdb(key, true).then((freshUrl) => {
            if (freshUrl && freshUrl !== activeVideoSrc) {
              setOverrideSrc(freshUrl);
              setFailed(false);
            } else {
              setFailed(true);
              onVideoError?.();
            }
          });
        } else {
          setFailed(true);
          onVideoError?.();
        }
        props.onError?.(e);
      }}
    />
  );
});

export interface InteractiveVideoProps extends Omit<VideoHTMLAttributes<HTMLVideoElement>, "src"> {
  src: string;
  poster?: string;
  alt?: string;
  playImmediatelyWithSound?: boolean;
  onVideoError?: () => void;
}

/**
 * Renders an HTML5 video for the preview modal that plays with sound.
 */
export function InteractiveVideo({
  src,
  poster,
  alt,
  className,
  playImmediatelyWithSound = false,
  onVideoError,
  ...props
}: InteractiveVideoProps) {
  const { url: resolvedSrc, isResolving } = useResolvedMediaState(src);
  const { url: resolvedPoster } = useResolvedMediaState(poster);
  const [overrideSrc, setOverrideSrc] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [failed, setFailed] = useState(false);

  // When InteractiveVideo preview modal mounts, immediately suspend all background canvas videos
  // so 100% of GPU hardware decoder bandwidth is dedicated to smooth, stutter-free playback with sound.
  useEffect(() => {
    setCanvasVideosSuspended(true);
    return () => {
      setCanvasVideosSuspended(false);
    };
  }, []);

  const activeVideoSrc = overrideSrc || resolvedSrc;

  const enableSound = useCallback((node: HTMLVideoElement | null) => {
    if (!node) return;
    node.defaultMuted = false;
    node.muted = false;
    node.volume = 1;
    node.playsInline = true;
  }, []);

  const setVideoNode = useCallback(
    (node: HTMLVideoElement | null) => {
      videoRef.current = node;
      if (node) {
        enableSound(node);
        if (playImmediatelyWithSound) {
          const playPromise = node.play();
          if (playPromise && typeof playPromise.catch === "function") {
            playPromise.catch(() => {
              node.muted = true;
              node.play().catch(() => {});
            });
          }
        }
      }
    },
    [enableSound, playImmediatelyWithSound],
  );

  useEffect(() => {
    setOverrideSrc(null);
    setFailed(false);
  }, [resolvedSrc]);

  if (isResolving || !activeVideoSrc) {
    return (
      <div
        aria-hidden="true"
        className={cn("min-h-[120px] min-w-[120px] bg-white/[0.04]", className)}
      />
    );
  }

  if (failed) {
    if (resolvedPoster && !isVideoSource(poster)) {
      return (
        <img
          src={resolvedPoster}
          alt={alt ?? "Video preview"}
          className={className}
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      );
    }
    return (
      <div
        role="img"
        aria-label={alt ?? "Video preview"}
        className={cn(
          "flex items-center justify-center bg-muted/30 px-4 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        <span>Media unavailable</span>
      </div>
    );
  }

  const safePoster = resolvedPoster && !isVideoSource(poster) ? resolvedPoster : undefined;

  return (
    <video
      {...props}
      ref={setVideoNode}
      src={activeVideoSrc}
      poster={safePoster}
      aria-label={alt}
      playsInline
      preload={props.preload ?? "auto"}
      style={{
        transform: "translate3d(0, 0, 0)",
        backfaceVisibility: "hidden",
        WebkitBackfaceVisibility: "hidden",
        ...props.style,
      }}
      className={className}
      onError={(e) => {
        const key = extractMediaKeyFromUrl(src);
        if (key) {
          void getMediaObjectUrlFromIdb(key, true).then((freshUrl) => {
            if (freshUrl && freshUrl !== activeVideoSrc) {
              setOverrideSrc(freshUrl);
              setFailed(false);
            } else {
              setFailed(true);
              onVideoError?.();
            }
          });
        } else {
          setFailed(true);
          onVideoError?.();
        }
        props.onError?.(e);
      }}
    />
  );
}

interface PdfJsViewport {
  width: number;
  height: number;
}

interface PdfJsRenderTask {
  promise: Promise<void>;
  cancel: () => void;
}

interface PdfJsPage {
  getViewport: (params: { scale: number }) => PdfJsViewport;
  render: (params: {
    canvasContext: CanvasRenderingContext2D;
    viewport: PdfJsViewport;
  }) => PdfJsRenderTask;
}

interface PdfJsDocument {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfJsPage>;
}

interface PdfJsLoadingTask {
  promise: Promise<PdfJsDocument>;
}

interface PdfJsModule {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument: (params: {
    url?: string;
    data?: Uint8Array;
    cMapUrl?: string;
    cMapPacked?: boolean;
    standardFontDataUrl?: string;
    withCredentials?: boolean;
    disableRange?: boolean;
    disableStream?: boolean;
    disableAutoFetch?: boolean;
  }) => PdfJsLoadingTask;
}

interface LoadedPdfJs {
  mod: PdfJsModule;
  workerUrl: string;
  cmaps: string;
  fonts: string;
  fallbackActive: boolean;
}

let pdfJsLoadPromise: Promise<LoadedPdfJs | null> | null = null;
const pdfDocumentCache = new Map<string, Promise<PdfJsDocument>>();
const pdfMetaCache = new Map<string, { numPages: number; aspectRatio: number }>();

async function ensureMainThreadPdfWorker(loaded: LoadedPdfJs): Promise<void> {
  if (loaded.fallbackActive) return;
  loaded.fallbackActive = true;
  loaded.mod.GlobalWorkerOptions.workerSrc = loaded.workerUrl;
  const g = globalThis as unknown as Record<string, unknown>;
  if (!g.pdfjsWorker) {
    try {
      const workerModUrl: string = loaded.workerUrl;
      const workerMod = await import(/* @vite-ignore */ workerModUrl);
      g.pdfjsWorker = workerMod;
    } catch {
      // Leave pdf.js to use GlobalWorkerOptions.workerSrc fallback
    }
  }
}

async function loadPdfJs(): Promise<LoadedPdfJs | null> {
  if (typeof window === "undefined") return null;
  if (!pdfJsLoadPromise) {
    pdfJsLoadPromise = (async () => {
      for (const source of PDFJS_CDN_SOURCES) {
        try {
          const modUrl: string = source.mod;
          const mod = (await import(/* @vite-ignore */ modUrl)) as PdfJsModule;
          let fallbackActive = false;

          try {
            const workerRes = await fetch(source.worker);
            if (workerRes.ok) {
              const workerCode = await workerRes.text();
              const workerBlob = new Blob([workerCode], { type: "text/javascript" });
              mod.GlobalWorkerOptions.workerSrc = URL.createObjectURL(workerBlob);
            } else {
              throw new Error("Worker fetch failed");
            }
          } catch {
            fallbackActive = true;
            mod.GlobalWorkerOptions.workerSrc = source.worker;
            const g = globalThis as unknown as Record<string, unknown>;
            if (!g.pdfjsWorker) {
              try {
                const wUrl: string = source.worker;
                g.pdfjsWorker = await import(/* @vite-ignore */ wUrl);
              } catch {
                // Ignore if CDN worker module import is blocked
              }
            }
          }

          return {
            mod,
            workerUrl: source.worker,
            cmaps: source.cmaps,
            fonts: source.fonts,
            fallbackActive,
          };
        } catch {
          // Try next CDN source
        }
      }
      pdfJsLoadPromise = null;
      return null;
    })();
  }
  return pdfJsLoadPromise;
}

export function preloadPdfEngine(): void {
  if (typeof window === "undefined") return;
  void loadPdfJs();
}

async function fetchPdfBytes(url: string): Promise<Uint8Array | null> {
  try {
    const res = await fetch(url, { mode: "cors", credentials: "same-origin" });
    if (!res.ok) return null;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0) return null;
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function loadPdfDocumentFromUrl(
  url: string,
  loaded: LoadedPdfJs,
): Promise<PdfJsDocument> {
  const commonParams = {
    cMapUrl: loaded.cmaps,
    cMapPacked: true,
    standardFontDataUrl: loaded.fonts,
    withCredentials: false,
  };

  // Fetch bytes via simple CORS GET first so Supabase signed URLs, 302 /api/drive-media
  // redirects, blob: URLs, and data: URLs never fail on HTTP Range preflights.
  const pdfData = await fetchPdfBytes(url);

  const openDoc = async (useWorker: boolean): Promise<PdfJsDocument> => {
    if (!useWorker) {
      await ensureMainThreadPdfWorker(loaded);
    }
    const sourceOpt = pdfData
      ? { data: useWorker && !loaded.fallbackActive ? pdfData.slice() : pdfData }
      : { url, disableRange: true, disableStream: true, disableAutoFetch: true };
    return loaded.mod.getDocument({ ...commonParams, ...sourceOpt }).promise;
  };

  try {
    return await openDoc(!loaded.fallbackActive);
  } catch (err) {
    if (!loaded.fallbackActive) {
      return await openDoc(false);
    }
    throw err;
  }
}

function getCachedPdfDocument(url: string, loaded: LoadedPdfJs): Promise<PdfJsDocument> {
  const existing = pdfDocumentCache.get(url);
  if (existing) return existing;

  const docPromise = loadPdfDocumentFromUrl(url, loaded).catch((err) => {
    pdfDocumentCache.delete(url);
    throw err;
  });

  if (pdfDocumentCache.size >= 24) {
    const oldestKey = pdfDocumentCache.keys().next().value;
    if (oldestKey) pdfDocumentCache.delete(oldestKey);
  }
  pdfDocumentCache.set(url, docPromise);
  return docPromise;
}

export interface PdfPreviewProps {
  src: string;
  alt?: string;
  className?: string;
  pageNumber?: number;
  maxRenderWidth?: number;
  onDocumentLoad?: (info: { numPages: number; aspectRatio: number }) => void;
  onPdfError?: () => void;
}

export const PdfPreview = memo(function PdfPreview({
  src,
  alt,
  className,
  pageNumber = 1,
  maxRenderWidth = 840,
  onDocumentLoad,
  onPdfError,
}: PdfPreviewProps) {
  const { url: resolvedSrc, isResolving } = useResolvedMediaState(src);
  const [overrideSrc, setOverrideSrc] = useState<string | null>(null);
  const [rendered, setRendered] = useState(false);
  const [failed, setFailed] = useState(false);
  const recoveryAttemptedRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onDocumentLoadRef = useRef(onDocumentLoad);
  const onPdfErrorRef = useRef(onPdfError);

  useEffect(() => {
    onDocumentLoadRef.current = onDocumentLoad;
    onPdfErrorRef.current = onPdfError;
  }, [onDocumentLoad, onPdfError]);

  const activePdfSrc = overrideSrc || resolvedSrc;

  useEffect(() => {
    setOverrideSrc(null);
    setFailed(false);
    setRendered(false);
    recoveryAttemptedRef.current = false;
  }, [resolvedSrc]);

  useEffect(() => {
    if (!activePdfSrc || isResolving) return;

    let cancelled = false;
    let renderTask: PdfJsRenderTask | null = null;
    setRendered(false);
    setFailed(false);

    void (async () => {
      try {
        const loaded = await loadPdfJs();
        if (cancelled) return;
        if (!loaded) {
          setFailed(true);
          onPdfErrorRef.current?.();
          return;
        }

        const doc = await getCachedPdfDocument(activePdfSrc, loaded);
        if (cancelled) return;

        const targetPageNum = Math.min(Math.max(1, pageNumber), doc.numPages);
        const page = await doc.getPage(targetPageNum);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const aspectRatio =
          baseViewport.width > 0 && baseViewport.height > 0
            ? baseViewport.width / baseViewport.height
            : 270 / 360;
        const meta = { numPages: doc.numPages, aspectRatio };
        pdfMetaCache.set(activePdfSrc, meta);
        onDocumentLoadRef.current?.(meta);

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const containerWidth = containerRef.current?.clientWidth || 0;
        const logicalWidth = Math.min(maxRenderWidth, Math.max(480, containerWidth || 560));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const scale = (logicalWidth * dpr) / Math.max(1, baseViewport.width);
        const viewport = page.getViewport({ scale });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (!cancelled) {
          setRendered(true);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof Error && err.name === "RenderingCancelledException") {
          return;
        }
        const key = extractMediaKeyFromUrl(src);
        if (key && !recoveryAttemptedRef.current) {
          recoveryAttemptedRef.current = true;
          const freshUrl = await getMediaObjectUrlFromIdb(key, true).catch(() => null);
          if (!cancelled && freshUrl && freshUrl !== activePdfSrc) {
            setOverrideSrc(freshUrl);
            return;
          }
        }
        if (!cancelled) {
          setFailed(true);
          onPdfErrorRef.current?.();
        }
      }
    })();

    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        // Ignore cancellation error
      }
    };
  }, [activePdfSrc, isResolving, pageNumber, maxRenderWidth, src]);

  const canUseIframeFallback =
    typeof navigator !== "undefined" && !/Android/i.test(navigator.userAgent);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={alt || "PDF document preview"}
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-neutral-900",
        className,
      )}
    >
      <canvas
        ref={canvasRef}
        className={rendered && !failed ? "block h-full w-full object-contain" : "hidden"}
      />

      {!rendered && failed && activePdfSrc && canUseIframeFallback ? (
        <iframe
          src={`${activePdfSrc}#page=${pageNumber}&view=FitH&toolbar=0&navpanes=0&scrollbar=0`}
          title={alt || "PDF document preview"}
          className="pointer-events-none h-full w-full border-0 bg-white"
        />
      ) : (
        !rendered && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-b from-neutral-900 to-neutral-950 p-5 text-center">
            <div
              className={cn(
                "flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/5 text-white/85",
                !failed && "animate-pulse",
              )}
            >
              <FileText className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <span className="inline-block rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-white/75">
                {failed ? "PDF Document" : "Loading PDF"}
              </span>
              {alt && (
                <p className="line-clamp-2 max-w-[220px] text-xs font-medium text-white/80">
                  {alt}
                </p>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
});

export interface PdfViewerModalProps {
  src: string | null;
  title?: string;
  initialPage?: number;
  onClose: () => void;
}

function PdfViewerModalContent({
  src,
  title,
  initialPage = 1,
  onClose,
}: {
  src: string;
  title?: string;
  initialPage?: number;
  onClose: () => void;
}) {
  const { url: resolvedSrc } = useResolvedMediaState(src);
  const [pageNumber, setPageNumber] = useState(initialPage);
  const [numPages, setNumPages] = useState(1);
  const [pdfFailed, setPdfFailed] = useState(false);

  const activeUrl = resolvedSrc || src;

  useEffect(() => {
    setCanvasVideosSuspended(true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft") {
        setPageNumber((p) => Math.max(1, p - 1));
      } else if (e.key === "ArrowRight") {
        setPageNumber((p) => Math.min(numPages, p + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      setCanvasVideosSuspended(false);
    };
  }, [onClose, numPages]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col bg-black/90 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 rounded-2xl border border-white/15 bg-neutral-900/95 px-3.5 py-2.5 shadow-xl sm:px-4"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white/85">
            <FileText className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white sm:text-sm">
              {title || "PDF Document"}
            </p>
            {numPages > 1 && !pdfFailed && (
              <p className="font-mono text-[0.65rem] text-white/60">
                Page {pageNumber} of {numPages}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
          {numPages > 1 && !pdfFailed && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-black/40 p-1">
              <button
                type="button"
                disabled={pageNumber <= 1}
                onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
                aria-label="Previous PDF page"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 disabled:opacity-35"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="px-1.5 font-mono text-xs text-white/80">
                {pageNumber}/{numPages}
              </span>
              <button
                type="button"
                disabled={pageNumber >= numPages}
                onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
                aria-label="Next PDF page"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/80 transition-colors hover:bg-white/10 disabled:opacity-35"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          <a
            href={activeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Open</span>
          </a>

          <a
            href={activeUrl}
            download
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/15"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Download</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF viewer"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 transition-colors hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        data-lenis-prevent
        onClick={(e) => e.stopPropagation()}
        className="mx-auto mt-3 flex w-full max-w-5xl flex-1 items-start justify-center overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-neutral-950/95 p-2 sm:p-4"
      >
        {!pdfFailed ? (
          <PdfPreview
            src={src}
            alt={title}
            pageNumber={pageNumber}
            maxRenderWidth={1200}
            onDocumentLoad={(info) => setNumPages(info.numPages)}
            onPdfError={() => setPdfFailed(true)}
            className="min-h-[260px] w-full max-w-4xl rounded-xl shadow-2xl"
          />
        ) : (
          <div className="flex w-full flex-col items-center gap-3">
            <iframe
              src={activeUrl}
              title={title || "PDF Document"}
              className="h-[74dvh] w-full rounded-xl border border-white/15 bg-white"
            />
            <p className="text-center text-xs text-muted-foreground">
              If your mobile browser cannot display this PDF inline, tap Open or Download above.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

export function PdfViewerModal({ src, title, initialPage, onClose }: PdfViewerModalProps) {
  if (!src) return null;
  return (
    <PdfViewerModalContent
      key={`${src}-${initialPage ?? 1}`}
      src={src}
      title={title}
      initialPage={initialPage}
      onClose={onClose}
    />
  );
}

export interface MediaImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> {
  src: string;
  /** Optional max pixel dimension for Retina mipmap caching on small cards (e.g. 720) */
  maxRenderDimension?: number;
}

export function getOptimizedMediaUrl(src?: string | null, maxDimension?: number): string {
  if (!src) return "";
  if (!maxDimension || maxDimension > 1200) return src;
  if (src.startsWith("/media/") && !src.startsWith("/media/thumbs/")) {
    const filename = src.slice("/media/".length).split("?")[0];
    const thumbName = filename.replace(/\.[^.]+$/, "") + ".webp";
    if (AVAILABLE_THUMB_FILES.has(thumbName)) {
      return `/media/thumbs/${thumbName}`;
    }
  }
  return src;
}

export const MediaImage = memo(function MediaImage({
  src,
  alt,
  className,
  maxRenderDimension,
  onLoad,
  onError,
  ...props
}: MediaImageProps) {
  const { url: resolvedSrc, isResolving } = useResolvedMediaState(src);
  const preferredSrc = maxRenderDimension
    ? getOptimizedMediaUrl(resolvedSrc, maxRenderDimension)
    : resolvedSrc;
  const [overrideSrc, setOverrideSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const currentSrc = overrideSrc || preferredSrc;

  useEffect(() => {
    setOverrideSrc(null);
    setFailed(false);
  }, [preferredSrc]);

  if (!failed && isVideoSource(src)) {
    return (
      <SilentAutoPlayVideo
        src={src}
        alt={alt}
        className={className}
        draggable={props.draggable}
        onVideoError={() => setFailed(true)}
      />
    );
  }

  if (!failed && isPdfSource(src)) {
    return <PdfPreview src={src} alt={alt} className={className} />;
  }

  if (isResolving || !currentSrc) {
    return (
      <div
        aria-hidden="true"
        className={cn("min-h-[80px] min-w-[80px] bg-white/[0.04]", className)}
      />
    );
  }

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={cn(
          "flex items-center justify-center bg-muted/30 px-4 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        <span>Media unavailable</span>
      </div>
    );
  }

  const effectiveLoading = props.loading ?? "lazy";
  const effectiveDecoding = props.decoding ?? "async";

  return (
    <img
      {...props}
      src={currentSrc}
      alt={alt}
      draggable={props.draggable ?? false}
      onDragStart={(e) => {
        e.preventDefault();
        props.onDragStart?.(e);
      }}
      loading={effectiveLoading}
      decoding={effectiveDecoding}
      className={className}
      onLoad={(e) => {
        setFailed(false);
        onLoad?.(e);
      }}
      onError={(event: SyntheticEvent<HTMLImageElement, Event>) => {
        if (currentSrc !== resolvedSrc && resolvedSrc) {
          setOverrideSrc(resolvedSrc);
          return;
        }
        const key = extractMediaKeyFromUrl(src);
        const fallbackImg = "/media/showcase-1.png";
        if (key) {
          void getMediaObjectUrlFromIdb(key, true).then((freshUrl) => {
            if (freshUrl && freshUrl !== currentSrc) {
              setOverrideSrc(freshUrl);
              setFailed(false);
            } else if (currentSrc !== fallbackImg) {
              setOverrideSrc(fallbackImg);
              setFailed(false);
            } else {
              setFailed(true);
              onError?.(event);
            }
          });
        } else if (currentSrc !== fallbackImg) {
          setOverrideSrc(fallbackImg);
          setFailed(false);
        } else {
          setFailed(true);
          onError?.(event);
        }
      }}
    />
  );
});
