"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useCallback, useEffect, useRef } from "react";
import { ImageOff, MoreVertical, Share2, Bookmark } from "lucide-react";
import { useTransitionRouter } from "next-view-transitions";
import { config, getLocalVideoStreamUrl } from "@/lib/config";
import { usePersistentSeriePlayer } from "@/components/reproductor/serie/PersistentSeriePlayerProvider";
import {
  finishWatchNavigationTransition,
  saveWatchNavigationTransition,
  WATCH_NAVIGATION_TRANSITION_DURATION_MS,
  WATCH_RECOMMENDATION_TRANSITION_NAME,
  type WatchNavigationTransition,
} from "@/lib/watch-navigation-transition";
import MiniPlayer from "./reproductor/videos/mp4/mini/StreamUrlLocal";
import PopapCompartir from "./modulos/watch/PopapCompartir";
import PopapPlaylists from "./modulos/watch/playlists/PopapPlaylists";
import { useFloatingMenu } from "@/hooks/useFloatingMenu";

const WATCH_SOUND_NAVIGATION_KEY = "youtube:watch-navigation-with-sound";
const AUDIO_COORDINATION_STORAGE_KEY = "youtube:audio-coordination";
const AUDIO_COORDINATION_EVENT = "youtube:audio-coordination-change";

// Helper para verificar si el usuario está arrastrando la barra del MiniPlayer o está sobre los controles
function isMiniPlayerDragging(): boolean {
  if (typeof window === 'undefined') return false;
  return (window as any).__miniPlayerDragging === true || (window as any).__miniPlayerOverControls === true;
}

interface VideoCardHorizontalWithPreviewProps {
  video: {
    id: string;
    title: string;
    thumbnail: string | null;
    duration: string;
    durationSeconds?: number;
    views: string;
    uploadedAt: string;
    watchHref?: string;
    plataforma?: {
      id: number;
      nombre: string;
      urlImg: string | null;
    } | null;
    progressMs?: number;
    progressDurationMs?: number;
    progressCompleted?: boolean;
    channel: {
      name: string;
      verified?: boolean;
    };
  };
}

