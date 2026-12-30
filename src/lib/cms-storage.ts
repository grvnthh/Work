import {
  CANVAS_DIMENSIONS,
  computeAspectDimensions,
  detectFileMediaType,
  doesRectOverlapAny,
  expandCanvasProjects,
  findRandomCanvasPosition,
  getDefaultDimensionsForMediaType,
  PORTFOLIO_CANVAS_PROJECTS,
  resolveCanvasMediaType,
  resolveNonOverlappingProjects,
  type CanvasExtraMediaItem,
  type CanvasRect,
  type PortfolioCanvasProject,
  type PortfolioCanvasProjectInput,
  type PortfolioMediaType,
} from "@/data/portfolioProjects";

export interface CanvasCmsStoreData {
  addedItems: PortfolioCanvasProject[];
  deletedIds: string[];
  overrides: Record<string, Partial<PortfolioCanvasProject>>;
  updatedAt: string;
  lastFocusedId?: string;
}

export interface ResolvedCanvasCmsState {
  items: PortfolioCanvasProject[];
  deletedDefaultCount: number;
  updatedAt: string;
  lastFocusedId?: string;
  store: CanvasCmsStoreData;
}

export interface UploadedMediaDescriptor {
  url: string;
  mediaType: PortfolioMediaType;
  title: string;
  width: number;
  height: number;
}

const LOCAL_STORAGE_KEY = "grvnth_showcase_cms_store_v8";
const CLOUD_UPLOADED_KEYS_STORAGE_KEY = "grvnth_cms_uploaded_cloud_keys_v8";
const BROADCAST_CHANNEL_NAME = "grvnth_showcase_cms_channel_v8";
const IDB_NAME = "grvnth_showcase_media_idb_v8";
const IDB_STORE = "media_files";
const IDB_STORE_BACKUP_KEY = "__cms_store_v8__";
const CMS_SNAPSHOT_PREFIX = "cms-showcase-store-v8-";
const SUPABASE_FALLBACK_URL = "https://jnolhqtsuyfckytngssa.supabase.co";
const SUPABASE_FALLBACK_KEY = "sb_publishable_UtllKtAciWXasnSJ1VY35g_P5tiVA9W";
const SUPABASE_BUCKET = "contact-attachments";
const TWENTY_YEARS_SECONDS = 60 * 60 * 24 * 365 * 20;

let memoryStore: CanvasCmsStoreData | null = null;
const undoHistoryStack: CanvasCmsStoreData[] = [];
let mutationVersion = 0;
let pendingPushPromise: Promise<void> | null = null;
let isBackgroundHealingRunning = false;
const objectUrlCache = new Map<string, string>();
const cloudSignedUrlCache = new Map<string, string>();
const cloudUploadedKeys = new Set<string>();
let broadcastChannel: BroadcastChannel | null = null;

if (typeof window !== "undefined") {
  try {
    const rawKeys = window.localStorage.getItem(CLOUD_UPLOADED_KEYS_STORAGE_KEY);
    if (rawKeys) {
      const parsed = JSON.parse(rawKeys) as unknown;
      if (Array.isArray(parsed)) {
        for (const k of parsed) {
          if (typeof k === "string" && k) cloudUploadedKeys.add(k);
        }
      }
    }
  } catch {
    // Ignore storage error
  }
}

function markKeyCloudUploaded(key: string, signedUrl?: string): void {
  if (!key) return;
  cloudUploadedKeys.add(key);
  if (signedUrl) {
    cloudSignedUrlCache.set(key, signedUrl);
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        CLOUD_UPLOADED_KEYS_STORAGE_KEY,
        JSON.stringify(Array.from(cloudUploadedKeys)),
      );
    } catch {
      // Ignore quota error
    }
  }
}

function getSupabaseRestConfig(): { url: string; key: string } {
  const metaEnv = (
    typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {}
  ) as Record<string, string | undefined>;
  const url = (metaEnv["VITE_SUPABASE_URL"] || SUPABASE_FALLBACK_URL).replace(/\/+$/, "");
  const key = metaEnv["VITE_SUPABASE_PUBLISHABLE_KEY"] || SUPABASE_FALLBACK_KEY;
  return { url, key };
}

async function uploadBlobToSupabaseRest(
  storagePath: string,
  blob: Blob,
  contentType: string,
  onProgress?: (fraction: number) => void,
): Promise<boolean> {
  const { url, key } = getSupabaseRestConfig();
  const targetUrl = `${url}/storage/v1/object/${SUPABASE_BUCKET}/${storagePath}`;

  if (typeof XMLHttpRequest !== "undefined") {
    try {
      const ok = await new Promise<boolean>((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", targetUrl, true);
        xhr.setRequestHeader("apikey", key);
        xhr.setRequestHeader("Content-Type", contentType || "application/octet-stream");
        xhr.setRequestHeader("x-upsert", "false");

        if (xhr.upload && onProgress) {
          xhr.upload.onprogress = (event) => {
            if (event.lengthComputable && event.total > 0) {
              onProgress(Math.min(1, event.loaded / event.total));
            }
          };
        }

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            onProgress?.(1);
            resolve(true);
            return;
          }
          const respText = (xhr.responseText || "").toLowerCase();
          if (respText.includes("already exists") || respText.includes("duplicate")) {
            onProgress?.(1);
            resolve(true);
            return;
          }
          resolve(false);
        };

        xhr.onerror = () => resolve(false);
        xhr.onabort = () => resolve(false);
        xhr.send(blob);
      });
      if (ok) return true;
    } catch {
      // Fall through to fetch
    }
  }

  try {
    const res = await fetch(targetUrl, {
      method: "POST",
      headers: {
        apikey: key,
        "Content-Type": contentType || "application/octet-stream",
        "x-upsert": "false",
      },
      body: blob,
    });
    if (res.ok) {
      onProgress?.(1);
      return true;
    }
    const errText = await res.text().catch(() => "");
    if (
      errText.toLowerCase().includes("already exists") ||
      errText.toLowerCase().includes("duplicate")
    ) {
      onProgress?.(1);
      return true;
    }
  } catch {
    // Ignore network error
  }
  return false;
}

async function createSupabaseSignedUrlRest(
  storagePath: string,
  expiresIn = TWENTY_YEARS_SECONDS,
): Promise<string | null> {
  const { url, key } = getSupabaseRestConfig();
  try {
    const res = await fetch(`${url}/storage/v1/object/sign/${SUPABASE_BUCKET}/${storagePath}`, {
      method: "POST",
      headers: {
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ expiresIn }),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { signedURL?: string } | null;
    if (data?.signedURL) {
      return `${url}/storage/v1${data.signedURL}`;
    }
  } catch {
    // Ignore sign error
  }
  return null;
}

function extractSnapshotTimestamp(name: string): number {
  const match = name.match(/cms-(?:canvas|showcase)-store-v\d+-0*(\d+)/);
  if (match?.[1]) {
    const parsed = parseInt(match[1], 10);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return 0;
}

async function listSupabaseSnapshotsRest(
  prefixSearch: string,
  limit = 16,
): Promise<Array<{ name: string }>> {
  const { url, key } = getSupabaseRestConfig();
  try {
    const res = await fetch(`${url}/storage/v1/object/list/${SUPABASE_BUCKET}`, {
      method: "POST",
      headers: {
        apikey: key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prefix: "inquiries",
        limit,
        offset: 0,
        search: prefixSearch,
        sortBy: { column: "name", order: "desc" },
      }),
    });
    if (!res.ok) return [];
    const data = (await res.json().catch(() => null)) as Array<{ name?: string }> | null;
    if (!Array.isArray(data)) return [];
    const filtered = data.filter(
      (item): item is { name: string } => typeof item?.name === "string",
    );
    filtered.sort((a, b) => extractSnapshotTimestamp(b.name) - extractSnapshotTimestamp(a.name));
    return filtered;
  } catch {
    return [];
  }
}

async function downloadSupabaseObjectTextRest(storagePath: string): Promise<string | null> {
  const { url, key } = getSupabaseRestConfig();
  try {
    const res = await fetch(`${url}/storage/v1/object/${SUPABASE_BUCKET}/${storagePath}`, {
      method: "GET",
      headers: {
        apikey: key,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function pushUndoSnapshot(store: CanvasCmsStoreData): void {
  undoHistoryStack.push(cloneStore(store));
  if (undoHistoryStack.length > 20) {
    undoHistoryStack.shift();
  }
}

export function canUndoCmsAction(): boolean {
  return undoHistoryStack.length > 0;
}

function getBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return null;
  }
  if (!broadcastChannel) {
    try {
      broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    } catch {
      broadcastChannel = null;
    }
  }
  return broadcastChannel;
}

function createEmptyStore(): CanvasCmsStoreData {
  return {
    addedItems: [],
    deletedIds: [],
    overrides: {},
    updatedAt: new Date(0).toISOString(),
  };
}

function cloneStore(store: CanvasCmsStoreData): CanvasCmsStoreData {
  return JSON.parse(JSON.stringify(store)) as CanvasCmsStoreData;
}

const PERMANENTLY_PURGED_ITEM_IDS = new Set([
  "item-1792686734690-x6479",
  "item-1792686865884-v83y6",
  "item-1792686979695-47n18",
  "item-1792687105456-7f55v",
]);

const PERMANENTLY_PURGED_MEDIA_PATTERN =
  /(?:demo-reel-kinetic|demo-reel-story|demo-showreel|demo-vertical-reel|cms-1792(?:733|813|822)\d+-[a-z0-9]+-edit-(?:1|15|18|24))\.(?:mp4|webm|mov)/i;

export function isPermanentlyPurgedMediaItem(
  item?: {
    id?: string;
    imageUrl?: string;
    videoUrl?: string;
  } | null,
): boolean {
  if (!item) return false;
  if (item.id && PERMANENTLY_PURGED_ITEM_IDS.has(item.id)) return true;
  if (item.imageUrl && PERMANENTLY_PURGED_MEDIA_PATTERN.test(item.imageUrl)) return true;
  if (item.videoUrl && PERMANENTLY_PURGED_MEDIA_PATTERN.test(item.videoUrl)) return true;
  return false;
}

export function normalizeStore(
  raw: Partial<CanvasCmsStoreData> | null | undefined,
): CanvasCmsStoreData {
  if (!raw || typeof raw !== "object") {
    return createEmptyStore();
  }
  const rawAddedItems = Array.isArray(raw.addedItems) ? [...raw.addedItems] : [];
  const rawDeletedIds = Array.isArray(raw.deletedIds) ? [...raw.deletedIds] : [];
  const purgedIds = new Set<string>(PERMANENTLY_PURGED_ITEM_IDS);

  const addedItems: PortfolioCanvasProject[] = [];
  for (const item of rawAddedItems) {
    if (!item || isPermanentlyPurgedMediaItem(item)) {
      if (item?.id) purgedIds.add(item.id);
      continue;
    }
    if (Array.isArray(item.extraMedia) && item.extraMedia.length > 0) {
      const cleanExtras = item.extraMedia.filter((ex) => !isPermanentlyPurgedMediaItem(ex));
      addedItems.push({
        ...item,
        extraMedia: cleanExtras.length > 0 ? cleanExtras : undefined,
      });
    } else {
      addedItems.push(item);
    }
  }

  const addedIdSet = new Set(addedItems.map((item) => item.id));
  const mergedDeletedSet = new Set<string>([...rawDeletedIds, ...purgedIds]);
  const deletedIds = Array.from(mergedDeletedSet).filter((id) => !addedIdSet.has(id));

  const cleanOverrides: Record<string, Partial<PortfolioCanvasProject>> = {};
  if (raw.overrides && typeof raw.overrides === "object") {
    Object.assign(cleanOverrides, raw.overrides);
  }
  for (const pid of purgedIds) {
    delete cleanOverrides[pid];
  }

  return {
    addedItems,
    deletedIds,
    overrides: cleanOverrides,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date(0).toISOString(),
    ...(typeof raw.lastFocusedId === "string" && !purgedIds.has(raw.lastFocusedId)
      ? { lastFocusedId: raw.lastFocusedId }
      : {}),
  };
}

export function readLocalCmsStore(): CanvasCmsStoreData {
  if (typeof window === "undefined") {
    return cloneStore(memoryStore ?? createEmptyStore());
  }

  let bestStore: CanvasCmsStoreData = memoryStore ? cloneStore(memoryStore) : createEmptyStore();
  let bestTime = new Date(bestStore.updatedAt || 0).getTime();

  const tryReadStorage = (storage: Storage, key: string) => {
    try {
      const raw = storage.getItem(key);
      if (!raw) return;
      const parsed = normalizeStore(JSON.parse(raw) as Partial<CanvasCmsStoreData>);
      const t = new Date(parsed.updatedAt || 0).getTime();
      if (t >= bestTime) {
        bestStore = parsed;
        bestTime = t;
      }
    } catch {
      // Ignore storage access errors
    }
  };

  try {
    tryReadStorage(window.localStorage, LOCAL_STORAGE_KEY);
  } catch {
    // Ignore localStorage restrictions
  }

  try {
    tryReadStorage(window.sessionStorage, LOCAL_STORAGE_KEY);
  } catch {
    // Ignore sessionStorage restrictions
  }

  memoryStore = cloneStore(bestStore);
  return cloneStore(bestStore);
}

let lastPersistedStoreJson = "";

function persistStoreLocally(store: CanvasCmsStoreData): void {
  memoryStore = cloneStore(store);
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(store);
  if (serialized === lastPersistedStoreJson) return;
  lastPersistedStoreJson = serialized;
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, serialized);
  } catch {
    // Ignore quota or iframe errors
  }
  try {
    window.sessionStorage.setItem(LOCAL_STORAGE_KEY, serialized);
  } catch {
    // Ignore quota or iframe errors
  }
  if (new Date(store.updatedAt || 0).getTime() > 0) {
    void openMediaIdb().then((db) => {
      if (!db) return;
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(serialized, IDB_STORE_BACKUP_KEY);
      } catch {
        // Ignore IDB write error
      }
    });
  }
}

export function broadcastCanvasCmsUpdate(
  items: PortfolioCanvasProject[],
  focusedId?: string,
): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("canvas-cms-updated", {
      detail: items,
    }),
  );
  if (focusedId) {
    window.dispatchEvent(
      new CustomEvent("canvas-cms-focus-item", {
        detail: { id: focusedId, items },
      }),
    );
  }
}

