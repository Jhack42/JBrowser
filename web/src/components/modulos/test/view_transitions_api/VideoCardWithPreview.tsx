"use client";

import Link from "next/link";
import Image from "next/image";
import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ImageOff, MoreVertical, Share2, Bookmark } from "lucide-react";
import { config, getLocalVideoStreamUrl } from "@/lib/config";
import { usePersistentSeriePlayer } from "./PersistentSeriePlayerProvider";
import MiniPlayer from "./videos/mp4/mini/StreamUrlLocal";
import PopapCompartir from "./watch/PopapCompartir";
import PopapPlaylists from "./watch/playlists/PopapPlaylists";
import { useFloatingMenu } from "@/hooks/useFloatingMenu";

const WATCH_SOUND_NAVIGATION_KEY = "youtube:watch-navigation-with-sound";
const AUDIO_COORDINATION_STORAGE_KEY = "youtube:audio-coordination";
const AUDIO_COORDINATION_EVENT = "youtube:audio-coordination-change";

// Helper para verificar si el usuario está arrastrando la barra del MiniPlayer o está sobre los controles
function isMiniPlayerDragging(): boolean {
  if (typeof window === 'undefined') return false;
  return (window as any).__miniPlayerDragging === true || (window as any).__miniPlayerOverControls === true;
}

function logCardPreviewHandoff(phase: string, details: Record<string, unknown>) {
  if (process.env.NODE_ENV !== "production") {
    console.log("[persistent-player][card]", phase, details);
  }
}

