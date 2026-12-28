"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Clapperboard, Clock, EyeOff, Film, Globe, Image as ImageIcon, LayoutGrid, Lock, Music2, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import YouTubeDiacnosticoModal from "@/components/modulos/admin/content/YouTubeDiacnosticoModal";
import NormalContent, { AdminVideo } from "@/components/modulos/admin/content/normal";
import TarjetasContent from "@/components/modulos/admin/content/tarjetas";
import TipoTablaContent from "@/components/modulos/admin/content/tipotabla";
import CalendarHeatmap from "@/components/modulos/admin/content/calendar__heatmap";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";

interface AdminVideosResponse {
  success: boolean;
  videos?: AdminVideo[];
  total?: number;
  totalPages?: number;
  hasNext?: boolean;
  hasPrevious?: boolean;
}

interface VideoFilterOption {
  id: number;
  nombre: string;
  slug?: string;
}

interface VideoFilterCatalogResponse {
  success: boolean;
  plataformas?: VideoFilterOption[];
  videoTipos?: VideoFilterOption[];
  canales?: VideoFilterOption[];
}

interface AdminVideoStatsResponse {
  success: boolean;
  stats?: {
    total: number;
    ready: number;
    pending: number;
    errors: number;
    withoutDuration: number;
    withoutThumbnail: number;
    standard: number;
    short: number;
    public: number;
    private: number;
    unlisted: number;
    unknown: number;
  };
}

interface AdminVideoDetailResponse {
  success: boolean;
  video?: Partial<AdminVideo>;
  plataforma?: AdminVideo["plataforma"];
  videoTipo?: AdminVideo["videoTipo"];
  canalExtractor?: AdminVideo["canalExtractor"];
}

interface RegenerateDurationResponse {
  success: boolean;
  duration?: number;
  message?: string;
}

interface GlobalDurationInfoResponse {
  success: boolean;
  totalVideos?: number;
  withoutDuration?: number;
  batch?: {
    running?: boolean;
    mode?: "missing" | "all" | "pendientes" | "todos";
    total?: number;
    processed?: number;
    succeeded?: number;
    failed?: number;
  };
}

interface GlobalDimensionsInfoResponse {
  success: boolean;
  totalVideos?: number;
  missingDimensions?: number;
  batch?: {
    running?: boolean;
    total?: number;
    processed?: number;
    succeeded?: number;
    failed?: number;
    currentVideoId?: number;
  };
}

interface MusicabilityStatsResponse {
  success: boolean;
  total?: number;
  musicable?: number;
  notMusicable?: number;
  pending?: number;
  scannable?: number;
}

interface MusicScanJobResponse {
  success: boolean;
  job?: {
    status?: string;
    mode?: "missing" | "all";
    total?: number;
    processed?: number;
    succeeded?: number;
    notMusicable?: number;
    failed?: number;
    retryAttempt?: number;
    nextRetryAt?: string | null;
    videoId?: number | null;
    message?: string | null;
  };
}

type ViewMode = "normal" | "cards" | "table";

