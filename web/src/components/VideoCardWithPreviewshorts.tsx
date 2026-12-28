"use client";

import Link from "next/link";
import { Link as TransitionLink } from "next-view-transitions";
import Image from "next/image";
import { useState, useCallback, useMemo, useRef } from "react";
import { CheckCircle2, ImageOff, MoreVertical, Share2, Bookmark } from "lucide-react";
import MiniPlayer from "./reproductor/videos/mp4/mini/short/StreamUrlLocalshort";
import PopapCompartir from "./modulos/watch/PopapCompartir";
import PopapPlaylists from "./modulos/watch/playlists/PopapPlaylists";
import { useFloatingMenu } from "@/hooks/useFloatingMenu";
import { SHORTS_PLAYER_TRANSITION_NAME } from "@/lib/watch-navigation-transition";
import { config } from "@/lib/config";

// Helper para verificar si el usuario está arrastrando la barra del MiniPlayer o está sobre los controles
function isMiniPlayerDragging(): boolean {
  if (typeof window === 'undefined') return false;
  return (window as any).__miniPlayerDragging === true || (window as any).__miniPlayerOverControls === true;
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
  const progressDurationMs = Number(video.progressDurationMs) || Number(video.durationSeconds) * 1000;
  const progressPositionMs = Number(video.progressMs) || 0;
  const resumeTimeSeconds = !video.progressCompleted ? Math.floor(progressPositionMs / 1000) : 0;
  const shortHref = resumeTimeSeconds > 0
    ? `/shorts/${video.id}?t=${resumeTimeSeconds}s`
    : `/shorts/${video.id}`;
  const progressPercent = progressDurationMs <= 0
    ? 0
    : video.progressCompleted
      ? 100
      : Math.min(100, Math.max(0, (progressPositionMs / progressDurationMs) * 100));
  const backendUrl = useMemo(() => config.apiBaseUrl, []);
  const [imageError, setImageError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  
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

  const handleShortNavigation = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (isMiniPlayerDragging()) {
      event.preventDefault();
      return;
    }

    const target = event.currentTarget
      .closest<HTMLElement>("[data-short-card]")
      ?.querySelector<HTMLElement>("[data-short-transition-target]");
    if (target) target.style.viewTransitionName = SHORTS_PLAYER_TRANSITION_NAME;
  };

  // Delay antes de mostrar el preview para evitar parpadeos rápidos
  const handleMouseEnter = useCallback(() => {
    setIsHovered(true);
    window.dispatchEvent(new CustomEvent('youtube:recommendation-hover', { detail: { active: true, sourceId: video.id } }));
    const timer = setTimeout(() => {
      setShowPreview(true);
    }, 500); // 500ms delay como en YouTube
    return () => clearTimeout(timer);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    setShowPreview(false);
    window.dispatchEvent(new CustomEvent('youtube:recommendation-hover', { detail: { active: false, sourceId: video.id } }));
  }, []);

  return (
    <>
      <div className="group" data-short-card>
        <TransitionLink
          href={shortHref}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={handleShortNavigation}
        >
          <div 
            className="relative w-full aspect-[9/16] rounded-xl overflow-hidden bg-surface"
            data-short-transition-target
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
              onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
            >
              <MiniPlayer videoSlug={video.id} backendUrl={backendUrl} />
            </div>
          )}

          {/* Duración badge */}
          <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded font-medium z-20">
            {video.duration}
          </span>
        </div>
      </TransitionLink>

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
            <TransitionLink href={shortHref} className="flex-1 min-w-0" onClick={handleShortNavigation}>
              <h3 className="text-sm font-medium leading-snug line-clamp-2 hover:text-foreground">
                {video.title}
              </h3>
            </TransitionLink>
            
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
