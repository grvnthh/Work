export type PortfolioMediaType = "image" | "video" | "pdf";

export const VIDEO_EXTENSION_LIST = [
  "mp4",
  "webm",
  "mov",
  "m4v",
  "mkv",
  "avi",
  "ogg",
  "ogv",
] as const;
export const IMAGE_EXTENSION_LIST = ["png", "jpg", "jpeg", "webp", "gif", "svg", "avif"] as const;
export const VIDEO_URL_REGEX = /\.(mp4|webm|mov|m4v|mkv|avi|ogg|ogv)(?:[?#&]|$)/i;
export const PDF_URL_REGEX = /\.pdf(?:[?#&]|$)/i;

export function isVideoUrl(src?: string | null): boolean {
  if (!src) return false;
  return (
    VIDEO_URL_REGEX.test(src) || src.startsWith("data:video/") || src.includes("mimeType=video")
  );
}

export function isPdfUrl(src?: string | null): boolean {
  if (!src) return false;
  return (
    PDF_URL_REGEX.test(src) ||
    src.startsWith("data:application/pdf") ||
    src.includes("mimeType=application/pdf") ||
    src.includes("mimeType=application%2Fpdf")
  );
}

export function isVideoFile(file: { name: string; type?: string }): boolean {
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("video/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return (VIDEO_EXTENSION_LIST as readonly string[]).includes(ext);
}

export function isPdfFile(file: { name: string; type?: string }): boolean {
  const type = (file.type || "").toLowerCase();
  if (type === "application/pdf" || type === "application/x-pdf") return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ext === "pdf";
}

export function isImageFile(file: { name: string; type?: string }): boolean {
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("image/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return (IMAGE_EXTENSION_LIST as readonly string[]).includes(ext);
}

export function detectFileMediaType(file: { name: string; type?: string }): PortfolioMediaType {
  if (isVideoFile(file)) return "video";
  if (isPdfFile(file)) return "pdf";
  return "image";
}

export function isSupportedPortfolioFile(file: { name: string; type?: string }): boolean {
  return isImageFile(file) || isVideoFile(file) || isPdfFile(file);
}

export function resolveCanvasMediaType(input: {
  mediaType?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
}): PortfolioMediaType {
  if (input.mediaType === "video" || Boolean(input.videoUrl) || isVideoUrl(input.imageUrl)) {
    return "video";
  }
  if (input.mediaType === "pdf" || isPdfUrl(input.imageUrl)) {
    return "pdf";
  }
  return "image";
}

export function getDefaultDimensionsForMediaType(mediaType: PortfolioMediaType): {
  width: number;
  height: number;
} {
  if (mediaType === "video") return { width: 270, height: 380 };
  if (mediaType === "pdf") return { width: 270, height: 360 };
  return { width: 1920, height: 1080 };
}

export interface CanvasExtraMediaItem {
  id: string;
  title?: string;
  mediaType: PortfolioMediaType;
  imageUrl: string;
  videoUrl?: string;
  canvasX: number;
  canvasY: number;
  width: number;
  height: number;
}

export interface PortfolioCanvasProjectInput {
  id?: string;
  title?: string;
  category?: string;
  description?: string;
  year?: string;
  mediaType?: PortfolioMediaType;
  imageUrl?: string;
  videoUrl?: string;
  canvasX?: number;
  canvasY?: number;
  width?: number;
  height?: number;
  externalUrl?: string;
  extraMedia?: CanvasExtraMediaItem[];
}

export interface PortfolioCanvasProject {
  id: string;
  title: string;
  category?: string;
  description: string;
  year?: string;
  mediaType: PortfolioMediaType;
  imageUrl: string;
  videoUrl?: string;
  canvasX: number;
  canvasY: number;
  width: number;
  height: number;
  externalUrl?: string;
  extraMedia?: CanvasExtraMediaItem[];
}

export interface CanvasRect {
  canvasX: number;
  canvasY: number;
  width: number;
  height: number;
}

export function expandCanvasProjects(projects: PortfolioCanvasProject[]): PortfolioCanvasProject[] {
  const expanded: PortfolioCanvasProject[] = [];
  for (const project of projects) {
    expanded.push(project);
    if (project.extraMedia && project.extraMedia.length > 0) {
      for (const extra of project.extraMedia) {
        expanded.push({
          id: extra.id,
          title: extra.title || project.title,
          category: project.category,
          description: project.description,
          year: project.year,
          mediaType: extra.mediaType,
          imageUrl: extra.imageUrl,
          videoUrl: extra.videoUrl,
          canvasX: extra.canvasX,
          canvasY: extra.canvasY,
          width: extra.width,
          height: extra.height,
          externalUrl: project.externalUrl,
        });
      }
    }
  }
  return expanded;
}

export const CANVAS_DIMENSIONS = {
  width: 3900,
  height: 2700,
  initialFocusX: 1960,
  initialFocusY: 1380,
} as const;

export function computeAspectDimensions(
  naturalWidth: number,
  naturalHeight: number,
  baseSize = 310,
): { width: number; height: number } {
  if (!naturalWidth || !naturalHeight || naturalWidth <= 0 || naturalHeight <= 0) {
    return { width: baseSize, height: baseSize };
  }
  const ratio = naturalWidth / naturalHeight;
  const targetArea = baseSize * baseSize;
  const rawWidth = Math.sqrt(targetArea * ratio);
  const width = Math.round(Math.min(460, Math.max(220, rawWidth)));
  const height = Math.round(width / ratio);
  return { width, height };
}

export function doesRectOverlapAny(
  candidateX: number,
  candidateY: number,
  width: number,
  height: number,
  existingRects: CanvasRect[],
  gap = 64,
): boolean {
  for (const rect of existingRects) {
    const overlapX =
      candidateX < rect.canvasX + rect.width + gap && candidateX + width + gap > rect.canvasX;
    const overlapY =
      candidateY < rect.canvasY + rect.height + gap && candidateY + height + gap > rect.canvasY;

    if (overlapX && overlapY) {
      return true;
    }
  }
  return false;
}

export function findRandomCanvasPosition(
  existingRects: CanvasRect[],
  width: number,
  height: number,
  minGap = 72,
): { canvasX: number; canvasY: number } {
  const padding = 140;
  const minX = padding;
  const maxX = Math.max(minX + 200, CANVAS_DIMENSIONS.width - width - padding);
  const minY = padding;
  const maxY = Math.max(minY + 200, CANVAS_DIMENSIONS.height - height - padding);

  for (let attempt = 0; attempt < 500; attempt += 1) {
    const candidateX = Math.round(minX + Math.random() * (maxX - minX));
    const candidateY = Math.round(minY + Math.random() * (maxY - minY));

    if (!doesRectOverlapAny(candidateX, candidateY, width, height, existingRects, minGap)) {
      return { canvasX: candidateX, canvasY: candidateY };
    }
  }

  return { canvasX: padding, canvasY: padding };
}

export function resolveNonOverlappingProjects(
  projects: PortfolioCanvasProject[],
): PortfolioCanvasProject[] {
  return projects;
}

export const PORTFOLIO_CANVAS_PROJECTS: PortfolioCanvasProject[] = [];