export default function StudioAdminContentPage() {
  const [videos, setVideos] = useState<AdminVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageQuery, setPageQuery] = useState("");
  const [scrollQuery, setScrollQuery] = useState("");
  const [pageStatusFilter, setPageStatusFilter] = useState("ALL");
  const [scrollStatusFilter, setScrollStatusFilter] = useState("ALL");
  const [pageVisibilityFilter, setPageVisibilityFilter] = useState("ALL");
  const [scrollVisibilityFilter, setScrollVisibilityFilter] = useState("ALL");
  const [pageThumbnailFilter, setPageThumbnailFilter] = useState("ALL");
  const [scrollThumbnailFilter, setScrollThumbnailFilter] = useState("ALL");
  const [pagePlatformFilter, setPagePlatformFilter] = useState("ALL");
  const [scrollPlatformFilter, setScrollPlatformFilter] = useState("ALL");
  const [pageVideoTypeFilter, setPageVideoTypeFilter] = useState("ALL");
  const [scrollVideoTypeFilter, setScrollVideoTypeFilter] = useState("ALL");
  const [pageExtractorFilter, setPageExtractorFilter] = useState("ALL");
  const [scrollExtractorFilter, setScrollExtractorFilter] = useState("ALL");
  const [platformOptions, setPlatformOptions] = useState<VideoFilterOption[]>([]);
  const [videoTypeOptions, setVideoTypeOptions] = useState<VideoFilterOption[]>([]);
  const [extractorOptions, setExtractorOptions] = useState<VideoFilterOption[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>("normal");
  const [viewModeLoaded, setViewModeLoaded] = useState(false);
  const [cardColumns, setCardColumns] = useState<1 | 2 | 3 | 4>(3);
  const [cardColumnsLoaded, setCardColumnsLoaded] = useState(false);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrevious, setHasPrevious] = useState(false);
  const [thumbnailRefreshToken, setThumbnailRefreshToken] = useState(0);
  const [downloadingThumbnailIds, setDownloadingThumbnailIds] = useState<Set<number>>(new Set());
  const [regeneratingDurationIds, setRegeneratingDurationIds] = useState<Set<number>>(new Set());
  const [globalDurationBatch, setGlobalDurationBatch] = useState<NonNullable<GlobalDurationInfoResponse["batch"]>>({});
  const [startingDurationBatch, setStartingDurationBatch] = useState(false);
  const [dimensionsInfo, setDimensionsInfo] = useState<GlobalDimensionsInfoResponse>({
    success: false,
  });
  const [startingDimensionsBatch, setStartingDimensionsBatch] = useState(false);
  const dimensionsBatchWasRunningRef = useRef(false);
  const [videoListRefreshKey, setVideoListRefreshKey] = useState(0);
  const [diagnosticVideo, setDiagnosticVideo] = useState<AdminVideo | null>(null);
  const [videoStats, setVideoStats] = useState({ total: 0, ready: 0, pending: 0, errors: 0, withoutDuration: 0, withoutThumbnail: 0, standard: 0, short: 0, public: 0, private: 0, unlisted: 0, unknown: 0 });
  const [musicabilityStats, setMusicabilityStats] = useState({ total: 0, musicable: 0, notMusicable: 0, pending: 0, scannable: 0 });
  const [musicScan, setMusicScan] = useState({
    running: false,
    waiting: false,
    status: "IDLE",
    processed: 0,
    total: 0,
    succeeded: 0,
    notMusicable: 0,
    failed: 0,
    stoppedReason: "",
    retryAttempt: 0,
    nextRetryAt: "",
    videoId: null as number | null,
  });
  const [startingMusicScan, setStartingMusicScan] = useState(false);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const musicScanStatusRef = useRef("IDLE");
  const musicScanProcessedRef = useRef(0);

  const refreshMusicabilityStats = useCallback(async () => {
    const response = await fetch(`${getApiUrl()}/admin/music/verificacion/stats`, {
      credentials: "include",
      cache: "no-store",
    });
    const data = await response.json() as MusicabilityStatsResponse;
    if (!response.ok || !data.success) {
      throw new Error(`No se pudieron cargar las estadísticas musicables (HTTP ${response.status})`);
    }
    setMusicabilityStats({
      total: data.total || 0,
      musicable: data.musicable || 0,
      notMusicable: data.notMusicable || 0,
      pending: data.pending || 0,
      scannable: data.scannable || 0,
    });
    return data;
  }, []);

  const scanMusicableVideos = async (mode: "missing" | "all") => {
    const scanTotal = mode === "missing" ? musicabilityStats.pending : musicabilityStats.scannable;
    const target = mode === "missing" ? "videos que aún no se han escaneado" : "todos los videos de YouTube";
    if (!window.confirm(
      `Se verificarán ${scanTotal.toLocaleString()} ${target}, una consulta a la vez. ` +
      "Si YouTube Music bloquea las consultas, el trabajo esperará 5 minutos y duplicará la espera en cada nuevo bloqueo. ¿Continuar?",
    )) {
      return;
    }

    setStartingMusicScan(true);
    try {
      const response = await fetch(`${getApiUrl()}/admin/music/verificacion/iniciar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = await response.json() as MusicScanJobResponse & { message?: string };
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      musicScanStatusRef.current = "RUNNING";
      toast.success(`Escaneo persistente iniciado para ${scanTotal.toLocaleString()} ${target}`);
    } catch (error) {
      console.error("Error iniciando el escaneo persistente de musicabilidad:", error);
      toast.error(error instanceof Error ? error.message : "No se pudo iniciar el escaneo");
    } finally {
      setStartingMusicScan(false);
    }
  };

  const stopMusicScan = async () => {
    try {
      const response = await fetch(`${getApiUrl()}/admin/music/verificacion/detener`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json() as MusicScanJobResponse & { message?: string };
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      toast.success("Se detuvo el escaneo; los resultados guardados se conservaron");
    } catch (error) {
      console.error("Error deteniendo el escaneo persistente de musicabilidad:", error);
      toast.error(error instanceof Error ? error.message : "No se pudo detener el escaneo");
    }
  };

  const updateVideoInList = async (videoId: number) => {
    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/videos/${videoId}`, { credentials: "include" });
      const data = (await response.json()) as AdminVideoDetailResponse;
      if (data.success && data.video) {
        setVideos((current) => current.map((video) => video.id === videoId ? {
          ...video,
          title: data.video?.title || video.title,
          description: data.video?.description || video.description,
          visibility: data.video?.visibility || video.visibility,
          plataforma: data.plataforma || video.plataforma,
          videoTipo: data.videoTipo || video.videoTipo,
          canalExtractor: data.canalExtractor || video.canalExtractor,
        } : video));
      }
    } catch (error) {
      console.error("Error updating video in list:", error);
    }
  };

  const downloadVideoThumbnail = async (videoId: number) => {
    const video = videos.find((item) => item.id === videoId);
    if (!video?.slug || !video.plataforma?.id) {
      toast.error("El video no tiene slug o plataforma asociados");
      return;
    }

    setDownloadingThumbnailIds((current) => new Set(current).add(videoId));
    try {
      const response = await fetch(`${getApiUrl()}/admin/videos/${videoId}/thumbnail/download`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: video.slug, plataformaId: video.plataforma.id }),
      });
      const data = await response.json() as { success: boolean; thumbnailUrl?: string; message?: string };
      if (!response.ok || !data.success || !data.thumbnailUrl) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      setVideos((current) => current.map((video) =>
        video.id === videoId ? { ...video, thumbnailUrl: normalizeMinioUrl(data.thumbnailUrl) || data.thumbnailUrl! } : video
      ));
      setVideoStats((current) => ({ ...current, withoutThumbnail: Math.max(0, current.withoutThumbnail - 1) }));
      toast.success(data.message || "Miniatura descargada y enlazada al video");
    } catch (error) {
      console.error("Error descargando miniatura del video:", error);
      toast.error(error instanceof Error ? error.message : "No se pudo descargar la miniatura");
    } finally {
      setDownloadingThumbnailIds((current) => {
        const next = new Set(current);
        next.delete(videoId);
        return next;
      });
    }
  };

  const regenerateVideoDuration = async (videoId: number) => {
    setRegeneratingDurationIds((current) => new Set(current).add(videoId));
    try {
      const response = await fetch(`${getApiUrl()}/admin/videos/${videoId}/duration/regenerate`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json() as RegenerateDurationResponse;
      const duration = data.duration;
      if (!response.ok || !data.success || typeof duration !== "number") {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      const previousDuration = videos.find((video) => video.id === videoId)?.duration ?? 0;
      setVideos((current) => current.map((video) =>
        video.id === videoId ? { ...video, duration } : video
      ));
      if (previousDuration <= 0 && duration > 0) {
        setVideoStats((current) => ({ ...current, withoutDuration: Math.max(0, current.withoutDuration - 1) }));
      }
      toast.success(data.message || "Duración regenerada correctamente");
    } catch (error) {
      console.error("Error regenerando duración del video:", error);
      toast.error(error instanceof Error ? error.message : "No se pudo regenerar la duración");
    } finally {
      setRegeneratingDurationIds((current) => {
        const next = new Set(current);
        next.delete(videoId);
        return next;
      });
    }
  };

  const startGlobalDurationRegeneration = async (scope: "missing" | "all") => {
    if (scope === "all" && !window.confirm("Esto volverá a calcular la duración de TODOS los videos, incluso los que ya tienen una. ¿Deseas continuar?")) {
      return;
    }

    setStartingDurationBatch(true);
    try {
      const response = await fetch(`${getApiUrl()}/admin/videos/duration/global/regenerate-${scope === "missing" ? "missing" : "all"}`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json() as { success: boolean; total?: number; mode?: "missing" | "all"; message?: string };
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      setGlobalDurationBatch({
        running: true,
        mode: data.mode || scope,
        total: data.total || 0,
        processed: 0,
        succeeded: 0,
        failed: 0,
      });
      toast.success(data.message || "Regeneración global iniciada");
    } catch (error) {
      console.error("Error iniciando regeneración global de duraciones:", error);
      toast.error(error instanceof Error ? error.message : "No se pudo iniciar la regeneración global");
    } finally {
      setStartingDurationBatch(false);
    }
  };

  const regenerateGlobalDimensions = async () => {
    if (!window.confirm(
      "Se volverán a analizar todos los archivos de video y se actualizarán su ancho, alto y relación de aspecto. ¿Continuar?",
    )) {
      return;
    }

    setStartingDimensionsBatch(true);
    try {
      const response = await fetch(
        `${getApiUrl()}/admin/videos/dimensions/global/regenerate-all`,
        { method: "POST", credentials: "include" },
      );
      const data = await response.json() as { success: boolean; total?: number; message?: string };
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }

      dimensionsBatchWasRunningRef.current = true;
      setDimensionsInfo((current) => ({
        ...current,
        batch: {
          running: true,
          total: data.total || 0,
          processed: 0,
          succeeded: 0,
          failed: 0,
        },
      }));
      toast.success(data.message || "Regeneración global de dimensiones iniciada");
    } catch (error) {
      console.error("Error iniciando la regeneración global de dimensiones:", error);
      toast.error(error instanceof Error ? error.message : "No se pudo iniciar la regeneración");
    } finally {
      setStartingDimensionsBatch(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const fetchVideos = async () => {
      try {
        setLoading(true);
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/admin/videos/${viewMode === "table" ? "page" : "scroll"}`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            page,
            size: pageSize,
            offset: 0,
            q: (viewMode === "table" ? pageQuery : scrollQuery).trim() || null,
            status: viewMode === "table" ? pageStatusFilter : scrollStatusFilter,
            visibility: viewMode === "table" ? pageVisibilityFilter : scrollVisibilityFilter,
            hasThumbnail: (viewMode === "table" ? pageThumbnailFilter : scrollThumbnailFilter) === "ALL"
              ? null
              : (viewMode === "table" ? pageThumbnailFilter : scrollThumbnailFilter) === "WITH",
            plataformaId: (viewMode === "table" ? pagePlatformFilter : scrollPlatformFilter) === "ALL"
              ? null
              : Number(viewMode === "table" ? pagePlatformFilter : scrollPlatformFilter),
            videoTipoId: (viewMode === "table" ? pageVideoTypeFilter : scrollVideoTypeFilter) === "ALL"
              ? null
              : Number(viewMode === "table" ? pageVideoTypeFilter : scrollVideoTypeFilter),
            canalExtractorId: (viewMode === "table" ? pageExtractorFilter : scrollExtractorFilter) === "ALL"
              ? null
              : Number(viewMode === "table" ? pageExtractorFilter : scrollExtractorFilter),
          }),
        });
        const data = (await response.json()) as AdminVideosResponse;
        if (!data.success) throw new Error("No se pudieron cargar los videos");
        if (cancelled) return;
        setVideos((data.videos || []).map((video) => ({
          ...video,
          thumbnailUrl: normalizeMinioUrl(video.thumbnailUrl) || video.thumbnailUrl,
        })));
        setTotal(data.total || 0);
        setTotalPages(data.totalPages || 0);
        setHasNext(data.hasNext || false);
        setHasPrevious(data.hasPrevious || false);
        setThumbnailRefreshToken((current) => current + 1);
      } catch (error) {
        console.error("Error fetching admin videos:", error);
        if (!cancelled) {
          setVideos([]);
          setTotal(0);
          setTotalPages(0);
          setHasNext(false);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timeoutId = window.setTimeout(fetchVideos, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
    };
  }, [page, pageSize, pageQuery, scrollQuery, pageStatusFilter, scrollStatusFilter, pageVisibilityFilter, scrollVisibilityFilter, pageThumbnailFilter, scrollThumbnailFilter, pagePlatformFilter, scrollPlatformFilter, pageVideoTypeFilter, scrollVideoTypeFilter, pageExtractorFilter, scrollExtractorFilter, viewMode, videoListRefreshKey]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (viewMode === "table" || !sentinel || !hasNext || loading || loadingMore) return;

    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setLoadingMore(true);
      try {
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/admin/videos/scroll`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offset: videos.length,
            size: pageSize,
            q: scrollQuery.trim() || null,
            status: scrollStatusFilter,
            visibility: scrollVisibilityFilter,
            hasThumbnail: scrollThumbnailFilter === "ALL" ? null : scrollThumbnailFilter === "WITH",
            plataformaId: scrollPlatformFilter === "ALL" ? null : Number(scrollPlatformFilter),
            videoTipoId: scrollVideoTypeFilter === "ALL" ? null : Number(scrollVideoTypeFilter),
            canalExtractorId: scrollExtractorFilter === "ALL" ? null : Number(scrollExtractorFilter),
          }),
        });
        const data = (await response.json()) as AdminVideosResponse;
        if (!data.success) throw new Error("No se pudieron cargar más videos");
        setVideos((current) => {
          const existingIds = new Set(current.map((video) => video.id));
          return [...current, ...(data.videos || [])
            .filter((video) => !existingIds.has(video.id))
            .map((video) => ({
              ...video,
              thumbnailUrl: normalizeMinioUrl(video.thumbnailUrl) || video.thumbnailUrl,
            }))];
        });
        setTotal(data.total || 0);
        setHasNext(data.hasNext || false);
      } catch (error) {
        console.error("Error loading more admin videos:", error);
        setHasNext(false);
      } finally {
        setLoadingMore(false);
      }
    }, { rootMargin: "500px" });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [viewMode, hasNext, loading, loadingMore, videos.length, pageSize, scrollQuery, scrollStatusFilter, scrollVisibilityFilter, scrollThumbnailFilter, scrollPlatformFilter, scrollVideoTypeFilter, scrollExtractorFilter]);

  useEffect(() => {
    const fetchFilterOptions = async () => {
      try {
        const apiUrl = `${getApiUrl()}/admin`;
        const responses = await Promise.all([
          fetch(`${apiUrl}/plataformas`, { credentials: "include" }),
          fetch(`${apiUrl}/video-tipos`, { credentials: "include" }),
          fetch(`${apiUrl}/canales`, { credentials: "include" }),
        ]);
        const [platforms, videoTypes, channels] = await Promise.all(
          responses.map((response) => response.json() as Promise<VideoFilterCatalogResponse>),
        );
        if (platforms.success) setPlatformOptions(platforms.plataformas || []);
        if (videoTypes.success) setVideoTypeOptions(videoTypes.videoTipos || []);
        if (channels.success) setExtractorOptions(channels.canales || []);
      } catch (error) {
        console.error("Error cargando opciones de filtros:", error);
      }
    };

    fetchFilterOptions();
  }, []);

  useEffect(() => {
    const fetchVideoStats = async () => {
      try {
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/admin/videos/stats`, { credentials: "include" });
        const data = (await response.json()) as AdminVideoStatsResponse;
        if (data.success && data.stats) setVideoStats(data.stats);
        const durationResponse = await fetch(`${apiUrl}/admin/videos/duration/global/info`, { credentials: "include" });
        const durationData = await durationResponse.json() as GlobalDurationInfoResponse;
        if (!durationResponse.ok || !durationData.success) {
          throw new Error(`Error HTTP ${durationResponse.status}`);
        }
        if (typeof durationData.withoutDuration === "number") {
          const withoutDuration = durationData.withoutDuration;
          setVideoStats((current) => ({ ...current, withoutDuration }));
        }
        setGlobalDurationBatch(durationData.batch || {});
        await refreshMusicabilityStats();
      } catch (error) {
        console.error("Error fetching admin video stats:", error);
      }
    };

    fetchVideoStats();
  }, [refreshMusicabilityStats]);

  useEffect(() => {
    let cancelled = false;
    let timeoutId: number | undefined;

    const pollMusicScan = async () => {
      try {
        const response = await fetch(`${getApiUrl()}/admin/music/verificacion/job`, {
          credentials: "include",
          cache: "no-store",
        });
        const data = await response.json() as MusicScanJobResponse & { message?: string };
        if (!response.ok || !data.success || !data.job) {
          throw new Error(data.message || `Error HTTP ${response.status}`);
        }

        const job = data.job;
        const status = job.status || "IDLE";
        const wasActive = ["RUNNING", "WAITING"].includes(musicScanStatusRef.current);
        const processed = job.processed || 0;
        const processedChanged = processed !== musicScanProcessedRef.current;
        musicScanStatusRef.current = status;
        setMusicScan({
          running: status === "RUNNING" || status === "WAITING",
          waiting: status === "WAITING",
          status,
          processed,
          total: job.total || 0,
          succeeded: job.succeeded || 0,
          notMusicable: job.notMusicable || 0,
          failed: job.failed || 0,
          stoppedReason: status === "WAITING"
            ? job.message || "YouTube Music bloqueó temporalmente las consultas."
            : status === "STOPPED"
              ? job.message || "Escaneo detenido"
              : "",
          retryAttempt: job.retryAttempt || 0,
          nextRetryAt: job.nextRetryAt || "",
          videoId: job.videoId ?? null,
        });

        if (processedChanged) {
          musicScanProcessedRef.current = processed;
        }
        if ((processedChanged && processed !== 0 && processed % 10 === 0)
          || (wasActive && ["COMPLETED", "STOPPED"].includes(status))) {
          await refreshMusicabilityStats();
        }
        if (wasActive && ["COMPLETED", "STOPPED"].includes(status)) {
          setVideoListRefreshKey((current) => current + 1);
          if (status === "COMPLETED") {
            toast.success("Escaneo persistente de musicabilidad terminado");
          }
        }
      } catch (error) {
        console.error("No se pudo consultar el estado del escaneo musical:", error);
      } finally {
        if (!cancelled) {
          timeoutId = window.setTimeout(pollMusicScan, 5000);
        }
      }
    };

    void pollMusicScan();
    return () => {
      cancelled = true;
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [refreshMusicabilityStats]);

  useEffect(() => {
    if (!globalDurationBatch.running) return;
    let cancelled = false;
    const pollDurationBatch = async () => {
      try {
        const response = await fetch(`${getApiUrl()}/admin/videos/duration/global/info`, { credentials: "include" });
        const data = await response.json() as GlobalDurationInfoResponse;
        if (!response.ok || !data.success) {
          throw new Error(`Error HTTP ${response.status}`);
        }
        if (cancelled) return;
        if (typeof data.withoutDuration === "number") {
          const withoutDuration = data.withoutDuration;
          setVideoStats((current) => ({ ...current, withoutDuration }));
        }
        const batch = data.batch || {};
        setGlobalDurationBatch(batch);
        if (!batch.running) {
          setVideoListRefreshKey((current) => current + 1);
          if ((batch.failed || 0) > 0) {
            toast.warning(`Regeneración terminada: ${batch.succeeded || 0} correctos y ${batch.failed} fallidos`);
          } else {
            toast.success(`Regeneración terminada: ${batch.succeeded || 0} videos actualizados`);
          }
        }
      } catch (error) {
        console.error("Error consultando progreso global de duraciones:", error);
      }
    };

    pollDurationBatch();
    const intervalId = window.setInterval(pollDurationBatch, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [globalDurationBatch.running]);

  useEffect(() => {
    let cancelled = false;
    const fetchDimensionsInfo = async () => {
      try {
        const response = await fetch(
          `${getApiUrl()}/admin/videos/dimensions/global/info`,
          { credentials: "include", cache: "no-store" },
        );
        const data = await response.json() as GlobalDimensionsInfoResponse;
        if (!response.ok || !data.success) {
          throw new Error(`Error HTTP ${response.status}`);
        }
        if (cancelled) return;

        const batch = data.batch || {};
        if (dimensionsBatchWasRunningRef.current && !batch.running) return;
        dimensionsBatchWasRunningRef.current = Boolean(batch.running);
        setDimensionsInfo(data);
      } catch (error) {
        console.error("Error consultando el estado de dimensiones:", error);
      }
    };

    void fetchDimensionsInfo();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!dimensionsInfo.batch?.running) return;
    let cancelled = false;
    const pollDimensionsBatch = async () => {
      try {
        const response = await fetch(
          `${getApiUrl()}/admin/videos/dimensions/global/info`,
          { credentials: "include", cache: "no-store" },
        );
        const data = await response.json() as GlobalDimensionsInfoResponse;
        if (!response.ok || !data.success) {
          throw new Error(`Error HTTP ${response.status}`);
        }
        if (cancelled) return;

        const batch = data.batch || {};
        const wasRunning = dimensionsBatchWasRunningRef.current;
        dimensionsBatchWasRunningRef.current = Boolean(batch.running);
        setDimensionsInfo(data);
        if (wasRunning && !batch.running) {
          setVideoListRefreshKey((current) => current + 1);
          if ((batch.failed || 0) > 0) {
            toast.warning(
              `Dimensiones terminadas: ${batch.succeeded || 0} correctos y ${batch.failed} fallidos`,
            );
          } else {
            toast.success(`Dimensiones actualizadas para ${batch.succeeded || 0} videos`);
          }
        }
      } catch (error) {
        console.error("Error consultando progreso de dimensiones:", error);
      }
    };

    void pollDimensionsBatch();
    const intervalId = window.setInterval(pollDimensionsBatch, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [dimensionsInfo.batch?.running]);

  const resetPage = () => setPage(0);

  useEffect(() => {
    const savedViewMode = document.cookie
      .split("; ")
      .find((cookie) => cookie.startsWith("admin-content-view="))
      ?.split("=")[1];
    if (savedViewMode === "normal" || savedViewMode === "cards" || savedViewMode === "table") {
      setViewMode(savedViewMode);
    }
    setViewModeLoaded(true);
  }, []);

  useEffect(() => {
    if (!viewModeLoaded) return;
    document.cookie = `admin-content-view=${viewMode}; max-age=31536000; path=/; samesite=lax`;
  }, [viewMode, viewModeLoaded]);

  useEffect(() => {
    const savedColumns = document.cookie
      .split("; ")
      .find((cookie) => cookie.startsWith("admin-content-card-columns="))
      ?.split("=")[1];
    const parsedColumns = Number(savedColumns);
    if (parsedColumns >= 1 && parsedColumns <= 4) {
      setCardColumns(parsedColumns as 1 | 2 | 3 | 4);
    }
    setCardColumnsLoaded(true);
  }, []);

  useEffect(() => {
    if (!cardColumnsLoaded) return;
    document.cookie = `admin-content-card-columns=${cardColumns}; max-age=31536000; path=/; samesite=lax`;
  }, [cardColumns, cardColumnsLoaded]);

  return (
    <div className="min-h-screen bg-studio-bg text-foreground px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-[1600px]">
        <header className="mb-5 sm:mb-7">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Contenido global</h1>
        </header>

        <section className="grid grid-cols-2 lg:grid-cols-7 gap-3 sm:gap-4 mb-3 sm:mb-4">
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="text-xl sm:text-2xl font-bold leading-none">{videoStats.total}</div><div className="text-xs sm:text-sm text-text-secondary mt-1">Total</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="text-xl sm:text-2xl font-bold text-green-400 leading-none">{videoStats.ready}</div><div className="text-xs sm:text-sm text-text-secondary mt-1">Listos</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="text-xl sm:text-2xl font-bold text-yellow-400 leading-none">{videoStats.pending}</div><div className="text-xs sm:text-sm text-text-secondary mt-1">Pendientes</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="text-xl sm:text-2xl font-bold text-red-400 leading-none">{videoStats.errors}</div><div className="text-xs sm:text-sm text-text-secondary mt-1">Errores</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-2"><Clock size={17} className="text-orange-400" /><div className="text-xl sm:text-2xl font-bold leading-none">{videoStats.withoutDuration}</div></div>
            <div className="text-xs sm:text-sm text-text-secondary mt-1">Sin duración</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => startGlobalDurationRegeneration("missing")} disabled={startingDurationBatch || globalDurationBatch.running || videoStats.withoutDuration === 0} className="rounded-md border border-border/70 bg-studio-input px-2 py-1 text-[11px] hover:border-yt-blue hover:text-yt-blue disabled:opacity-50">
                Regenerar faltantes
              </button>
              <button type="button" onClick={() => startGlobalDurationRegeneration("all")} disabled={startingDurationBatch || globalDurationBatch.running} className="rounded-md border border-border/70 bg-studio-input px-2 py-1 text-[11px] hover:border-yt-blue hover:text-yt-blue disabled:opacity-50">
                Regenerar todos
              </button>
            </div>
            {globalDurationBatch.running && (
              <div className="mt-2 text-[11px] text-text-secondary" role="status">
                Procesando {globalDurationBatch.processed || 0}/{globalDurationBatch.total || 0}
                {" · "}{globalDurationBatch.succeeded || 0} correctos
                {" · "}{globalDurationBatch.failed || 0} fallidos
              </div>
            )}
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-2">
              <RefreshCw size={17} className="text-cyan-400" />
              <div className="text-xl sm:text-2xl font-bold leading-none">
                {dimensionsInfo.missingDimensions ?? "—"}
              </div>
            </div>
            <div className="text-xs sm:text-sm text-text-secondary mt-1">Sin dimensiones válidas</div>
            <button
              type="button"
              onClick={regenerateGlobalDimensions}
              disabled={startingDimensionsBatch || Boolean(dimensionsInfo.batch?.running)}
              className="mt-2 rounded-md border border-border/70 bg-studio-input px-2 py-1 text-[11px] hover:border-yt-blue hover:text-yt-blue disabled:opacity-50"
            >
              {startingDimensionsBatch
                ? "Iniciando..."
                : dimensionsInfo.batch?.running
                  ? "Calculando..."
                  : "Regenerar todos"}
            </button>
            {dimensionsInfo.batch?.running && (
              <div className="mt-2 text-[11px] text-text-secondary" role="status">
                Procesando {dimensionsInfo.batch.processed || 0}/{dimensionsInfo.batch.total || 0}
                {" · "}{dimensionsInfo.batch.succeeded || 0} correctos
                {" · "}{dimensionsInfo.batch.failed || 0} fallidos
                {dimensionsInfo.batch.currentVideoId
                  ? ` · Video ${dimensionsInfo.batch.currentVideoId}`
                  : ""}
              </div>
            )}
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="flex items-center gap-2"><ImageIcon size={17} className="text-orange-400" /><div className="text-xl sm:text-2xl font-bold text-orange-400 leading-none">{videoStats.withoutThumbnail}</div></div><div className="text-xs sm:text-sm text-text-secondary mt-1">Sin miniatura</div></div>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="flex items-center gap-2 mb-1"><Globe size={16} className="text-blue-400" /><div className="text-xl sm:text-2xl font-bold text-blue-400 leading-none">{videoStats.public}</div></div><div className="text-xs sm:text-sm text-text-secondary">Públicos</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="flex items-center gap-2 mb-1"><Lock size={16} className="text-gray-400" /><div className="text-xl sm:text-2xl font-bold text-gray-400 leading-none">{videoStats.private}</div></div><div className="text-xs sm:text-sm text-text-secondary">Privados</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="flex items-center gap-2 mb-1"><EyeOff size={16} className="text-orange-400" /><div className="text-xl sm:text-2xl font-bold text-orange-400 leading-none">{videoStats.unlisted}</div></div><div className="text-xs sm:text-sm text-text-secondary">No listados</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="flex items-center gap-2 mb-1"><Film size={16} className="text-cyan-400" /><div className="text-xl sm:text-2xl font-bold text-cyan-400 leading-none">{videoStats.standard}</div></div><div className="text-xs sm:text-sm font-medium">Standard</div><div className="text-[11px] text-text-secondary mt-1">Video estándar horizontal o tradicional</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4"><div className="flex items-center gap-2 mb-1"><Clapperboard size={16} className="text-pink-400" /><div className="text-xl sm:text-2xl font-bold text-pink-400 leading-none">{videoStats.short}</div></div><div className="text-xs sm:text-sm font-medium">Short</div><div className="text-[11px] text-text-secondary mt-1">Video corto vertical tipo short</div></div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-2 mb-1"><Music2 size={16} className="text-emerald-400" /><div className="text-xl sm:text-2xl font-bold text-emerald-400 leading-none">{musicabilityStats.musicable.toLocaleString()}</div></div>
            <div className="text-xs sm:text-sm font-medium">Musicables</div>
            <div className="text-[11px] text-text-secondary mt-1">
              {musicabilityStats.notMusicable.toLocaleString()} no musicables · {musicabilityStats.pending.toLocaleString()} por verificar
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => scanMusicableVideos("missing")}
                disabled={startingMusicScan || musicScan.running || musicabilityStats.pending === 0}
                className="rounded-md border border-border/70 bg-studio-input px-2 py-1 text-[11px] hover:border-yt-blue hover:text-yt-blue disabled:opacity-50"
              >
                {musicScan.waiting ? "Esperando desbloqueo..." : musicScan.running ? "Escaneando..." : "Escanear faltantes"}
              </button>
              <button
                type="button"
                onClick={() => scanMusicableVideos("all")}
                disabled={startingMusicScan || musicScan.running || musicabilityStats.scannable === 0}
                className="rounded-md border border-border/70 bg-studio-input px-2 py-1 text-[11px] hover:border-yt-blue hover:text-yt-blue disabled:opacity-50"
              >
                Escanear todos
              </button>
              {musicScan.running && (
                <button
                  type="button"
                  onClick={stopMusicScan}
                  className="rounded-md border border-red-500/50 bg-studio-input px-2 py-1 text-[11px] text-red-300 hover:border-red-400"
                >
                  Detener escaneo
                </button>
              )}
            </div>
            {(musicScan.running || musicScan.processed > 0 || musicScan.stoppedReason) && (
              <div className="mt-2 space-y-1.5" role="status" aria-live="polite">
                <div className="text-[11px] text-text-secondary">
                  {musicScan.processed.toLocaleString()}/{musicScan.total.toLocaleString()} revisados
                  {" · "}{musicScan.succeeded.toLocaleString()} musicables
                  {" · "}{musicScan.notMusicable.toLocaleString()} no musicables
                  {" · "}{musicScan.failed.toLocaleString()} fallidos
                  {musicScan.videoId !== null && ` · Video ID ${musicScan.videoId}`}
                </div>
                {musicScan.waiting && (
                  <div className="text-[11px] text-orange-300">
                    Reintento {musicScan.retryAttempt}: {musicScan.stoppedReason}
                    {musicScan.nextRetryAt && ` · Próximo intento: ${new Date(musicScan.nextRetryAt).toLocaleString()}`}
                  </div>
                )}
                <progress
                  className="h-1.5 w-full accent-emerald-400"
                  value={musicScan.processed}
                  max={Math.max(musicScan.total, 1)}
                  aria-label="Progreso del escaneo de musicabilidad"
                />
                {musicScan.stoppedReason && !musicScan.waiting && (
                  <div className="text-[11px] text-orange-300">{musicScan.stoppedReason}</div>
                )}
              </div>
            )}
          </div>
        </section>

        <CalendarHeatmap />

        <section className="bg-studio-card rounded-xl p-4 sm:p-5 mb-5 sm:mb-6">
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative min-w-0 flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" /><input value={viewMode === "table" ? pageQuery : scrollQuery} onChange={(event) => { if (viewMode === "table") setPageQuery(event.target.value); else setScrollQuery(event.target.value); resetPage(); }} placeholder="Buscar por nombre o slug..." aria-label={viewMode === "table" ? "Buscar videos paginados por nombre o slug" : "Buscar videos al desplazarse por nombre o slug"} className="w-full bg-studio-input border border-border/70 rounded-lg pl-9 pr-3 py-2.5 text-sm outline-none focus:border-yt-blue" /></div>
              <div className="flex shrink-0 rounded-lg border border-border/70 bg-studio-input p-1" role="group" aria-label="Modo de visualización">
                <button type="button" onClick={() => setViewMode("normal")} className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === "normal" ? "bg-yt-blue text-white" : "text-text-secondary hover:text-foreground"}`}>Lista</button>
                <button type="button" onClick={() => setViewMode("cards")} className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === "cards" ? "bg-yt-blue text-white" : "text-text-secondary hover:text-foreground"}`}>Tarjetas</button>
                <button type="button" onClick={() => { setViewMode("table"); resetPage(); }} className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === "table" ? "bg-yt-blue text-white" : "text-text-secondary hover:text-foreground"}`}>Tabla</button>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-2">
              <select value={viewMode === "table" ? pageStatusFilter : scrollStatusFilter} onChange={(event) => { if (viewMode === "table") setPageStatusFilter(event.target.value); else setScrollStatusFilter(event.target.value); resetPage(); }} className="w-full min-w-0 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por estado"><option value="ALL">Todos los estados</option><option value="READY">Listos</option><option value="PENDING">Pendientes</option><option value="ERROR">Errores</option><option value="UNKNOWN">Desconocido</option></select>
              <select value={viewMode === "table" ? pageVisibilityFilter : scrollVisibilityFilter} onChange={(event) => { if (viewMode === "table") setPageVisibilityFilter(event.target.value); else setScrollVisibilityFilter(event.target.value); resetPage(); }} className="w-full min-w-0 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por visibilidad"><option value="ALL">Todas las visibilidades</option><option value="PUBLIC">Público</option><option value="PRIVATE">Privado</option><option value="UNLISTED">No listado</option></select>
              <select value={viewMode === "table" ? pageThumbnailFilter : scrollThumbnailFilter} onChange={(event) => { if (viewMode === "table") setPageThumbnailFilter(event.target.value); else setScrollThumbnailFilter(event.target.value); resetPage(); }} className="w-full min-w-0 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por miniatura"><option value="ALL">Todas las miniaturas</option><option value="WITH">Con miniatura</option><option value="WITHOUT">Sin miniatura</option></select>
              <select value={viewMode === "table" ? pagePlatformFilter : scrollPlatformFilter} onChange={(event) => { if (viewMode === "table") setPagePlatformFilter(event.target.value); else setScrollPlatformFilter(event.target.value); resetPage(); }} className="w-full min-w-0 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por plataforma"><option value="ALL">Todas las plataformas</option>{platformOptions.map((option) => <option key={option.id} value={option.id}>{option.nombre}</option>)}</select>
              <select value={viewMode === "table" ? pageVideoTypeFilter : scrollVideoTypeFilter} onChange={(event) => { if (viewMode === "table") setPageVideoTypeFilter(event.target.value); else setScrollVideoTypeFilter(event.target.value); resetPage(); }} className="w-full min-w-0 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por tipo de video"><option value="ALL">Todos los tipos</option>{videoTypeOptions.map((option) => <option key={option.id} value={option.id}>{option.nombre}</option>)}</select>
              <select value={viewMode === "table" ? pageExtractorFilter : scrollExtractorFilter} onChange={(event) => { if (viewMode === "table") setPageExtractorFilter(event.target.value); else setScrollExtractorFilter(event.target.value); resetPage(); }} className="w-full min-w-0 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por canal extractor"><option value="ALL">Todos los extractores</option>{extractorOptions.map((option) => <option key={option.id} value={option.id}>{option.nombre}{option.slug ? ` (${option.slug})` : ""}</option>)}</select>
            </div>
          </div>
        </section>

        <section className="bg-studio-card rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3"><h2 className="text-base sm:text-lg font-medium">Todos los videos</h2><span className="text-xs sm:text-sm text-text-secondary">{total} items</span></div>
            <div className="flex flex-wrap items-center gap-3">
              {viewMode === "cards" && <label className="inline-flex h-10 items-center gap-2 rounded-lg border border-border/70 bg-studio-input px-3 text-xs text-text-secondary transition-colors focus-within:border-yt-blue focus-within:ring-1 focus-within:ring-yt-blue/40"><LayoutGrid size={15} className="shrink-0 text-yt-blue" /><span>Columnas</span><select value={cardColumns} onChange={(event) => setCardColumns(Number(event.target.value) as 1 | 2 | 3 | 4)} className="cursor-pointer border-0 bg-transparent py-1 text-sm font-medium text-foreground outline-none" aria-label="Cantidad de columnas de tarjetas"><option value={1}>1 columna</option><option value={2}>2 columnas</option><option value={3}>3 columnas</option><option value={4}>4 columnas</option></select></label>}
              <label className="inline-flex items-center gap-2 text-xs text-text-secondary"><span>Mostrar</span><select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); resetPage(); }} className="bg-studio-input border border-border/70 rounded-lg px-2.5 py-2 text-sm text-foreground outline-none focus:border-yt-blue" aria-label="Videos por carga"><option value={5}>5</option><option value={10}>10</option><option value={20}>20</option><option value={50}>50</option><option value={100}>100</option></select></label>
            </div>
          </div>
          {viewMode === "normal" && <NormalContent videos={videos} loading={loading} thumbnailRefreshToken={thumbnailRefreshToken} onSaved={updateVideoInList} onDiagnostic={setDiagnosticVideo} onDownloadThumbnail={downloadVideoThumbnail} onRegenerateDuration={regenerateVideoDuration} downloadingThumbnailIds={downloadingThumbnailIds} regeneratingDurationIds={regeneratingDurationIds} />}
          {viewMode === "cards" && <TarjetasContent videos={videos} loading={loading} thumbnailRefreshToken={thumbnailRefreshToken} onSaved={updateVideoInList} onDiagnostic={setDiagnosticVideo} onDownloadThumbnail={downloadVideoThumbnail} onRegenerateDuration={regenerateVideoDuration} downloadingThumbnailIds={downloadingThumbnailIds} regeneratingDurationIds={regeneratingDurationIds} columns={cardColumns} />}
          {viewMode === "table" && <TipoTablaContent videos={videos} loading={loading} thumbnailRefreshToken={thumbnailRefreshToken} onSaved={updateVideoInList} onDiagnostic={setDiagnosticVideo} onDownloadThumbnail={downloadVideoThumbnail} onRegenerateDuration={regenerateVideoDuration} downloadingThumbnailIds={downloadingThumbnailIds} regeneratingDurationIds={regeneratingDurationIds} />}
          <div ref={loadMoreRef} className="h-2" />
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-border">
            <span className="text-xs sm:text-sm text-text-secondary">{viewMode === "table" ? `Página ${totalPages === 0 ? 0 : page + 1} de ${totalPages}` : `${videos.length} de ${total} videos`}</span>
            <div className="flex items-center gap-2">
              {viewMode === "table" ? <>
                <button type="button" onClick={() => setPage((current) => Math.max(0, current - 1))} disabled={!hasPrevious || loading} className="p-2 rounded-lg border border-border/70 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-hover" aria-label="Página anterior"><ChevronLeft size={18} /></button>
                <button type="button" onClick={() => setPage((current) => current + 1)} disabled={!hasNext || loading} className="p-2 rounded-lg border border-border/70 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-hover" aria-label="Página siguiente"><ChevronRight size={18} /></button>
              </> : loadingMore ? <span className="text-xs text-text-secondary">Cargando más...</span> : null}
            </div>
          </div>
        </section>
      </div>
      <YouTubeDiacnosticoModal isOpen={diagnosticVideo !== null} onClose={() => setDiagnosticVideo(null)} videoId={diagnosticVideo?.id ?? 0} videoTitle={diagnosticVideo?.title ?? ""} />
    </div>
  );
}