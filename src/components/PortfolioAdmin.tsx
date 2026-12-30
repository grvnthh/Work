import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
  type FormEvent,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { Link } from "@tanstack/react-router";
import {
  Plus,
  Trash2,
  Edit3,
  RefreshCw,
  Lock,
  Unlock,
  Save,
  Check,
  UploadCloud,
  Search,
  Video,
  Image as ImageIcon,
  FileText,
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  GripVertical,
  Volume2,
  VolumeX,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import {
  detectFileMediaType,
  getDefaultDimensionsForMediaType,
  isSupportedPortfolioFile,
  resolveCanvasMediaType,
  type PortfolioCanvasProject,
  type PortfolioMediaType,
} from "@/data/portfolioProjects";
import {
  broadcastCanvasCmsUpdate,
  canUndoCmsAction,
  flushPendingCmsPush,
  loadSynchronizedCmsState,
  mutateAddCanvasItems,
  mutateClearAllCanvasItems,
  mutateDeleteCanvasItem,
  mutateReorderCanvasItems,
  mutateUndoLastCmsAction,
  mutateUpdateCanvasItem,
  pushStoreToServer,
  readLocalCmsStore,
  uploadMediaFilesToCms,
} from "@/lib/cms-storage";
import {
  MediaImage,
  PdfPreview,
  PdfViewerModal,
  preloadPdfEngine,
  SilentAutoPlayVideo,
} from "@/components/MediaImage";

const LEGACY_AUTH_STORAGE_KEY = "grvnth_cms_auth_token_v8";

const THUMBNAIL_CATEGORIES = [
  "Gaming",
  "Technology",
  "Finance",
  "Education",
  "Commentary",
  "Documentary",
  "Vlogs",
  "Entertainment",
] as const;

function CategoryField({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextValue: string) => void;
}) {
  const normalized = value.trim().toLowerCase();

  return (
    <div>
      <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
        Category (Optional)
      </label>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="e.g. Gaming, Technology, Finance, Documentary..."
        maxLength={60}
        className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
      />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {THUMBNAIL_CATEGORIES.map((category) => {
          const isSelected = normalized === category.toLowerCase();
          return (
            <button
              key={category}
              type="button"
              onClick={() => onChange(isSelected ? "" : category)}
              className={`rounded-full border px-2.5 py-1 text-[0.68rem] font-medium transition-colors ${
                isSelected
                  ? "border-white/50 bg-white/15 text-foreground"
                  : "border-white/10 bg-white/5 text-muted-foreground hover:border-white/30 hover:text-foreground"
              }`}
            >
              {category}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DimensionsFields({
  width,
  height,
  onWidthChange,
  onHeightChange,
}: {
  width: number;
  height: number;
  onWidthChange: (nextWidth: number) => void;
  onHeightChange: (nextHeight: number) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
          Width
        </label>
        <input
          type="number"
          min={1}
          value={width}
          onChange={(e) => onWidthChange(Number(e.target.value) || 1920)}
          className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
        />
      </div>
      <div>
        <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
          Height
        </label>
        <input
          type="number"
          min={1}
          value={height}
          onChange={(e) => onHeightChange(Number(e.target.value) || 1080)}
          className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
        />
      </div>
    </div>
  );
}

function MakingNoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (nextValue: string) => void;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
        How I Made This Thumbnail (Optional)
      </label>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Share the concept, lighting/cutout workflow, contrast choices, or why you designed it this way..."
        rows={3}
        maxLength={1200}
        className="w-full resize-y rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
      />
    </div>
  );
}

export function PortfolioAdmin() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [loggingIn, setLoggingIn] = useState<boolean>(false);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
        window.sessionStorage.removeItem(LEGACY_AUTH_STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
    }

    const checkSession = async () => {
      try {
        const res = await fetch("/api/drive-media?adminAuth=status", {
          method: "GET",
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as { authenticated?: boolean } | null;
        if (active && data?.authenticated) {
          setIsAuthenticated(true);
        }
      } catch {
        // Leave unauthenticated if check fails
      } finally {
        if (active) setCheckingAuth(false);
      }
    };

    void checkSession();
    return () => {
      active = false;
    };
  }, []);

  const [items, setItems] = useState<PortfolioCanvasProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [mediaFilter, setMediaFilter] = useState<"all" | "video" | "image" | "pdf">("all");
  const [unmutedItemId, setUnmutedItemId] = useState<string | null>(null);
  const [activePdfItem, setActivePdfItem] = useState<PortfolioCanvasProject | null>(null);

  // Drag & Drop Upload & Progress States
  const [isWindowFileDragging, setIsWindowFileDragging] = useState(false);
  const [isDropzoneActive, setIsDropzoneActive] = useState(false);
  const [isModalDropzoneActive, setIsModalDropzoneActive] = useState(false);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);

  // Drag & Drop Card Reordering States
  const [draggedCardId, setDraggedCardId] = useState<string | null>(null);
  const [dragOverCardId, setDragOverCardId] = useState<string | null>(null);

  // Add Item Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isModalFileUploading, setIsModalFileUploading] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newYear, setNewYear] = useState(() => new Date().getFullYear().toString());
  const [newMediaType, setNewMediaType] = useState<PortfolioMediaType>("image");
  const [newMediaUrl, setNewMediaUrl] = useState("");
  const [newVideoUrl, setNewVideoUrl] = useState("");
  const [newExternalUrl, setNewExternalUrl] = useState("");
  const [newWidth, setNewWidth] = useState(1920);
  const [newHeight, setNewHeight] = useState(1080);

  // Edit Item Modal
  const [editingItem, setEditingItem] = useState<PortfolioCanvasProject | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editMediaType, setEditMediaType] = useState<PortfolioMediaType>("image");
  const [editExternalUrl, setEditExternalUrl] = useState("");
  const [editWidth, setEditWidth] = useState(1920);
  const [editHeight, setEditHeight] = useState(1080);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickDropInputRef = useRef<HTMLInputElement>(null);
  const windowDragCounterRef = useRef(0);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await loadSynchronizedCmsState();
      setItems(res?.items ?? []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      void loadItems();
    }
  }, [isAuthenticated, loadItems]);

  useEffect(() => {
    if (items.some((item) => resolveCanvasMediaType(item) === "pdf")) {
      preloadPdfEngine();
    }
  }, [items]);

  // High-speed streaming upload handler for 1 or multiple dropped/selected files
  const handleDirectDropFilesUpload = useCallback(async (fileList: FileList | File[]) => {
    const validFiles = Array.from(fileList).filter((file) => isSupportedPortfolioFile(file));

    if (validFiles.length === 0) {
      toast.error("Please drop valid image, video, or PDF files");
      return;
    }

    setSyncing(true);
    setUploadPercent(5);
    setUploadStatusText(
      `Preparing ${validFiles.length} ${validFiles.length === 1 ? "file" : "files"}...`,
    );

    try {
      const descriptors = await uploadMediaFilesToCms(validFiles, (pct, text) => {
        setUploadPercent(pct);
        setUploadStatusText(text);
      });

      if (descriptors.length === 0) {
        toast.error("Could not process media files");
        return;
      }

      const currentYear = new Date().getFullYear().toString();
      const payloads = descriptors.map((desc, idx) => ({
        id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 7)}-${idx}`,
        title: desc.title.charAt(0).toUpperCase() + desc.title.slice(1),
        description: "",
        year: currentYear,
        mediaType: desc.mediaType,
        imageUrl: desc.url,
        videoUrl: desc.mediaType === "video" ? desc.url : undefined,
        width: desc.width,
        height: desc.height,
      }));

      const localRes = mutateAddCanvasItems(payloads);
      setItems(localRes.items);
      broadcastCanvasCmsUpdate(localRes.items, payloads[0]?.id);
      setUploadStatusText("Syncing to permanent cloud storage...");
      await pushStoreToServer(localRes.store, true);
      await flushPendingCmsPush();
      toast.success(
        `Published ${payloads.length} ${payloads.length === 1 ? "item" : "items"} permanently to Showcase!`,
      );
    } catch {
      toast.error("Failed to upload files");
    } finally {
      setSyncing(false);
      window.setTimeout(() => {
        setUploadPercent(null);
        setUploadStatusText(null);
      }, 600);
    }
  }, []);

  // Warn if closing tab while an active upload/sync is still in flight
  useEffect(() => {
    if (!syncing) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [syncing]);

  // Replace an existing card's media by dropping a file directly onto the card
  const handleReplaceCardMediaByDrop = useCallback(
    async (targetItem: PortfolioCanvasProject, file: File) => {
      if (!isSupportedPortfolioFile(file)) {
        toast.error("Please drop a valid image, video, or PDF file");
        return;
      }
      setSyncing(true);
      setUploadPercent(10);
      setUploadStatusText(`Replacing media for "${targetItem.title}"...`);
      try {
        const descriptors = await uploadMediaFilesToCms([file], (pct, text) => {
          setUploadPercent(pct);
          setUploadStatusText(text);
        });
        const desc = descriptors[0];
        if (!desc) {
          toast.error("Could not read dropped media file");
          return;
        }
        const localRes = mutateUpdateCanvasItem({
          id: targetItem.id,
          mediaType: desc.mediaType,
          imageUrl: desc.url,
          videoUrl: desc.mediaType === "video" ? desc.url : "",
          width: desc.width,
          height: desc.height,
        });
        setItems(localRes.items);
        broadcastCanvasCmsUpdate(localRes.items, targetItem.id);
        await pushStoreToServer(localRes.store, true);
        await flushPendingCmsPush();
        toast.success(`Updated media for "${targetItem.title}"`);
      } catch {
        toast.error("Failed to replace media");
      } finally {
        setSyncing(false);
        window.setTimeout(() => {
          setUploadPercent(null);
          setUploadStatusText(null);
        }, 600);
      }
    },
    [],
  );

  const processModalSelectedFile = useCallback(async (file: File, forceFreshTitle = false) => {
    if (!isSupportedPortfolioFile(file)) {
      toast.error("Please select a valid image, video, or PDF file");
      return;
    }
    const detectedType = detectFileMediaType(file);
    setNewMediaType(detectedType);
    const rawBase = file.name.replace(/\.[^/.]+$/, "");
    const fallbackTitle =
      detectedType === "video"
        ? "Studio Video"
        : detectedType === "pdf"
          ? "Studio Document"
          : "Thumbnail Design";
    const cleanDefaultTitle = rawBase.replace(/[-_]+/g, " ").trim() || fallbackTitle;
    const formattedTitle = cleanDefaultTitle.charAt(0).toUpperCase() + cleanDefaultTitle.slice(1);
    if (forceFreshTitle) {
      setNewTitle(formattedTitle);
    } else {
      setNewTitle((prev) => prev || formattedTitle);
    }

    setIsModalFileUploading(true);
    setUploadPercent(10);
    setUploadStatusText(`Uploading ${file.name}...`);

    try {
      const descriptors = await uploadMediaFilesToCms([file], (pct, text) => {
        setUploadPercent(pct);
        setUploadStatusText(text);
      });
      const desc = descriptors[0];
      if (desc) {
        setNewMediaType(desc.mediaType);
        setNewMediaUrl(desc.url);
        setNewVideoUrl(desc.mediaType === "video" ? desc.url : "");
        setNewWidth(desc.width);
        setNewHeight(desc.height);
        setNewTitle((prev) => prev || desc.title.charAt(0).toUpperCase() + desc.title.slice(1));
        toast.success(`Ready to publish ${file.name}`);
      }
    } catch {
      toast.error("Failed to upload file");
    } finally {
      setIsModalFileUploading(false);
      window.setTimeout(() => {
        setUploadPercent(null);
        setUploadStatusText(null);
      }, 500);
    }
  }, []);

  const openAddModalWithFile = useCallback(
    (file: File) => {
      setNewTitle("");
      setNewCategory("");
      setNewDescription("");
      setNewMediaUrl("");
      setNewVideoUrl("");
      setNewExternalUrl("");
      setNewWidth(1920);
      setNewHeight(1080);
      setIsAddModalOpen(true);
      void processModalSelectedFile(file, true);
    },
    [processModalSelectedFile],
  );

  // Global window file drag listeners so dropping files anywhere on the screen works
  useEffect(() => {
    if (!isAuthenticated) return;

    const hasFiles = (e: globalThis.DragEvent) =>
      Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes("Files"));

    const onWindowDragEnter = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      windowDragCounterRef.current += 1;
      setIsWindowFileDragging(true);
    };

    const onWindowDragOver = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const onWindowDragLeave = (e: globalThis.DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      windowDragCounterRef.current = Math.max(0, windowDragCounterRef.current - 1);
      if (windowDragCounterRef.current === 0) {
        setIsWindowFileDragging(false);
      }
    };

    const onWindowDrop = (e: globalThis.DragEvent) => {
      windowDragCounterRef.current = 0;
      setIsWindowFileDragging(false);
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer?.files && e.dataTransfer.files.length === 1 && !isAddModalOpen) {
        const file = e.dataTransfer.files[0];
        if (file) openAddModalWithFile(file);
        return;
      }
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 1 && !isAddModalOpen) {
        void handleDirectDropFilesUpload(e.dataTransfer.files);
      }
    };

    window.addEventListener("dragenter", onWindowDragEnter);
    window.addEventListener("dragover", onWindowDragOver);
    window.addEventListener("dragleave", onWindowDragLeave);
    window.addEventListener("drop", onWindowDrop);
    return () => {
      window.removeEventListener("dragenter", onWindowDragEnter);
      window.removeEventListener("dragover", onWindowDragOver);
      window.removeEventListener("dragleave", onWindowDragLeave);
      window.removeEventListener("drop", onWindowDrop);
    };
  }, [isAuthenticated, isAddModalOpen, handleDirectDropFilesUpload, openAddModalWithFile]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = passcodeInput.trim();
    if (!trimmed || loggingIn) return;

    setLoggingIn(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/drive-media?adminAuth=login", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: trimmed }),
      });
      const data = (await res.json().catch(() => null)) as {
        authenticated?: boolean;
        error?: string;
      } | null;

      if (res.ok && data?.authenticated) {
        setPasscodeInput("");
        setIsAuthenticated(true);
        setAuthError(null);
        toast.success("Welcome back");
      } else {
        const msg = data?.error || "Invalid passcode";
        setAuthError(msg);
        toast.error(msg);
      }
    } catch {
      const msg = "Unable to verify passcode. Please try again.";
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/drive-media?adminAuth=logout", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
      });
    } catch {
      // Clear local auth state even if network request fails
    }
    setIsAuthenticated(false);
    toast.info("Signed out");
  };

  const handleManualSync = async () => {
    setSyncing(true);
    try {
      const store = readLocalCmsStore();
      await pushStoreToServer(store, true);
      const res = await loadSynchronizedCmsState();
      if (res?.items) {
        setItems(res.items);
      }
      toast.success(`Synced ${items.length} showcase items!`);
    } catch {
      toast.error("Failed to sync showcase");
    } finally {
      setSyncing(false);
    }
  };

  const handleUndo = () => {
    const res = mutateUndoLastCmsAction();
    if (res) {
      setItems(res.items);
      broadcastCanvasCmsUpdate(res.items);
      toast.success("Undid last action");
    }
  };

  const handleClearAll = () => {
    const res = mutateClearAllCanvasItems();
    setItems(res.items);
    broadcastCanvasCmsUpdate(res.items);
    toast.success("Cleared all showcase items");
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    if (files.length > 1) {
      const batch = Array.from(files);
      e.target.value = "";
      setIsAddModalOpen(false);
      void handleDirectDropFilesUpload(batch);
      return;
    }
    const file = files[0];
    e.target.value = "";
    if (!file) return;
    void processModalSelectedFile(file);
  };

  const handleQuickDropInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length === 1) {
      const file = files[0];
      e.target.value = "";
      if (file) openAddModalWithFile(file);
      return;
    }
    if (files && files.length > 1) {
      void handleDirectDropFilesUpload(files);
      e.target.value = "";
    }
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    if (isModalFileUploading) {
      toast.info("Please wait a moment for the media upload to finish...");
      return;
    }
    if (!newMediaUrl.trim()) {
      toast.error("Please provide an image, video, or PDF file / URL");
      return;
    }

    const trimmedUrl = newMediaUrl.trim();
    const resolvedType =
      newMediaType === "image"
        ? resolveCanvasMediaType({ mediaType: newMediaType, imageUrl: trimmedUrl })
        : newMediaType;
    const defaults = getDefaultDimensionsForMediaType(resolvedType);

    setSyncing(true);
    const id = `item-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const newItem = {
      id,
      title: newTitle.trim() || "Untitled Work",
      category: newCategory.trim() || undefined,
      description: newDescription.trim(),
      year: newYear.trim() || new Date().getFullYear().toString(),
      mediaType: resolvedType,
      imageUrl: trimmedUrl,
      videoUrl: resolvedType === "video" ? newVideoUrl.trim() || trimmedUrl : undefined,
      externalUrl: newExternalUrl.trim() || undefined,
      width: newWidth > 0 ? newWidth : defaults.width,
      height: newHeight > 0 ? newHeight : defaults.height,
    };

    try {
      const localRes = mutateAddCanvasItems([newItem]);
      setItems(localRes.items);
      broadcastCanvasCmsUpdate(localRes.items, id);
      setIsAddModalOpen(false);
      setNewTitle("");
      setNewCategory("");
      setNewDescription("");
      setNewMediaUrl("");
      setNewVideoUrl("");
      setNewExternalUrl("");
      setNewMediaType("image");
      setNewWidth(1920);
      setNewHeight(1080);
      await pushStoreToServer(localRes.store, true);
      await flushPendingCmsPush();
      toast.success(`Added "${newItem.title}" to Showcase!`);
    } catch {
      toast.error("Failed to add item");
    } finally {
      setSyncing(false);
    }
  };

  const openEditModal = (item: PortfolioCanvasProject) => {
    setEditingItem(item);
    setEditTitle(item.title);
    setEditCategory(item.category || "");
    setEditDescription(item.description || "");
    setEditYear(item.year || new Date().getFullYear().toString());
    setEditMediaType(resolveCanvasMediaType(item));
    setEditExternalUrl(item.externalUrl || "");
    setEditWidth(item.width > 0 ? item.width : 1920);
    setEditHeight(item.height > 0 ? item.height : 1080);
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    setSyncing(true);
    const payload = {
      id: editingItem.id,
      title: editTitle,
      category: editCategory,
      description: editDescription,
      year: editYear,
      mediaType: editMediaType,
      videoUrl: editMediaType === "video" ? editingItem.videoUrl || editingItem.imageUrl : "",
      externalUrl: editExternalUrl,
      width: editWidth,
      height: editHeight,
    };
    try {
      const localRes = mutateUpdateCanvasItem(payload);
      setItems(localRes.items);
      broadcastCanvasCmsUpdate(localRes.items, editingItem.id);
      setEditingItem(null);
      await pushStoreToServer(localRes.store, true);
      await flushPendingCmsPush();
      toast.success(`Updated "${editTitle}"`);
    } catch {
      toast.error("Failed to update item");
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteItem = async (id: string, title: string) => {
    setSyncing(true);
    try {
      const localRes = mutateDeleteCanvasItem(id);
      setItems(localRes.items);
      if (unmutedItemId === id) setUnmutedItemId(null);
      broadcastCanvasCmsUpdate(localRes.items);
      await pushStoreToServer(localRes.store, true);
      await flushPendingCmsPush();
      toast.success(`Deleted "${title}"`);
    } catch {
      toast.error("Failed to delete item");
    } finally {
      setSyncing(false);
    }
  };

  // Drag & Drop Reorder / File Replace on Cards
  const handleCardDragStart = (e: DragEvent<HTMLDivElement>, id: string) => {
    setDraggedCardId(id);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", id);
  };

  const handleCardDragOver = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragOverCardId !== targetId) {
      setDragOverCardId(targetId);
    }
  };

  const handleCardDrop = (e: DragEvent<HTMLDivElement>, targetItem: PortfolioCanvasProject) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverCardId(null);
    windowDragCounterRef.current = 0;
    setIsWindowFileDragging(false);

    // 1. If user dropped a file from their computer onto this card, replace its media
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleReplaceCardMediaByDrop(targetItem, e.dataTransfer.files[0]);
      setDraggedCardId(null);
      return;
    }

    // 2. Otherwise reorder the Showcase items
    const sourceId = draggedCardId || e.dataTransfer.getData("text/plain");
    setDraggedCardId(null);
    if (!sourceId || sourceId === targetItem.id) return;

    const currentIds = items.map((i) => i.id);
    const fromIdx = currentIds.indexOf(sourceId);
    const toIdx = currentIds.indexOf(targetItem.id);
    if (fromIdx === -1 || toIdx === -1) return;

    const nextIds = [...currentIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);

    const localRes = mutateReorderCanvasItems(nextIds);
    setItems(localRes.items);
    broadcastCanvasCmsUpdate(localRes.items, sourceId);
    toast.success("Updated Showcase display order");
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const itemType = resolveCanvasMediaType(item);
      if (mediaFilter !== "all" && itemType !== mediaFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = item.title.toLowerCase().includes(q);
        const matchesCategory = (item.category || "").toLowerCase().includes(q);
        const matchesYear = (item.year || "").toLowerCase().includes(q);
        const matchesDescription = (item.description || "").toLowerCase().includes(q);
        return matchesTitle || matchesCategory || matchesYear || matchesDescription;
      }
      return true;
    });
  }, [items, mediaFilter, searchQuery]);

  const videoCount = useMemo(
    () => items.filter((i) => resolveCanvasMediaType(i) === "video").length,
    [items],
  );
  const pdfCount = useMemo(
    () => items.filter((i) => resolveCanvasMediaType(i) === "pdf").length,
    [items],
  );
  const imageCount = useMemo(
    () => items.filter((i) => resolveCanvasMediaType(i) === "image").length,
    [items],
  );

  // SESSION CHECK SCREEN
  if (checkingAuth) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]" />
        <div className="relative z-10 flex items-center gap-3 rounded-2xl border border-white/10 bg-neutral-900/80 px-5 py-3.5 text-xs text-muted-foreground backdrop-blur-xl">
          <RefreshCw className="h-4 w-4 animate-spin text-foreground/80" />
          <span>Verifying session…</span>
        </div>
      </div>
    );
  }

  // LOGIN SCREEN
  if (!isAuthenticated) {
    return (
      <div className="relative flex min-h-screen items-center justify-center bg-background px-4 text-foreground">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]" />
        <div className="relative z-10 w-full max-w-md rounded-3xl border border-white/10 bg-neutral-900/80 p-8 shadow-2xl backdrop-blur-xl">
          <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-foreground">
            <Lock className="h-6 w-6 text-foreground/80" />
          </div>

          <h1 className="text-center font-display text-2xl font-bold tracking-tight">
            Admin Access
          </h1>
          <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
            Enter your admin passcode to manage the Showcase, upload videos & graphics, and reorder
            works.
          </p>

          <form onSubmit={(e) => void handleLogin(e)} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="passcode"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-muted-foreground"
              >
                Passcode
              </label>
              <input
                id="passcode"
                type="password"
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value);
                  setAuthError(null);
                }}
                placeholder="Enter passcode"
                autoFocus
                disabled={loggingIn}
                className={`w-full rounded-xl border bg-black/50 px-4 py-3 text-base text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 sm:text-sm ${
                  authError
                    ? "border-red-500/80 focus:ring-red-500/30"
                    : "border-white/15 focus:border-white/40 focus:ring-white/20"
                }`}
              />
              {authError && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-red-400">
                  <AlertCircle className="h-3.5 w-3.5" /> {authError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loggingIn || !passcodeInput.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-xs font-semibold uppercase tracking-wider text-black transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loggingIn ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  <span>Verifying…</span>
                </>
              ) : (
                <>
                  <Unlock className="h-4 w-4" />
                  <span>Unlock Showcase Manager</span>
                </>
              )}
            </button>

            <div className="pt-2 text-center">
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Return to Website
              </Link>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // MAIN SHOWCASE CMS
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Full-Window Drag & Drop File Overlay */}
      {isWindowFileDragging && !isAddModalOpen && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-6 backdrop-blur-md">
          <div className="flex max-w-md flex-col items-center rounded-3xl border-2 border-dashed border-emerald-400/80 bg-neutral-900/95 p-10 text-center shadow-2xl">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
              <UploadCloud className="h-8 w-8 animate-bounce" />
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Drop Media Anywhere to Publish
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Release your videos, images, or PDFs anywhere on the screen to stream and publish them
              immediately to the Showcase.
            </p>
          </div>
        </div>
      )}

      {/* Top Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-neutral-950/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              to="/"
              className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Live Site</span>
            </Link>
            <div className="flex items-center gap-2.5">
              <h1 className="font-display text-base font-bold tracking-tight sm:text-lg">
                Showcase Manager
              </h1>
              <span className="hidden items-center gap-1 text-xs text-emerald-400 sm:inline-flex">
                <ShieldCheck className="h-3.5 w-3.5" /> Zero-Lag Streaming
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            {canUndoCmsAction() && (
              <button
                type="button"
                onClick={handleUndo}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-white/10"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Undo</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleManualSync}
              disabled={syncing}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-foreground transition-all hover:bg-white/10 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Sync</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setNewMediaType("image");
                setNewWidth(1920);
                setNewHeight(1080);
                setIsAddModalOpen(true);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-black transition-opacity hover:opacity-90 sm:px-3.5"
            >
              <Plus className="h-4 w-4" />
              <span>Add Media</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLogout()}
              className="min-h-[36px] rounded-xl border border-white/10 px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        {/* Metrics Ribbon */}
        <section className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-neutral-900/50 p-4">
            <span className="text-[0.68rem] uppercase tracking-wider text-muted-foreground">
              Published Works
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold">{items.length}</span>
              <span className="text-xs text-muted-foreground">in Showcase</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-neutral-900/50 p-4">
            <span className="text-[0.68rem] uppercase tracking-wider text-muted-foreground">
              Autoplay Videos
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-amber-400">{videoCount}</span>
              <span className="text-xs text-muted-foreground">Active</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-neutral-900/50 p-4">
            <span className="text-[0.68rem] uppercase tracking-wider text-muted-foreground">
              Graphics &amp; PDFs
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-sky-400">
                {imageCount + pdfCount}
              </span>
              <span className="text-xs text-muted-foreground">
                {pdfCount > 0 ? `${imageCount} Img · ${pdfCount} PDF` : "Active"}
              </span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-neutral-900/50 p-4">
            <span className="text-[0.68rem] uppercase tracking-wider text-muted-foreground">
              Streaming Engine
            </span>
            <div className="mt-1 flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Check className="h-4 w-4" />
              <span>Instant 0ms Autoplay</span>
            </div>
          </div>
        </section>

        {/* High-Speed Drag & Drop Upload Zone */}
        <section className="mb-8">
          <input
            ref={quickDropInputRef}
            type="file"
            multiple
            accept="image/*,video/*,application/pdf,.pdf"
            onChange={handleQuickDropInputChange}
            className="hidden"
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isDropzoneActive) setIsDropzoneActive(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDropzoneActive(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDropzoneActive(false);
              windowDragCounterRef.current = 0;
              setIsWindowFileDragging(false);
              if (e.dataTransfer.files && e.dataTransfer.files.length === 1) {
                const file = e.dataTransfer.files[0];
                if (file) openAddModalWithFile(file);
                return;
              }
              if (e.dataTransfer.files && e.dataTransfer.files.length > 1) {
                void handleDirectDropFilesUpload(e.dataTransfer.files);
              }
            }}
            onClick={() => quickDropInputRef.current?.click()}
            className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 border-dashed p-6 transition-all ${
              isDropzoneActive
                ? "border-emerald-400 bg-emerald-500/10 shadow-lg shadow-emerald-500/10"
                : "border-white/15 bg-neutral-900/40 hover:border-white/35 hover:bg-neutral-900/70"
            }`}
          >
            <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border transition-colors ${
                    isDropzoneActive
                      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                      : "border-white/10 bg-white/5 text-emerald-400 group-hover:border-white/25"
                  }`}
                >
                  <UploadCloud className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="font-display text-sm font-semibold text-foreground">
                    {uploadStatusText ||
                      "Drag & Drop Videos, Images, or PDFs Here (Multi-GB / Any Format)"}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Zero-copy streaming starts playback immediately in 0ms while chunked upload
                    completes in the background. Drag cards below to reorder.
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-foreground transition-colors group-hover:bg-white group-hover:text-black">
                  Select Files
                </span>
              </div>
            </div>

            {uploadPercent !== null && (
              <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  style={{ width: `${uploadPercent}%` }}
                  className="h-full bg-emerald-400 transition-all duration-200"
                />
              </div>
            )}
          </div>
        </section>

        {/* Filter & Search Bar */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search showcase items..."
              className="w-full rounded-xl border border-white/15 bg-black/40 py-2.5 pl-9 pr-4 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex max-w-full flex-wrap rounded-xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setMediaFilter("all")}
                className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  mediaFilter === "all"
                    ? "bg-white text-black"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                All ({items.length})
              </button>
              <button
                type="button"
                onClick={() => setMediaFilter("video")}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  mediaFilter === "video"
                    ? "bg-white text-black"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Video className="h-3 w-3" /> Videos ({videoCount})
              </button>
              <button
                type="button"
                onClick={() => setMediaFilter("image")}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  mediaFilter === "image"
                    ? "bg-white text-black"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <ImageIcon className="h-3 w-3" /> Graphics ({imageCount})
              </button>
              <button
                type="button"
                onClick={() => setMediaFilter("pdf")}
                className={`flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors ${
                  mediaFilter === "pdf"
                    ? "bg-white text-black"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <FileText className="h-3 w-3" /> PDFs ({pdfCount})
              </button>
            </div>

            {items.length > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20"
              >
                Clear All
              </button>
            )}

            <button
              type="button"
              onClick={loadItems}
              title="Refresh Showcase"
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-muted-foreground transition-colors hover:text-foreground"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Showcase Items Grid */}
        {filteredItems.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-neutral-900/30 p-16 text-center">
            <p className="font-display text-base font-medium text-foreground">
              Your Showcase is currently empty.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Drag and drop videos, images, or PDFs into the box above (or click &quot;Add
              Media&quot;) to publish your first item.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {filteredItems.map((project, index) => {
              const itemType = resolveCanvasMediaType(project);
              const isVid = itemType === "video";
              const isPdf = itemType === "pdf";
              const isSoundOn = unmutedItemId === project.id;
              const isBeingDragged = draggedCardId === project.id;
              const isDragTarget = dragOverCardId === project.id && draggedCardId !== project.id;

              return (
                <div
                  key={project.id}
                  draggable
                  onDragStart={(e) => handleCardDragStart(e, project.id)}
                  onDragOver={(e) => handleCardDragOver(e, project.id)}
                  onDragLeave={() => {
                    if (dragOverCardId === project.id) setDragOverCardId(null);
                  }}
                  onDrop={(e) => handleCardDrop(e, project)}
                  onDragEnd={() => {
                    setDraggedCardId(null);
                    setDragOverCardId(null);
                  }}
                  style={{
                    contentVisibility: "auto",
                    containIntrinsicSize: "280px 300px",
                  }}
                  className={`group relative flex cursor-grab flex-col overflow-hidden rounded-2xl border bg-neutral-900/60 transition-all active:cursor-grabbing ${
                    isBeingDragged
                      ? "scale-95 border-emerald-400/50 opacity-50"
                      : isDragTarget
                        ? "border-emerald-400 ring-2 ring-emerald-400/40 shadow-xl"
                        : "border-white/10 hover:border-white/25 hover:shadow-xl"
                  }`}
                >
                  {isDragTarget && (
                    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-emerald-950/75 p-4 text-center backdrop-blur-xs">
                      <span className="rounded-xl border border-emerald-400/50 bg-black/80 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                        {draggedCardId ? "Drop to Reorder" : "Drop File to Replace Media"}
                      </span>
                    </div>
                  )}

                  {/* Inline Autoplay Video / Image / PDF Preview */}
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-black/85">
                    {isVid ? (
                      <SilentAutoPlayVideo
                        src={project.videoUrl || project.imageUrl}
                        soundEnabled={isSoundOn}
                        className="h-full w-full object-cover"
                      />
                    ) : isPdf ? (
                      <PdfPreview
                        src={project.imageUrl}
                        alt={project.title}
                        maxRenderWidth={480}
                        className="h-full w-full"
                      />
                    ) : (
                      <MediaImage
                        src={project.imageUrl}
                        alt={project.title}
                        maxRenderDimension={480}
                        className="h-full w-full object-cover"
                      />
                    )}

                    {/* Top Order & Type Readout */}
                    <div className="absolute left-2.5 top-2.5 z-10 flex items-center gap-1.5 rounded-md bg-black/75 px-2 py-0.5 text-[0.65rem] font-medium text-white backdrop-blur-md">
                      <span className="font-mono text-white/60">#{index + 1}</span>
                      <span>·</span>
                      <span>{isVid ? "Video" : isPdf ? "PDF" : "Graphic"}</span>
                    </div>

                    {/* Drag Handle */}
                    <div
                      title="Drag to reorder"
                      className="absolute right-2.5 top-2.5 z-10 flex items-center rounded-md bg-black/75 p-1 text-muted-foreground backdrop-blur-md group-hover:text-white"
                    >
                      <GripVertical className="h-3.5 w-3.5" />
                    </div>

                    {/* Preview Button on PDFs */}
                    {isPdf && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePdfItem(project);
                        }}
                        className="absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 rounded-lg border border-white/15 bg-black/75 px-2.5 py-1 text-[0.68rem] font-medium text-white/90 backdrop-blur-md transition-colors hover:border-white/40"
                      >
                        <FileText className="h-3.5 w-3.5 text-white/75" />
                        <span>View PDF</span>
                      </button>
                    )}

                    {/* Direct Sound Toggle Button on Videos */}
                    {isVid && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setUnmutedItemId((prev) => (prev === project.id ? null : project.id));
                        }}
                        className={`absolute bottom-2.5 right-2.5 z-20 flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[0.68rem] font-medium backdrop-blur-md transition-colors ${
                          isSoundOn
                            ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-200"
                            : "border-white/15 bg-black/75 text-white/90 hover:border-white/40"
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

                  {/* Card Footer */}
                  <div className="flex flex-1 flex-col justify-between p-3.5">
                    <div>
                      <h3 className="line-clamp-1 font-display text-sm font-semibold text-foreground">
                        {project.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.68rem] text-muted-foreground">
                        {project.category?.trim() && (
                          <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[0.65rem] font-medium text-foreground/85">
                            {project.category.trim()}
                          </span>
                        )}
                        <span>{project.year || "2026"}</span>
                        <span>·</span>
                        <span>
                          {project.width} × {project.height}
                        </span>
                      </div>
                      {project.description?.trim() && (
                        <p className="mt-2 line-clamp-2 text-[0.72rem] leading-relaxed text-muted-foreground/85">
                          {project.description}
                        </p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(project)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:border-white/30 hover:text-foreground"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteItem(project.id, project.title)}
                        className="rounded-lg border border-red-500/20 bg-red-500/10 p-1.5 text-red-400 transition-colors hover:bg-red-500/20"
                        title="Delete from Showcase"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ADD ITEM MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-md sm:items-center sm:p-4">
          <div className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-neutral-900 p-5 shadow-2xl sm:p-6">
            <h2 className="font-display text-xl font-bold text-foreground">Add Showcase Item</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Drag &amp; drop a video, image, or PDF below, browse your computer, or paste a direct
              URL.
            </p>

            <form onSubmit={handleCreateItem} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                  Media File (Drag &amp; Drop or Click)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/*,application/pdf,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!isModalDropzoneActive) setIsModalDropzoneActive(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsModalDropzoneActive(false);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setIsModalDropzoneActive(false);
                    const droppedFiles = e.dataTransfer.files;
                    if (!droppedFiles || droppedFiles.length === 0) return;
                    if (droppedFiles.length > 1) {
                      const batch = Array.from(droppedFiles);
                      setIsAddModalOpen(false);
                      void handleDirectDropFilesUpload(batch);
                      return;
                    }
                    const file = droppedFiles[0];
                    if (file) {
                      void processModalSelectedFile(file);
                    }
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center text-xs font-medium transition-colors ${
                    isModalDropzoneActive
                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                      : "border-white/25 bg-black/30 text-foreground hover:border-white/50"
                  }`}
                >
                  <UploadCloud className="h-5 w-5 text-emerald-400" />
                  <span>
                    Drag &amp; Drop Video(s), Image(s), or PDF(s) Here, or Click to Browse
                  </span>
                </div>
                {uploadPercent !== null && (
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      style={{ width: `${uploadPercent}%` }}
                      className="h-full bg-emerald-400 transition-all duration-200"
                    />
                  </div>
                )}
                {uploadStatusText && (
                  <p className="mt-1 text-[0.68rem] text-emerald-400">{uploadStatusText}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                  Or Media URL
                </label>
                <input
                  type="text"
                  value={newMediaUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewMediaUrl(val);
                    const inferred = resolveCanvasMediaType({ imageUrl: val });
                    if (inferred === "pdf" || inferred === "video") {
                      setNewMediaType(inferred);
                      const defaults = getDefaultDimensionsForMediaType(inferred);
                      setNewWidth(defaults.width);
                      setNewHeight(defaults.height);
                    }
                  }}
                  placeholder="https://... (image, video, or PDF URL)"
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                    Title
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Project Title"
                    required
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                    Year
                  </label>
                  <input
                    type="text"
                    value={newYear}
                    onChange={(e) => setNewYear(e.target.value)}
                    placeholder="2026"
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                    Media Type
                  </label>
                  <select
                    value={newMediaType}
                    onChange={(e) => {
                      const val = e.target.value;
                      const nextType: PortfolioMediaType =
                        val === "video" ? "video" : val === "pdf" ? "pdf" : "image";
                      setNewMediaType(nextType);
                      const defaults = getDefaultDimensionsForMediaType(nextType);
                      setNewWidth(defaults.width);
                      setNewHeight(defaults.height);
                    }}
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                  >
                    <option value="image">Graphic / Image</option>
                    <option value="video">Video (Autoplay + Sound Option)</option>
                    <option value="pdf">PDF Document</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                    External Link (Optional)
                  </label>
                  <input
                    type="text"
                    value={newExternalUrl}
                    onChange={(e) => setNewExternalUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground placeholder:text-muted-foreground/50 focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                  />
                </div>
              </div>

              <DimensionsFields
                width={newWidth}
                height={newHeight}
                onWidthChange={setNewWidth}
                onHeightChange={setNewHeight}
              />

              <CategoryField value={newCategory} onChange={setNewCategory} />

              <MakingNoteField value={newDescription} onChange={setNewDescription} />

              <div className="mt-6 flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setNewCategory("");
                    setNewDescription("");
                    setNewMediaType("image");
                    setNewWidth(1920);
                    setNewHeight(1080);
                  }}
                  className="min-h-[40px] rounded-xl border border-white/10 px-4 py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing || isModalFileUploading}
                  className="min-h-[40px] rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {isModalFileUploading
                    ? `Uploading (${uploadPercent ?? 10}%)...`
                    : syncing
                      ? "Publishing..."
                      : "Publish to Showcase"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ITEM MODAL */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-md sm:items-center sm:p-4">
          <div className="relative max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/15 bg-neutral-900 p-5 shadow-2xl sm:p-6">
            <h2 className="font-display text-xl font-bold text-foreground">
              Edit &quot;{editingItem.title}&quot;
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Update title, category, year, notes, or aspect ratio dimensions.
            </p>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                  Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  required
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                    Year
                  </label>
                  <input
                    type="text"
                    value={editYear}
                    onChange={(e) => setEditYear(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                    External Link
                  </label>
                  <input
                    type="text"
                    value={editExternalUrl}
                    onChange={(e) => setEditExternalUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/15 bg-black/50 px-3.5 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                  />
                </div>
              </div>

              <DimensionsFields
                width={editWidth}
                height={editHeight}
                onWidthChange={setEditWidth}
                onHeightChange={setEditHeight}
              />

              <div>
                <label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">
                  Media Type
                </label>
                <select
                  value={editMediaType}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditMediaType(val === "video" ? "video" : val === "pdf" ? "pdf" : "image");
                  }}
                  className="w-full rounded-xl border border-white/15 bg-black/50 px-3 py-2.5 text-base text-foreground focus:border-white/40 focus:outline-none sm:py-2 sm:text-xs"
                >
                  <option value="image">Graphic / Image</option>
                  <option value="video">Video</option>
                  <option value="pdf">PDF Document</option>
                </select>
              </div>

              <CategoryField value={editCategory} onChange={setEditCategory} />

              <MakingNoteField value={editDescription} onChange={setEditDescription} />

              <div className="mt-6 flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="min-h-[40px] rounded-xl border border-white/10 px-4 py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={syncing}
                  className="min-h-[40px] rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {syncing ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PdfViewerModal
        src={activePdfItem?.imageUrl ?? null}
        title={activePdfItem?.title}
        onClose={() => setActivePdfItem(null)}
      />
    </div>
  );
}