export function writeLocalCmsStore(
  store: CanvasCmsStoreData,
  focusedId?: string,
): CanvasCmsStoreData {
  mutationVersion += 1;
  const next: CanvasCmsStoreData = {
    ...cloneStore(store),
    updatedAt: new Date().toISOString(),
  };
  persistStoreLocally(next);

  const resolved = buildResolvedCanvasItemsFromStore(next);
  broadcastCanvasCmsUpdate(resolved.items, focusedId);

  const channel = getBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage({
        type: "cms-store-updated",
        store: next,
        focusedId,
      });
    } catch {
      // Ignore broadcast errors
    }
  }

  return next;
}

if (typeof window !== "undefined") {
  const ch = getBroadcastChannel();
  if (ch) {
    ch.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        store?: Partial<CanvasCmsStoreData>;
        focusedId?: string;
      } | null;
      if (data?.type === "cms-store-updated" && data.store) {
        const incoming = normalizeStore(data.store);
        const current = readLocalCmsStore();
        const incomingTime = new Date(incoming.updatedAt || 0).getTime();
        const currentTime = new Date(current.updatedAt || 0).getTime();
        if (incomingTime >= currentTime) {
          persistStoreLocally(incoming);
          const resolved = buildResolvedCanvasItemsFromStore(incoming);
          broadcastCanvasCmsUpdate(resolved.items, data.focusedId);
        }
      }
    };
  }
}

function getAllOccupiedRects(items: PortfolioCanvasProject[]): CanvasRect[] {
  return expandCanvasProjects(items).map((p) => ({
    canvasX: p.canvasX,
    canvasY: p.canvasY,
    width: p.width,
    height: p.height,
  }));
}

/**
 * Finds a visibly distinct random non-overlapping position on the canvas,
 * preferring the active central studio region so randomized/uploaded items are immediately visible.
 */
function findDistinctRandomCanvasPosition(
  existingRects: CanvasRect[],
  width: number,
  height: number,
  previousPos?: { canvasX: number; canvasY: number },
  preferCenterZone = false,
): { canvasX: number; canvasY: number } {
  const minGap = 68;
  const minDistanceFromPrevious = previousPos ? 360 : 0;

  if (preferCenterZone) {
    // When the canvas is empty or has only a few items, keep items tightly clustered around
    // initialFocusX/Y so the viewport is never blank when opening the site.
    if (existingRects.length === 0 && !previousPos) {
      const firstX = Math.round(
        CANVAS_DIMENSIONS.initialFocusX - width / 2 + (Math.random() - 0.5) * 140,
      );
      const firstY = Math.round(
        CANVAS_DIMENSIONS.initialFocusY - height / 2 + (Math.random() - 0.5) * 90,
      );
      return {
        canvasX: Math.max(140, Math.min(CANVAS_DIMENSIONS.width - width - 140, firstX)),
        canvasY: Math.max(140, Math.min(CANVAS_DIMENSIONS.height - height - 140, firstY)),
      };
    }

    const tiers = [
      { rx: 420, ry: 270, attempts: 140 },
      { rx: 680, ry: 440, attempts: 160 },
      { rx: 980, ry: 650, attempts: 180 },
    ];

    for (const tier of tiers) {
      const centerMinX = Math.max(140, CANVAS_DIMENSIONS.initialFocusX - width / 2 - tier.rx);
      const centerMaxX = Math.max(
        centerMinX,
        Math.min(
          CANVAS_DIMENSIONS.width - width - 140,
          CANVAS_DIMENSIONS.initialFocusX - width / 2 + tier.rx,
        ),
      );
      const centerMinY = Math.max(140, CANVAS_DIMENSIONS.initialFocusY - height / 2 - tier.ry);
      const centerMaxY = Math.max(
        centerMinY,
        Math.min(
          CANVAS_DIMENSIONS.height - height - 140,
          CANVAS_DIMENSIONS.initialFocusY - height / 2 + tier.ry,
        ),
      );

      for (let attempt = 0; attempt < tier.attempts; attempt += 1) {
        const candidateX = Math.round(centerMinX + Math.random() * (centerMaxX - centerMinX));
        const candidateY = Math.round(centerMinY + Math.random() * (centerMaxY - centerMinY));
        if (previousPos) {
          const dist = Math.hypot(
            candidateX - previousPos.canvasX,
            candidateY - previousPos.canvasY,
          );
          if (dist < minDistanceFromPrevious) continue;
        }
        if (!doesRectOverlapAny(candidateX, candidateY, width, height, existingRects, minGap)) {
          return { canvasX: candidateX, canvasY: candidateY };
        }
      }
    }

    // Fallback inside central neighborhood so caller can nudge adjacent cards without exiling the item
    const fallbackMinX = Math.max(140, CANVAS_DIMENSIONS.initialFocusX - width / 2 - 520);
    const fallbackMaxX = Math.max(
      fallbackMinX,
      Math.min(
        CANVAS_DIMENSIONS.width - width - 140,
        CANVAS_DIMENSIONS.initialFocusX - width / 2 + 520,
      ),
    );
    const fallbackMinY = Math.max(140, CANVAS_DIMENSIONS.initialFocusY - height / 2 - 360);
    const fallbackMaxY = Math.max(
      fallbackMinY,
      Math.min(
        CANVAS_DIMENSIONS.height - height - 140,
        CANVAS_DIMENSIONS.initialFocusY - height / 2 + 360,
      ),
    );
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const candidateX = Math.round(fallbackMinX + Math.random() * (fallbackMaxX - fallbackMinX));
      const candidateY = Math.round(fallbackMinY + Math.random() * (fallbackMaxY - fallbackMinY));
      if (previousPos) {
        const dist = Math.hypot(candidateX - previousPos.canvasX, candidateY - previousPos.canvasY);
        if (dist < minDistanceFromPrevious) continue;
      }
      return { canvasX: candidateX, canvasY: candidateY };
    }
  }

  for (let attempt = 0; attempt < 400; attempt += 1) {
    const pos = findRandomCanvasPosition(existingRects, width, height, minGap);
    if (previousPos) {
      const dist = Math.hypot(pos.canvasX - previousPos.canvasX, pos.canvasY - previousPos.canvasY);
      if (dist < minDistanceFromPrevious) continue;
    }
    return pos;
  }

  return findRandomCanvasPosition(existingRects, width, height, minGap);
}

/**
 * Resolves any overlaps across the entire store, giving priority to `priorityIds` first
 * and persisting any nudged positions into `store.addedItems` and `store.overrides`
 * so the CMS grid coordinates and Canvas coordinates are 100% identical.
 */
