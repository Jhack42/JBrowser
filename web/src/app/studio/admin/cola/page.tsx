"use client";

import { useEffect, useMemo, useState, useCallback, useRef, startTransition, memo, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { DndContext, DragOverlay, closestCenter, pointerWithin, useDndContext, useDroppable, KeyboardSensor, PointerSensor, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent } from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { Client, IMessage } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { sileo } from "@/lib/sileo";
import { getApiUrl, getNginxWebSocketUrl } from "@/lib/config";
import {
  RefreshCw,
  Plus,
  ListPlus,
  Search,
  CheckCircle2,
  Clock,
  Trash2,
  Pencil,
  X,
  ExternalLink,
  ShieldCheck,
  BarChart3,
  Play,
  ClipboardCheck,
  Download,
  CheckCheck,
  ShieldAlert,
  CircleAlert,
  CircleX,
  LoaderCircle,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import Icono from "@/components/modulos/admin/cola/icono";
import VideoPopup from "@/components/modulos/admin/cola/popap";
import EditarCola from "@/components/modulos/admin/cola/editar";
import AjustesSlug from "@/components/modulos/admin/cola/pagina5/ajustes";

interface Stats {
  total: number;
  verificados: number;
  pendientes: number;
}

type QueueCategory = "porvalidar" | "proceso" | "descargado" | "bloqueados" | "errores" | "no_existen" | "papelera";

interface VideoCola {
  id: number;
  url: string;
  duracion: number | null;
  verificado: boolean;
  papelera?: boolean;
  progress?: number | null;
  etaSeconds?: number | null;
  stage?: string | null;
  stageLabel?: string | null;
  message?: string | null;
  status?: string | null;
  detalleEstado?: string | null;
  errorCode?: string | null;
  stageNumber?: number | null;
  totalStages?: number | null;
  estadoId: number | null;
  estado: string;
  creadoEn: string;
  actualizadoEn?: string | null;
  slug?: string | null;
  extraido?: boolean;
  canalId?: number | null;
  canalNombre?: string | null;
  canalSlug?: string | null;
  canalHandle?: string | null;
  canalChannelId?: string | null;
  canalUrl?: string | null;
  canalPlataformaId?: number | null;
  creadoPor?: number | null;
  actualizadoPor?: number | null;
  plataformaId?: number | null;
  esShort?: boolean | null;
  esVideo?: boolean | null;
  vistas?: number | null;
  likes?: number | null;
  comentarios?: number | null;
  titulo?: string | null;
  descripcion?: string | null;
  nombreDelCanal?: string | null;
  urlDelCanal?: string | null;
  duracionDetalle?: number | null;
  urlMiniatura?: string | null;
  consola?: string | null;
}

interface ColaActions {
  onVerify: (id: number) => void;
  onUnverify: (id: number) => void;
  onSecondChance?: (id: number) => void;
  onRetryBotCheck?: (id: number) => Promise<void>;
  onRetryAllBotChecks?: () => Promise<void>;
  onEdit: (video: VideoCola) => void;
  onDelete: (id: number) => void;
  onOpenPlayer?: (video: VideoCola) => void;
  onRestore?: (id: number) => void;
  onPurge?: (id: number) => void;
  onThumbnailError?: (id: number) => void;
    onLoadPoster?: (id: number) => Promise<void>;
  canDragVideo?: (video: VideoCola) => boolean;
}

interface BoardColumnProps extends ColaActions {
  category: QueueCategory;
  videos: VideoCola[];
  count: number;
  onSecondChanceAll?: () => void;
  secondChanceAllLoading?: boolean;
  onRetryErrorsAll?: () => void;
  retryingAllErrors?: boolean;
  onReconcileDownloadedAll?: () => void;
  reconcilingDownloadedAll?: boolean;
  loading: boolean;
  loadError?: string | null;
  refreshing: boolean;
  hasMore: boolean;
  trash?: boolean;
  onLoadMore: () => void;
  onRefresh: () => void;
}

type QueueData = Record<QueueCategory, VideoCola[]>;

const queueAllowedMoves: Record<QueueCategory, QueueCategory[]> = {
  porvalidar: ["proceso", "papelera"],
  proceso: [],
  descargado: [],
  bloqueados: ["porvalidar", "proceso", "papelera"],
  errores: [],
  no_existen: ["porvalidar", "proceso", "papelera"],
  papelera: ["porvalidar", "proceso"],
};

const queueColumnAppearance: Record<QueueCategory, { label: string; icon: LucideIcon; sectionClass: string; iconClass: string; countClass: string; refreshLabel: string; emptyText: string }> = {
  porvalidar: { label: "Por validar", icon: ClipboardCheck, sectionClass: "border-amber-500/30", iconClass: "text-amber-400", countClass: "bg-amber-500/10 text-amber-300", refreshLabel: "Recargar por validar", emptyText: "No hay elementos esperando validación." },
  proceso: { label: "Cola de extracción", icon: Download, sectionClass: "border-blue-500/30", iconClass: "text-blue-400", countClass: "bg-blue-500/10 text-blue-300", refreshLabel: "Recargar cola de extracción", emptyText: "No hay videos en la cola de extracción." },
  descargado: { label: "Descargados", icon: CheckCheck, sectionClass: "border-emerald-500/30", iconClass: "text-emerald-400", countClass: "bg-emerald-500/10 text-emerald-300", refreshLabel: "Recargar descargados", emptyText: "Todavía no hay videos descargados." },
  bloqueados: { label: "Bloqueados", icon: ShieldAlert, sectionClass: "border-orange-500/30", iconClass: "text-orange-400", countClass: "bg-orange-500/10 text-orange-300", refreshLabel: "Recargar bloqueados", emptyText: "No hay videos bloqueados o privados." },
  errores: { label: "Error", icon: CircleAlert, sectionClass: "border-red-500/30", iconClass: "text-red-400", countClass: "bg-red-500/10 text-red-300", refreshLabel: "Recargar errores", emptyText: "No hay videos con estado de error." },
  no_existen: { label: "No existen", icon: CircleX, sectionClass: "border-slate-500/30", iconClass: "text-slate-400", countClass: "bg-slate-500/10 text-slate-300", refreshLabel: "Recargar inexistentes", emptyText: "No hay videos eliminados por YouTube." },
  papelera: { label: "Papelera", icon: Trash2, sectionClass: "border-red-500/30", iconClass: "text-red-400", countClass: "bg-red-500/10 text-red-300", refreshLabel: "Recargar papelera", emptyText: "La papelera está vacía." },
};

function QueueColumn({ videos, count, onSecondChanceAll, secondChanceAllLoading, onRetryErrorsAll, retryingAllErrors, onReconcileDownloadedAll, reconcilingDownloadedAll, loading, loadError, refreshing, hasMore, onLoadMore, onRefresh, category, ...actions }: BoardColumnProps) {
  const appearance = queueColumnAppearance[category];
  const ColumnIcon = appearance.icon;
  const botCheckCount = category === "proceso" ? videos.filter((video) => video.errorCode === "YOUTUBE_BOT_CHECK").length : 0;
  const [retryingAllBotChecks, setRetryingAllBotChecks] = useState(false);

  const retryAllBotChecks = async () => {
    if (!actions.onRetryAllBotChecks) return;
    setRetryingAllBotChecks(true);
    try {
      await actions.onRetryAllBotChecks();
    } finally {
      setRetryingAllBotChecks(false);
    }
  };

  return (
    <section className={`flex min-w-0 flex-col overflow-hidden rounded-lg border bg-studio-card ${appearance.sectionClass}`}>
      <header className="flex items-center justify-between gap-2 border-b border-border px-3 py-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><ColumnIcon size={16} className={appearance.iconClass} />{appearance.label}</h2>
          {category === "proceso" && botCheckCount > 0 && <button type="button" onClick={() => void retryAllBotChecks()} disabled={retryingAllBotChecks} title="Probar ahora todos los videos en espera" className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-200 hover:border-amber-400 hover:text-amber-100 disabled:cursor-not-allowed disabled:opacity-50"><RefreshCw size={12} className={retryingAllBotChecks ? "animate-spin" : ""} />{retryingAllBotChecks ? "Iniciando pruebas..." : "Probar ahora para todos"}</button>}
          {category === "bloqueados" && <button type="button" onClick={onSecondChanceAll} disabled={secondChanceAllLoading || count === 0} title="Reencolar todos los videos bloqueados" className="inline-flex items-center gap-1 rounded-md border border-green-500/30 bg-green-500/10 px-2 py-1 text-[11px] font-medium text-green-300 hover:border-green-400 hover:text-green-200 disabled:cursor-not-allowed disabled:opacity-50"><Download size={13} className={secondChanceAllLoading ? "animate-pulse" : ""} />{secondChanceAllLoading ? "Reencolando..." : "Dar segunda oportunidad a todos"}</button>}
          {category === "errores" && <button type="button" onClick={onRetryErrorsAll} disabled={retryingAllErrors || count === 0} title="Reencolar todos los videos con estado de error" className="inline-flex items-center gap-1 rounded-md border border-green-500/30 bg-green-500/10 px-2 py-1 text-[11px] font-medium text-green-300 hover:border-green-400 hover:text-green-200 disabled:cursor-not-allowed disabled:opacity-50"><Download size={13} className={retryingAllErrors ? "animate-pulse" : ""} />{retryingAllErrors ? "Reencolando..." : "Dar segunda oportunidad a todos"}</button>}
          {category === "porvalidar" && <button type="button" onClick={onReconcileDownloadedAll} disabled={reconcilingDownloadedAll || count === 0} title="Buscar los slugs pendientes en videos y mover coincidencias a Descargados" className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-400 hover:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-50"><CheckCircle2 size={13} className={reconcilingDownloadedAll ? "animate-pulse" : ""} />{reconcilingDownloadedAll ? "Revisando slugs..." : "Verificar ya descargados"}</button>}
        </div>
        <div className="flex items-center gap-2">
          <span className={`rounded-md px-2 py-1 text-xs ${appearance.countClass}`}>{count}</span>
          <button type="button" onClick={onRefresh} disabled={refreshing} title={appearance.refreshLabel} aria-label={appearance.refreshLabel} className="rounded-md p-1.5 text-text-secondary hover:bg-studio-input hover:text-foreground disabled:opacity-50">
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </header>
      {botCheckCount > 0 && (
        <p role="status" className="flex items-start gap-2 border-b border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed text-amber-200">
          <ShieldAlert size={14} className="mt-0.5 shrink-0" />
          <span>YouTube está limitando temporalmente las solicitudes. {botCheckCount} video(s) en espera; cada tarjeta muestra la hora detectada y la próxima verificación.</span>
        </p>
      )}
      <div className="min-h-40 space-y-3 p-2">
        {loading ? <div className="flex justify-center py-10"><LoaderCircle className="animate-spin text-text-secondary" /></div> : loadError ? <p role="alert" className="px-2 py-8 text-center text-xs text-red-300">{loadError}</p> : videos.length ? <Icono videos={videos} category={category} columns={1} compact trashMode={category === "papelera"} {...actions} /> : <p className="px-2 py-8 text-center text-xs text-text-secondary">{appearance.emptyText}</p>}
      </div>
      {hasMore && <button type="button" onClick={onLoadMore} className="border-t border-border px-3 py-2 text-xs text-text-secondary hover:text-foreground">Cargar más</button>}
    </section>
  );
}

function QueueDropTarget({ category, children }: { category: QueueCategory; children: ReactNode }) {
  const { active } = useDndContext();
  const source = active?.data.current?.category as QueueCategory | undefined;
  const isDropTarget = source !== undefined && queueAllowedMoves[source].includes(category);
  const { setNodeRef, isOver } = useDroppable({
    id: `column:${category}`,
    data: { type: "column", category },
    disabled: !isDropTarget,
  });

  return (
    <div ref={setNodeRef} className="relative min-w-0 h-full">
      {children}
      {isDropTarget && (
        <div className={`pointer-events-none absolute inset-0 rounded-lg transition-all duration-150 ${isOver ? "ring-4 ring-yt-blue/70 ring-offset-4" : "ring-2 ring-yt-blue ring-offset-2 ring-offset-studio-bg"}`} />
      )}
    </div>
  );
}

function QueueDragOverlay() {
  const { active } = useDndContext();
  const video = active?.data.current?.video as VideoCola | undefined;

  return (
    <DragOverlay dropAnimation={null}>
      {video ? (
        <div className="pointer-events-none w-[300px] rounded-lg border border-yt-blue bg-studio-card p-3 opacity-95 shadow-2xl">
          <div className="truncate text-sm font-semibold">{video.titulo || "Video sin título"}</div>
          <div className="mt-1 truncate text-xs text-text-secondary">{video.url}</div>
          <div className="mt-2 inline-flex rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-300">{video.estado}</div>
        </div>
      ) : null}
    </DragOverlay>
  );
}

const detectQueueCollisions: CollisionDetection = (args) => {
  const source = args.active.data.current?.category as QueueCategory | undefined;
  if (!source) return [];
  const collisions = args.pointerCoordinates ? pointerWithin(args) : closestCenter(args);
  return collisions.filter(({ id }) => {
    const category = args.droppableContainers.find((container) => container.id === id)?.data.current?.category as QueueCategory | undefined;
    return category !== undefined && queueAllowedMoves[source].includes(category);
  });
};

const queueCategories: { id: QueueCategory; label: string; endpoint: string }[] = [
  { id: "porvalidar", label: "Por validar", endpoint: "por-validar" },
  { id: "proceso", label: "En extracción", endpoint: "en-proceso" },
  { id: "descargado", label: "Descargados", endpoint: "descargados" },
  { id: "bloqueados", label: "Bloqueados", endpoint: "bloqueados" },
  { id: "errores", label: "Error", endpoint: "errores" },
  { id: "no_existen", label: "No existen", endpoint: "no-existen" },
  { id: "papelera", label: "Papelera", endpoint: "papelera" },
];

function buscarEnCategoria(apiUrl: string, endpoint: string, texto: string, limit: number, offset: number) {
  return fetch(`${apiUrl}/admin/cola/${endpoint}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ texto, limit, offset }),
  });
}

function getYoutubeId(url: string): string | null {
  try {
    const u = new URL(url);

    if (u.hostname.includes("youtube.com")) {
      // /shorts/ID, /live/ID, /embed/ID
      const pathMatch = u.pathname.match(/\/(shorts|live|embed)\/([^/?&]+)/);
      if (pathMatch) return pathMatch[2];

      // /watch?v=ID
      return u.searchParams.get("v");
    }

    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace("/", "");
    }

    return null;
  } catch {
    return null;
  }
}

function isYoutubeUrl(url: string): boolean {
  try {
    const normalizedUrl = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url) ? url : `https://${url}`;
    const hostname = new URL(normalizedUrl).hostname.toLowerCase();
    return hostname === "youtube.com" || hostname.endsWith(".youtube.com") || hostname === "youtu.be";
  } catch {
    return false;
  }
}

function getEmbedUrl(url: string) {
  const id = getYoutubeId(url);

  if (!id) return null;

  return `https://www.youtube.com/embed/${id}`;
}

function getYoutubeThumbnail(url: string): string | null {
  const id = getYoutubeId(url);
  if (!id) return null;
  return `https://img.youtube.com/vi/${id}/mqdefault.jpg`;
}

async function comprobarThumbnail(thumbnailUrl: string): Promise<{ status: number | null; statusText: string }> {
  try {
    const response = await fetch(thumbnailUrl, { method: "HEAD", cache: "no-store" });
    if (response.status !== 405 && response.status !== 501) {
      return { status: response.status, statusText: response.statusText };
    }
  } catch (error) {
    console.warn("HEAD falló al comprobar la miniatura; intentando GET:", error);
  }

  try {
    const response = await fetch(thumbnailUrl, { method: "GET", cache: "no-store" });
    return { status: response.status, statusText: response.statusText };
  } catch (error) {
    console.error("No se pudo comprobar la miniatura:", error);
    return { status: null, statusText: "ERROR DE RED / CORS" };
  }
}

/**
 * Componente que muestra un thumbnail estático de YouTube
 * y solo carga el iframe cuando:
 * 1. El elemento es visible en el viewport (Intersection Observer)
 * 2. El usuario hace click en el botón de play
 */
const LazyYouTubeEmbed = memo(function LazyYouTubeEmbed({
  url,
  videoId,
}: {
  url: string;
  videoId: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [shouldLoad, setShouldLoad] = useState(false);

  const embedUrl = getEmbedUrl(url);
  const thumbnailUrl = getYoutubeThumbnail(url);

  // Intersection Observer: detecta cuándo el elemento entra al viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
          observer.disconnect(); // ya no necesitamos observar
        }
      },
      { rootMargin: "200px" } // pre-cargar 200px antes de que sea visible
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!embedUrl || !thumbnailUrl) {
    return (
      <div className="h-full flex items-center justify-center text-text-secondary text-sm">
        URL inválida
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative w-full h-full">
      {shouldLoad && isVisible ? (
        // Iframe real - solo se renderiza cuando es visible Y el usuario clickeó play
        <iframe
          width="100%"
          height="100%"
          src={embedUrl}
          title={`video-${videoId}`}
          frameBorder="0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          loading="lazy"
        />
      ) : (
        // Thumbnail estática + botón play
        <button
          onClick={() => setShouldLoad(true)}
          className="relative w-full h-full group cursor-pointer bg-black"
          aria-label="Reproducir video"
        >
          {isVisible && (
            <img
              src={thumbnailUrl}
              alt={`Thumbnail video ${videoId}`}
              className="absolute inset-0 w-full h-full object-cover"
              loading="lazy"
            />
          )}
          {/* Overlay oscuro */}
          <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors" />
          {/* Botón Play */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-red-600 group-hover:bg-red-500 transition-colors flex items-center justify-center shadow-lg">
              <Play size={20} className="text-white ml-0.5" fill="white" />
            </div>
          </div>
        </button>
      )}
    </div>
  );
});

export default function ColaAdminPage() {
  const [loadingColumns, setLoadingColumns] = useState<Record<QueueCategory, boolean>>({ porvalidar: true, proceso: true, descargado: true, bloqueados: true, errores: true, no_existen: true, papelera: true });
  const [columnErrors, setColumnErrors] = useState<Partial<Record<QueueCategory, string>>>({});
  const [queueData, setQueueData] = useState<QueueData>({ porvalidar: [], proceso: [], descargado: [], bloqueados: [], errores: [], no_existen: [], papelera: [] });
  const [queueTotals, setQueueTotals] = useState<Record<QueueCategory, number>>({ porvalidar: 0, proceso: 0, descargado: 0, bloqueados: 0, errores: 0, no_existen: 0, papelera: 0 });
  const [refreshingColumns, setRefreshingColumns] = useState<Partial<Record<QueueCategory, boolean>>>({});
  const [stats, setStats] = useState<Stats>({
    total: 0,
    verificados: 0,
    pendientes: 0,
  });
  const [search, setSearch] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState("todos");
  const [urlNueva, setUrlNueva] = useState("");
  const [urlsMasivas, setUrlsMasivas] = useState("");
  const [modalEditar, setModalEditar] = useState(false);
  const [videoEditando, setVideoEditando] = useState<VideoCola | null>(null);
  const [urlEditar, setUrlEditar] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [creatingVideo, setCreatingVideo] = useState(false);
  const [slugSettingsOpen, setSlugSettingsOpen] = useState(false);
  const [retryingAllBlocked, setRetryingAllBlocked] = useState(false);
  const [retryingAllErrors, setRetryingAllErrors] = useState(false);
  const [reconcilingDownloadedSlugs, setReconcilingDownloadedSlugs] = useState(false);
  const [videoReproduciendo, setVideoReproduciendo] = useState<VideoCola | null>(null);
  const queueLoadSequence = useRef(0);
  const draggingVideo = useRef<{ id: number; source: QueueCategory } | null>(null);
  const movingUnavailableVideos = useRef(new Set<number>());
  const scannedThumbnailVideos = useRef(new Set<number>());
  const [options, setOptions] = useState<{ canales: { id: number; nombre: string }[]; estados: { id: number; nombre: string }[] }>({ canales: [], estados: [] });
  const dragSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const apiUrl = getApiUrl();

  const cargarColumnas = useCallback(async () => {
    const requestId = ++queueLoadSequence.current;
    setQueueData({ porvalidar: [], proceso: [], descargado: [], bloqueados: [], errores: [], no_existen: [], papelera: [] });
    setQueueTotals({ porvalidar: 0, proceso: 0, descargado: 0, bloqueados: 0, errores: 0, no_existen: 0, papelera: 0 });
    setLoadingColumns({ porvalidar: true, proceso: true, descargado: true, bloqueados: true, errores: true, no_existen: true, papelera: true });
    setColumnErrors({});

    await Promise.all(queueCategories.map(async ({ id, endpoint }) => {
      try {
        const response = await buscarEnCategoria(apiUrl, endpoint, searchQuery, 50, 0);
        if (!response.ok) throw new Error(`No se pudo buscar en ${endpoint}`);
        const json = await response.json() as { data?: VideoCola[]; total?: number };
        if (requestId !== queueLoadSequence.current) return;
        startTransition(() => {
          setQueueData((current) => ({ ...current, [id]: json.data ?? [] }));
          setQueueTotals((current) => ({ ...current, [id]: json.total ?? 0 }));
        });
      } catch (error) {
        console.error(`Error buscando en ${endpoint}:`, error);
        if (requestId === queueLoadSequence.current) {
          setColumnErrors((current) => ({ ...current, [id]: `No se pudo buscar en ${queueColumnAppearance[id].label}.` }));
        }
      } finally {
        if (requestId === queueLoadSequence.current) {
          setLoadingColumns((current) => ({ ...current, [id]: false }));
        }
      }
    }));
  }, [apiUrl, searchQuery]);

  const channelIds = useMemo(() => options.canales.map((channel) => channel.id), [options.canales]);

  useEffect(() => {
    if (channelIds.length === 0) return;
    const client = new Client({
      webSocketFactory: () => new SockJS(getNginxWebSocketUrl() ?? ""),
      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      onConnect: () => {
        channelIds.forEach((channelId) => {
          client.subscribe(`/topic/youtube/cola/${channelId}`, (message: IMessage) => {
            try {
              const event = JSON.parse(message.body) as Partial<VideoCola> & { queueId?: number; id?: number; canalId?: number; error_code?: string | null; eta_seconds?: number | null };
              const queueId = Number(event.queueId ?? event.id);
              if (!Number.isFinite(queueId) || queueId <= 0) return;
              setQueueData((current) => {
                let found = false;
                const next = { ...current };
                queueCategories.forEach(({ id }) => {
                  next[id] = current[id].map((video) => {
                    if (video.id !== queueId) return video;
                    found = true;
                    const logLine = event.message ? `${event.stage ? `[${event.stage}] ` : ""}${event.message}` : "";
                    const consola = logLine ? `${video.consola ? `${video.consola}\n` : ""}${logLine}`.split("\n").slice(-200).join("\n") : video.consola;
                    return {
                      ...video,
                      estado: event.estado ?? video.estado,
                      extraido: event.extraido ?? video.extraido,
                      progress: event.progress ?? video.progress,
                      etaSeconds: event.etaSeconds !== undefined ? event.etaSeconds : event.eta_seconds !== undefined ? event.eta_seconds : video.etaSeconds,
                      stage: event.stage ?? video.stage,
                      stageLabel: event.stageLabel ?? video.stageLabel,
                      message: event.message ?? video.message,
                      status: event.status ?? video.status,
                      detalleEstado: event.detalleEstado ?? video.detalleEstado,
                      errorCode: event.errorCode === null || event.error_code === null ? null : event.errorCode ?? event.error_code ?? video.errorCode,
                      stageNumber: event.stageNumber ?? video.stageNumber,
                      totalStages: event.totalStages ?? video.totalStages,
                      actualizadoEn: event.actualizadoEn ?? video.actualizadoEn,
                      consola,
                    };
                  });
                });
                return found ? next : current;
              });
              if (event.stage === "backend_registered" || event.status === "completed" || event.status === "error") {
                void cargarColumnas();
              }
            } catch (error) {
              console.error("Evento WebSocket de cola inválido:", error);
            }
          });
        });
      },
      onStompError: (frame) => console.error("Error STOMP de la cola admin:", frame.headers["message"]),
      onWebSocketError: (event) => console.error("Error WebSocket de la cola admin:", event),
    });
    client.activate();
    return () => { void client.deactivate(); };
  }, [apiUrl, channelIds, cargarColumnas]);

  const cargarMas = async (category: QueueCategory) => {
    const endpoint = queueCategories.find((item) => item.id === category)?.endpoint;
    if (!endpoint) return;
    const offset = queueData[category].length;
    try {
      const response = await buscarEnCategoria(apiUrl, endpoint, searchQuery, 50, offset);
      if (!response.ok) throw new Error(`No se pudo cargar ${endpoint}`);
      const json = await response.json() as { data?: VideoCola[]; total?: number };
      setQueueData((current) => ({ ...current, [category]: [...current[category], ...(json.data ?? [])] }));
      setQueueTotals((current) => ({ ...current, [category]: json.total ?? current[category] }));
    } catch (error) {
      console.error("Error cargando más videos:", error);
    }
  };

  const refrescarColumna = async (category: QueueCategory) => {
    const endpoint = queueCategories.find((item) => item.id === category)?.endpoint;
    if (!endpoint) return;
    setRefreshingColumns((current) => ({ ...current, [category]: true }));
    try {
      const response = await buscarEnCategoria(apiUrl, endpoint, searchQuery, 50, 0);
      if (!response.ok) throw new Error(`No se pudo actualizar ${endpoint}`);
      const json = await response.json() as { data?: VideoCola[]; total?: number };
      setQueueData((current) => ({ ...current, [category]: json.data ?? [] }));
      setQueueTotals((current) => ({ ...current, [category]: json.total ?? 0 }));
    } catch (error) {
      console.error(`Error actualizando ${endpoint}:`, error);
    } finally {
      setRefreshingColumns((current) => ({ ...current, [category]: false }));
    }
  };

  const cargarOpciones = useCallback(async () => {
    try {
      const response = await fetch(`${apiUrl}/admin/cola/opciones`, { credentials: "include" });
      const json: any = await response.json();
      setOptions({ canales: json.canales ?? [], estados: json.estados ?? [] });
    } catch (error) { console.error("Error cargando opciones de cola:", error); }
  }, [apiUrl]);

  const cargarStats = useCallback(async () => {
    try {
      const response = await fetch(`${apiUrl}/admin/cola/stats`, {
        credentials: "include",
      });

      const json: any = await response.json();

      startTransition(() => {
        setStats({
          total: json.total ?? 0,
          verificados: json.verificados ?? 0,
          pendientes: json.pendientes ?? 0,
        });
      });
    } catch (error) {
      console.error("Error cargando stats:", error);
    }
  }, [apiUrl]);

  const cargarTodo = useCallback(async () => {
    await Promise.all([cargarColumnas(), cargarStats(), cargarOpciones()]);
  }, [cargarColumnas, cargarStats, cargarOpciones]);

  const refrescar = async () => {
    setRefreshing(true);
    await Promise.all([cargarColumnas(), cargarStats(), cargarOpciones()]);
    setRefreshing(false);
  };

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const crearVideo = async () => {
    if (!urlNueva.trim() || creatingVideo) return;

    const url = urlNueva.trim();
    setCreatingVideo(true);
    try {
      const response = await fetch(`${apiUrl}/admin/cola/crear`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url }),
      });
      const json = await response.json() as { success: boolean; message?: string; id?: number; yaExistia?: boolean };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudo registrar la URL");

      setUrlNueva("");
      await cargarTodo();
      sileo.success({ title: json.message || "URL registrada correctamente" });
      if (json.id && !json.yaExistia && !isYoutubeUrl(url)) {
        void cargarPoster(json.id).catch((error) => {
          console.warn("El video se registró, pero no se pudo cargar su póster:", error);
          sileo.warning({ title: "Video registrado; no se pudo cargar el póster. Puedes intentarlo desde la tarjeta." });
        });
      }
    } catch (error) {
      console.error(error);
      sileo.error({ title: error instanceof Error ? error.message : "No se pudo registrar la URL" });
    } finally {
      setCreatingVideo(false);
    }
  };

  const crearBatch = async () => {
    const urls = urlsMasivas
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);

    if (!urls.length) return;

    try {
      await fetch(`${apiUrl}/admin/cola/crear-batch`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ urls }),
      });

      setUrlsMasivas("");
      await cargarTodo();
    } catch (error) {
      console.error(error);
    }
  };

  const verificar = async (id: number) => {
    const video = queueData.porvalidar.find((item) => item.id === id);
    const yaEstabaEnProceso = queueData.proceso.some((item) => item.id === id);
    if (!video) return;

    const actualizarCola = (revertir = false) => {
      const update = () => {
        setQueueData((current) => revertir
          ? {
              ...current,
              porvalidar: current.porvalidar.some((item) => item.id === id) ? current.porvalidar : [video, ...current.porvalidar],
              proceso: current.proceso.filter((item) => item.id !== id),
            }
          : {
              ...current,
              porvalidar: current.porvalidar.filter((item) => item.id !== id),
              proceso: [
                { ...video, verificado: true, estado: "PROCESANDO", status: "processing", stage: "queued", stageLabel: "En cola de extracción", progress: 0 },
                ...current.proceso.filter((item) => item.id !== id),
              ],
            });
        setQueueTotals((current) => ({
          ...current,
          porvalidar: Math.max(0, current.porvalidar + (revertir ? 1 : -1)),
          proceso: Math.max(0, current.proceso + (revertir ? (yaEstabaEnProceso ? 0 : -1) : (yaEstabaEnProceso ? 0 : 1))),
        }));
        setStats((current) => ({
          ...current,
          pendientes: Math.max(0, current.pendientes + (revertir ? 1 : -1)),
          verificados: Math.max(0, current.verificados + (revertir ? -1 : 1)),
        }));
      };
      const transitionDocument = document as Document & { startViewTransition?: (callback: () => void) => unknown };
      if (transitionDocument.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        transitionDocument.startViewTransition(() => flushSync(update));
      } else {
        update();
      }
    };

    actualizarCola();
    try {
      const response = await fetch(`${apiUrl}/videos/youtube/v2/cola/procesar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueIds: [id], quality: "1080p" }),
      });
      const json = (await response.json()) as { success: boolean; message?: string; validated?: number[]; completed?: number[]; skipped?: number[]; skippedReasons?: Array<{ queueId: number; reason: string }> };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudo iniciar la extracción");
      if (!json.validated?.includes(id)) {
        if (!json.completed?.includes(id)) actualizarCola(true);
        await Promise.all([cargarColumnas(), cargarStats()]);
        if (!json.completed?.includes(id)) {
          const reason = json.skippedReasons?.find((item) => item.queueId === id)?.reason;
          sileo.warning({ title: reason || json.message || "El backend no aceptó este registro para extracción." });
        }
        return;
      }
      void cargarStats();
    } catch (error) {
      actualizarCola(true);
      console.error(error);
    }
  };

  const desverificar = async (id: number) => {
    try {
      await fetch(`${apiUrl}/admin/cola/desverificar/${id}`, {
        method: "PUT",
        credentials: "include",
      });

      await cargarTodo();
    } catch (error) {
      console.error(error);
    }
  };

  const moverPapelera = async (id: number) => {
    const ok = confirm("¿Deseas mover este registro a la papelera?");
    if (!ok) return;

    try {
      await fetch(`${apiUrl}/admin/cola/eliminar/${id}`, {
        method: "DELETE",
        credentials: "include",
      });

      await cargarTodo();
    } catch (error) {
      console.error(error);
    }
  };

  const moverVideo = async (id: number, destino: QueueCategory, sourceCategory?: QueueCategory) => {
    const dragged = draggingVideo.current;
    const source = sourceCategory ?? dragged?.source;
    if (!source || (dragged && dragged.id !== id) || !queueAllowedMoves[source].includes(destino)) return;
    const video = queueData[source].find((item) => item.id === id);
    if (!video) return;

    const movedVideo: VideoCola = destino === "papelera"
      ? { ...video, papelera: true }
      : {
          ...video,
          papelera: false,
          verificado: destino === "proceso",
          extraido: false,
          estado: "PENDIENTE",
          estadoId: options.estados.find((state) => state.nombre.trim().toUpperCase() === "PENDIENTE")?.id ?? video.estadoId,
          detalleEstado: null,
          status: destino === "proceso" ? "queued" : null,
          stage: destino === "proceso" ? "queued" : null,
          stageLabel: destino === "proceso" ? "En cola de extracción" : "Pendiente de validación",
          progress: destino === "proceso" ? 0 : null,
          message: null,
        };

    const updateOptimistically = (revertir = false) => {
      const update = () => {
        setQueueData((current) => revertir
          ? {
              ...current,
              [source]: current[source].some((item) => item.id === id)
                ? current[source]
                : [video, ...current[source]],
              [destino]: current[destino].filter((item) => item.id !== id),
            }
          : {
              ...current,
              [source]: current[source].filter((item) => item.id !== id),
              [destino]: [movedVideo, ...current[destino].filter((item) => item.id !== id)],
            });
        setQueueTotals((current) => ({
          ...current,
          [source]: Math.max(0, current[source] + (revertir ? 1 : -1)),
          [destino]: Math.max(0, current[destino] + (revertir ? -1 : 1)),
        }));
      };
      const transitionDocument = document as Document & { startViewTransition?: (callback: () => void) => unknown };
      if (transitionDocument.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        transitionDocument.startViewTransition(() => flushSync(update));
      } else {
        update();
      }
    };

    updateOptimistically();
    let persisted = false;
    try {
      const destination = destino === "porvalidar" ? "por-validar" : destino === "proceso" ? "en-proceso" : "papelera";
      const moveAction = source === "bloqueados" && destino === "proceso" ? "segunda-oportunidad" : "mover";
      const response = await fetch(`${apiUrl}/admin/cola/${moveAction}/${id}`, {
        method: "PUT",
        credentials: "include",
        ...(moveAction === "mover" ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ destino: destination }),
        } : {}),
      });
      const json = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudo mover el video");
      persisted = true;

      if (destino === "proceso") {
        const processResponse = await fetch(`${apiUrl}/videos/youtube/v2/cola/procesar`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ queueIds: [id], quality: "1080p" }),
        });
        const processJson = await processResponse.json() as { success: boolean; message?: string };
        if (!processResponse.ok || !processJson.success) {
          throw new Error(processJson.message || "El video se movió, pero no se pudo iniciar la extracción");
        }
      }
      void cargarStats();
    } catch (error) {
      if (!persisted) updateOptimistically(true);
      console.error(error);
      sileo.error({ title: error instanceof Error ? error.message : "No se pudo completar el movimiento" });
    }
  };

  const darSegundaOportunidadATodos = async () => {
    if (retryingAllBlocked || queueTotals.bloqueados === 0) return;
    if (!window.confirm(`¿Dar una segunda oportunidad a los ${queueTotals.bloqueados} videos bloqueados y enviarlos a extracción?`)) return;

    setRetryingAllBlocked(true);
    try {
      const response = await fetch(`${apiUrl}/admin/cola/segunda-oportunidad`, {
        method: "PUT",
        credentials: "include",
      });
      const json = await response.json() as { success: boolean; ids?: number[]; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudieron reencolar los videos bloqueados");

      const ids = json.ids ?? [];
      if (!ids.length) {
        sileo.info({ title: "No hay videos bloqueados pendientes que se puedan reencolar." });
        return;
      }

      const processResponse = await fetch(`${apiUrl}/videos/youtube/v2/cola/procesar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueIds: ids, quality: "1080p" }),
      });
      const processJson = await processResponse.json() as { success: boolean; message?: string };
      if (!processResponse.ok || !processJson.success) {
        throw new Error(processJson.message || "Los videos fueron reencolados, pero no se pudo iniciar la extracción");
      }
      await cargarColumnas();
      void cargarStats();
    } catch (error) {
      console.error(error);
      await cargarColumnas();
      void cargarStats();
      sileo.error({ title: error instanceof Error ? error.message : "No se pudo completar la segunda oportunidad" });
    } finally {
      setRetryingAllBlocked(false);
    }
  };

  const darSegundaOportunidadErrores = async () => {
    if (retryingAllErrors || queueTotals.errores === 0) return;
    if (!window.confirm(`¿Reintentar los ${queueTotals.errores} videos con estado ERROR y enviarlos a extracción?`)) return;

    setRetryingAllErrors(true);
    try {
      const response = await fetch(`${apiUrl}/admin/cola/segunda-oportunidad-errores`, {
        method: "PUT",
        credentials: "include",
      });
      const json = await response.json() as { success: boolean; ids?: number[]; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudieron reencolar los videos con error");

      const ids = json.ids ?? [];
      if (!ids.length) {
        sileo.info({ title: "No hay videos con error pendientes que se puedan reintentar." });
        return;
      }

      const processResponse = await fetch(`${apiUrl}/videos/youtube/v2/cola/procesar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueIds: ids, quality: "1080p" }),
      });
      const processJson = await processResponse.json() as { success: boolean; message?: string };
      if (!processResponse.ok || !processJson.success) throw new Error(processJson.message || "Los errores se reencolaron, pero no se pudo iniciar la extracción");
      await cargarColumnas();
      void cargarStats();
    } catch (error) {
      console.error(error);
      await cargarColumnas();
      void cargarStats();
      sileo.error({ title: error instanceof Error ? error.message : "No se pudo reintentar los videos con error" });
    } finally {
      setRetryingAllErrors(false);
    }
  };

  const verificarSlugsYaDescargados = async () => {
    if (reconcilingDownloadedSlugs || queueTotals.porvalidar === 0) return;
    if (!window.confirm(`¿Buscar los ${queueTotals.porvalidar} videos por validar en la tabla videos y mover las coincidencias a Descargados?`)) return;

    setReconcilingDownloadedSlugs(true);
    try {
      const response = await fetch(`${apiUrl}/admin/cola/revisar-descargados`, {
        method: "PUT",
        credentials: "include",
      });
      const json = await response.json() as { success: boolean; total?: number; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudieron revisar los slugs");

      await cargarColumnas();
      void cargarStats();
      if (json.total) {
        sileo.success({ title: `${json.total} video(s) ya existían en videos y se movieron a Descargados.` });
      } else {
        sileo.info({ title: "No se encontraron slugs de Por validar en la tabla videos." });
      }
    } catch (error) {
      console.error(error);
      sileo.error({ title: error instanceof Error ? error.message : "No se pudieron revisar los slugs" });
    } finally {
      setReconcilingDownloadedSlugs(false);
    }
  };

  const marcarMiniaturaInexistente = useCallback(async (id: number, source: QueueCategory, thumbnailConfirmed = false) => {
    if (!["porvalidar", "bloqueados", "papelera"].includes(source) || movingUnavailableVideos.current.has(id)) return;
    const video = queueData[source].find((item) => item.id === id);
    if (!video) return;
    movingUnavailableVideos.current.add(id);

    try {
      if (!thumbnailConfirmed) {
        const videoId = getYoutubeId(video.url);
        const thumbnailUrl = video.urlMiniatura || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null);
        if (!thumbnailUrl) return;

        const thumbnailCheck = await comprobarThumbnail(thumbnailUrl);
        if (thumbnailCheck.status !== 404) {
          console.info(`La miniatura del video ${id} no respondió 404:`, thumbnailCheck.status, thumbnailCheck.statusText);
          return;
        }
      }

      const response = await fetch(`${apiUrl}/admin/cola/mover/${id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destino: "no-existen" }),
      });
      const json = await response.json() as { success: boolean; message?: string };
      if (!response.ok || !json.success) throw new Error(json.message || "No se pudo marcar el video como inexistente");

      setQueueData((current) => ({
        ...current,
        [source]: current[source].filter((item) => item.id !== id),
        no_existen: [{ ...video, papelera: false, estado: "NO_EXISTE", detalleEstado: "La miniatura de YouTube no está disponible." }, ...current.no_existen.filter((item) => item.id !== id)],
      }));
      setQueueTotals((current) => ({
        ...current,
        [source]: Math.max(0, current[source] - 1),
        no_existen: current.no_existen + (queueData.no_existen.some((item) => item.id === id) ? 0 : 1),
      }));
      void cargarStats();
    } catch (error) {
      console.error(`No se pudo mover el video ${id} a No existen:`, error);
    } finally {
      movingUnavailableVideos.current.delete(id);
    }
  }, [apiUrl, cargarStats, queueData]);

  useEffect(() => {
    const columns: { category: QueueCategory; videos: VideoCola[] }[] = [
      { category: "porvalidar", videos: queueData.porvalidar },
      { category: "bloqueados", videos: queueData.bloqueados },
      { category: "papelera", videos: queueData.papelera },
    ];

    columns.forEach(({ category, videos }) => {
      videos.forEach((video) => {
        if (scannedThumbnailVideos.current.has(video.id)) return;
        scannedThumbnailVideos.current.add(video.id);

        const videoId = getYoutubeId(video.url);
        if (!videoId) return;
        const thumbnailUrl = video.urlMiniatura || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        void comprobarThumbnail(thumbnailUrl).then((result) => {
          if (result.status === 404) {
            void marcarMiniaturaInexistente(video.id, category, true);
          }
        });
      });
    });
  }, [queueData.porvalidar, queueData.bloqueados, queueData.papelera, marcarMiniaturaInexistente]);

  const restaurar = async (id: number) => {
    try {
      await fetch(`${apiUrl}/admin/cola/restaurar/${id}`, { method: "PUT", credentials: "include" });
      await cargarTodo();
    } catch (error) {
      console.error(error);
    }
  };

  const eliminarDefinitivamente = async (id: number) => {
    if (!confirm("Este registro se eliminará definitivamente. ¿Continuar?")) return;
    try {
      await fetch(`${apiUrl}/admin/cola/eliminar-definitivo/${id}`, { method: "DELETE", credentials: "include" });
      await cargarTodo();
    } catch (error) {
      console.error(error);
    }
  };

  const abrirEditor = (video: VideoCola) => {
    setVideoEditando(video);
    setUrlEditar(video.url);
    setModalEditar(true);
  };

  const cerrarEditor = () => {
    setModalEditar(false);
    setVideoEditando(null);
    setUrlEditar("");
  };

  const formFromVideo = (video: VideoCola) => ({
    url: video.url ?? "", duracion: video.duracion?.toString() ?? "", canalesId: video.canalId?.toString() ?? "",
    estadoId: video.estadoId?.toString() ?? "", slug: video.slug ?? "", extraido: video.extraido === true,
    verificado: video.verificado === true, plataformaId: video.plataformaId?.toString() ?? "", esShort: video.esShort === true,
    esVideo: video.esVideo !== false, vistas: video.vistas?.toString() ?? "", likes: video.likes?.toString() ?? "",
    comentarios: video.comentarios?.toString() ?? "", titulo: video.titulo ?? "", descripcion: video.descripcion ?? "",
    nombreDelCanal: video.nombreDelCanal ?? "", urlDelCanal: video.urlDelCanal ?? "", duracionDetalle: video.duracionDetalle?.toString() ?? "",
    urlMiniatura: video.urlMiniatura ?? "",
  });

  const guardarEdicion = async () => {
    if (!videoEditando) return;

    try {
      await fetch(`${apiUrl}/admin/cola/editar/${videoEditando.id}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          url: urlEditar,
        }),
      });

      cerrarEditor();
      await cargarTodo();
    } catch (error) {
      console.error(error);
    }
  };

  const videosPorColumna = useMemo(() => {
    const filtrar = (videos: VideoCola[]) => videos.filter((video) => {
      const matchesChannel = channelFilter === "todos" || String(video.canalId ?? "") === channelFilter;
      return matchesChannel;
    });
    return {
      porvalidar: filtrar(queueData.porvalidar),
      proceso: filtrar(queueData.proceso),
      descargado: filtrar(queueData.descargado),
      bloqueados: filtrar(queueData.bloqueados),
      errores: filtrar(queueData.errores),
      no_existen: filtrar(queueData.no_existen),
      papelera: filtrar(queueData.papelera),
    };
  }, [queueData, channelFilter]);

  const probarBotCheck = async (id: number) => {
    try {
      const response = await fetch(`${apiUrl}/videos/youtube/v2/cola/probar-bot-check/${id}`, {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message || "No se pudo probar el acceso a YouTube");
      await cargarColumnas();
    } catch (error) {
      sileo.error({ title: error instanceof Error ? error.message : "No se pudo probar el acceso a YouTube" });
    }
  };

  const probarTodosBotChecks = async () => {
    try {
      const response = await fetch(`${apiUrl}/videos/youtube/v2/cola/probar-bot-check`, {
        method: "POST",
        credentials: "include",
      });
      const result = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !result.success) throw new Error(result.message || "No se pudieron iniciar las comprobaciones");
      await cargarColumnas();
      sileo.success({ title: result.message || "Se iniciaron las comprobaciones pendientes." });
    } catch (error) {
      sileo.error({ title: error instanceof Error ? error.message : "No se pudieron iniciar las comprobaciones" });
    }
  };

  const cargarPoster = async (id: number, forzar = false) => {
    const response = await fetch(`${apiUrl}/admin/cola/cargar-poster/${id}${forzar ? "?forzar=true" : ""}`, {
      method: "POST",
      credentials: "include",
    });
    const result = await response.json() as { success?: boolean; message?: string; url?: string; urlMiniatura?: string };
    if (!response.ok || !result.success || !result.urlMiniatura) {
      throw new Error(result.message || "No se pudo cargar el póster");
    }
    setQueueData((current) => {
      const next = { ...current };
      queueCategories.forEach(({ id: category }) => {
        next[category] = current[category].map((video) => video.id === id
          ? { ...video, url: result.url || video.url, urlMiniatura: result.urlMiniatura }
          : video);
      });
      return next;
    });
  };

  const accionesColumna = {
    onVerify: verificar,
    onUnverify: desverificar,
    onSecondChance: (id: number) => void moverVideo(id, "proceso", "bloqueados"),
    onRetryBotCheck: probarBotCheck,
    onRetryAllBotChecks: probarTodosBotChecks,
    onSecondChanceAll: darSegundaOportunidadATodos,
    secondChanceAllLoading: retryingAllBlocked,
    onRetryErrorsAll: darSegundaOportunidadErrores,
    retryingAllErrors,
    onReconcileDownloadedAll: verificarSlugsYaDescargados,
    reconcilingDownloadedAll: reconcilingDownloadedSlugs,
    onEdit: abrirEditor,
    onDelete: moverPapelera,
    onOpenPlayer: setVideoReproduciendo,
      onLoadPoster: (id: number) => cargarPoster(id, true),
    onRestore: restaurar,
    onPurge: eliminarDefinitivamente,
  };

  const propsColumna = (category: QueueCategory): BoardColumnProps => ({
    category,
    videos: videosPorColumna[category],
    count: queueTotals[category],
    loading: loadingColumns[category],
    loadError: columnErrors[category],
    refreshing: refreshingColumns[category] ?? false,
    hasMore: queueData[category].length < queueTotals[category],
    onLoadMore: () => cargarMas(category),
    onRefresh: () => refrescarColumna(category),
    trash: category === "papelera",
    canDragVideo: (video) => queueAllowedMoves[category].length > 0 && video.extraido !== true,
    onThumbnailError: ["porvalidar", "bloqueados", "papelera"].includes(category)
      ? (id) => void marcarMiniaturaInexistente(id, category)
      : undefined,
    ...accionesColumna,
  });

  const iniciarArrastre = ({ active }: DragStartEvent) => {
    const data = active.data.current as { videoId?: number; category?: QueueCategory } | undefined;
    if (data?.videoId && data.category) draggingVideo.current = { id: data.videoId, source: data.category };
  };

  const terminarArrastre = ({ active, over }: DragEndEvent) => {
    const data = active.data.current as { videoId?: number; category?: QueueCategory } | undefined;
    const destino = over?.data.current?.category as QueueCategory | undefined;
    if (data?.videoId && data.category && destino && queueAllowedMoves[data.category].includes(destino)) {
      void moverVideo(data.videoId, destino);
    }
    draggingVideo.current = null;
  };

  const cancelarArrastre = () => {
    draggingVideo.current = null;
  };

  return (
    <div className="min-h-screen bg-studio-bg text-foreground px-3 py-4 sm:px-6 sm:py-6">
      <div className="mx-auto w-full max-w-[1600px]">
        
        {/* Header */}
        <header className="mb-5 sm:mb-7">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-col gap-1 sm:gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                Cola de Descarga
              </h1>
              <p className="text-sm sm:text-base text-text-secondary">
                Gestión de videos pendientes de extracción
              </p>
            </div>

            <button
              onClick={refrescar}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-sm font-medium disabled:opacity-50"
              title="Refrescar datos"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />
              Refrescar
            </button>
          </div>
        </header>

        {/* Estadísticas */}
        <section className="grid grid-cols-3 gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-2 mb-1">
              <BarChart3 size={16} className="text-blue-400" />
              <div className="text-xl sm:text-2xl font-bold leading-none">
                {stats.total}
              </div>
            </div>
            <div className="text-xs sm:text-sm text-text-secondary">Total</div>
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-2 mb-1">
              <CheckCircle2 size={16} className="text-green-400" />
              <div className="text-xl sm:text-2xl font-bold text-green-400 leading-none">
                {stats.verificados}
              </div>
            </div>
            <div className="text-xs sm:text-sm text-text-secondary">
              Verificados
            </div>
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="flex items-center gap-2 mb-1">
              <Clock size={16} className="text-orange-400" />
              <div className="text-xl sm:text-2xl font-bold text-orange-400 leading-none">
                {stats.pendientes}
              </div>
            </div>
            <div className="text-xs sm:text-sm text-text-secondary">
              Pendientes
            </div>
          </div>
        </section>

        {/* Registrar URL individual */}
        <section className="bg-studio-card rounded-xl p-4 sm:p-5 mb-3 sm:mb-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-base sm:text-lg font-medium flex items-center gap-2">
              <Plus size={18} />
              Registrar URL
            </h2>
            <button type="button" onClick={() => setSlugSettingsOpen(true)} title="Configurar extracción de slug" className="inline-flex shrink-0 items-center gap-1.5 rounded border border-border/70 bg-studio-input px-2.5 py-2 text-xs text-text-secondary hover:border-yt-blue hover:text-yt-blue">
              <Settings2 size={15} />
              <span className="hidden sm:inline">Ajustes de slug</span>
            </button>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={urlNueva}
              onChange={(e) => setUrlNueva(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void crearVideo();
              }}
              className="flex-1 bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue"
              placeholder="https://youtube.com/watch?v=..."
            />
            <button
              type="button"
              onClick={() => void crearVideo()}
              disabled={!urlNueva.trim() || creatingVideo}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-yt-blue text-white hover:bg-yt-blue/90 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {creatingVideo ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}
              {creatingVideo ? "Registrando..." : "Registrar"}
            </button>
          </div>
        </section>

        {/* Registro Masivo */}
        <section className="bg-studio-card rounded-xl p-4 sm:p-5 mb-5 sm:mb-6">
          <h2 className="text-base sm:text-lg font-medium mb-3 flex items-center gap-2">
            <ListPlus size={18} />
            Registro Masivo
          </h2>
          <textarea
            rows={5}
            value={urlsMasivas}
            onChange={(e) => setUrlsMasivas(e.target.value)}
            className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue resize-y mb-2"
            placeholder="Una URL por línea..."
          />
          <button
            onClick={crearBatch}
            disabled={!urlsMasivas.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ListPlus size={16} />
            Registrar Lote
          </button>
        </section>

        {/* Barra de búsqueda */}
        <section className="bg-studio-card rounded-lg p-4 sm:p-5 mb-5 sm:mb-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                const termino = search.trim();
                if (termino === searchQuery) void cargarColumnas();
                else setSearchQuery(termino);
              }}
              className="flex min-w-0 flex-1 gap-2"
            >
              <div className="relative min-w-0 flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full bg-studio-input border border-border/70 rounded-lg pl-9 pr-3 py-2.5 text-sm outline-none focus:border-yt-blue"
                  placeholder="Buscar por nombre, slug o URL original..."
                />
              </div>
              <button type="submit" title="Buscar en todas las columnas" aria-label="Buscar en todas las columnas" className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border/70 bg-studio-input px-3 py-2.5 text-sm hover:border-yt-blue hover:text-yt-blue">
                <Search size={16} />
                <span className="hidden sm:inline">Buscar</span>
              </button>
            </form>
            <select value={channelFilter} onChange={(e) => setChannelFilter(e.target.value)} className="bg-studio-input border border-border/70 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue" aria-label="Filtrar por canal de plataforma">
              <option value="todos">Todos: canal</option>
              {options.canales.map((channel) => <option key={channel.id} value={channel.id}>{channel.nombre}</option>)}
            </select>
          </div>
        </section>

        <DndContext sensors={dragSensors} collisionDetection={detectQueueCollisions} onDragStart={iniciarArrastre} onDragCancel={cancelarArrastre} onDragEnd={terminarArrastre}>
          <div className="overflow-x-auto pb-4">
            <div className="grid w-max min-w-full auto-cols-[minmax(290px,320px)] grid-flow-col items-stretch gap-3">
              {queueCategories.map(({ id }) => (
                <QueueDropTarget key={id} category={id}>
                  <QueueColumn {...propsColumna(id)} />
                </QueueDropTarget>
              ))}
            </div>
          </div>
          <QueueDragOverlay />
        </DndContext>
      </div>

      {videoReproduciendo && (
      <VideoPopup
        url={videoReproduciendo.url}
        title={`Video #${videoReproduciendo.id}`}
        onClose={() => setVideoReproduciendo(null)}
      />
    )}

      {modalEditar && (
        videoEditando && <EditarCola apiUrl={apiUrl} options={options} video={{ ...formFromVideo(videoEditando), id: videoEditando.id }} onClose={cerrarEditor} onSaved={cargarTodo} />
      )}
      <AjustesSlug apiUrl={apiUrl} open={slugSettingsOpen} onClose={() => setSlugSettingsOpen(false)} />
    </div>
  );
}
