"use client";

import { useEffect, useRef, useState } from "react";
import { X, Download, Loader2, CheckCircle2, AlertCircle, Youtube, Globe, Instagram, Link2, Plus, RefreshCw, Zap } from "lucide-react";
import { Client, IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { getVideoFromAPI } from "@/lib/data";
import { config, getApiUrl, getNginxWebSocketUrl } from "@/lib/config";
import VideoEncontradoLocalmente, { WatchVideoData } from "./extracion/video_encontrado_localmente";
import VideoEncontradoInternetYoutube from "./extracion/video_encontrado_internet_youtube";
import VideoListaCola from "./extracion/video_lista_cola";

interface VideoExtractModalProps {
  isOpen: boolean;
  onClose: () => void;
  canalId: string;
}

interface DuplicateVideoData {
  videoId: number;
  video_id: string;
  existing: any;
  new: any;
  differences: string[];
  missing_in_existing: string[];
  has_media_record: boolean;
}

interface UploadResponse {
  success: boolean;
  status?: string;
  task_id?: string;
  message?: string;
  videoId?: number;
  video_id?: string;
  existing?: any;
  new?: any;
  differences?: string[];
  missing_in_existing?: string[];
  has_media_record?: boolean;
  local?: boolean;
  slug?: string;
  url?: string;
  watch_url?: string;
  stream_url?: string;
  data?: any;
}

interface UpdateResponse {
  success: boolean;
  message?: string;
}

interface QueueItem {
  id: number;
  queueId?: number;
  slug?: string;
  titulo?: string;
  estadoId?: number;
  estado?: string;
  extraido?: boolean;
  verificado?: boolean;
  progress?: number;
  message?: string;
  stage?: string;
  formats_count?: number;
  resolutions?: string[];
  stageNumber?: number;
  totalStages?: number;
  stages?: string[];
  consola?: string;
  actualizado_en?: string;
  actualizadoEn?: string;
}

type QueueEvent = QueueItem & {
  type?: string;
  status?: string;
  canalId?: number;
};

// Función para detectar plataforma desde URL
function detectPlatform(url: string): { nombre: string; detected: boolean; icon: any } {
  const urlLower = url.toLowerCase();
  
  if (urlLower.includes('youtube.com') || urlLower.includes('youtu.be')) {
    return { nombre: 'YouTube', detected: true, icon: Youtube };
  }
  if (urlLower.includes('vimeo.com')) {
    return { nombre: 'Vimeo', detected: true, icon: Globe };
  }
  if (urlLower.includes('dailymotion.com')) {
    return { nombre: 'Dailymotion', detected: true, icon: Globe };
  }
  if (urlLower.includes('twitch.tv')) {
    return { nombre: 'Twitch', detected: true, icon: Globe };
  }
  if (urlLower.includes('tiktok.com')) {
    return { nombre: 'TikTok', detected: true, icon: Globe };
  }
  if (urlLower.includes('instagram.com')) {
    return { nombre: 'Instagram', detected: true, icon: Instagram };
  }
  if (urlLower.includes('facebook.com')) {
    return { nombre: 'Facebook Watch', detected: true, icon: Globe };
  }
  if (urlLower.includes('twitter.com') || urlLower.includes('x.com')) {
    return { nombre: 'X (Twitter)', detected: true, icon: Globe };
  }
  
  return { nombre: 'YouTube', detected: false, icon: Youtube };
}

export default function VideoExtractModal({ isOpen, onClose, canalId }: VideoExtractModalProps) {
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("1080p");
  const [loading, setLoading] = useState(false);
  const [validatingQueue, setValidatingQueue] = useState(false);
  const [revalidatingQueue, setRevalidatingQueue] = useState(false);
  const [queueNotification, setQueueNotification] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [duplicateData, setDuplicateData] = useState<DuplicateVideoData | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [redownloadVideo, setRedownloadVideo] = useState(false);
  const [detectedPlatform, setDetectedPlatform] = useState<string>("YouTube");
  const [platformDetected, setPlatformDetected] = useState(false);
  const [PlatformIcon, setPlatformIcon] = useState<any>(Youtube);
  const [localVideoSlug, setLocalVideoSlug] = useState<string | null>(null);
  const [localVideoData, setLocalVideoData] = useState<WatchVideoData | null>(null);
  const [localVideoLoading, setLocalVideoLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [successTaskId, setSuccessTaskId] = useState<string | undefined>();
  const [queuedVideo, setQueuedVideo] = useState<{ slug: string; title?: string } | null>(null);
  const [rightPanelOpen, setRightPanelOpen] = useState(false);
  const [leftPanelWidth, setLeftPanelWidth] = useState(46);
  const [isResizing, setIsResizing] = useState(false);
  const [queueItems, setQueueItems] = useState<QueueItem[]>([]);
  const [queueEvents, setQueueEvents] = useState<Record<number, QueueEvent[]>>({});
  const [queueLoadingMore, setQueueLoadingMore] = useState(false);
  const [queueHasMore, setQueueHasMore] = useState(true);
  const reloadQueueRef = useRef<() => Promise<void>>(async () => undefined);
  const loadMoreQueueRef = useRef<() => void>(() => undefined);
  const queueOffsetRef = useRef(0);
  const queueLoadingMoreRef = useRef(false);
  const queueHasMoreRef = useRef(true);

  const getQueueId = (item: Partial<QueueItem>) => Number(item.queueId ?? item.id);

  const getBackendApiUrl = getApiUrl;

  const getWebSocketUrl = getNginxWebSocketUrl;

  const sortQueue = (items: QueueItem[]) => items.sort((left, right) => {
    const leftDate = Date.parse(left.actualizadoEn || left.actualizado_en || "") || 0;
    const rightDate = Date.parse(right.actualizadoEn || right.actualizado_en || "") || 0;
    return rightDate - leftDate || right.id - left.id;
  });

  useEffect(() => {
    if (!localVideoSlug) return;

    let cancelled = false;
    const loadLocalVideo = async () => {
      setLocalVideoLoading(true);
      const data = await getVideoFromAPI(localVideoSlug, canalId);
      if (!cancelled) {
        setLocalVideoData(data);
        setLocalVideoLoading(false);
      }
    };

    loadLocalVideo();
    return () => {
      cancelled = true;
    };
  }, [canalId, localVideoSlug]);

  useEffect(() => {
    if (!isOpen) return;
    const apiUrl = getBackendApiUrl();
    let cancelled = false;
    const loadQueue = async (offset = 0, more = false) => {
      if (more && (queueLoadingMoreRef.current || !queueHasMoreRef.current)) return;
      if (more) {
        queueLoadingMoreRef.current = true;
        setQueueLoadingMore(true);
      }
      const params = new URLSearchParams();
      if (canalId) params.set("canalId", canalId);
      params.set("offset", String(offset));
      params.set("limit", "20");
      try {
        const response = await fetch(`${apiUrl}/videos/youtube/v2/cola?${params.toString()}`, { credentials: "include", cache: "no-store" });
      console.debug("[YOUTUBE COLA WS] Carga inicial", { url: response.url, status: response.status, canalId });
      if (!cancelled && response.ok) {
        const data = await response.json() as { data?: QueueItem[]; hasMore?: boolean };
        const loaded = (data.data || []).flatMap((item) => {
          const queueId = getQueueId(item);
          return Number.isFinite(queueId) && queueId > 0
            ? [{ ...item, id: queueId, queueId }]
            : [];
        });
        console.debug("[YOUTUBE COLA WS] Cola inicial recibida", data);
        setQueueItems((current) => {
          const byId = new Map(more ? current.map((item) => [item.id, item]) : loaded.map((item) => [item.id, item]));
          (more ? loaded : current).forEach((item) => {
            const queueId = getQueueId(item);
            const previous = byId.get(queueId);
            byId.set(queueId, previous ? { ...previous, ...item, id: queueId, queueId } : { ...item, id: queueId, queueId });
          });
          return sortQueue(Array.from(byId.values()));
        });
        queueOffsetRef.current = offset + loaded.length;
        const hasMore = data.hasMore ?? loaded.length === 20;
        queueHasMoreRef.current = hasMore;
        setQueueHasMore(hasMore);
      }
      } finally {
        if (more) {
          queueLoadingMoreRef.current = false;
          setQueueLoadingMore(false);
        }
      }
    };
    queueOffsetRef.current = 0;
    queueHasMoreRef.current = true;
    setQueueHasMore(true);
    reloadQueueRef.current = async () => { queueOffsetRef.current = 0; queueHasMoreRef.current = true; setQueueHasMore(true); await loadQueue(0, false); };
    loadMoreQueueRef.current = () => { if (queueHasMoreRef.current && !queueLoadingMoreRef.current) void loadQueue(queueOffsetRef.current, true); };
    loadQueue(0, false).catch(() => undefined);
    const websocketUrl = getWebSocketUrl();
    if (!canalId || !websocketUrl) return () => { cancelled = true; };
    console.debug("[YOUTUBE COLA WS] Creando conexión", { url: websocketUrl, canalId });
    const client = new Client({
      webSocketFactory: () => new SockJS(websocketUrl),
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      debug: (message) => console.debug("[YOUTUBE COLA WS]", message),
      onConnect: () => {
        console.info("[YOUTUBE COLA WS] Conectado", { topic: `/topic/youtube/cola/${canalId}` });
        client.subscribe(`/topic/youtube/cola/${canalId}`, (message: IMessage) => {
          console.info("[YOUTUBE COLA WS] Mensaje recibido", { headers: message.headers, body: message.body });
          try {
              const update = JSON.parse(message.body) as QueueEvent;
            updateQueue(update);
          } catch (error) {
            console.error("[YOUTUBE COLA WS] JSON inválido", { error, body: message.body });
          }
        });
      },
      onStompError: (frame) => console.error("[YOUTUBE COLA WS] STOMP error", frame.headers["message"], frame.body),
      onWebSocketError: (event) => console.error("[YOUTUBE COLA WS] connection error", event),
    });

    const updateQueue = (update: QueueEvent) => {
      console.info("[YOUTUBE COLA WS] Actualizando cola", {
        queueId: update.queueId,
        id: update.id,
        stage: update.stage,
        status: update.status,
        progress: update.progress,
        message: update.message,
      });
      setQueueItems((current) => {
        const queueId = getQueueId(update);
        if (!Number.isFinite(queueId) || queueId <= 0) {
          console.error("[YOUTUBE COLA WS] Evento sin queueId/id", update);
          return current;
        }
        const index = current.findIndex((item) => getQueueId(item) === queueId);
        if (index < 0) {
          const next = { ...update, id: queueId, queueId, estado: update.estado || update.status };
          console.info("[YOUTUBE COLA WS] Cola no existente. Insertando", { queueId });
          return sortQueue([next, ...current]);
        }
        const existing = current[index];
        const nextProgress = Math.max(Number(existing.progress ?? 0), Number(update.progress ?? 0));
        const next = {
          ...existing,
          ...update,
          id: queueId,
          queueId,
          progress: update.extraido ? 100 : nextProgress,
          estado: update.estado || existing.estado || update.status,
          actualizadoEn: update.actualizadoEn || new Date().toISOString(),
        };
        const copy = [...current];
        copy[index] = next;
        return sortQueue(copy);
      });
      const queueId = getQueueId(update);
      if (Number.isFinite(queueId) && queueId > 0) {
        setQueueEvents((current) => ({
          ...current,
          [queueId]: [...(current[queueId] || []), update].slice(-100),
        }));
      }
    };
    client.activate();
    return () => { cancelled = true; void client.deactivate(); };
  }, [canalId, isOpen]);

  const handleClose = () => {
    setLocalVideoSlug(null);
    setQueuedVideo(null);
    setLocalVideoData(null);
    setLocalVideoLoading(false);
    setSuccess(false);
    setSuccessMessage("");
    setSuccessTaskId(undefined);
    setRightPanelOpen(false);
    setIsResizing(false);
    onClose();
  };

  const openLocalVideo = (slug: string) => {
    setLocalVideoSlug(slug);
    setQueuedVideo(null);
    setLocalVideoData(null);
    setSuccess(false);
    setSuccessMessage("");
    setRightPanelOpen(true);
  };

  const openQueuedVideo = (item: { slug?: string; url?: string; titulo?: string }) => {
    const slug = item.slug || (() => {
      try {
        return new URL(item.url || "").searchParams.get("v") || "";
      } catch {
        return "";
      }
    })();
    if (!slug) return;
    setQueuedVideo({ slug, title: item.titulo });
    setLocalVideoSlug(null);
    setLocalVideoData(null);
    setSuccess(false);
    setSuccessMessage("");
    setRightPanelOpen(true);
  };

  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (event: PointerEvent) => {
      const container = document.getElementById("video-extract-workspace");
      if (!container) return;
      const bounds = container.getBoundingClientRect();
      const nextWidth = ((event.clientX - bounds.left) / bounds.width) * 100;
      setLeftPanelWidth(Math.min(58, Math.max(34, nextWidth)));
    };
    const stopResizing = () => setIsResizing(false);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", stopResizing);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", stopResizing);
    };
  }, [isResizing]);

  if (!isOpen) return null;

  const handleUrlChange = (newUrl: string) => {
    setUrl(newUrl);
    const detection = detectPlatform(newUrl);
    setDetectedPlatform(detection.nombre);
    setPlatformDetected(detection.detected);
    setPlatformIcon(detection.icon);
  };

  const handleExtractMetadata = async () => {
    if (!url.trim()) {
      setError("Por favor ingresa una URL de video");
      return;
    }

    setLoading(true);
    setError("");
    setRightPanelOpen(true);

    try {
      if (detectedPlatform !== "YouTube") {
        throw new Error("El nuevo controlador actualmente solo admite YouTube");
      }

      const response = await fetch(`${getBackendApiUrl()}/videos/youtube/v2/cola`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ url: url.trim(), canalId, quality }),
      });

      const data = (await response.json()) as UploadResponse;
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Error iniciando extracción");
      }

      if (data.local && data.slug) {
        setLocalVideoSlug(data.slug);
        setSuccess(true);
        setError("Este video ya existe localmente. Puedes reproducirlo aquí.");
        return;
      }

      setSuccess(true);
      setSuccessMessage("Video añadido a la cola. Recibirás el progreso en vivo.");
      setSuccessTaskId(data.task_id || (data as UploadResponse & { queueId?: number }).queueId?.toString());
      setUrl("");
      void reloadQueueRef.current();

    } catch (err: any) {
      setError(err.message || "Error extrayendo metadata");
    } finally {
      setLoading(false);
    }
  };

  const handleValidateQueue = async (queueIds: number[]) => {
    if (queueIds.length === 0) return;
    setValidatingQueue(true);
    setError("");
    try {
      const response = await fetch(`${getBackendApiUrl()}/videos/youtube/v2/cola/procesar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ queueIds, quality }),
      });
      const data = await response.json() as { success?: boolean; message?: string; validated?: number[]; skipped?: number[] };
      if (!response.ok || !data.success) throw new Error(data.message || "No se pudo validar la descarga");
      setSuccess(true);
      setSuccessMessage(`${data.validated?.length || 0} video(s) validado(s). La descarga queda autorizada.`);
      await reloadQueueRef.current();
    } catch (err: any) {
      setError(err.message || "Error validando la descarga");
    } finally {
      setValidatingQueue(false);
    }
  };

  const handleRevalidateWithoutVideo = async () => {
    setRevalidatingQueue(true);
    setError("");
    setQueueNotification("");
    try {
      const response = await fetch(`${getBackendApiUrl()}/videos/youtube/v2/cola/revalidar-sin-video?canalId=${encodeURIComponent(canalId)}&quality=${encodeURIComponent(quality)}`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !data.success) throw new Error(data.message || "No se pudo actualizar la cola");
      setQueueNotification(data.message || "La cola fue actualizada.");
      await reloadQueueRef.current();
    } catch (err: any) {
      setError(err.message || "Error actualizando la cola");
    } finally {
      setRevalidatingQueue(false);
    }
  };

  const handleUpdateExisting = async (updateFields: string[]) => {
    setUpdating(true);
    setError("");

    try {
      const apiUrl = "/api/backend";
      
      // Determinar endpoint según plataforma
      const platform = detectedPlatform.toLowerCase();
      const updateEndpoint = platform === 'instagram'
        ? `${apiUrl}/videos/instagram/update-existing`
        : `${apiUrl}/videos/youtube/update-existing`;
      
      const response = await fetch(updateEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          videoId: duplicateData?.videoId,
          url,
          updateFields,
          redownloadVideo,
        }),
      });

      const data = (await response.json()) as UpdateResponse;

      if (!data.success) {
        throw new Error(data.message || "Error actualizando video");
      }

      setSuccess(true);
      setTimeout(() => {
        handleClose();
        setUrl("");
        setDuplicateData(null);
        setShowComparison(false);
        setSuccess(false);
      }, 2000);

    } catch (err: any) {
      setError(err.message || "Error actualizando video");
    } finally {
      setUpdating(false);
    }
  };

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  const formatNumber = (num?: number) => {
    if (!num) return "0";
    return num.toLocaleString();
  };

  // Comparison Modal
  if (showComparison && duplicateData) {
    const existingVideo = duplicateData.existing ?? {};
    const newVideo = duplicateData.new ?? {};

    return (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
        <div className="bg-surface-elevated rounded-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-surface-elevated border-b border-border p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="text-yellow-500" size={28} />
              <h2 className="text-2xl font-bold">Video Duplicado Detectado</h2>
            </div>
            <button
              onClick={() => {
                setShowComparison(false);
                setDuplicateData(null);
              }}
              className="p-2 hover:bg-surface-hover rounded-lg transition"
            >
              <X size={24} />
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
              <p className="text-yellow-500 font-medium">
                Este video ya existe en la base de datos (ID: {duplicateData.videoId})
              </p>
              <p className="text-sm text-text-secondary mt-1">
                Puedes actualizar los datos faltantes o incompletos del video existente.
              </p>
            </div>

            {duplicateData.missing_in_existing.length > 0 && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
                <h3 className="font-semibold text-red-500 mb-2">Datos Faltantes en el Video Existente:</h3>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  {duplicateData.missing_in_existing.map((field, idx) => (
                    <li key={idx} className="text-red-400">{field}</li>
                  ))}
                </ul>
              </div>
            )}

            {duplicateData.differences.length > 0 && (
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-4">
                <h3 className="font-semibold text-blue-500 mb-2">Diferencias Detectadas:</h3>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  {duplicateData.differences.map((diff, idx) => (
                    <li key={idx} className="text-blue-400">{diff}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-surface-hover rounded-lg p-4">
                <h3 className="font-semibold mb-3 text-red-400">Datos Actuales (BD)</h3>
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-text-secondary">Título:</span>
                    <p className="font-medium">{existingVideo.titulo || "(vacío)"}</p>
                  </div>
                  <div>
                    <span className="text-text-secondary">Canal:</span>
                    <p className="font-medium">{existingVideo.canal_nombre || "(sin asignar)"}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-text-secondary">Vistas:</span>
                      <p className="font-medium">{formatNumber(existingVideo.vistas_count)}</p>
                    </div>
                    <div>
                      <span className="text-text-secondary">Likes:</span>
                      <p className="font-medium">{formatNumber(existingVideo.like_count)}</p>
                    </div>
                  </div>
                  <div>
                    <span className="text-text-secondary">Duración:</span>
                    <p className="font-medium">{existingVideo.duration_seconds ? formatDuration(existingVideo.duration_seconds) : "(vacío)"}</p>
                  </div>
                </div>
              </div>

              <div className="bg-surface-hover rounded-lg p-4">
                <h3 className="font-semibold mb-3 text-green-400">Datos Nuevos</h3>
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-text-secondary">Título:</span>
                    <p className="font-medium">{newVideo.titulo || "(vacío)"}</p>
                  </div>
                  <div>
                    <span className="text-text-secondary">Canal ID:</span>
                    <p className="font-medium">{newVideo.canales_id || "(sin asignar)"}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-text-secondary">Vistas:</span>
                      <p className="font-medium">{formatNumber(newVideo.vistas_count)}</p>
                    </div>
                    <div>
                      <span className="text-text-secondary">Likes:</span>
                      <p className="font-medium">{formatNumber(newVideo.like_count)}</p>
                    </div>
                  </div>
                  <div>
                    <span className="text-text-secondary">Duración:</span>
                    <p className="font-medium">{newVideo.duration_seconds ? formatDuration(newVideo.duration_seconds) : "(vacío)"}</p>
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={20} />
                <p className="text-red-500 text-sm">{error}</p>
              </div>
            )}

            {success && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 flex items-start gap-3">
                <CheckCircle2 className="text-green-500 flex-shrink-0 mt-0.5" size={20} />
                <div className="text-green-500 text-sm">
                  <p className="font-semibold">¡Video actualizado exitosamente!</p>
                  <p className="text-xs mt-1 text-green-400">Se sincronizaron todos los datos</p>
                </div>
              </div>
            )}

            <div className="space-y-6">
              <div className={`rounded-lg p-4 ${
                duplicateData?.has_media_record 
                  ? 'bg-green-500/10 border border-green-500/30' 
                  : 'bg-yellow-500/10 border border-yellow-500/30'
              }`}>
                <div className="flex items-start gap-3">
                  {duplicateData?.has_media_record ? (
                    <CheckCircle2 className="text-green-500 flex-shrink-0 mt-0.5" size={20} />
                  ) : (
                    <AlertCircle className="text-yellow-500 flex-shrink-0 mt-0.5" size={20} />
                  )}
                  <div className="flex-1">
                    <p className="font-medium text-sm">
                      {duplicateData?.has_media_record 
                        ? 'Registros de Media Encontrados' 
                        : 'Registros de Media Creados Automáticamente'
                      }
                    </p>
                    <p className="text-xs text-text-secondary mt-1">
                      {duplicateData?.has_media_record 
                        ? 'El video ya tiene registros en las tablas media y video_media.' 
                        : 'El video no tenía registros en media/video_media. Se han creado automáticamente.'
                      }
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-surface-hover rounded-lg p-4">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={redownloadVideo}
                    onChange={(e) => setRedownloadVideo(e.target.checked)}
                    className="w-5 h-5 rounded border-border bg-surface-elevated text-primary focus:ring-2 focus:ring-primary cursor-pointer"
                    disabled={updating}
                  />
                  <div className="flex-1">
                    <p className="font-medium text-sm">Volver a descargar el archivo de video</p>
                    <p className="text-xs text-text-secondary mt-1">
                      Si está marcado, se descargará nuevamente el video. Por defecto, solo se actualizan los metadatos.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="flex gap-3 pt-4">
              <button
                onClick={() => {
                  setShowComparison(false);
                  setDuplicateData(null);
                }}
                className="flex-1 px-6 py-3 bg-surface-hover hover:bg-surface-hover/80 rounded-lg font-medium transition"
                disabled={updating}
              >
                Cancelar
              </button>
              <button
                onClick={() => handleUpdateExisting(["all"])}
                disabled={updating}
                className="flex-1 px-6 py-3 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium transition flex items-center justify-center gap-2"
              >
                {updating ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Sincronizando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={20} />
                    Sincronizar Todo
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <style>{`
        @keyframes extract-panel-enter {
          from { opacity: 0; transform: translateX(28px) scale(.985); }
          to { opacity: 1; transform: translateX(0) scale(1); }
        }
        .extract-panel-enter { animation: extract-panel-enter 520ms cubic-bezier(.22, 1, .36, 1) both; }
      `}</style>
      <div className={`flex h-[94dvh] max-h-[94vh] w-full flex-col overflow-hidden rounded-xl border border-border/70 bg-surface-elevated shadow-2xl transition-[max-width] duration-500 ${rightPanelOpen ? "max-w-[min(96vw,1400px)]" : "max-w-4xl"}`}>
        <div className="sticky top-0 z-10 shrink-0 bg-surface-elevated/95 backdrop-blur border-b border-border p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-500/10">
              <PlatformIcon className={platformDetected && detectedPlatform === 'YouTube' ? "text-red-500" : "text-blue-500"} size={20} />
            </div>
            <h2 className="truncate text-lg font-bold sm:text-xl">Extraer video</h2>
            {platformDetected && (
              <span className="hidden shrink-0 rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-400 sm:inline">
                {detectedPlatform}
              </span>
            )}
          </div>
          <button
            onClick={handleClose}
            className="shrink-0 rounded-lg p-2 transition hover:bg-surface-hover"
            type="button"
            aria-label="Cerrar extracción"
          >
            <X size={24} />
          </button>
        </div>
        <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(180px,1fr)_auto_auto_auto]">
          <div className="relative min-w-0">
            <Link2 size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              id="video-extract-url"
              type="url"
              value={url}
              onChange={(event) => handleUrlChange(event.target.value)}
              placeholder="Nueva fuente"
              className="w-full rounded-lg border border-border bg-surface-hover py-2 pl-8 pr-3 text-sm outline-none transition focus:border-yt-blue"
              disabled={loading}
            />
          </div>
          <div className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-surface-hover px-3 py-2 text-sm">
            <Zap size={15} className="text-orange-400" />
            <label className="sr-only" htmlFor="video-extract-quality">Calidad</label>
            <select
              id="video-extract-quality"
              value={quality}
              onChange={(event) => setQuality(event.target.value)}
              className="bg-transparent font-medium outline-none"
              disabled={loading || detectedPlatform !== "YouTube"}
            >
              <option value="best">Mejor</option>
              <option value="2160p">2160p</option>
              <option value="1440p">1440p</option>
              <option value="1080p">1080p</option>
              <option value="720p">720p</option>
              <option value="480p">480p</option>
              <option value="360p">360p</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleExtractMetadata}
            disabled={loading || !url.trim()}
            className="flex items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            {loading ? "Añadiendo..." : "Añadir"}
          </button>
          <button
            type="button"
            onClick={handleRevalidateWithoutVideo}
            disabled={revalidatingQueue}
            className="flex min-h-10 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-200 transition hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Cambiar a pendiente sin video"
            title="Cambiar a pendiente sin video"
          >
            {revalidatingQueue ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
          </button>
        </div>
        {queueNotification && <p className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">{queueNotification}</p>}
        </div>

        <div
          id="video-extract-workspace"
          className={`relative min-h-0 flex-1 overflow-y-auto md:overflow-hidden ${rightPanelOpen ? "md:grid md:grid-rows-[minmax(0,1fr)]" : "block"}`}
          style={rightPanelOpen ? { gridTemplateColumns: `${leftPanelWidth}% minmax(0, 1fr)` } : undefined}
        >
          <div className={`min-h-0 min-w-0 border-b border-border p-4 sm:p-5 md:border-b-0 ${rightPanelOpen ? "md:border-r" : ""}`}>
            <VideoListaCola
              queueItems={queueItems}
              queueEvents={queueEvents}
              fillAvailableHeight={rightPanelOpen}
              validating={validatingQueue}
              onValidateQueue={handleValidateQueue}
              loadingMore={queueLoadingMore}
              hasMore={queueHasMore}
              onLoadMore={() => loadMoreQueueRef.current()}
              onOpenLocal={openLocalVideo}
              onOpenQueuedVideo={openQueuedVideo}
              onRefreshQueue={() => reloadQueueRef.current()}
            />
            {error && (
              <div className="mt-4 flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/10 p-3">
                <AlertCircle className="mt-0.5 shrink-0 text-red-400" size={17} />
                <p className="text-xs text-red-300">{error}</p>
              </div>
            )}
          </div>

          {rightPanelOpen && (
            <>
              <button
                type="button"
                aria-label="Ajustar ancho de los paneles"
                title="Arrastra para ajustar el ancho"
                onPointerDown={() => setIsResizing(true)}
                className={`group absolute z-20 hidden h-full w-3 -translate-x-1/2 cursor-col-resize items-center justify-center md:flex ${isResizing ? "bg-yt-blue/10" : ""}`}
                style={{ left: `${leftPanelWidth}%` }}
              >
                <span className="h-16 w-1 rounded-full bg-border transition-colors group-hover:bg-yt-blue" />
              </button>
              <section className="extract-panel-enter min-h-0 overflow-y-auto bg-background/20 p-4 sm:p-5">
                {queuedVideo ? (
                  <VideoEncontradoInternetYoutube slug={queuedVideo.slug} title={queuedVideo.title} message="Video seleccionado de la cola." onClose={handleClose} />
                ) : localVideoSlug ? (
                  <VideoEncontradoLocalmente
                    slug={localVideoSlug}
                    data={localVideoData}
                    loading={localVideoLoading}
                    backendUrl={config.apiBaseUrl}
                    onClose={handleClose}
                  />
                ) : success ? (
                  <VideoEncontradoInternetYoutube taskId={successTaskId} message={successMessage} onClose={handleClose} />
                ) : (
                  <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-yt-blue/10 text-yt-blue">
                      <Download size={22} />
                    </div>
                    <h2 className="mt-4 text-base font-semibold">Buscando video</h2>
                    <p className="mt-1 max-w-sm text-sm text-text-secondary">Estamos preparando el resultado de la extracción.</p>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