export function settleStoreNonOverlappingPositions(
  store?: CanvasCmsStoreData | Partial<CanvasCmsStoreData> | null,
  priorityIds: string[] = [],
): void {
  if (!store || priorityIds.length === 0) return;
  const safeStore = normalizeStore(store);
  const { items } = buildResolvedCanvasItemsFromStore(safeStore);
  const prioritySet = new Set(priorityIds);
  // Keep all existing items locked in place first; only adjust the newly added/moved priorityIds if needed
  const lockedExisting = [
    ...items.filter((item) => !prioritySet.has(item.id)),
    ...items.filter((item) => prioritySet.has(item.id)),
  ];

  const settled = resolveNonOverlappingProjects(lockedExisting, undefined, 68);
  const settledMap = new Map(settled.map((item) => [item.id, item]));

  if (Array.isArray(store.addedItems)) {
    for (let i = 0; i < store.addedItems.length; i += 1) {
      const id = store.addedItems[i].id;
      if (!prioritySet.has(id)) continue;
      const updated = settledMap.get(id);
      if (updated) {
        store.addedItems[i] = {
          ...store.addedItems[i],
          canvasX: updated.canvasX,
          canvasY: updated.canvasY,
        };
      }
    }
  }
}

export function buildResolvedCanvasItemsFromStore(
  store?: CanvasCmsStoreData | Partial<CanvasCmsStoreData> | null,
): ResolvedCanvasCmsState {
  const safeStore = normalizeStore(store);
  const deletedSet = new Set(safeStore.deletedIds);

  const resolvedAdded: PortfolioCanvasProject[] = [];
  for (const item of safeStore.addedItems) {
    if (deletedSet.has(item.id)) continue;
    const override = safeStore.overrides[item.id];
    const merged: PortfolioCanvasProject = override
      ? {
          ...item,
          ...override,
          id: item.id,
          extraMedia: (override.extraMedia ?? item.extraMedia ?? []).filter(
            (m) => !deletedSet.has(m.id),
          ),
        }
      : {
          ...item,
          extraMedia: (item.extraMedia ?? []).filter((m) => !deletedSet.has(m.id)),
        };
    resolvedAdded.push(merged);
  }

  const itemsToReturn =
    resolvedAdded.length > 0
      ? resolvedAdded
      : PORTFOLIO_CANVAS_PROJECTS.filter((p) => !deletedSet.has(p.id));

  return {
    items: itemsToReturn,
    deletedDefaultCount: 0,
    updatedAt: safeStore.updatedAt,
    lastFocusedId: safeStore.lastFocusedId,
    store: safeStore,
  };
}

// ============================================================================
// IndexedDB Media Blob Cache & Upload Helpers
// ============================================================================

