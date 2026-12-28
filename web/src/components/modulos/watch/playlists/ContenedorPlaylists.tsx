"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListVideo, ImageOff, ChevronUp, ChevronDown, Repeat, Shuffle, Pencil, Check, GripVertical } from "lucide-react";
import { config } from "@/lib/config";
import { useAuth } from "@/context/AuthContext";
import MiniPlayer from "@/components/reproductor/videos/mp4/mini/StreamUrlLocal";

interface PlaylistVideo {
  videoSlug: string;
  titulo: string;
  duracionSegundos: number;
  nOrden: number;
  canalNombre: string;
  canalSlug: string;
  plataforma?: {
    id: number;
    nombre: string;
    urlImg: string | null;
  } | null;
  thumbnailUrl: string | null;
}

interface PlaylistInfo {
  id: number;
  nombre: string;
  descripcion: string | null;
  slug: string;
  privacidad: string;
  canalNombre: string;
  canalSlug: string;
  totalVideos: number;
}

interface ApiResponse {
  success: boolean;
  playlist?: PlaylistInfo;
  videos?: PlaylistVideo[];
  message?: string;
}

interface ContenedorPlaylistsProps {
  listSlug: string;
  currentVideoSlug: string;
  currentIndex: number;
  onPlaylistData?: (videos: PlaylistVideo[], repeat: boolean, shuffle: boolean) => void;
}

function formatDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const COOKIE_TRANSPARENT = "playlist_transparent";
const COOKIE_REPEAT = "playlist_repeat";
const COOKIE_SHUFFLE = "playlist_shuffle";

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : null;
}
function setCookie(name: string, value: string) {
  const exp = new Date();
  exp.setFullYear(exp.getFullYear() + 1);
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${exp.toUTCString()};path=/`;
}

export default function ContenedorPlaylists({
  listSlug,
  currentVideoSlug,
  currentIndex,
  onPlaylistData,
}: ContenedorPlaylistsProps) {
  const router = useRouter();
  const { activeChannel } = useAuth();
  const [playlist, setPlaylist] = useState<PlaylistInfo | null>(null);
  const [videos, setVideos] = useState<PlaylistVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [collapsed, setCollapsed] = useState(false);
  const [transparent, setTransparent] = useState(true);
  const [repeat, setRepeat] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [savingOrder, setSavingOrder] = useState(false);
  const [containerMaxHeight, setContainerMaxHeight] = useState(500);
  const activeRef = useRef<HTMLDivElement>(null);
  const dragIdx = useRef<number | null>(null);
  const dragOverIdx = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  /* ── Load cookies on mount ── */
  useEffect(() => {
    const t = getCookie(COOKIE_TRANSPARENT);
    if (t !== null) setTransparent(t === "1");
    const r = getCookie(COOKIE_REPEAT);
    if (r !== null) setRepeat(r === "1");
    const s = getCookie(COOKIE_SHUFFLE);
    if (s !== null) setShuffle(s === "1");
  }, []);

  /* ── Notify parent when videos or options change ── */
  useEffect(() => {
    if (onPlaylistData) {
      onPlaylistData(videos, repeat, shuffle);
    }
  }, [videos, repeat, shuffle, onPlaylistData]);

  /* ── Update max height based on screen size ── */
  useEffect(() => {
    const updateMaxHeight = () => {
      // En pantallas grandes (lg), max height = altura del reproductor (~400px)
      // En pantallas pequeñas, max height = 500px
      const isLargeScreen = window.innerWidth >= 1024;
      setContainerMaxHeight(isLargeScreen ? 400 : 500);
    };
    updateMaxHeight();
    window.addEventListener('resize', updateMaxHeight);
    return () => window.removeEventListener('resize', updateMaxHeight);
  }, []);

  const toggleTransparent = () => setTransparent((v) => { setCookie(COOKIE_TRANSPARENT, v ? "0" : "1"); return !v; });
  const toggleRepeat = () => { if (shuffle) { setShuffle(false); setCookie(COOKIE_SHUFFLE, "0"); } setRepeat((v) => { setCookie(COOKIE_REPEAT, v ? "0" : "1"); return !v; }); };
  const toggleShuffle = () => { if (repeat) { setRepeat(false); setCookie(COOKIE_REPEAT, "0"); } setShuffle((v) => { setCookie(COOKIE_SHUFFLE, v ? "0" : "1"); return !v; }); };

  /* ── Fetch playlist ── */
  useEffect(() => {
    if (!listSlug) {
      setLoading(false);
      setPlaylist(null);
      setVideos([]);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setPlaylist(null);
    setVideos([]);

    const fetchPlaylist = async () => {
      try {
        const requestUrl = listSlug === "LL"
          ? activeChannel
            ? `${config.apiUrl}/canales/${activeChannel.canalId}/likes`
            : null
          : `${config.apiUrl}/public/playlists/${encodeURIComponent(listSlug)}`;
        if (!requestUrl) {
          throw new Error("Inicia sesión y selecciona un canal para ver tus videos favoritos.");
        }

        const response = await fetch(requestUrl, {
          credentials: listSlug === "LL" ? "include" : undefined,
          signal: controller.signal,
        });
        const data = await response.json() as ApiResponse;
        if (!response.ok || !data.success || !data.playlist) {
          throw new Error(data.message || `El servidor respondió con el estado ${response.status}.`);
        }
        if (cancelled) return;
        setPlaylist(data.playlist);
        setVideos(data.videos ?? []);
      } catch (error) {
        if (cancelled || (error instanceof DOMException && error.name === "AbortError")) return;
        console.error("[PLAYLIST] No se pudo cargar la playlist:", error);
        setLoadError(error instanceof Error ? error.message : "No se pudo cargar la playlist.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void fetchPlaylist();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeChannel?.canalId, listSlug, reloadKey]);

  useEffect(() => {
    if (activeRef.current) {
      activeRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [currentVideoSlug, videos]);

  /* ── Is owner? ── */
  const isOwner = listSlug !== "LL" && !!(playlist && activeChannel && playlist.canalSlug === activeChannel.id);

  /* ── Video click (respects shuffle) ── */
  const handleVideoClick = useCallback((v: PlaylistVideo, idx: number) => {
    router.push(`/watch?v=${v.videoSlug}&list=${listSlug}&index=${idx + 1}`);
  }, [router, listSlug]);

  /* ── Drag & drop reorder ── */
  const onDragStart = (idx: number) => { dragIdx.current = idx; };
  const onDragEnter = (idx: number) => { dragOverIdx.current = idx; setDragOver(idx); };
  const onDragEnd = () => {
    const from = dragIdx.current;
    const to = dragOverIdx.current;
    if (from !== null && to !== null && from !== to) {
      const arr = [...videos];
      const [item] = arr.splice(from, 1);
      arr.splice(to, 0, item);
      setVideos(arr);
    }
    dragIdx.current = null;
    dragOverIdx.current = null;
    setDragOver(null);
  };

  const saveOrder = async () => {
    if (!playlist || !activeChannel) return;
    setSavingOrder(true);
    try {
      const order = videos.map((v, i) => ({ videoSlug: v.videoSlug, nOrden: i + 1 }));
      await fetch(`${config.apiUrl}/canales/${activeChannel.canalId}/playlists/${playlist.id}/reorder`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });
    } catch (_) {}
    setSavingOrder(false);
    setEditMode(false);
  };

  /* ── Next video (respects repeat/shuffle) ── */
  const currentIdx = videos.findIndex((v) => v.videoSlug === currentVideoSlug);
  const getNextVideo = useCallback((): { v: PlaylistVideo; idx: number } | null => {
    if (!videos.length) return null;
    if (shuffle) {
      const others = videos.filter((_, i) => i !== currentIdx);
      if (!others.length) return null;
      const r = others[Math.floor(Math.random() * others.length)];
      return { v: r, idx: videos.indexOf(r) };
    }
    if (currentIdx < videos.length - 1) return { v: videos[currentIdx + 1], idx: currentIdx + 1 };
    if (repeat) return { v: videos[0], idx: 0 };
    return null;
  }, [videos, currentIdx, shuffle, repeat]);

  const prevVideo = currentIdx > 0 ? videos[currentIdx - 1] : (repeat ? videos[videos.length - 1] : null);
  const nextInfo = getNextVideo();

  // Calcular altura adaptable según cantidad de videos
  // Altura por video: 70px (thumbnail) + padding
  // Header: ~140px
  // Máximo: altura del reproductor (aspect ratio 16:9)
  const headerHeight = 140;
  const videoItemHeight = 70;
  const minHeight = Math.min(300, videos.length * videoItemHeight + headerHeight);
  const contentHeight = videos.length * videoItemHeight + headerHeight;
  // Altura máxima igual al reproductor (16:9 aspect ratio basado en el ancho del contenedor)
  // El contenedor tiene lg:w-[402px], entonces la altura máxima sería 402 * 9/16 ≈ 226px para el video
  // Pero considerando el header y otros elementos, usamos max-h-[400px] para el total
  const maxHeight = containerMaxHeight;
  const adaptiveHeight = videos.length === 0
    ? Math.min(300, maxHeight)
    : Math.max(minHeight, Math.min(contentHeight, maxHeight));

  if (loading) {
    return (
      <div className="w-full bg-[#212121] rounded-xl overflow-hidden" style={{ height: `${adaptiveHeight}px`, maxHeight: `${maxHeight}px` }}>
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-4 border-white/20 border-t-white/60 rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (!playlist) {
    return (
      <div
        className="flex w-full flex-col items-center justify-center gap-3 rounded-xl bg-[#212121] px-4 text-center text-white/70"
        style={{ minHeight: `${Math.min(220, maxHeight)}px` }}
        role={loadError ? "alert" : "status"}
      >
        <ListVideo size={22} className="text-white/50" />
        <p className="text-sm">
          {loadError ? "No se pudo cargar esta playlist." : "No se encontró información de esta playlist."}
        </p>
        {loadError && (
          <>
            <p className="max-w-full break-words text-xs text-white/40">{loadError}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-white/20"
            >
              Reintentar
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div
      className={`w-full rounded-xl overflow-hidden flex flex-col transition-colors duration-300 ${
        transparent ? "bg-black/10" : "bg-[#212121]"
      }`}
      style={{ height: `${adaptiveHeight}px`, maxHeight: `${maxHeight}px` }}
    >
      {/* Header */}
      <div className={`px-4 pt-4 pb-2 flex flex-col gap-1 shrink-0 transition-colors duration-300 ${
        transparent ? "bg-white/5 backdrop-blur-sm" : "bg-[#282828]"
      }`}>
        {/* Row 1: title + controls */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <ListVideo size={18} className="shrink-0 mt-0.5 text-white/70" />
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug line-clamp-2">{playlist.nombre}</p>
              <Link href={`/@${playlist.canalSlug}`} className="text-xs text-white/50 hover:text-white transition-colors">
                {playlist.canalNombre}
              </Link>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Transparent toggle */}
            <button
              onClick={toggleTransparent}
              title={transparent ? "Mostrar fondo" : "Hacer transparente"}
              className={`relative w-8 h-[18px] rounded-full transition-colors duration-300 focus:outline-none ${
                transparent ? "bg-white/40" : "bg-white/15"
              }`}
            >
              <span className={`absolute top-[2px] w-[14px] h-[14px] rounded-full transition-all duration-300 ${
                transparent ? "left-[18px] bg-white" : "left-[2px] bg-white/50"
              }`} />
            </button>
            {/* Collapse */}
            <button
              onClick={() => setCollapsed((v) => !v)}
              className="p-1 rounded-full hover:bg-white/10 text-white/50 hover:text-white transition-colors"
              title={collapsed ? "Expandir" : "Colapsar"}
            >
              {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>
          </div>
        </div>

        {/* Row 2: progress + action buttons */}
        <div className="flex items-center justify-between gap-2 mt-0.5">
          <p className="text-xs text-white/40">
            {currentIdx >= 0 ? `${currentIdx + 1} / ${videos.length}` : `${videos.length} videos`}
            {playlist.privacidad && playlist.privacidad !== "Pública" && (
              <span className="ml-2 opacity-60">· {playlist.privacidad}</span>
            )}
          </p>
          <div className="flex items-center gap-1">
            {/* Repeat */}
            <button
              onClick={toggleRepeat}
              title="Repetir playlist"
              className={`p-1.5 rounded-full transition-colors ${repeat ? "text-white bg-white/15" : "text-white/40 hover:text-white hover:bg-white/10"}`}
            >
              <Repeat size={14} />
            </button>
            {/* Shuffle */}
            <button
              onClick={toggleShuffle}
              title="Reproducción aleatoria"
              className={`p-1.5 rounded-full transition-colors ${shuffle ? "text-white bg-white/15" : "text-white/40 hover:text-white hover:bg-white/10"}`}
            >
              <Shuffle size={14} />
            </button>
            {/* Edit (owner only) */}
            {isOwner && (
              <button
                onClick={() => { if (editMode) saveOrder(); else setEditMode(true); }}
                title={editMode ? "Guardar orden" : "Editar orden"}
                className={`p-1.5 rounded-full transition-colors ${editMode ? "text-green-400 bg-green-400/15" : "text-white/40 hover:text-white hover:bg-white/10"}`}
              >
                {savingOrder ? (
                  <div className="w-3.5 h-3.5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                ) : editMode ? <Check size={14} /> : <Pencil size={14} />}
              </button>
            )}
          </div>
        </div>

        {/* Row 3: Prev / Next */}
        {!collapsed && !editMode && (prevVideo || nextInfo) && (
          <div className="flex gap-2 mt-0.5">
            {prevVideo && (
              <button onClick={() => handleVideoClick(prevVideo, currentIdx - 1)} className="text-xs text-white/50 hover:text-white transition-colors">
                ← Anterior
              </button>
            )}
            {prevVideo && nextInfo && <span className="text-white/20 text-xs">·</span>}
            {nextInfo && (
              <button onClick={() => handleVideoClick(nextInfo.v, nextInfo.idx)} className="text-xs text-white/50 hover:text-white transition-colors">
                Siguiente →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Video list */}
      {!collapsed && (
        <div className="flex-1 overflow-y-auto min-h-0">
          {videos.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-white/50">
              Esta playlist todavía no tiene videos.
            </p>
          ) : videos.map((v, idx) => {
            const isActive = v.videoSlug === currentVideoSlug;
            return (
              <div
                key={v.videoSlug + idx}
                ref={isActive ? activeRef : null}
                draggable={editMode}
                onDragStart={editMode ? () => onDragStart(idx) : undefined}
                onDragEnter={editMode ? () => onDragEnter(idx) : undefined}
                onDragOver={editMode ? (e) => e.preventDefault() : undefined}
                onDragEnd={editMode ? onDragEnd : undefined}
                onClick={() => !editMode && handleVideoClick(v, idx)}
                className={`flex items-center gap-2 px-2 py-2 transition-all ${
                  editMode ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                } ${
                  editMode && dragOver === idx
                    ? "border-t-2 border-white/60 bg-white/5"
                    : isActive ? "bg-white/10" : transparent ? "hover:bg-white/10" : "hover:bg-white/5"
                }`}
              >
                {/* Drag handle OR order number */}
                {editMode ? (
                  <GripVertical size={14} className="shrink-0 text-white/40" />
                ) : (
                  <span className={`text-xs w-4 text-center shrink-0 ${isActive ? "text-white" : "text-white/30"}`}>
                    {isActive ? "▶" : idx + 1}
                  </span>
                )}

                {/* Thumbnail con Preview */}
                <PlaylistVideoThumbnail 
                  videoSlug={v.videoSlug}
                  thumbnailUrl={v.thumbnailUrl}
                  title={v.titulo}
                  duration={v.duracionSegundos}
                  isActive={isActive}
                />

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className={`text-xs font-medium line-clamp-2 leading-snug ${isActive ? "text-white" : "text-white/80"}`}>
                    {v.titulo}
                  </p>
                  <div className="mt-0.5 flex min-w-0 items-center gap-1">
                    {v.plataforma?.urlImg && (
                      <img
                        src={v.plataforma.urlImg}
                        alt={v.plataforma.nombre}
                        title={v.plataforma.nombre}
                        className="h-[11px] w-auto max-w-4 shrink-0 object-contain"
                      />
                    )}
                    <p className="truncate text-[11px] leading-none text-white/40">{v.canalNombre}</p>
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Componente de thumbnail con MiniPlayer preview para playlist
function PlaylistVideoThumbnail({ 
  videoSlug, 
  thumbnailUrl, 
  title, 
  duration,
  isActive 
}: { 
  videoSlug: string;
  thumbnailUrl: string | null;
  title: string;
  duration: number;
  isActive: boolean;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [imageError, setImageError] = useState(false);
  const backendUrl = config.apiBaseUrl;

  // Delay antes de mostrar el preview
  const handleMouseEnter = () => {
    setIsHovered(true);
    const timer = setTimeout(() => {
      setShowPreview(true);
    }, 500);
    return () => clearTimeout(timer);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    setShowPreview(false);
  };

  return (
    <div 
      className="relative w-[110px] h-[62px] shrink-0 rounded-md bg-white/10"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Thumbnail (siempre visible como fallback) - con overflow-hidden */}
      <div className="absolute inset-0 rounded-md overflow-hidden">
        {!imageError && thumbnailUrl ? (
          <Image
            src={thumbnailUrl}
            alt={title}
            fill
            className={`object-cover transition-transform duration-200 ${isHovered ? 'scale-105' : ''}`}
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/20">
            <ImageOff size={16} />
          </div>
        )}
      </div>

      {/* Mini Player Preview (solo en hover y si no es el video activo) - sin overflow para menú */}
      {showPreview && isHovered && !isActive && (
        <div className="absolute inset-0 z-10 rounded-md">
          <MiniPlayer videoSlug={videoSlug} backendUrl={backendUrl} showAudioToggle={true} />
        </div>
      )}

      {/* Duración badge */}
      <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] px-1 rounded z-20">
        {formatDuration(duration)}
      </span>
    </div>
  );
}

function ThumbnailImg({ url, title }: { url: string | null; title: string }) {
  const [err, setErr] = useState(false);
  if (!url || err) {
    return (
      <div className="w-full h-full flex items-center justify-center text-white/20">
        <ImageOff size={16} />
      </div>
    );
  }
  return (
    <Image
      src={url}
      alt={title}
      fill
      className="object-cover"
      onError={() => setErr(true)}
    />
  );
}