export default function VideoCardHorizontalWithPreview({ video }: VideoCardHorizontalWithPreviewProps) {
  const transitionRouter = useTransitionRouter();
  const { adoptVideoElement } = usePersistentSeriePlayer();
  const progressDurationMs = Number(video.progressDurationMs) || Number(video.durationSeconds) * 1000;
  const progressPositionMs = Number(video.progressMs) || 0;
  const resumeTimeSeconds = !video.progressCompleted ? Math.floor(progressPositionMs / 1000) : 0;
  const watchHref = video.watchHref ?? (resumeTimeSeconds > 0
    ? `/watch?v=${video.id}&t=${resumeTimeSeconds}s`
    : `/watch?v=${video.id}`);
  const progressPercent = progressDurationMs <= 0
    ? 0
    : video.progressCompleted
      ? 100
      : Math.min(100, Math.max(0, (progressPositionMs / progressDurationMs) * 100));
  const backendUrl = config.apiBaseUrl;
  const [imageError, setImageError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const hoverPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handoffPendingRef = useRef(false);
  const previewAspectRatioRef = useRef<{ width: number; height: number; ratio: number } | null>(null);
  
  // Ref para el botón de tres puntos (ancla del popup Guardar)
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  
  // Floating UI para el menú de tres puntos - renderizado en Portal
  const {
    refs: menuRefs,
    floatingStyles: menuFloatingStyles,
    isOpen: showMenu,
    toggle: toggleMenu,
    close: closeMenu,
    FloatingPortal: MenuPortal,
  } = useFloatingMenu({ placement: "bottom" });
  
  // Estado para los popups
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);

  // Delay antes de mostrar el preview para evitar parpadeos rápidos
  const handleMouseEnter = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
    event.currentTarget.style.viewTransitionName = WATCH_RECOMMENDATION_TRANSITION_NAME;
    setIsHovered(true);
    window.dispatchEvent(new CustomEvent('youtube:recommendation-hover', { detail: { active: true, sourceId: video.id } }));
    if (hoverPreviewTimerRef.current !== null) clearTimeout(hoverPreviewTimerRef.current);
    hoverPreviewTimerRef.current = setTimeout(() => {
      hoverPreviewTimerRef.current = null;
      setShowPreview(true);
    }, 500); // 500ms delay como en YouTube
  }, [video.id]);

  const handleMouseLeave = useCallback((event: React.MouseEvent<HTMLAnchorElement>) => {
    if (handoffPendingRef.current) return;
    if (hoverPreviewTimerRef.current !== null) {
      clearTimeout(hoverPreviewTimerRef.current);
      hoverPreviewTimerRef.current = null;
    }
    event.currentTarget.style.viewTransitionName = "";
    setIsHovered(false);
    setShowPreview(false);
    event.currentTarget.style.removeProperty("aspect-ratio");
    event.currentTarget.style.removeProperty("max-width");
    window.dispatchEvent(new CustomEvent('youtube:recommendation-hover', { detail: { active: false, sourceId: video.id } }));
  }, [video.id]);
  
  // Manejadores para el menú
  const handleMenuClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleMenu();
  };
  
  const handleShare = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    setShareModalOpen(true);
  };
  
  const handleSave = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
    setSaveModalOpen(true);
  };

  useEffect(() => () => {
    if (hoverPreviewTimerRef.current !== null) clearTimeout(hoverPreviewTimerRef.current);
  }, []);

  const getPreviewAspectRatio = (previewElement?: HTMLVideoElement | null) => {
    if (!previewElement || previewElement.videoWidth <= 0 || previewElement.videoHeight <= 0) return null;

    const { videoWidth: width, videoHeight: height } = previewElement;
    const cachedRatio = previewAspectRatioRef.current;
    if (cachedRatio?.width === width && cachedRatio.height === height) return cachedRatio.ratio;

    const ratio = width / height;
    previewAspectRatioRef.current = { width, height, ratio };
    return ratio;
  };

  const navigateToWatch = (href: string, transition: WatchNavigationTransition | null) => {
    if (!transition) {
      transitionRouter.push(href);
      return;
    }

    let completed = false;
    let timeout: number | undefined;
    const complete = () => {
      if (completed) return;
      completed = true;
      if (timeout !== undefined) window.clearTimeout(timeout);
      document.removeEventListener("animationend", handleAnimationEnd, true);
      document.removeEventListener("animationcancel", handleAnimationEnd, true);
      finishWatchNavigationTransition(video.id);
    };
    const handleAnimationEnd = (event: AnimationEvent) => {
      if (event.pseudoElement.includes(`view-transition-group(${WATCH_RECOMMENDATION_TRANSITION_NAME})`)) {
        complete();
      }
    };

    try {
      saveWatchNavigationTransition(transition);
    } catch (error) {
      console.error("No se pudo guardar la transición de recomendación:", error);
      transitionRouter.push(href);
      return;
    }

    timeout = window.setTimeout(complete, transition.durationMs + 2_000);
    transitionRouter.push(href, {
      onTransitionReady: () => {
        if (completed) return;
        document.addEventListener("animationend", handleAnimationEnd, true);
        document.addEventListener("animationcancel", handleAnimationEnd, true);
        if (timeout !== undefined) window.clearTimeout(timeout);
        timeout = window.setTimeout(complete, transition.durationMs + 100);
      },
    });
  };

  const handleVideoNavigation = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (isMiniPlayerDragging()) {
      event.preventDefault();
      return;
    }

    event.preventDefault();
    if (hoverPreviewTimerRef.current !== null) {
      clearTimeout(hoverPreviewTimerRef.current);
      hoverPreviewTimerRef.current = null;
    }
    const card = event.currentTarget.closest<HTMLElement>("[data-video-card]");
    const transitionTarget = card?.querySelector<HTMLElement>("[data-video-transition-target]");
    const previewElement = transitionTarget?.querySelector<HTMLVideoElement>("video");
    const previewIsPlaying = Boolean(
      previewElement
      && previewElement.dataset.previewPlaying === "true"
      && !previewElement.paused
      && !previewElement.ended
    );
    if (transitionTarget) {
      transitionTarget.style.viewTransitionName = WATCH_RECOMMENDATION_TRANSITION_NAME;
    }

    const targetBounds = transitionTarget?.getBoundingClientRect();
    const cardAspectRatio = targetBounds && targetBounds.width > 0 && targetBounds.height > 0
      ? targetBounds.width / targetBounds.height
      : null;
    const aspectRatio = cardAspectRatio ?? getPreviewAspectRatio(previewElement);
    const supportsViewTransitions = typeof document.startViewTransition === "function";
    const transition: WatchNavigationTransition | null = supportsViewTransitions
      ? {
        videoId: video.id,
        aspectRatio,
        maxPlayerHeight: Math.max(1, window.innerHeight - 120),
        durationMs: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 1
          : WATCH_NAVIGATION_TRANSITION_DURATION_MS,
        createdAt: Date.now(),
        persistentVideo: previewIsPlaying,
        fromWatchRecommendation: true,
        finished: false,
      }
      : null;

    handoffPendingRef.current = true;
    window.dispatchEvent(new CustomEvent("youtube:recommendation-hover", {
      detail: { active: false, sourceId: video.id },
    }));
    sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, video.id);

    if (!previewElement || !previewIsPlaying) {
      navigateToWatch(watchHref, transition);
      return;
    }

    previewElement.dataset.persistentAdoptionPending = "true";
    previewElement.dataset.persistentTransitionPending = "true";
    if (targetBounds && targetBounds.width > 0 && targetBounds.height > 0) {
      previewElement.dataset.persistentTransitionLeft = String(targetBounds.left);
      previewElement.dataset.persistentTransitionTop = String(targetBounds.top);
      previewElement.dataset.persistentTransitionWidth = String(targetBounds.width);
      previewElement.dataset.persistentTransitionHeight = String(targetBounds.height);
    }
    sessionStorage.setItem("youtube:pending-video-transition", video.id);
    try {
      const current = JSON.parse(localStorage.getItem(AUDIO_COORDINATION_STORAGE_KEY) || "{}");
      const next = {
        floating: current.floating || { video: false, audio: false },
        cards: {
          ...(current.cards && typeof current.cards === "object" ? current.cards : {}),
          [video.id]: { video: false, audio: false },
        },
      };
      localStorage.setItem(AUDIO_COORDINATION_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(AUDIO_COORDINATION_EVENT, { detail: next }));
    } catch (error) {
      console.error("No se pudo limpiar la coordinación de audio de la tarjeta:", error);
    }

    previewElement.muted = false;
    adoptVideoElement(previewElement, {
      id: video.id,
      href: watchHref,
      src: getLocalVideoStreamUrl(video.id, backendUrl),
      title: video.title,
      subtitle: video.channel.name,
      poster: video.thumbnail || undefined,
    });
    previewElement.style.viewTransitionName = WATCH_RECOMMENDATION_TRANSITION_NAME;
    transitionTarget?.style.removeProperty("view-transition-name");
    if (targetBounds && targetBounds.width > 0 && targetBounds.height > 0) {
      Object.assign(previewElement.style, {
        position: "absolute",
        inset: "auto",
        left: `${targetBounds.left}px`,
        top: `${targetBounds.top}px`,
        width: `${targetBounds.width}px`,
        height: `${targetBounds.height}px`,
        objectFit: "cover",
        borderRadius: "8px",
        zIndex: "1",
      });
    }
    navigateToWatch(watchHref, transition);
  };

  return (
    <>
      <div className="flex gap-2.5 group" data-video-card={video.id}>
        {/* Thumbnail con Link */}
        <Link 
          href={watchHref}
          className="relative shrink-0 w-[42vw] max-w-[168px] aspect-video rounded-lg bg-surface"
          data-video-transition-target
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={handleVideoNavigation}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* Thumbnail (siempre visible) - con overflow-hidden para que no se salga */}
          <div className="absolute inset-0 rounded-lg overflow-hidden">
            {imageError ? (
              <div className="w-full h-full flex flex-col items-center justify-center bg-surface-hover text-text-secondary">
                <ImageOff size={24} className="mb-1" />
                <span className="text-[10px] text-center px-2">Imagen no disponible</span>
              </div>
            ) : (
              <Image
                src={video.thumbnail || "/placeholder-thumbnail.svg"}
                alt={video.title}
                fill
                className={`object-cover transition-transform duration-200 ${isHovered ? 'scale-105' : ''}`}
                sizes="(max-width: 640px) 42vw, 168px"
                onError={() => setImageError(true)}
              />
            )}
          </div>

          {progressPercent > 0 && !showPreview && (
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/50">
              <div className="h-full bg-red-600" style={{ width: `${progressPercent}%` }} />
            </div>
          )}

          {/* Mini Player Preview (solo en hover) - sin overflow para que el menú se salga */}
          {showPreview && isHovered && (
            <div
              className="absolute inset-0 z-10 rounded-lg"
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onMouseDown={(e) => e.stopPropagation()}
              onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
            >
              <MiniPlayer videoSlug={video.id} backendUrl={backendUrl} showAudioToggle={true} />
            </div>
          )}

          {/* Duración badge */}
          <span className="absolute bottom-1 right-1 bg-black/80 text-white text-xs px-1 rounded font-medium z-20">
            {video.duration}
          </span>
        </Link>

        {/* Info del video con botón de tres puntos a la derecha */}
        <div className="flex flex-col min-w-0 flex-1 relative">
          {/* Fila del título con botón de tres puntos */}
          <div className="flex items-start gap-1">
            <Link 
              href={watchHref}
              className="flex-1 min-w-0"
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onClick={handleVideoNavigation}
            >
              <h3 className="text-[13px] sm:text-sm font-medium leading-snug line-clamp-2">{video.title}</h3>
            </Link>
            
            {/* Botón de tres puntos - a la derecha del título */}
            <button
              ref={(node) => {
                menuButtonRef.current = node;
                menuRefs.setReference(node);
              }}
              onClick={handleMenuClick}
              className="shrink-0 p-1 rounded-full hover:bg-white/10 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100 -mt-0.5 -mr-1"
              aria-label="Más opciones"
              title="Más opciones"
            >
              <MoreVertical className="h-4 w-4 text-text-secondary" />
            </button>
          </div>
          
          {/* Menú desplegable - renderizado en Portal para evitar overflow */}
          {showMenu && (
            <MenuPortal>
              <div
                ref={menuRefs.setFloating}
                style={menuFloatingStyles}
                className="z-50 w-48 bg-[#282828] rounded-lg shadow-xl overflow-hidden border border-white/10"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Opción Compartir */}
                <button
                  onClick={handleShare}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-white hover:bg-white/10 transition-colors text-left"
                >
                  <Share2 className="h-4 w-4" />
                  Compartir
                </button>
                
                {/* Opción Guardar */}
                <button
                  onClick={handleSave}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-white hover:bg-white/10 transition-colors text-left"
                >
                  <Bookmark className="h-4 w-4" />
                  Guardar
                </button>
              </div>
            </MenuPortal>
          )}
          
          {/* Info del canal y views */}
          <Link 
            href={watchHref}
            className="mt-1"
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onClick={handleVideoNavigation}
          >
            <span className="flex min-w-0 items-center gap-1">
              {video.plataforma?.urlImg && (
                <img
                  src={video.plataforma.urlImg}
                  alt={video.plataforma.nombre}
                  title={video.plataforma.nombre}
                  className="h-[11px] w-auto max-w-4 shrink-0 object-contain"
                />
              )}
              <span className="truncate text-xs text-text-secondary">{video.channel.name}</span>
            </span>
            {(video.views || video.uploadedAt) && (
              <span className="text-xs text-text-secondary line-clamp-1">
                {video.views}{video.views && video.uploadedAt ? " · " : ""}{video.uploadedAt}
              </span>
            )}
          </Link>
        </div>
      </div>
      
      {/* Popup Compartir */}
      <PopapCompartir
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        videoId={video.id}
        title={video.title}
      />
      
      {/* Popup Guardar (Playlists) */}
      <PopapPlaylists
        isOpen={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        videoId={video.id}
        anchorRef={menuButtonRef}
      />
    </>
  );
}