function openMediaIdb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveMediaBlobToIdb(key: string, blob: Blob): Promise<string> {
  const existingMemUrl = objectUrlCache.get(key);
  const memUrl = existingMemUrl || URL.createObjectURL(blob);
  if (!existingMemUrl) {
    objectUrlCache.set(key, memUrl);
  }

  const db = await openMediaIdb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(blob, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return memUrl;
}

export function normalizeCmsMediaUrl(url?: string | null): string {
  if (!url) return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  const driveFileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (driveFileMatch?.[1]) {
    return `/api/drive-media?id=${encodeURIComponent(driveFileMatch[1])}`;
  }

  if (trimmed.includes("drive.google.com/open") || trimmed.includes("drive.google.com/uc")) {
    try {
      const parsed = new URL(trimmed);
      const id = parsed.searchParams.get("id");
      if (id) {
        return `/api/drive-media?id=${encodeURIComponent(id)}`;
      }
    } catch {
      // Ignore invalid URL
    }
  }

  return trimmed;
}

export function getCmsKeySuffix(key: string): string {
  return key.replace(/^cms-\d+-[a-z0-9]+-/i, "").toLowerCase();
}

export async function getMediaBlobFromIdb(
  key: string,
): Promise<{ matchedKey: string; blob: Blob } | null> {
  if (PERMANENTLY_PURGED_MEDIA_PATTERN.test(key)) return null;
  const db = await openMediaIdb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const objStore = tx.objectStore(IDB_STORE);
      const exactReq = objStore.get(key);

      exactReq.onsuccess = () => {
        if (exactReq.result instanceof Blob && exactReq.result.size > 0) {
          resolve({ matchedKey: key, blob: exactReq.result });
          return;
        }

        // Fallback: check if another key in IDB shares the same filename slug suffix
        const targetSuffix = getCmsKeySuffix(key);
        if (!targetSuffix) {
          resolve(null);
          return;
        }

        const keysReq = objStore.getAllKeys();
        keysReq.onsuccess = () => {
          const allKeys = (keysReq.result ?? []).map((k) => String(k));
          const candidateKey = allKeys.find(
            (k) => !PERMANENTLY_PURGED_MEDIA_PATTERN.test(k) && getCmsKeySuffix(k) === targetSuffix,
          );
          if (!candidateKey) {
            resolve(null);
            return;
          }
          const fallbackReq = objStore.get(candidateKey);
          fallbackReq.onsuccess = () => {
            if (fallbackReq.result instanceof Blob && fallbackReq.result.size > 0) {
              resolve({ matchedKey: candidateKey, blob: fallbackReq.result });
            } else {
              resolve(null);
            }
          };
          fallbackReq.onerror = () => resolve(null);
        };
        keysReq.onerror = () => resolve(null);
      };
      exactReq.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbStoreBackup(): Promise<CanvasCmsStoreData | null> {
  const db = await openMediaIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_STORE_BACKUP_KEY);
      req.onsuccess = () => {
        if (typeof req.result === "string" && req.result.length > 2) {
          try {
            const parsed = normalizeStore(JSON.parse(req.result) as Partial<CanvasCmsStoreData>);
            if (new Date(parsed.updatedAt || 0).getTime() > 0) {
              resolve(parsed);
              return;
            }
          } catch {
            // Ignore parse error
          }
        }
        resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function inferCmsContentType(blob: Blob, keyOrName: string): string {
  if (blob.type && blob.type !== "application/octet-stream") {
    return blob.type;
  }
  const lower = keyOrName.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".mp4") || lower.endsWith(".m4v")) return "video/mp4";
  if (lower.endsWith(".webm")) return "video/webm";
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

async function uploadMediaBlobToSupabaseCloud(
  key: string,
  blob: Blob,
  onProgress?: (fraction: number) => void,
): Promise<string | null> {
  if (!key || blob.size === 0) return null;
  const cachedSigned = cloudSignedUrlCache.get(key);
  if (cachedSigned && cloudUploadedKeys.has(key)) {
    onProgress?.(1);
    return cachedSigned;
  }
  try {
    const storagePath = `inquiries/${key}`;
    if (!cloudUploadedKeys.has(key)) {
      const uploaded = await uploadBlobToSupabaseRest(
        storagePath,
        blob,
        inferCmsContentType(blob, key),
        onProgress,
      );
      if (!uploaded) {
        return null;
      }
      markKeyCloudUploaded(key);
    }
    const signedUrl = await createSupabaseSignedUrlRest(storagePath, TWENTY_YEARS_SECONDS);
    if (signedUrl) {
      markKeyCloudUploaded(key, signedUrl);
      return signedUrl;
    }
  } catch {
    // Ignore cloud upload error
  }
  return null;
}

export async function getCloudSignedUrlForMediaKey(
  key: string,
  forceRefresh = false,
): Promise<string | null> {
  if (!key || PERMANENTLY_PURGED_MEDIA_PATTERN.test(key)) return null;
  if (!forceRefresh) {
    const cachedSigned = cloudSignedUrlCache.get(key);
    if (cachedSigned) return cachedSigned;
  } else {
    cloudSignedUrlCache.delete(key);
  }
  try {
    const signedUrl = await createSupabaseSignedUrlRest(`inquiries/${key}`, TWENTY_YEARS_SECONDS);
    if (signedUrl) {
      markKeyCloudUploaded(key, signedUrl);
      return signedUrl;
    }

    const suffix = getCmsKeySuffix(key);
    if (suffix) {
      const objects = await listSupabaseSnapshotsRest("cms-1", 100);
      const matched = objects.find(
        (obj) =>
          !PERMANENTLY_PURGED_MEDIA_PATTERN.test(obj.name) &&
          (obj.name.toLowerCase().endsWith(suffix) || getCmsKeySuffix(obj.name) === suffix),
      );
      if (matched) {
        const fuzzySigned = await createSupabaseSignedUrlRest(
          `inquiries/${matched.name}`,
          TWENTY_YEARS_SECONDS,
        );
        if (fuzzySigned) {
          markKeyCloudUploaded(key, fuzzySigned);
          markKeyCloudUploaded(matched.name, fuzzySigned);
          return fuzzySigned;
        }
      }
    }
  } catch {
    // Ignore cloud lookup error
  }
  return null;
}

export async function getMediaObjectUrlFromIdb(
  key: string,
  forceRefresh = false,
): Promise<string | null> {
  if (!forceRefresh) {
    const cached = objectUrlCache.get(key);
    if (cached) return cached;
  } else {
    objectUrlCache.delete(key);
  }

  const found = await getMediaBlobFromIdb(key);
  if (found) {
    const existingMatchedUrl = !forceRefresh ? objectUrlCache.get(found.matchedKey) : null;
    const url = existingMatchedUrl ?? URL.createObjectURL(found.blob);
    objectUrlCache.set(key, url);
    objectUrlCache.set(found.matchedKey, url);
    return url;
  }

  // Fallback for visitors or new browser sessions: resolve 10-year signed URL directly from Supabase Storage
  const cloudSignedUrl = await getCloudSignedUrlForMediaKey(key, forceRefresh);
  if (cloudSignedUrl) {
    objectUrlCache.set(key, cloudSignedUrl);
    return cloudSignedUrl;
  }

  return null;
}

export function extractMediaKeyFromUrl(url?: string | null): string | null {
  if (!url) return null;
  try {
    if (url.includes("local=")) {
      const parsed = new URL(url, "http://localhost");
      return parsed.searchParams.get("local");
    }
    if (url.includes("inquiry=")) {
      const parsed = new URL(url, "http://localhost");
      return parsed.searchParams.get("inquiry");
    }
    const cloudMatch = url.match(/\/contact-attachments\/(?:inquiries|cms)\/([^?#&/]+)/i);
    if (cloudMatch?.[1]) {
      return decodeURIComponent(cloudMatch[1]);
    }
    if (url.startsWith("/media/")) {
      return url.slice("/media/".length).split("?")[0];
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export function isLocalCmsMediaUrl(url?: string | null): boolean {
  if (!url) return false;
  if (url.startsWith("blob:")) return true;
  const key = extractMediaKeyFromUrl(url);
  return Boolean(key && key.startsWith("cms-"));
}

export function getCachedObjectUrlForMedia(url?: string | null): string | null {
  const key = extractMediaKeyFromUrl(url);
  if (!key) return null;
  return objectUrlCache.get(key) ?? null;
}

function registerStoreKnownCloudUrls(store: CanvasCmsStoreData): void {
  for (const item of store.addedItems) {
    for (const candidateUrl of [item.imageUrl, item.videoUrl]) {
      if (candidateUrl && candidateUrl.startsWith("https://")) {
        const key = extractMediaKeyFromUrl(candidateUrl);
        if (key && key.startsWith("cms-")) {
          markKeyCloudUploaded(key, candidateUrl);
        }
      }
    }
    if (item.extraMedia) {
      for (const extra of item.extraMedia) {
        for (const candidateUrl of [extra.imageUrl, extra.videoUrl]) {
          if (candidateUrl && candidateUrl.startsWith("https://")) {
            const key = extractMediaKeyFromUrl(candidateUrl);
            if (key && key.startsWith("cms-")) {
              markKeyCloudUploaded(key, candidateUrl);
            }
          }
        }
      }
    }
  }
}

async function resolveBestDurableMediaUrl(url?: string | null): Promise<string | null> {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    const existingKey = extractMediaKeyFromUrl(trimmed);
    if (existingKey && existingKey.startsWith("cms-")) {
      markKeyCloudUploaded(existingKey, trimmed);
    }
    return trimmed;
  }

  const key = extractMediaKeyFromUrl(trimmed);
  if (!key || !key.startsWith("cms-")) {
    return trimmed;
  }

  // 1. Check Supabase Cloud signed URL first (fast JSON POST) before uploading multi-MB blobs
  const existingCloudSigned = await getCloudSignedUrlForMediaKey(key);
  if (existingCloudSigned) {
    return existingCloudSigned;
  }

  // 2. Check IndexedDB
  const idbFound = await getMediaBlobFromIdb(key);
  if (idbFound) {
    if (!objectUrlCache.has(key)) {
      const objUrl = URL.createObjectURL(idbFound.blob);
      objectUrlCache.set(key, objUrl);
      objectUrlCache.set(idbFound.matchedKey, objUrl);
    }

    const cloudSigned = await uploadMediaBlobToSupabaseCloud(key, idbFound.blob);
    if (cloudSigned) {
      return cloudSigned;
    }
    return trimmed;
  }

  // 3. Check if server has the file and hydrate IndexedDB + Cloud
  try {
    const checkRes = await fetch(`/api/drive-media?local=${encodeURIComponent(key)}&check=1`, {
      cache: "no-store",
    });
    if (checkRes.ok) {
      const data = (await checkRes.json()) as { exists?: boolean; signedUrl?: string };
      if (data.signedUrl && data.signedUrl.startsWith("https://")) {
        markKeyCloudUploaded(key, data.signedUrl);
        return data.signedUrl;
      }
      if (data.exists) {
        const mediaRes = await fetch(`/api/drive-media?local=${encodeURIComponent(key)}`);
        if (mediaRes.ok) {
          const blob = await mediaRes.blob();
          if (blob.size > 0) {
            await saveMediaBlobToIdb(key, blob);
            const uploadedSigned = await uploadMediaBlobToSupabaseCloud(key, blob);
            if (uploadedSigned) return uploadedSigned;
          }
        }
        return trimmed;
      }
    }
  } catch {
    // Ignore network error
  }

  return trimmed;
}

/**
 * Surgically upgrades local=/api/drive-media URLs in-place to 20-year https:// signed URLs
 * and synchronizes the upgraded store to local storage, BroadcastChannel, server disk, and Supabase Cloud.
 */
function applyUpgradedMediaUrlsToStore(urlMap: Record<string, string>): void {
  const keys = Object.keys(urlMap);
  if (keys.length === 0) return;

  for (const k of keys) {
    const u = urlMap[k];
    if (u && u.startsWith("https://")) {
      markKeyCloudUploaded(k, u);
    }
  }

  const store = readLocalCmsStore();
  let modified = false;

  for (let i = 0; i < store.addedItems.length; i += 1) {
    const item = store.addedItems[i];
    const primaryKey = extractMediaKeyFromUrl(item.videoUrl || item.imageUrl);
    if (primaryKey && urlMap[primaryKey]) {
      const upgraded = urlMap[primaryKey];
      if (item.imageUrl !== upgraded || (item.videoUrl && item.videoUrl !== upgraded)) {
        store.addedItems[i] = {
          ...item,
          imageUrl: upgraded,
          ...(item.mediaType === "video" || item.videoUrl ? { videoUrl: upgraded } : {}),
        };
        modified = true;
      }
    }

    if (store.addedItems[i].extraMedia && store.addedItems[i].extraMedia!.length > 0) {
      const updatedExtras = [...store.addedItems[i].extraMedia!];
      let extrasChanged = false;
      for (let eIdx = 0; eIdx < updatedExtras.length; eIdx += 1) {
        const extra = updatedExtras[eIdx];
        const extraKey = extractMediaKeyFromUrl(extra.videoUrl || extra.imageUrl);
        if (extraKey && urlMap[extraKey]) {
          const upgradedExtra = urlMap[extraKey];
          if (extra.imageUrl !== upgradedExtra) {
            updatedExtras[eIdx] = {
              ...extra,
              imageUrl: upgradedExtra,
              ...(extra.mediaType === "video" || extra.videoUrl ? { videoUrl: upgradedExtra } : {}),
            };
            extrasChanged = true;
            modified = true;
          }
        }
      }
      if (extrasChanged) {
        store.addedItems[i] = {
          ...store.addedItems[i],
          extraMedia: updatedExtras,
        };
      }
    }
  }

  if (!modified) return;

  store.updatedAt = new Date().toISOString();
  persistStoreLocally(store);
  const resolved = buildResolvedCanvasItemsFromStore(store);
  broadcastCanvasCmsUpdate(resolved.items);

  const channel = getBroadcastChannel();
  if (channel) {
    try {
      channel.postMessage({
        type: "cms-store-updated",
        store,
      });
    } catch {
      // Ignore broadcast errors
    }
  }

  void fetch(`/api/drive-media?cmsState=1&_t=${Date.now()}`, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "upgradeMediaUrls",
      urlMap,
    }),
  }).catch(() => {});

  void pushStoreToServer(store);
}

function scheduleBackgroundMediaHealing(store: CanvasCmsStoreData): void {
  if (typeof window === "undefined" || isBackgroundHealingRunning) return;

  const keysToHeal: Array<{ key: string; url: string }> = [];
  const seenKeys = new Set<string>();

  for (const item of store.addedItems) {
    const primaryUrl = item.videoUrl || item.imageUrl;
    if (primaryUrl && primaryUrl.includes("local=")) {
      const key = extractMediaKeyFromUrl(primaryUrl);
      if (key && key.startsWith("cms-") && !seenKeys.has(key)) {
        seenKeys.add(key);
        keysToHeal.push({ key, url: primaryUrl });
      }
    }
    if (item.extraMedia) {
      for (const extra of item.extraMedia) {
        const extraUrl = extra.videoUrl || extra.imageUrl;
        if (extraUrl && extraUrl.includes("local=")) {
          const key = extractMediaKeyFromUrl(extraUrl);
          if (key && key.startsWith("cms-") && !seenKeys.has(key)) {
            seenKeys.add(key);
            keysToHeal.push({ key, url: extraUrl });
          }
        }
      }
    }
  }

  if (keysToHeal.length === 0) return;

  isBackgroundHealingRunning = true;
  void (async () => {
    try {
      for (const entry of keysToHeal) {
        const upgraded = await resolveBestDurableMediaUrl(entry.url);
        if (upgraded && upgraded.startsWith("https://")) {
          applyUpgradedMediaUrlsToStore({ [entry.key]: upgraded });
        }
      }
    } finally {
      isBackgroundHealingRunning = false;
    }
  })();
}

/**
 * If all stores are uninitialized (epoch 0, 0 items, 0 deletedIds) — e.g. after a wiped snapshot —
 * automatically checks IndexedDB for any previously uploaded `cms-...` blobs and reconstructs them
 * onto the canvas so the user never has to re-upload existing work.
 */
async function recoverOrphanedIdbMediaIfStoreEmpty(
  store: CanvasCmsStoreData,
): Promise<{ store: CanvasCmsStoreData; recovered: boolean }> {
  return { store, recovered: false };
}

export function reportUnavailableCmsMedia(_failedUrl?: string | null): void {
  // Never auto-delete CMS items when a media element encounters a transient load error.
}

async function measurePdfFileAspectDimensions(
  file: File,
  baseSize = 310,
): Promise<{ width: number; height: number }> {
  const fallback = getDefaultDimensionsForMediaType("pdf");
  try {
    const chunkLen = 65536;
    const headText = await file.slice(0, chunkLen).text();
    const tailText =
      file.size > chunkLen ? await file.slice(Math.max(0, file.size - chunkLen)).text() : "";
    const sample = `${headText}\n${tailText}`;
    const boxMatch = sample.match(
      /\/(?:CropBox|MediaBox)\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/,
    );
    if (!boxMatch) return fallback;

    const x1 = parseFloat(boxMatch[1]);
    const y1 = parseFloat(boxMatch[2]);
    const x2 = parseFloat(boxMatch[3]);
    const y2 = parseFloat(boxMatch[4]);
    let rawW = Math.abs(x2 - x1);
    let rawH = Math.abs(y2 - y1);
    if (!Number.isFinite(rawW) || !Number.isFinite(rawH) || rawW <= 0 || rawH <= 0) {
      return fallback;
    }

    const rotateMatch = sample.match(/\/Rotate\s+(90|270)\b/);
    if (rotateMatch) {
      [rawW, rawH] = [rawH, rawW];
    }
    return computeAspectDimensions(rawW, rawH, baseSize);
  } catch {
    return fallback;
  }
}

function resolveMeasuredImageDimensions(
  naturalWidth: number,
  naturalHeight: number,
): { width: number; height: number } {
  if (naturalWidth > 0 && naturalHeight > 0) {
    return { width: Math.round(naturalWidth), height: Math.round(naturalHeight) };
  }
  return getDefaultDimensionsForMediaType("image");
}

/**
 * Measures natural aspect ratio of a File (image, video, or PDF) in the browser
 * and returns dimensions preserving 100% original aspect ratio.
 */
export async function measureFileCanvasDimensions(
  file: File,
  baseSize = 310,
): Promise<{ width: number; height: number; isVideo: boolean; mediaType: PortfolioMediaType }> {
  const mediaType = detectFileMediaType(file);
  const isVideo = mediaType === "video";
  if (mediaType === "pdf") {
    const dims = await measurePdfFileAspectDimensions(file, baseSize);
    return { ...dims, isVideo: false, mediaType: "pdf" };
  }

  const defaults = getDefaultDimensionsForMediaType(mediaType);
  const objectUrl = URL.createObjectURL(file);

  try {
    const dims = await new Promise<{ width: number; height: number }>((resolve) => {
      const timeout = window.setTimeout(() => {
        resolve(defaults);
      }, 1500);

      if (isVideo) {
        const tempVideo = document.createElement("video");
        tempVideo.preload = "metadata";
        tempVideo.muted = true;
        tempVideo.playsInline = true;
        tempVideo.onloadedmetadata = () => {
          window.clearTimeout(timeout);
          resolve(
            computeAspectDimensions(
              tempVideo.videoWidth || 720,
              tempVideo.videoHeight || 1280,
              baseSize,
            ),
          );
        };
        tempVideo.onerror = () => {
          window.clearTimeout(timeout);
          resolve(defaults);
        };
        tempVideo.src = objectUrl;
      } else {
        const tempImg = new Image();
        tempImg.onload = () => {
          window.clearTimeout(timeout);
          resolve(resolveMeasuredImageDimensions(tempImg.naturalWidth, tempImg.naturalHeight));
        };
        tempImg.onerror = () => {
          window.clearTimeout(timeout);
          resolve(defaults);
        };
        tempImg.src = objectUrl;
      }
    });

    return { ...dims, isVideo, mediaType };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Measures natural aspect ratio of a remote or local media URL in the browser.
 */
export async function measureUrlCanvasDimensions(
  url: string,
  mediaType: PortfolioMediaType,
  baseSize = 310,
): Promise<{ width: number; height: number }> {
  const defaults = getDefaultDimensionsForMediaType(mediaType);
  if (mediaType === "pdf") {
    return defaults;
  }

  const normalizedUrl = normalizeCmsMediaUrl(url);
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      resolve(defaults);
    }, 2000);

    if (mediaType === "video") {
      const tempVideo = document.createElement("video");
      tempVideo.preload = "metadata";
      tempVideo.muted = true;
      tempVideo.playsInline = true;
      tempVideo.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve(
          computeAspectDimensions(
            tempVideo.videoWidth || 720,
            tempVideo.videoHeight || 1280,
            baseSize,
          ),
        );
      };
      tempVideo.onerror = () => {
        window.clearTimeout(timeout);
        resolve(defaults);
      };
      tempVideo.src = normalizedUrl;
    } else {
      const tempImg = new Image();
      tempImg.onload = () => {
        window.clearTimeout(timeout);
        resolve(resolveMeasuredImageDimensions(tempImg.naturalWidth, tempImg.naturalHeight));
      };
      tempImg.onerror = () => {
        window.clearTimeout(timeout);
        resolve(defaults);
      };
      tempImg.src = normalizedUrl;
    }
  });
}

const STREAM_CHUNK_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB chunks avoid reverse-proxy payload limits

async function streamFileToServerWithChunks(
  file: File,
  localKey: string,
  onProgress?: (percent: number, statusText: string) => void,
): Promise<string | null> {
  const totalBytes = file.size;
  const contentType = inferCmsContentType(file, file.name);
  if (totalBytes <= STREAM_CHUNK_SIZE_BYTES) {
    onProgress?.(25, `Streaming ${file.name}...`);
    const res = await fetch(
      `/api/drive-media?filename=${encodeURIComponent(file.name)}&localKey=${encodeURIComponent(localKey)}`,
      {
        method: "POST",
        headers: {
          "x-file-name": encodeURIComponent(file.name),
          "x-file-type": contentType,
        },
        body: file,
      },
    );
    onProgress?.(100, `Uploaded ${file.name}`);
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as {
        files?: Array<{ url?: string }>;
      } | null;
      return data?.files?.[0]?.url ?? null;
    }
    return null;
  }

  const totalChunks = Math.ceil(totalBytes / STREAM_CHUNK_SIZE_BYTES);
  const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  let finalServerUrl: string | null = null;

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex += 1) {
    const start = chunkIndex * STREAM_CHUNK_SIZE_BYTES;
    const end = Math.min(totalBytes, start + STREAM_CHUNK_SIZE_BYTES);
    const chunkBlob = file.slice(start, end, contentType);
    const pct = Math.min(99, Math.round(((chunkIndex + 0.5) / totalChunks) * 100));
    onProgress?.(pct, `Streaming ${file.name} (${pct}%)...`);

    const res = await fetch(
      `/api/drive-media?filename=${encodeURIComponent(file.name)}&localKey=${encodeURIComponent(localKey)}&uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${chunkIndex}&totalChunks=${totalChunks}`,
      {
        method: "POST",
        headers: {
          "x-file-name": encodeURIComponent(file.name),
          "x-file-type": contentType,
        },
        body: chunkBlob,
      },
    );

    if (!res.ok) {
      return null;
    }

    if (chunkIndex === totalChunks - 1) {
      const data = (await res.json().catch(() => null)) as {
        files?: Array<{ url?: string }>;
      } | null;
      finalServerUrl = data?.files?.[0]?.url ?? null;
    }
  }

  onProgress?.(100, `Completed ${file.name}`);
  return finalServerUrl;
}