function clearCardAudioCoordination(cardId: string) {
  try {
    const current = JSON.parse(localStorage.getItem(AUDIO_COORDINATION_STORAGE_KEY) || "{}");
    const next = {
      floating: current.floating || { video: false, audio: false },
      cards: {
        ...(current.cards && typeof current.cards === "object" ? current.cards : {}),
        [cardId]: { video: false, audio: false },
      },
    };
    localStorage.setItem(AUDIO_COORDINATION_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(AUDIO_COORDINATION_EVENT, { detail: next }));
    logCardPreviewHandoff("audio-coordination-cleared", { cardId, state: next });
  } catch (error) {
    logCardPreviewHandoff("audio-coordination-clear-failed", {
      cardId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

interface VideoCardWithPreviewProps {
  video: {
    id: string;
    title: string;
    thumbnail: string | null;
    duration: string;
    durationSeconds?: number;
    views: string;
    uploadedAt: string;
    plataforma?: {
      id: number;
      nombre: string;
      urlImg: string | null;
    } | null;
    progressMs?: number;
    progressDurationMs?: number;
    progressCompleted?: boolean;
    channel: {
      id: string;
      name: string;
      avatar: string | null;
      verified: boolean;
    };
  };
}

export default function VideoCardWithPreview({ video }: VideoCardWithPreviewProps) {
  const router = useRouter();
  const { adoptVideoElement, videoRef } = usePersistentSeriePlayer();
  const progressPositionMs = Number(video.progressMs) || 0;
  const resumeTimeSeconds = !video.progressCompleted ? Math.floor(progressPositionMs / 1000) : 0;
  const persistentWatchHref = `/test/view_transitions_api/watch?video=${encodeURIComponent(video.id)}`;
  const watchParams = new URLSearchParams({
    video: video.id,
    title: video.title,
    channel: video.channel.name,
  });
  if (video.thumbnail) watchParams.set("poster", video.thumbnail);
  if (resumeTimeSeconds > 0) watchParams.set("t", `${resumeTimeSeconds}s`);
  const watchHref = `/test/view_transitions_api/watch?${watchParams.toString()}`;
  const progressDurationMs = Number(video.progressDurationMs) || Number(video.durationSeconds) * 1000;
  const progressPercent = progressDurationMs <= 0
    ? 0
    : video.progressCompleted
      ? 100
      : Math.min(100, Math.max(0, (progressPositionMs / progressDurationMs) * 100));
  const backendUrl = config.apiBaseUrl;
  const [imageError, setImageError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const handoffPendingRef = useRef(false);
  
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

  // Delay antes de mostrar el preview para evitar parpadeos rápidos
  const handleMouseEnter = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    event.currentTarget.style.viewTransitionName = "watch-video-player";
    setIsHovered(true);
    window.dispatchEvent(new CustomEvent('youtube:recommendation-hover', { detail: { active: true, sourceId: video.id } }));
    const timer = setTimeout(() => {
      setShowPreview(true);
    }, 500); // 500ms delay como en YouTube
    return () => clearTimeout(timer);
  }, [video.id]);

  const handleMouseLeave = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (handoffPendingRef.current) {
      logCardPreviewHandoff("mouse-leave-deferred", { videoId: video.id });
      return;
    }
    event.currentTarget.style.viewTransitionName = "";
    setIsHovered(false);
    setShowPreview(false);
    window.dispatchEvent(new CustomEvent('youtube:recommendation-hover', { detail: { active: false, sourceId: video.id } }));
  }, [video.id]);

  const handleVideoNavigation = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (isMiniPlayerDragging()) {
      event.preventDefault();
      return;
    }
    const transitionTarget = event.currentTarget
      .closest("[data-video-card]")
      ?.querySelector<HTMLElement>("[data-video-transition-target]");
    const startWatchTransition = (navigate: () => void, afterSnapshot?: () => void) => {
      if (!transitionTarget || typeof document.startViewTransition !== "function") return false;

      if (transitionTarget.style.viewTransitionName !== "watch-video-player") {
        transitionTarget.style.viewTransitionName = "watch-video-player";
      }
      const transition = document.startViewTransition(() => new Promise<void>((resolve) => {
        let timeout: number;
        const handleReady = (readyEvent: Event) => {
          const detail = (readyEvent as CustomEvent<{ videoId?: string }>).detail;
          if (detail?.videoId !== video.id) return;
          window.clearTimeout(timeout);
          window.removeEventListener("youtube:watch-view-ready", handleReady);
          resolve();
        };
        window.addEventListener("youtube:watch-view-ready", handleReady);
        timeout = window.setTimeout(() => {
          window.removeEventListener("youtube:watch-view-ready", handleReady);
          resolve();
        }, 1800);
        navigate();
      }));
      void transition.ready.then(
        () => afterSnapshot?.(),
        () => afterSnapshot?.(),
      );
      const cleanup = () => {
        afterSnapshot?.();
        handoffPendingRef.current = false;
        transitionTarget.style.viewTransitionName = "";
        const watchTransitionTarget = document.querySelector<HTMLElement>("[data-watch-video-player-transition]");
        watchTransitionTarget?.style.removeProperty("view-transition-name");
        watchTransitionTarget?.classList.remove("transition-none");
        if (sessionStorage.getItem("youtube:pending-video-transition") === video.id) {
          sessionStorage.removeItem("youtube:pending-video-transition");
        }
      };
      void transition.finished.then(cleanup, cleanup);
      return true;
    };
    const previewElement = transitionTarget?.querySelector<HTMLVideoElement>("video");
    const previewIsPlaying = Boolean(
      previewElement
      && previewElement.dataset.previewPlaying === "true"
      && !previewElement.paused
      && !previewElement.ended
    );
    logCardPreviewHandoff("click-check", {
      videoId: video.id,
      watchHref,
      hasTransitionTarget: Boolean(transitionTarget),
      hasPreview: Boolean(previewElement),
      previewIsPlaying,
      previewSrc: previewElement?.src ?? null,
      previewCurrentSrc: previewElement?.currentSrc ?? null,
      previewTime: previewElement?.currentTime ?? null,
      previewDuration: previewElement && Number.isFinite(previewElement.duration) ? previewElement.duration : null,
      previewPaused: previewElement?.paused ?? null,
      previewEnded: previewElement?.ended ?? null,
      previewMuted: previewElement?.muted ?? null,
      previewVolume: previewElement?.volume ?? null,
      previewPlayingFlag: previewElement?.dataset.previewPlaying ?? null,
    });
    const stopPreviousPersistentPlayer = () => {
      const previousVideo = videoRef.current;
      if (!previousVideo || previousVideo === previewElement) return;
      previousVideo.pause();
    };

    if (!previewElement || !previewIsPlaying) {
      stopPreviousPersistentPlayer();
      if (transitionTarget && typeof document.startViewTransition === "function") {
        event.preventDefault();
        sessionStorage.setItem("youtube:pending-video-transition", video.id);
        startWatchTransition(() => router.push(watchHref));
      }
      return;
    }

    stopPreviousPersistentPlayer();
    handoffPendingRef.current = true;
    previewElement.dataset.persistentAdoptionPending = "true";
    logCardPreviewHandoff("adoption-locked", {
      videoId: video.id,
      currentTime: previewElement.currentTime,
      duration: Number.isFinite(previewElement.duration) ? previewElement.duration : null,
      paused: previewElement.paused,
      ended: previewElement.ended,
      muted: previewElement.muted,
      volume: previewElement.volume,
      src: previewElement.src,
      currentSrc: previewElement.currentSrc,
      readyState: previewElement.readyState,
      networkState: previewElement.networkState,
    });
    window.dispatchEvent(new CustomEvent("youtube:recommendation-hover", {
      detail: { active: false, sourceId: video.id },
    }));
    clearCardAudioCoordination(video.id);
    sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, video.id);
    sessionStorage.setItem("youtube:pending-video-transition", video.id);
    const sourceBounds = transitionTarget?.getBoundingClientRect();
    previewElement.dataset.persistentTransitionPending = "true";
    if (sourceBounds && sourceBounds.width > 0 && sourceBounds.height > 0) {
      previewElement.dataset.persistentTransitionLeft = String(sourceBounds.left);
      previewElement.dataset.persistentTransitionTop = String(sourceBounds.top);
      previewElement.dataset.persistentTransitionWidth = String(sourceBounds.width);
      previewElement.dataset.persistentTransitionHeight = String(sourceBounds.height);
    }
    const adoptPreviewPlayer = () => {
      logCardPreviewHandoff("adopt-request", {
        videoId: video.id,
        href: persistentWatchHref,
        requestedSrc: getLocalVideoStreamUrl(video.id, backendUrl),
        previewTime: previewElement.currentTime,
        previewDuration: Number.isFinite(previewElement.duration) ? previewElement.duration : null,
        previewMutedBeforeAdopt: previewElement.muted,
        previewCurrentSrc: previewElement.currentSrc,
      });
      previewElement.muted = false;
      adoptVideoElement(previewElement, {
        id: video.id,
        href: persistentWatchHref,
        src: getLocalVideoStreamUrl(video.id, backendUrl),
        title: video.title,
        subtitle: video.channel.name,
        poster: video.thumbnail || undefined,
      });
      if (sourceBounds && sourceBounds.width > 0 && sourceBounds.height > 0) {
        previewElement.style.position = "absolute";
        previewElement.style.inset = "auto";
        previewElement.style.left = `${sourceBounds.left}px`;
        previewElement.style.top = `${sourceBounds.top}px`;
        previewElement.style.width = `${sourceBounds.width}px`;
        previewElement.style.height = `${sourceBounds.height}px`;
        previewElement.style.objectFit = "cover";
        previewElement.style.borderRadius = "12px";
        previewElement.style.zIndex = "1";
      } else {
        delete previewElement.dataset.persistentTransitionPending;
      }
      logCardPreviewHandoff("adopt-complete", {
        videoId: video.id,
        previewTime: previewElement.currentTime,
        previewPaused: previewElement.paused,
        previewMuted: previewElement.muted,
        previewSrc: previewElement.src,
        previewCurrentSrc: previewElement.currentSrc,
      });
    };

    if (typeof document.startViewTransition === "function" && transitionTarget) {
      event.preventDefault();
      startWatchTransition(() => {
        adoptPreviewPlayer();
        router.push(watchHref);
      });
    } else {
      adoptPreviewPlayer();
    }
  };

  return (
    <>
      <div className="group" data-video-card={video.id}>
        <Link 
          href={watchHref}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={handleVideoNavigation}
        >
          <div 
            data-video-transition-target
            className="relative w-full aspect-video rounded-xl overflow-hidden bg-surface"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={handleMouseLeave}
        >
          {/* Thumbnail (siempre visible) */}
          {imageError ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-surface-hover text-text-secondary">
              <ImageOff size={32} className="mb-2" />
              <span className="text-xs text-center px-4">Imagen no disponible</span>
            </div>
          ) : (
            <Image
              src={video.thumbnail || "/placeholder-thumbnail.svg"}
              alt={video.title}
              fill
              className={`object-cover transition-transform duration-200 ${isHovered ? 'scale-105' : ''}`}
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              onError={() => setImageError(true)}
              priority={false}
            />
          )}

          {progressPercent > 0 && !showPreview && (
            <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/50">
              <div className="h-full bg-red-600" style={{ width: `${progressPercent}%` }} />
            </div>
          )}

          {/* Mini Player Preview (solo en hover) */}
          {showPreview && isHovered && (
            <div
              className="absolute inset-0 z-10"
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <MiniPlayer videoSlug={video.id} backendUrl={backendUrl} />
            </div>
          )}

          {/* Duración badge */}
          <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded font-medium z-20">
            {video.duration}
          </span>
        </div>
      </Link>

      {/* Info del video */}
      <div className="flex gap-3 mt-2.5 sm:mt-3">
        <Link href={`/channel/${video.channel.id}`} className="shrink-0">
          {avatarError ? (
            <div className="w-9 h-9 rounded-full bg-surface-hover flex items-center justify-center">
              <ImageOff size={16} className="text-text-secondary" />
            </div>
          ) : (
            <Image
              src={video.channel.avatar || "/placeholder-avatar.jpg"}
              alt={video.channel.name}
              width={36}
              height={36}
              className="rounded-full"
              onError={() => setAvatarError(true)}
            />
          )}
        </Link>
        <div className="min-w-0 flex-1 relative">
          {/* Fila del título con botón de tres puntos */}
          <div className="flex items-start gap-1">
            <Link href={watchHref} className="flex-1 min-w-0" onClick={handleVideoNavigation}>
              <h3 className="text-sm font-medium leading-snug line-clamp-2 hover:text-foreground">
                {video.title}
              </h3>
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
          
          <div className="flex items-center gap-1 mt-1">
            {video.plataforma?.urlImg && (
              <img
                src={video.plataforma.urlImg}
                alt={video.plataforma.nombre}
                title={video.plataforma.nombre}
                className="h-[11px] w-auto max-w-4 shrink-0 object-contain"
              />
            )}
            <Link
              href={`/channel/${video.channel.id}`}
              className="truncate text-xs text-text-secondary hover:text-foreground transition-colors"
            >
              {video.channel.name}
            </Link>
            {video.channel.verified && <CheckCircle2 size={12} className="text-text-secondary shrink-0" />}
          </div>
          <p className="text-xs text-text-secondary line-clamp-1">
            {video.views} · {video.uploadedAt}
          </p>
        </div>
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