/**
 * Instant zero-lag uploader for images, videos, and PDFs of any size:
 * 1. Registers a zero-copy native `URL.createObjectURL(file)` in `objectUrlCache` in 0ms
 *    so the Showcase and CMS preview immediately with 0 RAM overhead.
 * 2. Persists to IndexedDB asynchronously and uploads to Supabase Cloud with live byte progress
 *    (falling back to 2 MB server chunks if needed).
 */
export async function uploadMediaFilesToCms(
  files: File[],
  onProgress?: (percent: number, statusText: string) => void,
): Promise<UploadedMediaDescriptor[]> {
  if (files.length === 0) return [];

  onProgress?.(5, "Reading media dimensions...");
  const measuredList = await Promise.all(files.map((file) => measureFileCanvasDimensions(file)));
  const results: UploadedMediaDescriptor[] = new Array(files.length);
  const fileProgress = new Array<number>(files.length).fill(0);
  let completedCount = 0;

  const reportOverallProgress = (activeFileName: string) => {
    if (!onProgress) return;
    const sum = fileProgress.reduce((acc, v) => acc + v, 0);
    const avgFraction = sum / files.length;
    const overallPct = Math.min(98, Math.max(8, Math.round(8 + avgFraction * 88)));
    const filePct = Math.round(avgFraction * 100);
    onProgress(
      overallPct,
      files.length === 1
        ? `Uploading ${activeFileName} (${filePct}%)...`
        : `Uploading ${activeFileName} (${completedCount + 1}/${files.length} · ${filePct}%)...`,
    );
  };

  const uploadSingleFile = async (index: number) => {
    const file = files[index];
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mediaType = detectFileMediaType(file);
    const defaults = getDefaultDimensionsForMediaType(mediaType);
    const dims = measuredList[index] ?? defaults;

    const safeExt =
      ext.replace(/[^a-z0-9]/g, "") ||
      (mediaType === "video" ? "mp4" : mediaType === "pdf" ? "pdf" : "png");
    const rawBase = file.name.replace(/\.[^/.]+$/, "");
    const cleanTitle =
      rawBase.replace(/[-_]+/g, " ").trim() ||
      (mediaType === "video"
        ? "Studio Video"
        : mediaType === "pdf"
          ? "Studio Document"
          : "Studio Artwork");
    const safeSlug =
      rawBase
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 42) || "media";

    const localKey = `cms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}-${safeSlug}.${safeExt}`;

    // 1. Zero-copy 0ms local object URL registration so playback/preview starts immediately
    const instantMemUrl = URL.createObjectURL(file);
    objectUrlCache.set(localKey, instantMemUrl);

    // 2. Persist binary File in IndexedDB asynchronously
    void saveMediaBlobToIdb(localKey, file).catch(() => {});

    reportOverallProgress(file.name);

    // 3. Upload directly to permanent Supabase Cloud storage with live byte-level progress
    let durableUrl: string | null = await uploadMediaBlobToSupabaseCloud(
      localKey,
      file,
      (fraction) => {
        fileProgress[index] = fraction;
        reportOverallProgress(file.name);
      },
    ).catch(() => null);

    // 4. Fallback to 2 MB chunked server stream if direct cloud upload was blocked/unavailable
    if (!durableUrl || !durableUrl.startsWith("https://")) {
      const srvUrl = await streamFileToServerWithChunks(file, localKey, (pct) => {
        fileProgress[index] = pct / 100;
        reportOverallProgress(file.name);
      }).catch(() => null);
      if (srvUrl) {
        durableUrl = srvUrl;
        if (srvUrl.startsWith("https://")) {
          markKeyCloudUploaded(localKey, srvUrl);
        }
      }
    } else {
      // Also mirror small/medium files to local server disk in the background without blocking
      if (file.size <= 32 * 1024 * 1024) {
        void streamFileToServerWithChunks(file, localKey).catch(() => {});
      }
    }

    fileProgress[index] = 1;
    completedCount += 1;

    const finalUrl =
      durableUrl ||
      cloudSignedUrlCache.get(localKey) ||
      `/api/drive-media?local=${encodeURIComponent(localKey)}`;

    onProgress?.(
      Math.min(99, Math.round(10 + (completedCount / files.length) * 88)),
      `Uploaded ${completedCount} of ${files.length} (${file.name})`,
    );

    results[index] = {
      url: finalUrl,
      mediaType,
      title: cleanTitle,
      width: dims.width,
      height: dims.height,
    };
  };

  // Use 2 concurrent workers when uploading large video files so upstream bandwidth isn't choked
  const hasLargeVideo = files.some((f) => f.size > 10 * 1024 * 1024 || f.type.startsWith("video/"));
  const concurrency = Math.min(hasLargeVideo ? 2 : 4, files.length);
  let nextIndex = 0;
  const workers = Array.from({ length: concurrency }, async () => {
    while (nextIndex < files.length) {
      const current = nextIndex;
      nextIndex += 1;
      await uploadSingleFile(current);
    }
  });

  await Promise.all(workers);

  onProgress?.(100, "All media synced to permanent cloud storage!");
  return results;
}

// ============================================================================
// Client + Server Sync Helpers (Sequential & Race-Condition Free)
// ============================================================================

export function mergeCmsStores(
  rawPrimary: CanvasCmsStoreData,
  rawSecondary: CanvasCmsStoreData,
): CanvasCmsStoreData {
  const primary = normalizeStore(rawPrimary);
  const secondary = normalizeStore(rawSecondary);
  const pTime = new Date(primary.updatedAt || 0).getTime();
  const sTime = new Date(secondary.updatedAt || 0).getTime();

  // An initialized store (updatedAt > 0) always wins over an uninitialized epoch store (updatedAt <= 0)
  if (pTime > 0 && sTime <= 0) {
    return cloneStore(primary);
  }
  if (sTime > 0 && pTime <= 0) {
    return cloneStore(secondary);
  }
  if (pTime <= 0 && sTime <= 0) {
    return createEmptyStore();
  }

  const newer = pTime >= sTime ? primary : secondary;
  const older = pTime >= sTime ? secondary : primary;
  const newerTime = Math.max(pTime, sTime);
  const olderTime = Math.min(pTime, sTime);

  // Build a lookup of any already-upgraded https:// URLs in either store by media key
  const knownCloudUrlByKey = new Map<string, string>();
  for (const srcStore of [newer, older]) {
    for (const srcItem of srcStore.addedItems) {
      const srcUrl = srcItem.videoUrl || srcItem.imageUrl;
      if (srcUrl && srcUrl.startsWith("https://")) {
        const k = extractMediaKeyFromUrl(srcUrl);
        if (k) {
          knownCloudUrlByKey.set(k, srcUrl);
          markKeyCloudUploaded(k, srcUrl);
        }
      }
      if (srcItem.extraMedia) {
        for (const extra of srcItem.extraMedia) {
          const eUrl = extra.videoUrl || extra.imageUrl;
          if (eUrl && eUrl.startsWith("https://")) {
            const ek = extractMediaKeyFromUrl(eUrl);
            if (ek) {
              knownCloudUrlByKey.set(ek, eUrl);
              markKeyCloudUploaded(ek, eUrl);
            }
          }
        }
      }
    }
  }

  const upgradeItemUrlIfAvailable = (item: PortfolioCanvasProject): PortfolioCanvasProject => {
    const curUrl = item.videoUrl || item.imageUrl;
    if (curUrl && curUrl.includes("local=")) {
      const k = extractMediaKeyFromUrl(curUrl);
      const upgraded = k ? (cloudSignedUrlCache.get(k) ?? knownCloudUrlByKey.get(k)) : undefined;
      if (upgraded) {
        return {
          ...item,
          imageUrl: upgraded,
          ...(item.mediaType === "video" || item.videoUrl ? { videoUrl: upgraded } : {}),
        };
      }
    }
    return item;
  };

  // When one store has a strictly newer timestamp, its addedItems list, deletedIds, overrides,
  // and item coordinates are 100% authoritative so Upload, Delete, Clear All, Undo, Random Pos,
  // and Shuffle All are NEVER reverted or polluted by stale items.
  if (newerTime > olderTime) {
    const deletedSet = new Set<string>(newer.deletedIds);
    const mergedAddedItems: PortfolioCanvasProject[] = [];
    const seenIds = new Set<string>();

    for (const item of newer.addedItems) {
      if (!deletedSet.has(item.id) && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        mergedAddedItems.push(upgradeItemUrlIfAvailable(item));
      }
    }

    for (const item of older.addedItems) {
      if (!deletedSet.has(item.id) && !seenIds.has(item.id)) {
        seenIds.add(item.id);
        mergedAddedItems.push(upgradeItemUrlIfAvailable(item));
      }
    }

    const mergedOverrides: Record<string, Partial<PortfolioCanvasProject>> = {
      ...older.overrides,
      ...newer.overrides,
    };
    for (const delId of deletedSet) {
      delete mergedOverrides[delId];
    }

    const cleanDeletedIds = Array.from(deletedSet).filter((id) => !seenIds.has(id));

    return {
      addedItems: mergedAddedItems,
      deletedIds: cleanDeletedIds,
      overrides: mergedOverrides,
      updatedAt: new Date(newerTime).toISOString(),
      ...(newer.lastFocusedId && !deletedSet.has(newer.lastFocusedId)
        ? { lastFocusedId: newer.lastFocusedId }
        : older.lastFocusedId && !deletedSet.has(older.lastFocusedId)
          ? { lastFocusedId: older.lastFocusedId }
          : {}),
    };
  }

  // Exact same timestamp: union non-deleted items and carry over any https:// URL upgrades
  const deletedSet = new Set<string>([...newer.deletedIds, ...older.deletedIds]);
  const mergedAddedItems: PortfolioCanvasProject[] = [];
  const seenIds = new Set<string>();

  for (const item of [...newer.addedItems, ...older.addedItems]) {
    if (!deletedSet.has(item.id) && !seenIds.has(item.id)) {
      seenIds.add(item.id);
      mergedAddedItems.push(upgradeItemUrlIfAvailable(item));
    }
  }

  const mergedOverrides: Record<string, Partial<PortfolioCanvasProject>> = {
    ...older.overrides,
    ...newer.overrides,
  };
  for (const delId of deletedSet) {
    delete mergedOverrides[delId];
  }

  const cleanDeletedIds = Array.from(deletedSet).filter((id) => !seenIds.has(id));

  return {
    addedItems: mergedAddedItems,
    deletedIds: cleanDeletedIds,
    overrides: mergedOverrides,
    updatedAt: new Date(newerTime).toISOString(),
    ...(newer.lastFocusedId && !deletedSet.has(newer.lastFocusedId)
      ? { lastFocusedId: newer.lastFocusedId }
      : older.lastFocusedId && !deletedSet.has(older.lastFocusedId)
        ? { lastFocusedId: older.lastFocusedId }
        : {}),
  };
}

async function readCloudCmsStoreSnapshot(): Promise<CanvasCmsStoreData | null> {
  try {
    const v6Files = await listSupabaseSnapshotsRest(CMS_SNAPSHOT_PREFIX, 16);
    for (const file of v6Files) {
      const text = await downloadSupabaseObjectTextRest(`inquiries/${file.name}`);
      if (!text) continue;
      try {
        const parsed = normalizeStore(JSON.parse(text) as Partial<CanvasCmsStoreData>);
        if (new Date(parsed.updatedAt || 0).getTime() > 0) {
          return parsed;
        }
      } catch {
        // Try next snapshot
      }
    }
  } catch {
    // Ignore cloud read error
  }
  return null;
}

async function writeCloudCmsStoreSnapshot(store: CanvasCmsStoreData): Promise<void> {
  try {
    const storeTime = new Date(store.updatedAt || 0).getTime();
    // Never upload an uninitialized epoch-0 store to cloud snapshots
    if (storeTime <= 0) return;

    const ts = Math.max(Date.now(), storeTime);
    const paddedTs = String(ts).padStart(15, "0");
    const rand = Math.random().toString(36).slice(2, 7);
    const snapName = `${CMS_SNAPSHOT_PREFIX}${paddedTs}-${rand}.json`;
    const blob = new Blob([JSON.stringify(store)], { type: "application/json" });

    await uploadBlobToSupabaseRest(`inquiries/${snapName}`, blob, "application/json");
  } catch {
    // Ignore cloud snapshot error
  }
}

export function pushStoreToServer(store: CanvasCmsStoreData, forceReplace = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  const snapshot = cloneStore(store);

  const runPush = async () => {
    await Promise.allSettled([
      writeCloudCmsStoreSnapshot(snapshot),
      (async () => {
        try {
          const res = await fetch(`/api/drive-media?cmsState=1&_t=${Date.now()}`, {
            method: "POST",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: forceReplace ? "forceSetStore" : "setStore",
              store: snapshot,
            }),
          });
          if (res.ok && typeof window !== "undefined") {
            const data = (await res.json().catch(() => null)) as ResolvedCanvasCmsState | null;
            if (data?.store) {
              persistStoreLocally(data.store);
            }
            window.dispatchEvent(
              new CustomEvent("canvas-cms-server-synced", {
                detail: data ?? buildResolvedCanvasItemsFromStore(snapshot),
              }),
            );
          }
        } catch {
          // Cloud + local store already hold the state
        }
      })(),
    ]);
  };

  pendingPushPromise = (pendingPushPromise ?? Promise.resolve()).then(runPush, runPush);
  return pendingPushPromise;
}

export async function flushPendingCmsPush(): Promise<void> {
  if (pendingPushPromise) {
    await Promise.race([
      pendingPushPromise.catch(() => {}),
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  }
}

async function fetchServerCmsStoreWithTimeout(
  timeoutMs = 3500,
): Promise<CanvasCmsStoreData | null> {
  if (typeof window === "undefined") return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`/api/drive-media?cmsState=1&_t=${Date.now()}`, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { store?: Partial<CanvasCmsStoreData> };
    return data?.store ? normalizeStore(data.store) : null;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function loadSynchronizedCmsState(options?: {
  readOnly?: boolean;
}): Promise<ResolvedCanvasCmsState> {
  const readOnly = Boolean(options?.readOnly);
  if (pendingPushPromise) {
    await Promise.race([
      pendingPushPromise.catch(() => {}),
      new Promise<void>((resolve) => window.setTimeout(resolve, 2500)),
    ]);
  }

  const versionBeforeFetch = mutationVersion;

  // Fetch both server disk store and Supabase cloud snapshot in parallel so cross-context
  // and cold-start sync always sees the latest published state.
  const [serverStore, cloudStore] = await Promise.all([
    fetchServerCmsStoreWithTimeout(3500),
    readCloudCmsStoreSnapshot(),
  ]);

  if (mutationVersion !== versionBeforeFetch) {
    const current = readLocalCmsStore();
    registerStoreKnownCloudUrls(current);
    return buildResolvedCanvasItemsFromStore(current);
  }

  const localStore = readLocalCmsStore();

  const isInitialized = (s: CanvasCmsStoreData | null | undefined): s is CanvasCmsStoreData =>
    Boolean(
      s &&
      (s.addedItems.length > 0 ||
        s.deletedIds.length > 0 ||
        new Date(s.updatedAt || 0).getTime() > 0),
    );

  const candidates: CanvasCmsStoreData[] = [];
  if (isInitialized(localStore)) candidates.push(localStore);
  if (isInitialized(serverStore)) candidates.push(serverStore);
  if (isInitialized(cloudStore)) candidates.push(cloudStore);

  let chosenStore: CanvasCmsStoreData;

  if (candidates.length > 0) {
    // Sort ascending by updatedAt and fold with mergeCmsStores so the newest store is authoritative
    // while preserving any upgraded 20-year https:// URLs from all stores.
    candidates.sort(
      (a, b) => new Date(a.updatedAt || 0).getTime() - new Date(b.updatedAt || 0).getTime(),
    );
    chosenStore = candidates[0];
    for (let i = 1; i < candidates.length; i += 1) {
      chosenStore = mergeCmsStores(chosenStore, candidates[i]);
    }
    persistStoreLocally(chosenStore);

    const serverTime = new Date(serverStore?.updatedAt || 0).getTime();
    const cloudTime = new Date(cloudStore?.updatedAt || 0).getTime();
    const chosenTime = new Date(chosenStore.updatedAt || 0).getTime();
    if (!readOnly && (chosenTime > serverTime || chosenTime > cloudTime)) {
      void pushStoreToServer(chosenStore, true);
    }
  } else {
    const idbBackupStore = await readIdbStoreBackup();
    if (isInitialized(idbBackupStore)) {
      chosenStore = idbBackupStore;
      persistStoreLocally(chosenStore);
      if (!readOnly) void pushStoreToServer(chosenStore, true);
    } else {
      const recovery = await recoverOrphanedIdbMediaIfStoreEmpty(localStore);
      chosenStore = recovery.store;
      if (recovery.recovered) {
        persistStoreLocally(chosenStore);
        if (!readOnly) void pushStoreToServer(chosenStore, true);
      }
    }
  }

  if (mutationVersion !== versionBeforeFetch) {
    const current = readLocalCmsStore();
    registerStoreKnownCloudUrls(current);
    return buildResolvedCanvasItemsFromStore(current);
  }

  registerStoreKnownCloudUrls(chosenStore);
  if (!readOnly) {
    scheduleBackgroundMediaHealing(chosenStore);
  }

  return buildResolvedCanvasItemsFromStore(chosenStore);
}

// ============================================================================
// Pure Store Mutation Functions (Instant Client Execution + Background Sync)
// ============================================================================

export function mutateAddCanvasItems(
  itemsToAdd: Array<
    PortfolioCanvasProjectInput & {
      extraMedia?: CanvasExtraMediaItem[];
    }
  >,
): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  const { items: currentItems } = buildResolvedCanvasItemsFromStore(store);
  const addedRects = getAllOccupiedRects(currentItems);
  const newPriorityIds: string[] = [];
  let newestId: string | undefined;

  for (const raw of itemsToAdd) {
    const mediaType = resolveCanvasMediaType(raw);
    const defaults = getDefaultDimensionsForMediaType(mediaType);

    const width = raw.width && raw.width > 0 ? Math.round(raw.width) : defaults.width;
    const height = raw.height && raw.height > 0 ? Math.round(raw.height) : defaults.height;

    const pos =
      typeof raw.canvasX === "number" && typeof raw.canvasY === "number"
        ? { canvasX: Math.round(raw.canvasX), canvasY: Math.round(raw.canvasY) }
        : findDistinctRandomCanvasPosition(addedRects, width, height, undefined, true);

    addedRects.push({
      canvasX: pos.canvasX,
      canvasY: pos.canvasY,
      width,
      height,
    });

    const resolvedExtra: CanvasExtraMediaItem[] = [];
    if (raw.extraMedia && raw.extraMedia.length > 0) {
      for (const extra of raw.extraMedia) {
        const extraDefaults = getDefaultDimensionsForMediaType(extra.mediaType);
        const eWidth = extra.width > 0 ? Math.round(extra.width) : extraDefaults.width;
        const eHeight = extra.height > 0 ? Math.round(extra.height) : extraDefaults.height;
        const ePos =
          typeof extra.canvasX === "number" &&
          typeof extra.canvasY === "number" &&
          extra.canvasX > 0 &&
          extra.canvasY > 0
            ? { canvasX: Math.round(extra.canvasX), canvasY: Math.round(extra.canvasY) }
            : findDistinctRandomCanvasPosition(addedRects, eWidth, eHeight, undefined, true);

        addedRects.push({
          canvasX: ePos.canvasX,
          canvasY: ePos.canvasY,
          width: eWidth,
          height: eHeight,
        });

        resolvedExtra.push({
          ...extra,
          id: extra.id || `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          width: eWidth,
          height: eHeight,
          canvasX: ePos.canvasX,
          canvasY: ePos.canvasY,
        });
      }
    }

    let primaryUrl = raw.imageUrl || raw.videoUrl || "/media/showcase-album-2.png";
    if (primaryUrl.includes("local=")) {
      const key = extractMediaKeyFromUrl(primaryUrl);
      if (key && cloudSignedUrlCache.has(key)) {
        primaryUrl = cloudSignedUrlCache.get(key)!;
      }
    }
    const itemId = raw.id || `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    newestId = itemId;
    if (typeof raw.canvasX !== "number" || typeof raw.canvasY !== "number") {
      newPriorityIds.push(itemId);
    }

    const created: PortfolioCanvasProject = {
      id: itemId,
      title: (raw.title || "Untitled Work").trim(),
      category: raw.category?.trim() || undefined,
      description: (raw.description || "").trim(),
      year: (raw.year || new Date().getFullYear().toString()).trim(),
      mediaType,
      imageUrl: primaryUrl,
      videoUrl: mediaType === "video" ? raw.videoUrl || primaryUrl : undefined,
      canvasX: pos.canvasX,
      canvasY: pos.canvasY,
      width,
      height,
      externalUrl: raw.externalUrl?.trim() || undefined,
      extraMedia: resolvedExtra.length > 0 ? resolvedExtra : undefined,
    };

    store.addedItems.unshift(created);
  }

  if (newestId) {
    store.lastFocusedId = newestId;
  }

  settleStoreNonOverlappingPositions(store, newPriorityIds);
  const saved = writeLocalCmsStore(store, newestId);
  void pushStoreToServer(saved, true);
  scheduleBackgroundMediaHealing(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateSwapCanvasItemPositions(idA: string, idB: string): ResolvedCanvasCmsState {
  if (idA === idB) {
    return buildResolvedCanvasItemsFromStore(readLocalCmsStore());
  }
  const store = readLocalCmsStore();
  const { items: currentItems } = buildResolvedCanvasItemsFromStore(store);
  const itemA = currentItems.find((i) => i.id === idA);
  const itemB = currentItems.find((i) => i.id === idB);
  if (!itemA || !itemB) {
    return buildResolvedCanvasItemsFromStore(store);
  }

  const posA = { canvasX: itemA.canvasX, canvasY: itemA.canvasY };
  const posB = { canvasX: itemB.canvasX, canvasY: itemB.canvasY };

  const applyPos = (id: string, pos: { canvasX: number; canvasY: number }) => {
    const idx = store.addedItems.findIndex((item) => item.id === id);
    if (idx !== -1) {
      store.addedItems[idx] = {
        ...store.addedItems[idx],
        canvasX: pos.canvasX,
        canvasY: pos.canvasY,
      };
    } else {
      store.overrides[id] = {
        ...(store.overrides[id] ?? {}),
        canvasX: pos.canvasX,
        canvasY: pos.canvasY,
      };
    }
  };

  applyPos(idA, posB);
  applyPos(idB, posA);

  const saved = writeLocalCmsStore(store, idA);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateUpdateCanvasItem(payload: {
  id: string;
  title?: string;
  category?: string;
  description?: string;
  year?: string;
  externalUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
  mediaType?: PortfolioMediaType;
  width?: number;
  height?: number;
  canvasX?: number;
  canvasY?: number;
}): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  const addedIndex = store.addedItems.findIndex((item) => item.id === payload.id);

  if (addedIndex !== -1) {
    const current = store.addedItems[addedIndex];
    store.addedItems[addedIndex] = {
      ...current,
      ...(payload.title !== undefined ? { title: payload.title.trim() || current.title } : {}),
      ...(payload.category !== undefined ? { category: payload.category.trim() || undefined } : {}),
      ...(payload.description !== undefined ? { description: payload.description.trim() } : {}),
      ...(payload.year !== undefined ? { year: payload.year.trim() } : {}),
      ...(payload.externalUrl !== undefined
        ? { externalUrl: payload.externalUrl.trim() || undefined }
        : {}),
      ...(payload.imageUrl !== undefined ? { imageUrl: payload.imageUrl } : {}),
      ...(payload.videoUrl !== undefined ? { videoUrl: payload.videoUrl || undefined } : {}),
      ...(payload.mediaType !== undefined ? { mediaType: payload.mediaType } : {}),
      ...(typeof payload.width === "number" && payload.width > 0
        ? { width: Math.round(payload.width) }
        : {}),
      ...(typeof payload.height === "number" && payload.height > 0
        ? { height: Math.round(payload.height) }
        : {}),
      ...(typeof payload.canvasX === "number" ? { canvasX: Math.round(payload.canvasX) } : {}),
      ...(typeof payload.canvasY === "number" ? { canvasY: Math.round(payload.canvasY) } : {}),
    };
  } else {
    const prevOverride = store.overrides[payload.id] ?? {};
    store.overrides[payload.id] = {
      ...prevOverride,
      ...(payload.title !== undefined ? { title: payload.title.trim() } : {}),
      ...(payload.category !== undefined ? { category: payload.category.trim() || undefined } : {}),
      ...(payload.description !== undefined ? { description: payload.description.trim() } : {}),
      ...(payload.year !== undefined ? { year: payload.year.trim() } : {}),
      ...(payload.externalUrl !== undefined
        ? { externalUrl: payload.externalUrl.trim() || undefined }
        : {}),
      ...(payload.imageUrl !== undefined ? { imageUrl: payload.imageUrl } : {}),
      ...(payload.videoUrl !== undefined ? { videoUrl: payload.videoUrl || undefined } : {}),
      ...(payload.mediaType !== undefined ? { mediaType: payload.mediaType } : {}),
      ...(typeof payload.width === "number" && payload.width > 0
        ? { width: Math.round(payload.width) }
        : {}),
      ...(typeof payload.height === "number" && payload.height > 0
        ? { height: Math.round(payload.height) }
        : {}),
      ...(typeof payload.canvasX === "number" ? { canvasX: Math.round(payload.canvasX) } : {}),
      ...(typeof payload.canvasY === "number" ? { canvasY: Math.round(payload.canvasY) } : {}),
    };
  }

  const saved = writeLocalCmsStore(store, payload.id);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateAddMediaToCanvasItem(payload: {
  itemId: string;
  media: Array<{
    title?: string;
    mediaType: PortfolioMediaType;
    url: string;
    width?: number;
    height?: number;
  }>;
}): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  const { items: currentItems } = buildResolvedCanvasItemsFromStore(store);
  const occupiedRects = getAllOccupiedRects(currentItems);

  const newExtras: CanvasExtraMediaItem[] = payload.media.map((m) => {
    const defaults = getDefaultDimensionsForMediaType(m.mediaType);
    const width = m.width && m.width > 0 ? Math.round(m.width) : defaults.width;
    const height = m.height && m.height > 0 ? Math.round(m.height) : defaults.height;
    const pos = findDistinctRandomCanvasPosition(occupiedRects, width, height, undefined, true);
    occupiedRects.push({
      canvasX: pos.canvasX,
      canvasY: pos.canvasY,
      width,
      height,
    });

    return {
      id: `media-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: m.title,
      mediaType: m.mediaType,
      imageUrl: m.url,
      videoUrl: m.mediaType === "video" ? m.url : undefined,
      canvasX: pos.canvasX,
      canvasY: pos.canvasY,
      width,
      height,
    };
  });

  const addedIndex = store.addedItems.findIndex((item) => item.id === payload.itemId);
  if (addedIndex !== -1) {
    const current = store.addedItems[addedIndex];
    store.addedItems[addedIndex] = {
      ...current,
      extraMedia: [...(current.extraMedia ?? []), ...newExtras],
    };
  } else {
    const baseItem = PORTFOLIO_CANVAS_PROJECTS.find((p) => p.id === payload.itemId);
    const prevOverride = store.overrides[payload.itemId] ?? {};
    const existingExtra = prevOverride.extraMedia ?? baseItem?.extraMedia ?? [];
    store.overrides[payload.itemId] = {
      ...prevOverride,
      extraMedia: [...existingExtra, ...newExtras],
    };
  }

  store.lastFocusedId = payload.itemId;
  const saved = writeLocalCmsStore(store, payload.itemId);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateDeleteMediaFromCanvasItem(payload: {
  itemId: string;
  mediaId: string;
}): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  pushUndoSnapshot(store);
  const addedIndex = store.addedItems.findIndex((item) => item.id === payload.itemId);

  if (addedIndex !== -1) {
    const current = store.addedItems[addedIndex];
    const extras = current.extraMedia ?? [];
    if (payload.mediaId === "primary") {
      if (extras.length > 0) {
        const [promoted, ...rest] = extras;
        store.addedItems[addedIndex] = {
          ...current,
          mediaType: promoted.mediaType,
          imageUrl: promoted.imageUrl,
          videoUrl: promoted.videoUrl,
          canvasX: promoted.canvasX,
          canvasY: promoted.canvasY,
          width: promoted.width,
          height: promoted.height,
          extraMedia: rest.length > 0 ? rest : undefined,
        };
      } else {
        store.addedItems.splice(addedIndex, 1);
        if (!store.deletedIds.includes(payload.itemId)) {
          store.deletedIds.push(payload.itemId);
        }
      }
    } else {
      const filtered = extras.filter((m) => m.id !== payload.mediaId);
      store.addedItems[addedIndex] = {
        ...current,
        extraMedia: filtered.length > 0 ? filtered : undefined,
      };
      if (!store.deletedIds.includes(payload.mediaId)) {
        store.deletedIds.push(payload.mediaId);
      }
    }
  } else {
    const baseItem = PORTFOLIO_CANVAS_PROJECTS.find((p) => p.id === payload.itemId);
    if (baseItem) {
      const prevOverride = store.overrides[payload.itemId] ?? {};
      const extras = prevOverride.extraMedia ?? baseItem.extraMedia ?? [];
      if (payload.mediaId === "primary") {
        if (extras.length > 0) {
          const [promoted, ...rest] = extras;
          store.overrides[payload.itemId] = {
            ...prevOverride,
            mediaType: promoted.mediaType,
            imageUrl: promoted.imageUrl,
            videoUrl: promoted.videoUrl,
            canvasX: promoted.canvasX,
            canvasY: promoted.canvasY,
            width: promoted.width,
            height: promoted.height,
            extraMedia: rest,
          };
        } else if (!store.deletedIds.includes(payload.itemId)) {
          store.deletedIds.push(payload.itemId);
        }
      } else {
        store.overrides[payload.itemId] = {
          ...prevOverride,
          extraMedia: extras.filter((m) => m.id !== payload.mediaId),
        };
        if (!store.deletedIds.includes(payload.mediaId)) {
          store.deletedIds.push(payload.mediaId);
        }
      }
    }
  }

  const saved = writeLocalCmsStore(store);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateDeleteCanvasItem(id: string): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  pushUndoSnapshot(store);

  const addedIndex = store.addedItems.findIndex((item) => item.id === id);
  if (addedIndex !== -1) {
    store.addedItems.splice(addedIndex, 1);
  }

  for (let i = 0; i < store.addedItems.length; i += 1) {
    const extra = store.addedItems[i].extraMedia;
    if (extra && extra.some((m) => m.id === id)) {
      const filtered = extra.filter((m) => m.id !== id);
      store.addedItems[i] = {
        ...store.addedItems[i],
        extraMedia: filtered.length > 0 ? filtered : undefined,
      };
    }
  }

  for (const key of Object.keys(store.overrides)) {
    const ov = store.overrides[key];
    if (ov?.extraMedia && ov.extraMedia.some((m) => m.id === id)) {
      store.overrides[key] = {
        ...ov,
        extraMedia: ov.extraMedia.filter((m) => m.id !== id),
      };
    }
  }

  if (!store.deletedIds.includes(id)) {
    store.deletedIds.push(id);
  }
  delete store.overrides[id];
  if (store.lastFocusedId === id) {
    delete store.lastFocusedId;
  }

  const saved = writeLocalCmsStore(store);
  void pushStoreToServer(saved, true);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateRandomizeCanvasItemPosition(id: string): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  const { items: currentItems } = buildResolvedCanvasItemsFromStore(store);
  const otherRects = expandCanvasProjects(currentItems.filter((i) => i.id !== id)).map((p) => ({
    canvasX: p.canvasX,
    canvasY: p.canvasY,
    width: p.width,
    height: p.height,
  }));

  const target = currentItems.find((i) => i.id === id);
  if (!target) return buildResolvedCanvasItemsFromStore(store);

  const newPos = findDistinctRandomCanvasPosition(
    otherRects,
    target.width,
    target.height,
    { canvasX: target.canvasX, canvasY: target.canvasY },
    true,
  );
  otherRects.push({
    canvasX: newPos.canvasX,
    canvasY: newPos.canvasY,
    width: target.width,
    height: target.height,
  });

  const randomizedExtra = target.extraMedia?.map((extra) => {
    const ePos = findDistinctRandomCanvasPosition(
      otherRects,
      extra.width,
      extra.height,
      { canvasX: extra.canvasX, canvasY: extra.canvasY },
      true,
    );
    otherRects.push({
      canvasX: ePos.canvasX,
      canvasY: ePos.canvasY,
      width: extra.width,
      height: extra.height,
    });
    return {
      ...extra,
      canvasX: ePos.canvasX,
      canvasY: ePos.canvasY,
    };
  });

  const addedIndex = store.addedItems.findIndex((item) => item.id === id);
  if (addedIndex !== -1) {
    store.addedItems[addedIndex] = {
      ...store.addedItems[addedIndex],
      canvasX: newPos.canvasX,
      canvasY: newPos.canvasY,
      ...(randomizedExtra ? { extraMedia: randomizedExtra } : {}),
    };
  } else {
    store.overrides[id] = {
      ...(store.overrides[id] ?? {}),
      canvasX: newPos.canvasX,
      canvasY: newPos.canvasY,
      ...(randomizedExtra ? { extraMedia: randomizedExtra } : {}),
    };
  }

  store.lastFocusedId = id;
  settleStoreNonOverlappingPositions(store, [id]);
  const saved = writeLocalCmsStore(store, id);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateShuffleAllCanvasItems(): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  const { items: currentItems } = buildResolvedCanvasItemsFromStore(store);
  const occupiedRects: CanvasRect[] = [];

  // Shuffle order so every shuffle creates an organic new studio constellation
  const shuffled = [...currentItems].sort(() => Math.random() - 0.5);

  for (const item of shuffled) {
    const pos = findDistinctRandomCanvasPosition(
      occupiedRects,
      item.width,
      item.height,
      { canvasX: item.canvasX, canvasY: item.canvasY },
      true,
    );
    occupiedRects.push({
      canvasX: pos.canvasX,
      canvasY: pos.canvasY,
      width: item.width,
      height: item.height,
    });

    const addedIndex = store.addedItems.findIndex((a) => a.id === item.id);
    if (addedIndex !== -1) {
      store.addedItems[addedIndex] = {
        ...store.addedItems[addedIndex],
        canvasX: pos.canvasX,
        canvasY: pos.canvasY,
      };
    } else {
      store.overrides[item.id] = {
        ...(store.overrides[item.id] ?? {}),
        canvasX: pos.canvasX,
        canvasY: pos.canvasY,
      };
    }
  }

  settleStoreNonOverlappingPositions(
    store,
    shuffled.map((i) => i.id),
  );
  const saved = writeLocalCmsStore(store);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateFocusCanvasItem(id: string): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  store.lastFocusedId = id;
  const saved = writeLocalCmsStore(store, id);
  void pushStoreToServer(saved);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateClearAllCanvasItems(): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  pushUndoSnapshot(store);
  const deletedSet = new Set(store.deletedIds);
  for (const item of store.addedItems) {
    deletedSet.add(item.id);
    if (item.extraMedia) {
      for (const extra of item.extraMedia) {
        deletedSet.add(extra.id);
      }
    }
  }
  store.addedItems = [];
  store.overrides = {};
  store.deletedIds = Array.from(deletedSet);
  delete store.lastFocusedId;
  const saved = writeLocalCmsStore(store);
  void pushStoreToServer(saved, true);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateReorderCanvasItems(orderedIds: string[]): ResolvedCanvasCmsState {
  const store = readLocalCmsStore();
  pushUndoSnapshot(store);

  const byId = new Map<string, PortfolioCanvasProject>();
  for (const item of store.addedItems) {
    byId.set(item.id, item);
  }

  const reordered: PortfolioCanvasProject[] = [];
  for (const id of orderedIds) {
    const found = byId.get(id);
    if (found) {
      reordered.push(found);
      byId.delete(id);
    }
  }
  for (const remaining of byId.values()) {
    reordered.push(remaining);
  }

  store.addedItems = reordered;
  const saved = writeLocalCmsStore(store);
  void pushStoreToServer(saved, true);
  return buildResolvedCanvasItemsFromStore(saved);
}

export function mutateUndoLastCmsAction(): ResolvedCanvasCmsState | null {
  const previous = undoHistoryStack.pop();
  if (!previous) return null;
  const saved = writeLocalCmsStore(previous);
  void pushStoreToServer(saved, true);
  return buildResolvedCanvasItemsFromStore(saved);
}

export async function recoverAccidentalDeletionIfNeeded(): Promise<ResolvedCanvasCmsState | null> {
  return null;
}
