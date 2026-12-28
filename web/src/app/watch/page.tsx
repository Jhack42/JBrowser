"use client";

import { use, useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NProgress from "nprogress";
import "nprogress/nprogress.css";
import { toast } from "sonner";
import { sileo } from "@/lib/sileo";
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Download,
  Scissors,
  MoreHorizontal,
  CheckCircle2,
  ExternalLink,
} from "lucide-react";
import { getVideoFastFromAPI, getVideoFromAPI, registerVideoStats } from "@/lib/data";
import { config, getApiUrl, getLocalVideoStreamUrl, normalizeMinioUrl } from "@/lib/config";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";
import {
  clearWatchNavigationPreparation,
  clearWatchNavigationTransition,
  readWatchNavigationPreparation,
  readWatchNavigationTransition,
  WATCH_NAVIGATION_TRANSITION_EVENT,
  WATCH_RECOMMENDATION_TRANSITION_NAME,
} from "@/lib/watch-navigation-transition";
import StreamUrlLocalPlayer from "@/components/reproductor/videos/mp4/StreamUrlLocal";
import { useAuth } from "@/context/AuthContext";
import { useMediaSession } from "@/hooks/useMediaSession";
import { ThemeToaster } from "@/components/ThemeToaster";
import { clearCinematicLighting, syncCinematicLighting } from "@/lib/cinematic-lighting";

const VideoCardHorizontalWithPreview = dynamic(() => import("@/components/VideoCardHorizontalWithPreview"), { ssr: false });
const ContenedorShorts = dynamic(() => import("@/components/modulos/watch/shorts/ContenedorShorts"), { ssr: false });
const CommentSection = dynamic(() => import("@/components/CommentSection"), { ssr: false });
const MovieStreamUrlLocalPlayer = dynamic(() => import("@/components/reproductor/pelicula/StreamUrlLocal"), { ssr: false });
const VideoDescription = dynamic(() => import("@/components/reproductor/videos/mp4/watch/descripcion"), { ssr: false });
const PopapCompartir = dynamic(() => import("@/components/modulos/watch/PopapCompartir"), { ssr: false });
const PopapPlaylists = dynamic(() => import("@/components/modulos/watch/playlists/PopapPlaylists"), { ssr: false });
const ContenedorPlaylists = dynamic(() => import("@/components/modulos/watch/playlists/ContenedorPlaylists"), { ssr: false });
const ShakaPlayer = dynamic(() => import("@/components/reproductor/videos/mp4/ShakaPlayer"), { ssr: false });

const WATCH_SOUND_NAVIGATION_KEY = "youtube:watch-navigation-with-sound";

function rgbToRgba(color: string, alpha: number) {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!m) return `rgba(24,24,24,${alpha})`;
  return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function clearPersistentVideoTransitionName() {
  document.querySelector<HTMLVideoElement>('video[data-persistent-adopted="true"]')
    ?.style.removeProperty("view-transition-name");
}

function notifyRecommendationsError(errorDetails: string) {
  sileo.errorWithCopy("No se pudieron cargar las recomendaciones", errorDetails);
}

function formatShortViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)}K`;
  return views.toString();
}

function getValidOriginalUrl(sourceUrl: unknown): string | null {
  if (typeof sourceUrl !== "string" || !sourceUrl.trim()) return null;
  try {
    const url = new URL(sourceUrl);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function getStoredCanalId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const stored = sessionStorage.getItem("yt_clone_auth");
    const canalId = stored ? Number(JSON.parse(stored)?.canalId) : NaN;
    return Number.isSafeInteger(canalId) && canalId > 0 ? String(canalId) : undefined;
  } catch {
    return undefined;
  }
}

type CinematicMode = "off" | "segmentado" | "anillo" | "pegado";

type CinematicState = {
  enabled: boolean;
  mode: CinematicMode;
  centerColor: string;
  leftColor: string;
  rightColor: string;
  topColor: string;
  bottomColor: string;
  topLeftColor: string;
  topRightColor: string;
  bottomLeftColor: string;
  bottomRightColor: string;
};

type WatchViewState = {
  videoData?: any;
  relatedVideos?: any[];
  relatedShorts?: any[];
  relatedPlatformIds?: number[];
  relatedChannelId?: number | null;
  descriptionExpanded?: boolean;
};

const WATCH_VIEW_CACHE_LIMIT = 3;
const watchViewCache = new Map<string, WatchViewState>();

function getWatchViewState(videoId: string): WatchViewState | null {
  if (typeof window === "undefined") return null;
  const state = watchViewCache.get(videoId);
  if (!state) return null;
  watchViewCache.delete(videoId);
  watchViewCache.set(videoId, state);
  return state;
}

function saveWatchViewState(videoId: string, update: Partial<WatchViewState>) {
  if (typeof window === "undefined") return;
  const current = watchViewCache.get(videoId) ?? {};
  watchViewCache.delete(videoId);
  watchViewCache.set(videoId, { ...current, ...update });
  while (watchViewCache.size > WATCH_VIEW_CACHE_LIMIT) {
    const leastRecentlyUsed = watchViewCache.keys().next().value;
    if (leastRecentlyUsed === undefined) break;
    watchViewCache.delete(leastRecentlyUsed);
  }
}

type WatchSearchParams = {
  v?: string;
  movie?: string;
  type?: string;
  t?: string;
  list?: string;
  index?: string;
};

export default function WatchPage({ searchParams }: { searchParams: Promise<WatchSearchParams> }) {
  const urlParams = use(searchParams);
  const moviePublicId = urlParams.movie
    ?? (urlParams.type === "movie" ? urlParams.v : undefined)
    ?? (urlParams.v?.startsWith("peli-") ? urlParams.v.slice("peli-".length) : undefined);
  const id = moviePublicId ? `peli-${moviePublicId}` : urlParams?.v ?? "";
  return (
    <>
      <ThemeToaster />
      <WatchVideoPage key={id} id={id} urlParams={urlParams} moviePublicId={moviePublicId} />
    </>
  );
}

function WatchVideoPage({ id, urlParams, moviePublicId }: { id: string; urlParams: WatchSearchParams; moviePublicId?: string }) {
  const cachedView = getWatchViewState(id);
  const [navigationTransitionFinished, setNavigationTransitionFinished] = useState(false);
  const [hasPersistentVideoHandoff, setHasPersistentVideoHandoff] = useState(false);
  const [fromWatchRecommendation, setFromWatchRecommendation] = useState(false);
  const listSlug = urlParams?.list ?? null;
  const listIndex = parseInt(urlParams?.index ?? "1", 10);
  const router = useRouter();
  const { account, isLoggedIn, activeChannel } = useAuth();
  const isAdmin = account?.roles.some((role) => {
    const normalizedRole = role.trim().toLocaleLowerCase();
    return ["admin", "role_admin", "administrador", "administrador de youtube", "youtube admin", "role_youtube_admin"].includes(normalizedRole);
  }) ?? false;
  const relatedChannelId = isLoggedIn ? activeChannel?.canalId ?? null : null;
  const [playlistVideos, setPlaylistVideos] = useState<any[]>([]);
  const [playlistRepeat, setPlaylistRepeat] = useState(false);
  const [playlistShuffle, setPlaylistShuffle] = useState(false);
  const [autoplayEnabled, setAutoplayEnabled] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('yt_autoplay_enabled');
    return saved === null ? true : saved === 'true';
  });
  
  // Determinar si es el último video de la playlist
  const currentPlaylistIndex = playlistVideos.findIndex((v) => v.videoSlug === id);
  const isLastVideoInPlaylist = listSlug ? currentPlaylistIndex === playlistVideos.length - 1 : false;
  const hasNextVideoInPlaylist = listSlug ? currentPlaylistIndex < playlistVideos.length - 1 : false;
  const handlePlaylistData = useCallback((videos: typeof playlistVideos, repeat: boolean, shuffle: boolean) => {
    setPlaylistVideos(videos);
    setPlaylistRepeat(repeat);
    setPlaylistShuffle(shuffle);
  }, []);
  const [videoData, setVideoData] = useState<any>(() => cachedView?.videoData ?? null);
  const mediaFormat = String(videoData?.media?.format ?? "").toUpperCase();
  const playerType: "html5" | "shaka" =
    !moviePublicId && ["HLS", "DASH"].includes(mediaFormat) ? "shaka" : "html5";
  const [loading, setLoading] = useState(() => !cachedView?.videoData);
  const [error, setError] = useState<string | null>(null);
  const [lastRegisteredSecond, setLastRegisteredSecond] = useState(0);
  const [progresoIniciado, setProgresoIniciado] = useState(false);
  const lastProgressUpdateRef = useRef<number>(0);
  const pauseProgressUpdatesRef = useRef<boolean>(false);
  const videoFetchRequestRef = useRef(0);
  const [initialProgressPosition, setInitialProgressPosition] = useState<number | null>(() => {
    const timeMatch = urlParams?.t?.match(/^(\d+)s?$/);
    if (timeMatch) return Number(timeMatch[1]);
    const progress = cachedView?.videoData?.progreso;
    const positionMs = Number(progress?.posicionMs ?? progress?.posicion_ms);
    if (progress && Number.isFinite(positionMs) && !progress.completado) return positionMs / 1000;
    return cachedView?.videoData ? 0 : null;
  });
  const [resolvedPoster, setResolvedPoster] = useState<string | undefined>(undefined);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [relatedVideos, setRelatedVideos] = useState<any[]>(() =>
    cachedView?.relatedChannelId === relatedChannelId ? cachedView.relatedVideos ?? [] : []
  );
  const [relatedShorts, setRelatedShorts] = useState<any[]>(() =>
    cachedView?.relatedChannelId === relatedChannelId ? cachedView.relatedShorts ?? [] : []
  );
  const [relatedVideosLoading, setRelatedVideosLoading] = useState(() =>
    cachedView?.relatedChannelId !== relatedChannelId || !cachedView.relatedVideos
  );
  const [platformIds, setPlatformIds] = useState<number[]>([]);
  const [platformFilterReady, setPlatformFilterReady] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(() => cachedView?.descriptionExpanded ?? false);
  const [descriptionEditorOpen, setDescriptionEditorOpen] = useState(false);
  const [editedDescription, setEditedDescription] = useState("");
  const [savingDescription, setSavingDescription] = useState(false);
  const relatedRequestIdRef = useRef(0);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [likeStateLoading, setLikeStateLoading] = useState(false);
  const [likeActionPending, setLikeActionPending] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const [theaterMode, setTheaterMode] = useState(false);
  const [playerAspectRatio, setPlayerAspectRatio] = useState<number | null>(null);
  const [navigationAspectRatio, setNavigationAspectRatio] = useState<number | null>(null);
  const [lockNavigationAspectRatio, setLockNavigationAspectRatio] = useState(false);
  const effectivePlayerAspectRatio = playerAspectRatio
    ?? navigationAspectRatio;
  const [maxPlayerHeight, setMaxPlayerHeight] = useState(0);
  const [cinematicState, setCinematicState] = useState<CinematicState>({
    enabled: false,
    mode: "off",
    centerColor: "rgb(40, 40, 40)",
    leftColor: "rgb(36, 36, 36)",
    rightColor: "rgb(44, 44, 44)",
    topColor: "rgb(42, 42, 42)",
    bottomColor: "rgb(38, 38, 38)",
    topLeftColor: "rgb(39, 39, 39)",
    topRightColor: "rgb(41, 41, 41)",
    bottomLeftColor: "rgb(37, 37, 37)",
    bottomRightColor: "rgb(39, 39, 39)",
  });

  useEffect(() => {
    syncCinematicLighting(cinematicState, playerType === "html5" && cinematicState.enabled);
  }, [cinematicState, playerType]);

  useEffect(() => clearCinematicLighting, []);
  const backendUrl = config.apiBaseUrl;
  const posterCacheKey = `watch:generated-poster:${id}`;
  const logThumb = (...args: unknown[]) => console.log("[thumb-flow][watch]", ...args);

  useEffect(() => {
    const videoId = Number(videoData?.video?.videoIdNumeric);
    const canalId = activeChannel?.canalId;
    if (!isLoggedIn || !canalId || !Number.isSafeInteger(videoId) || videoId <= 0) {
      setLiked(false);
      setLikeCount(0);
      setLikeStateLoading(false);
      return;
    }

    let cancelled = false;
    setLiked(false);
    setLikeCount(0);
    setLikeStateLoading(true);
    fetch(`${getApiUrl()}/canales/${canalId}/likes/${videoId}`, {
      credentials: "include",
    })
      .then(async (response) => {
        const result = await response.json() as {
          success?: boolean;
          liked?: boolean;
          likes?: number;
          message?: string;
        };
        if (!response.ok || !result.success || typeof result.liked !== "boolean" ||
          typeof result.likes !== "number" || !Number.isFinite(result.likes)) {
          throw new Error(result.message || "No se pudo cargar el estado del me gusta");
        }
        if (!cancelled) {
          setLiked(result.liked);
          setLikeCount(result.likes);
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Error cargando el estado del me gusta:", error);
        toast.error(error instanceof Error ? error.message : "No se pudo cargar el estado del me gusta");
      })
      .finally(() => {
        if (!cancelled) setLikeStateLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeChannel?.canalId, isLoggedIn, videoData?.video?.videoIdNumeric]);

  const updateVideoLike = async (nextLiked: boolean): Promise<boolean> => {
    const canalId = activeChannel?.canalId;
    const videoId = Number(videoData?.video?.videoIdNumeric);
    if (!isLoggedIn) {
      toast.error("Inicia sesión para dar me gusta a los videos.");
      return false;
    }
    if (!canalId) {
      toast.error("Selecciona un canal para dar me gusta.");
      return false;
    }
    if (!Number.isSafeInteger(videoId) || videoId <= 0) {
      toast.error("No se pudo identificar este video.");
      return false;
    }
    if (likeActionPending) return false;

    setLikeActionPending(true);
    try {
      const response = await fetch(`${getApiUrl()}/canales/${canalId}/likes/${videoId}`, {
        method: nextLiked ? "POST" : "DELETE",
        credentials: "include",
      });
      const result = await response.json() as {
        success?: boolean;
        liked?: boolean;
        likes?: number;
        message?: string;
      };
      if (!response.ok || !result.success || typeof result.liked !== "boolean" ||
        typeof result.likes !== "number" || !Number.isFinite(result.likes)) {
        throw new Error(result.message || "No se pudo actualizar el me gusta");
      }

      setLiked(result.liked);
      setLikeCount(result.likes);
      if (result.liked) setDisliked(false);
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo actualizar el me gusta");
      return false;
    } finally {
      setLikeActionPending(false);
    }
  };

  const handleLikeToggle = () => {
    void updateVideoLike(!liked);
  };

  const handleDislikeToggle = async () => {
    const nextDisliked = !disliked;
    if (nextDisliked && liked && !(await updateVideoLike(false))) return;
    setDisliked(nextDisliked);
  };

  useLayoutEffect(() => {
    const transition = readWatchNavigationTransition(id);
    const preparation = readWatchNavigationPreparation(id);
    const layout = transition ?? preparation;
    const hasPreparedAspectRatio = layout?.aspectRatio != null
      && Number.isFinite(layout.aspectRatio)
      && layout.aspectRatio > 0;
    const aspectRatio = hasPreparedAspectRatio ? layout.aspectRatio : null;

    setHasPersistentVideoHandoff(transition?.persistentVideo === true);
    setFromWatchRecommendation(transition?.fromWatchRecommendation === true);
    setNavigationAspectRatio(aspectRatio);
    setLockNavigationAspectRatio(hasPreparedAspectRatio);
    setMaxPlayerHeight(layout?.maxPlayerHeight ?? Math.max(1, window.innerHeight - 120));
    logThumb("aspect-ratio:navigation", {
      id,
      source: transition ? "home-transition" : preparation ? "home-preparation" : "direct-watch",
      aspectRatio,
      locked: hasPreparedAspectRatio,
    });
    if (preparation) clearWatchNavigationPreparation();
  }, [id]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" || typeof ResizeObserver === "undefined") return;

    const resizeObservedElements = new Set<HTMLElement>();
    const styleObservedElements = new Set<HTMLElement>();
    const previousGeometry = new WeakMap<HTMLElement, { width: number; height: number; time: number }>();
    const inspectBox = (element: HTMLElement) => {
      const bounds = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return {
        tag: element.tagName.toLowerCase(),
        id: element.id || null,
        className: typeof element.className === "string" ? element.className : null,
        rect: {
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height,
        },
        offset: { width: element.offsetWidth, height: element.offsetHeight },
        client: { width: element.clientWidth, height: element.clientHeight },
        scroll: { width: element.scrollWidth, height: element.scrollHeight },
        css: {
          width: style.width,
          height: style.height,
          minWidth: style.minWidth,
          maxWidth: style.maxWidth,
          minHeight: style.minHeight,
          maxHeight: style.maxHeight,
          aspectRatio: style.aspectRatio,
          boxSizing: style.boxSizing,
          position: style.position,
          display: style.display,
          overflow: style.overflow,
          transform: style.transform,
          zoom: style.zoom,
          transitionProperty: style.transitionProperty,
          transitionDuration: style.transitionDuration,
          animationName: style.animationName,
          animationDuration: style.animationDuration,
          flex: style.flex,
          gridTemplateColumns: style.gridTemplateColumns,
          padding: style.padding,
          borderWidth: style.borderWidth,
        },
      };
    };
    const logGeometry = (
      phase: string,
      element: HTMLElement,
      trigger: Record<string, unknown> = {},
    ) => {
      const now = performance.now();
      const box = inspectBox(element);
      const previous = previousGeometry.get(element);
      previousGeometry.set(element, { width: box.rect.width, height: box.rect.height, time: now });
      const ancestors = [];
      let ancestor: HTMLElement | null = element.parentElement;
      while (ancestor && ancestors.length < 8) {
        const ancestorBox = inspectBox(ancestor);
        const previousAncestor = previousGeometry.get(ancestor);
        previousGeometry.set(ancestor, {
          width: ancestorBox.rect.width,
          height: ancestorBox.rect.height,
          time: now,
        });
        ancestors.push({
          ...ancestorBox,
          deltaFromPrevious: previousAncestor
            ? {
              width: Number((ancestorBox.rect.width - previousAncestor.width).toFixed(3)),
              height: Number((ancestorBox.rect.height - previousAncestor.height).toFixed(3)),
            }
            : null,
        });
        if (ancestor.tagName === "MAIN") break;
        ancestor = ancestor.parentElement;
      }
      const video = element instanceof HTMLVideoElement
        ? element
        : element.querySelector<HTMLVideoElement>("video");
      const viewTransitionAnimations = document.getAnimations().flatMap((animation) => {
        const effect = animation.effect;
        if (!(effect instanceof KeyframeEffect) || !effect.pseudoElement?.includes("view-transition")) return [];
        return [{
          pseudoElement: effect.pseudoElement,
          playState: animation.playState,
          currentTime: animation.currentTime,
          duration: effect.getComputedTiming().duration,
        }];
      });
      const details = {
        sampledAt: Number(now.toFixed(2)),
        id,
        element: box,
        deltaFromPrevious: previous
          ? {
            elapsedMs: Number((now - previous.time).toFixed(2)),
            width: Number((box.rect.width - previous.width).toFixed(3)),
            height: Number((box.rect.height - previous.height).toFixed(3)),
          }
          : null,
        ancestors,
        video: video
          ? {
            intrinsicWidth: video.videoWidth,
            intrinsicHeight: video.videoHeight,
            currentTime: video.currentTime,
            readyState: video.readyState,
            paused: video.paused,
            rect: (() => {
              const rect = video.getBoundingClientRect();
              return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
            })(),
            objectFit: window.getComputedStyle(video).objectFit,
            objectPosition: window.getComputedStyle(video).objectPosition,
          }
          : null,
        viewTransitionAnimations,
        ...trigger,
      };
      console.log("[thumb-flow][watch]", phase, JSON.stringify(details));
    };
    const resizeObserver = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.target instanceof HTMLElement) {
          logGeometry("player-layout:resize", entry.target, {
            resizeObserverContentRect: {
              width: entry.contentRect.width,
              height: entry.contentRect.height,
            },
          });
        }
      });
    });
    const pendingAttributeChanges = new Map<HTMLElement, Array<{
      attribute: string | null;
      oldValue: string | null;
      newValue: string | null;
    }>>();
    let styleChangeFrame = 0;
    let styleChangeNextFrame = 0;
    const styleObserver = new MutationObserver((records) => {
      records.forEach((record) => {
        if (!(record.target instanceof HTMLElement)) return;
        const changes = pendingAttributeChanges.get(record.target) ?? [];
        changes.push({
          attribute: record.attributeName,
          oldValue: record.oldValue,
          newValue: record.attributeName ? record.target.getAttribute(record.attributeName) : null,
        });
        pendingAttributeChanges.set(record.target, changes);
      });
      if (pendingAttributeChanges.size === 0 || styleChangeFrame !== 0) return;
      styleChangeFrame = window.requestAnimationFrame(() => {
        styleChangeNextFrame = window.requestAnimationFrame(() => {
          styleChangeFrame = 0;
          styleChangeNextFrame = 0;
          pendingAttributeChanges.forEach((changes, element) => {
            if (element.isConnected) {
              logGeometry("player-layout:attribute-change", element, { changes });
            }
          });
          pendingAttributeChanges.clear();
        });
      });
    });
    const selector = "[data-watch-video-player-transition], #persistent-player-slot, video[data-persistent-adopted='true']";
    const observeElement = (element: HTMLElement) => {
      if (!resizeObservedElements.has(element)) {
        resizeObservedElements.add(element);
        resizeObserver.observe(element);
      }
      let current: HTMLElement | null = element;
      while (current) {
        if (!styleObservedElements.has(current)) {
          styleObservedElements.add(current);
          styleObserver.observe(current, {
            attributes: true,
            attributeOldValue: true,
            attributeFilter: ["class", "style"],
          });
        }
        if (current.tagName === "MAIN") break;
        current = current.parentElement;
      }
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (element.isConnected) logGeometry("player-layout:observe", element);
      }));
    };
    const observeAddedNode = (node: Node) => {
      if (!(node instanceof HTMLElement)) return;
      if (node.matches(selector)) observeElement(node);
      node.querySelectorAll<HTMLElement>(selector).forEach(observeElement);
    };
    const mutationObserver = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(observeAddedNode));
    });

    document.querySelectorAll<HTMLElement>(selector).forEach(observeElement);
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      mutationObserver.disconnect();
      styleObserver.disconnect();
      resizeObserver.disconnect();
      if (styleChangeFrame !== 0) window.cancelAnimationFrame(styleChangeFrame);
      if (styleChangeNextFrame !== 0) window.cancelAnimationFrame(styleChangeNextFrame);
      pendingAttributeChanges.clear();
    };
  }, [id]);

  useEffect(() => {
    const transition = readWatchNavigationTransition(id);
    if (!transition || transition.finished) {
      if (transition?.finished) {
        if (transition.persistentVideo) clearPersistentVideoTransitionName();
        clearWatchNavigationTransition(id);
      }
      setHasPersistentVideoHandoff(false);
      setFromWatchRecommendation(false);
      setNavigationTransitionFinished(true);
      return;
    }

    setNavigationTransitionFinished(false);
    const handleTransitionFinished = (event: Event) => {
      const detail = (event as CustomEvent<{ videoId?: string }>).detail;
      if (detail?.videoId !== id) return;
      if (transition.persistentVideo) clearPersistentVideoTransitionName();
      clearWatchNavigationTransition(id);
      setHasPersistentVideoHandoff(false);
      setFromWatchRecommendation(false);
      setNavigationTransitionFinished(true);
    };

    window.addEventListener(WATCH_NAVIGATION_TRANSITION_EVENT, handleTransitionFinished);
    if (readWatchNavigationTransition(id)?.finished) {
      handleTransitionFinished(new CustomEvent(WATCH_NAVIGATION_TRANSITION_EVENT, {
        detail: { videoId: id },
      }));
    }

    return () => window.removeEventListener(WATCH_NAVIGATION_TRANSITION_EVENT, handleTransitionFinished);
  }, [id]);

  const saveVideoDescription = async () => {
    setSavingDescription(true);
    try {
      const response = await fetch(`${getApiUrl()}/admin/videos/${encodeURIComponent(id)}/descripcion`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ descripcion: editedDescription }),
      });
      const result = await response.json() as { success?: boolean; message?: string };
      if (!response.ok || !result.success) {
        throw new Error(result.message || "No se pudo guardar la descripción");
      }

      const updatedVideoData = {
        ...videoData,
        video: { ...videoData.video, description: editedDescription },
      };
      setVideoData(updatedVideoData);
      saveWatchViewState(id, { videoData: updatedVideoData });
      setDescriptionEditorOpen(false);
      toast.success("Descripción actualizada correctamente");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo guardar la descripción");
    } finally {
      setSavingDescription(false);
    }
  };

  useEffect(() => {
    if (!navigationTransitionFinished) return;

    const updateMaxPlayerHeight = () => setMaxPlayerHeight(Math.max(1, window.innerHeight - 120));
    updateMaxPlayerHeight();
    window.addEventListener("resize", updateMaxPlayerHeight);
    return () => window.removeEventListener("resize", updateMaxPlayerHeight);
  }, [maxPlayerHeight, navigationTransitionFinished]);

  // Configurar nprogress para la barra de carga tipo YouTube
  useEffect(() => {
    NProgress.configure({ 
      minimum: 0.1, 
      speed: 300, 
      trickleSpeed: 200,
      showSpinner: false 
    });
  }, []);

  // Obtener videos relacionados del backend
  useEffect(() => {
    setPlatformIds(readPlatformIds());
    setPlatformFilterReady(true);
    return subscribeToPlatformFilter(setPlatformIds);
  }, []);

  useEffect(() => {
    if (!id) {
      setRelatedVideos([]);
      setRelatedShorts([]);
      setRelatedVideosLoading(false);
      return;
    }

    if (!navigationTransitionFinished) return;
    if (!platformFilterReady) return;

    const cachedRelatedState = getWatchViewState(id);
    const cachedRelatedVideos = cachedRelatedState?.relatedVideos;
    const cachedRelatedShorts = cachedRelatedState?.relatedShorts;
    const cachedPlatformIds = cachedRelatedState?.relatedPlatformIds;
    if (cachedRelatedVideos && cachedPlatformIds &&
      cachedRelatedShorts !== undefined &&
      cachedRelatedState?.relatedChannelId === relatedChannelId &&
      cachedPlatformIds.length === platformIds.length &&
      cachedPlatformIds.every((platformId, index) => platformId === platformIds[index])) {
      setRelatedVideos(cachedRelatedVideos);
      setRelatedShorts(cachedRelatedShorts);
      setRelatedVideosLoading(false);
      return;
    }

    const requestId = ++relatedRequestIdRef.current;
    const controller = new AbortController();
    let cancelled = false;

    const fetchRelatedVideos = async () => {
      const requestStartedAt = performance.now();
      const apiUrl = getApiUrl();
      const requestUrl = `${apiUrl}/public/recomendaciones/watch`;
      const requestBody = JSON.stringify({
        limitVideos: 16,
        limitShorts: 10,
        offset: 0,
        plataformaIds: platformIds,
        recent: false,
        canalId: relatedChannelId,
      });
      let responseUrl = requestUrl;
      console.info("[RELATED] Solicitando recomendaciones", {
        loggedIn: isLoggedIn,
        hasActiveChannel: relatedChannelId != null,
        platformCount: platformIds.length,
      });

      try {
        setRelatedVideosLoading(true);
        const requestOptions: RequestInit = {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: requestBody,
          signal: controller.signal,
        };
        let response = await fetch(responseUrl, requestOptions);
        if (response.status === 404) {
          responseUrl = `${apiUrl}/public/recomendaciones`;
          console.warn("[RELATED] La ruta watch aún no está desplegada; usando endpoint compatible", {
            status: response.status,
            fallback: responseUrl,
          });
          response = await fetch(responseUrl, requestOptions);
        }

        if (cancelled || requestId !== relatedRequestIdRef.current) return;

        const responseText = await response.text();
        let data: { success: boolean; videos?: any[]; shorts?: any[]; message?: string };
        try {
          data = JSON.parse(responseText) as typeof data;
        } catch {
          const responsePreview = responseText.trim().replace(/\s+/g, " ").slice(0, 500);
          const errorDetails = [
            `POST ${responseUrl}`,
            `HTTP ${response.status} ${response.statusText}`,
            `Content-Type: ${response.headers.get("content-type") || "desconocido"}`,
            "La respuesta no es JSON",
            responsePreview || "(respuesta vacía)",
          ].join("\n");
          console.error("[RELATED] Respuesta no JSON del servidor", errorDetails);
          notifyRecommendationsError(errorDetails);
          setRelatedVideos([]);
          setRelatedShorts([]);
          return;
        }

        console.info("[RELATED] Respuesta de recomendaciones", {
          status: response.status,
          ok: response.ok,
          durationMs: Math.round(performance.now() - requestStartedAt),
          videos: data.videos?.length ?? 0,
          shorts: data.shorts?.length ?? 0,
        });

        if (response.ok && data.success && data.videos) {
          // Transformar los datos del API al formato que espera VideoCard
          const transformed = data.videos
            .filter((v: any) => v.slug !== id)
            .map((v: any) => ({
              id: v.slug, // VideoCard usa id para la URL
              title: v.titulo,
              thumbnail: normalizeMinioUrl(v.thumbnailUrl),
              channel: {
                name: v.canal?.nombre || "Canal",
                avatarUrl: v.canal?.avatarUrl,
                slug: v.canal?.slug,
                verified: v.canal?.verificado || false,
              },
              views: v.vistas?.toString() || "0",
              uploadedAt: v.creadoEn ? new Date(v.creadoEn).toLocaleDateString() : "",
              duration: v.durationSeconds ? formatDuration(v.durationSeconds) : "0:00",
              durationSeconds: v.durationSeconds,
              plataforma: v.plataforma,
              progressMs: v.progreso?.posicionMs,
              progressDurationMs: v.progreso?.duracionMs,
              progressCompleted: v.progreso?.completado,
            }));
          const related = transformed.slice(0, 15);
          const transformedShorts = (data.shorts || []).map((short: any) => ({
            id: short.slug,
            title: short.titulo,
            thumbnail: normalizeMinioUrl(short.thumbnailUrl) ?? short.thumbnailUrl,
            duration: `${short.durationSeconds}s`,
            durationSeconds: short.durationSeconds,
            views: formatShortViews(short.vistas || 0),
            uploadedAt: short.creadoEn ? new Date(short.creadoEn).toLocaleDateString() : "",
            progressMs: short.progreso?.posicionMs,
            progressDurationMs: short.progreso?.duracionMs,
            progressCompleted: short.progreso?.completado,
            plataforma: short.plataforma,
            channel: {
              id: short.canal?.slug || "",
              name: short.canal?.nombre || "Canal",
              avatar: normalizeMinioUrl(short.canal?.avatarUrl) ?? short.canal?.avatarUrl ?? null,
              verified: short.canal?.verificado || false,
            },
          }));
          setRelatedVideos(related);
          setRelatedShorts(transformedShorts);
          saveWatchViewState(id, { relatedVideos: related, relatedShorts: transformedShorts, relatedPlatformIds: platformIds, relatedChannelId });
        } else {
          notifyRecommendationsError([
            `POST ${responseUrl}`,
            `HTTP ${response.status} ${response.statusText}`,
            data.message || "La API no devolvió recomendaciones",
          ].join("\n"));
          console.warn("[RELATED] El backend no devolvió recomendaciones", {
            status: response.status,
            message: data.message,
          });
          setRelatedVideos([]);
          setRelatedShorts([]);
        }
      } catch (err) {
        if (cancelled || requestId !== relatedRequestIdRef.current || (err instanceof DOMException && err.name === "AbortError")) return;
        console.error("[RELATED] Error obteniendo videos relacionados:", err);
        notifyRecommendationsError([
          `POST ${responseUrl}`,
          err instanceof Error ? `${err.name}: ${err.message}\n${err.stack || ""}` : String(err),
        ].join("\n"));
        setRelatedVideos([]);
        setRelatedShorts([]);
      } finally {
        if (!cancelled && requestId === relatedRequestIdRef.current) setRelatedVideosLoading(false);
      }
    };

    void fetchRelatedVideos();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id, navigationTransitionFinished, platformIds, platformFilterReady, isLoggedIn, activeChannel?.canalId, relatedChannelId]);

  // Función para obtener el siguiente video en la playlist
  const getNextVideo = (): { videoSlug: string; index: number } | null => {
    if (!playlistVideos.length || !listSlug) return null;
    
    const currentIdx = playlistVideos.findIndex((v) => v.videoSlug === id);
    if (currentIdx === -1) return null;
    
    if (playlistShuffle) {
      const others = playlistVideos.filter((_, i) => i !== currentIdx);
      if (!others.length) return null;
      const random = others[Math.floor(Math.random() * others.length)];
      return { videoSlug: random.videoSlug, index: playlistVideos.indexOf(random) + 1 };
    }
    
    if (currentIdx < playlistVideos.length - 1) {
      return { videoSlug: playlistVideos[currentIdx + 1].videoSlug, index: currentIdx + 2 };
    }
    
    if (playlistRepeat) {
      return { videoSlug: playlistVideos[0].videoSlug, index: 1 };
    }
    
    return null;
  };

  // Obtener siguiente video recomendado del backend
  const getSiguienteVideoRecomendado = async (currentVideoSlug: string, canalSlug?: string): Promise<string | null> => {
    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/public/recomendaciones/watch/siguiente`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoSlug: currentVideoSlug, canalSlug, plataformaIds: readPlatformIds() }),
      });
      const data = await response.json() as { 
        success: boolean; 
        video?: { slug: string }; 
        tipo?: string;
        message?: string;
      };
      
      if (data.success && data.video) {
        console.log("[RECOMENDACION] Siguiente video encontrado:", data.video.slug, "tipo:", data.tipo);
        return data.video.slug;
      }
      console.log("[RECOMENDACION] No se encontró siguiente video");
      return null;
    } catch (err) {
      console.error("[RECOMENDACION] Error obteniendo siguiente video:", err);
      return null;
    }
  };

  // Navegar al siguiente video sin recargar la página
  const handleVideoEnded = async (currentTime: number, duration: number) => {
    // Primero detener el progreso
    detenerProgreso(currentTime, duration);
    
    // Si estamos en modo playlist
    if (listSlug) {
      const next = getNextVideo();
      if (next) {
        // Si hay un siguiente video en la playlist, siempre navegar (independiente de autoplay)
        console.log("[PLAYLIST] Video terminado, navegando al siguiente:", next.videoSlug);
        sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, next.videoSlug);
        NProgress.start();
        router.push(`/watch?v=${next.videoSlug}&list=${listSlug}&index=${next.index}`);
        setTimeout(() => NProgress.done(), 500);
      } else if (autoplayEnabled) {
        // Es el último video y autoplay está activado - buscar video recomendado
        console.log("[PLAYLIST] Último video terminado, autoplay activado - buscando video recomendado");
        const canalSlug = videoData?.channel?.slug;
        const siguienteSlug = await getSiguienteVideoRecomendado(id, canalSlug);
        if (siguienteSlug) {
          sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, siguienteSlug);
          NProgress.start();
          router.push(`/watch?v=${siguienteSlug}`);
          setTimeout(() => NProgress.done(), 500);
        }
      } else {
        console.log("[PLAYLIST] Video terminado, autoplay desactivado o no hay siguiente video");
      }
    } else if (autoplayEnabled) {
      // Video normal sin playlist y autoplay activado - reproducir el primer video de la lista
      console.log("[VIDEO] Video terminado, autoplay activado - reproduciendo el primero de la fila");
      if (relatedVideos.length > 0) {
        const firstVideo = relatedVideos[0];
        sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, firstVideo.id);
        NProgress.start();
        router.push(`/watch?v=${firstVideo.id}`);
        setTimeout(() => NProgress.done(), 500);
      }
    } else {
      console.log("[VIDEO] Video terminado, autoplay desactivado");
    }
  };

  const getActiveMediaElement = (): HTMLMediaElement | null => {
    const mediaElements = Array.from(document.querySelectorAll<HTMLMediaElement>("video, audio"));
    const activeAudio = mediaElements.find((media) => media instanceof HTMLAudioElement && !media.paused && !media.ended);
    if (activeAudio) return activeAudio;

    const playerSlot = document.getElementById("persistent-player-slot");
    const playerMedia = Array.from(playerSlot?.querySelectorAll<HTMLMediaElement>("video, audio") ?? []);
    return playerMedia.find((media) => !media.paused && !media.ended)
      ?? playerMedia.find((media) => media.readyState > 0)
      ?? mediaElements.find((media) => !media.paused && !media.ended)
      ?? mediaElements.find((media) => media instanceof HTMLVideoElement && media.readyState > 0)
      ?? mediaElements[0]
      ?? null;
  };

  const handleMediaNext = () => {
    const currentMedia = getActiveMediaElement();
    if (currentMedia) detenerProgreso(currentMedia.currentTime, currentMedia.duration);

    const next = getNextVideo();
    if (next && listSlug) {
      sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, next.videoSlug);
      NProgress.start();
      router.push(`/watch?v=${next.videoSlug}&list=${listSlug}&index=${next.index}`);
      setTimeout(() => NProgress.done(), 500);
      return;
    }

    const nextRecommended = relatedVideos[0];
    if (nextRecommended?.id) {
      sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, nextRecommended.id);
      NProgress.start();
      router.push(`/watch?v=${nextRecommended.id}`);
      setTimeout(() => NProgress.done(), 500);
    }
  };

  const handleMediaPrevious = () => {
    const currentMedia = getActiveMediaElement();
    if (currentMedia && currentMedia.currentTime > 3) {
      currentMedia.currentTime = 0;
      return;
    }

    if (!listSlug) {
      if (currentMedia) currentMedia.currentTime = 0;
      return;
    }

    const currentIndex = playlistVideos.findIndex((playlistVideo) => playlistVideo.videoSlug === id);
    const previousVideo = currentIndex > 0 ? playlistVideos[currentIndex - 1] : null;
    if (previousVideo) {
      sessionStorage.setItem(WATCH_SOUND_NAVIGATION_KEY, previousVideo.videoSlug);
      NProgress.start();
      router.push(`/watch?v=${previousVideo.videoSlug}&list=${listSlug}&index=${currentIndex}`);
      setTimeout(() => NProgress.done(), 500);
    } else if (currentMedia) {
      currentMedia.currentTime = 0;
    }
  };

  useMediaSession({
    enabled: Boolean(videoData),
    id,
    title: videoData?.video?.title?.trim() || "Video",
    artist: videoData?.channel?.name?.trim() || "Canal",
    album: moviePublicId ? "YouTube Películas" : "YouTube",
    artworkUrl: resolvedPoster,
    getMediaElement: getActiveMediaElement,
    onNext: handleMediaNext,
    onPrevious: handleMediaPrevious,
  });

  // Iniciar progreso de reproducción
  const iniciarProgreso = async () => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (progresoIniciado) return;
    
    try {
      const apiUrl = getApiUrl();
      const duracionMs = (videoData.video.duration || 0) * 1000;
      
      const response = await fetch(`${apiUrl}/canales/${activeChannel.canalId}/progreso/iniciar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoData.video.videoIdNumeric,
          duracionMs,
        }),
      });
      
      if (response.ok) {
        const data = await response.json() as { posicionMs?: number };
        const positionSeconds = Number(data.posicionMs) / 1000;
        if (Number.isFinite(positionSeconds) && positionSeconds > 0) {
          setInitialProgressPosition((current) => current && current > 0 ? current : positionSeconds);
        }
        setProgresoIniciado(true);
        console.log("[PROGRESO] Iniciado:", data);
      }
    } catch (err) {
      console.error("Error iniciando progreso:", err);
    }
  };

  // Actualizar progreso periódicamente
  const actualizarProgreso = async (currentTime: number, duration: number) => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (!progresoIniciado) return;
    
    // Pausar actualizaciones si se acaba de hacer un seek manual
    if (pauseProgressUpdatesRef.current) return;
    
    // Solo actualizar cada 5 segundos
    const ahora = Date.now();
    if (ahora - lastProgressUpdateRef.current < 5000) return;
    
    try {
      const apiUrl = getApiUrl();
      const posicionMs = Math.floor(currentTime * 1000);
      const duracionMs = Math.floor(duration * 1000);
      
      console.log(`[PROGRESO] Actualización automática (cada 5s) - Posición: ${Math.floor(currentTime)}s`);
      
      fetch(`${apiUrl}/canales/${activeChannel.canalId}/progreso/actualizar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoData.video.videoIdNumeric,
          posicionMs,
          duracionMs,
        }),
      }).catch(err => console.error("Error actualizando progreso:", err));
      
      lastProgressUpdateRef.current = ahora;
    } catch (err) {
      console.error("Error en actualizarProgreso:", err);
    }
  };

  // Detener progreso (pause, ended, cerrar pestaña, seek manual)
  const detenerProgreso = async (currentTime: number, duration: number, isManualSeek: boolean = false) => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (!progresoIniciado) return;
    
    try {
      const apiUrl = getApiUrl();
      const posicionMs = Math.floor(currentTime * 1000);
      const duracionMs = Math.floor(duration * 1000);
      
      console.log("[PROGRESO][DETENER] ⚡ Guardando posición:", {
        segundos: currentTime.toFixed(2),
        posicionMs,
        duracionMs,
        videoId: videoData.video.videoIdNumeric,
        isManualSeek
      });
      
      // Si es un seek manual, pausar actualizaciones automáticas por 3 segundos
      if (isManualSeek) {
        pauseProgressUpdatesRef.current = true;
        setTimeout(() => {
          pauseProgressUpdatesRef.current = false;
          console.log("[PROGRESO] Actualizaciones automáticas reactivadas");
        }, 3000);
      }
      
      await fetch(`${apiUrl}/canales/${activeChannel.canalId}/progreso/detener`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoData.video.videoIdNumeric,
          posicionMs,
          duracionMs,
        }),
      });
      
      console.log("[PROGRESO][DETENER] ✓ Guardado exitoso");
    } catch (err) {
      console.error("Error deteniendo progreso:", err);
    }
  };

  // Registrar historial diario (mantener para estadísticas)
  const registrarHistorial = async (currentTime: number, duration: number) => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    
    // Permitir siempre la llamada inicial (currentTime = 0)
    if (currentTime !== 0 && Math.abs(currentTime - lastRegisteredSecond) < 5) return;
    
    try {
      const completado = currentTime >= duration - 5;
      const apiUrl = getApiUrl();
      
      if (currentTime === 0) {
        console.log(`[HISTORIAL] LLAMADA INICIAL al cargar la página - Actualizando actualizado_en`);
      } else {
        console.log(`[HISTORIAL] Actualización automática (cada 5s) - Segundo: ${Math.floor(currentTime)}s, Completado: ${completado}`);
      }
      
      fetch(`${apiUrl}/canales/${activeChannel.canalId}/historial/registrar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoData.video.videoIdNumeric,
          ultimoSegundoVisto: Math.floor(currentTime),
          segundosVistos: Math.floor(currentTime),
          completado,
        }),
      })
        .then(res => res.json())
        .then((data: any) => {
          console.log("[HISTORIAL] ✓ Respuesta del servidor:", data);
          if (data.registro) {
            console.log("[HISTORIAL] ✓ Registro actualizado:", {
              id: data.registro.id_historial_videos_vistos,
              ultimo_segundo_visto: data.registro.ultimo_segundo_visto,
              segundos_vistos: data.registro.segundos_vistos,
              completado: data.registro.completado,
              actualizado_en: data.registro.actualizado_en
            });
          }
        })
        .catch(err => console.error("Error registrando historial:", err));
      
      setLastRegisteredSecond(currentTime);
    } catch (err) {
      console.error("Error en registrarHistorial:", err);
    }
  };

  // Iniciar progreso cuando el video carga
  useEffect(() => {
    if (navigationTransitionFinished && videoData && isLoggedIn && activeChannel?.canalId) {
      iniciarProgreso();
      // Registrar inicio en historial (actualiza actualizado_en)
      registrarHistorial(0, videoData.video.duration || 0);
    }
  }, [navigationTransitionFinished, videoData?.video?.videoIdNumeric, videoData?.video?.duration, isLoggedIn, activeChannel?.canalId]);

  // Guardar progreso al cerrar pestaña
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (progresoIniciado && videoData?.video?.videoIdNumeric) {
        const video = document.querySelector('video');
        if (video) {
          detenerProgreso(video.currentTime, video.duration);
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [progresoIniciado, videoData?.video?.videoIdNumeric]);

  useEffect(() => {
    if (playerType !== "html5" && theaterMode) {
      setTheaterMode(false);
    }
  }, [playerType, theaterMode]);

  useEffect(() => {
    if (playerType !== "html5") {
      setCinematicState({
        enabled: false,
        mode: "off",
        centerColor: "rgb(40, 40, 40)",
        leftColor: "rgb(36, 36, 36)",
        rightColor: "rgb(44, 44, 44)",
        topColor: "rgb(42, 42, 42)",
        bottomColor: "rgb(38, 38, 38)",
        topLeftColor: "rgb(39, 39, 39)",
        topRightColor: "rgb(41, 41, 41)",
        bottomLeftColor: "rgb(37, 37, 37)",
        bottomRightColor: "rgb(39, 39, 39)",
      });
    }
  }, [playerType]);

  useEffect(() => {
    if (!navigationTransitionFinished) return;

    let cancelled = false;
    let statsTimer: ReturnType<typeof setTimeout> | null = null;
    let fullDataTimer: ReturnType<typeof setTimeout> | null = null;

    async function fetchVideo() {
      if (!id) {
        setError("Falta el identificador del video en la URL.");
        setLoading(false);
        return;
      }

      const timeParam = urlParams?.t;
      const canalIdParaAPI = getStoredCanalId();
      const requestId = videoFetchRequestRef.current + 1;
      videoFetchRequestRef.current = requestId;

      try {
        setLoading((prev) => prev || !videoData);
        setError(null);
        if (!cachedView?.videoData) setInitialProgressPosition(null);
        setProgresoIniciado(false);
        lastProgressUpdateRef.current = 0;
        setLastRegisteredSecond(0);
        const timeMatch = timeParam?.match(/^(\d+)s?$/);
        const timeFromUrl = timeMatch ? parseInt(timeMatch[1], 10) : null;

        if (moviePublicId) {
          const response = await fetch(`${getApiUrl()}/cliente/peliculas/watch/${encodeURIComponent(moviePublicId)}`, {
            credentials: "include",
          });
          const result = await response.json() as { success?: boolean; message?: string; data?: any };
          if (!response.ok || !result.success || !result.data) {
            throw new Error(result.message || "No se pudo cargar la película");
          }

          const movie = result.data;
          const movieView = {
            video: {
              title: movie.title,
              description: movie.synopsis || movie.description || "",
              thumbnailUrl: movie.thumbnails?.[0]?.url || movie.thumbnail?.url || movie.posters?.[0]?.url,
              duration: movie.media?.sourceDuration || (movie.durationMinutes ? movie.durationMinutes * 60 : 0),
              views: movie.totalViews || 0,
            },
            channel: { name: "Películas", avatarUrl: undefined, slug: undefined, verified: false, subscribers: 0 },
            media: { format: movie.media?.streaming?.hls ? "HLS" : "MP4" },
            movie,
          };
          setVideoData(movieView);
          saveWatchViewState(id, { videoData: movieView });
          setInitialProgressPosition(timeFromUrl ?? 0);
          return;
        }
        
        if (timeFromUrl !== null) console.log("[WATCH] Tiempo desde URL:", timeFromUrl, "segundos");
        console.log("[WATCH] Cargando video prioritario con canalId:", canalIdParaAPI, "timeFromUrl:", timeFromUrl);

        const fastData = await getVideoFastFromAPI(id, canalIdParaAPI);
        if (cancelled || videoFetchRequestRef.current !== requestId) return;

        if (fastData && typeof fastData === "object" && "error" in (fastData as any) && (fastData as any).error) {
          const err = (fastData as any).error as { status?: number; message?: string };
          setError(err.message || "Este video no está disponible públicamente");
          setVideoData(null);
          return;
        }

        if (fastData) {
          setVideoData(fastData);
          saveWatchViewState(id, { videoData: fastData });
          setError(null);
          
          const progresoBackend = fastData.progreso;
          const posicionMsBackend = Number(progresoBackend?.posicionMs ?? progresoBackend?.posicion_ms);
          if (timeFromUrl !== null) {
            setInitialProgressPosition(timeFromUrl);
            console.log("[PROGRESO] Usando tiempo explícito de URL:", timeFromUrl, "segundos");
          } else if (progresoBackend && Number.isFinite(posicionMsBackend)) {
            const posicionSegundos = progresoBackend.completado ? 0 : Math.max(0, posicionMsBackend / 1000);
            setInitialProgressPosition(posicionSegundos);
            console.log("[PROGRESO] Continuando desde backend:", posicionSegundos, "segundos");
          } else {
            setInitialProgressPosition(0);
          }
          
          fullDataTimer = setTimeout(() => {
            void getVideoFromAPI(id, canalIdParaAPI).then((fullData) => {
              if (cancelled || videoFetchRequestRef.current !== requestId || !fullData) return;
              if (typeof fullData === "object" && "error" in fullData) return;

              const enrichedData = {
                ...fullData,
                progreso: fastData.progreso ?? fullData.progreso,
              };
              setVideoData(enrichedData);
              saveWatchViewState(id, { videoData: enrichedData });
            });
          }, 3000);

          statsTimer = setTimeout(() => {
            if (!cancelled) registerVideoStats(id, { watchTimeSegundos: 0 });
          }, 2500);
        } else {
          setError("Video no encontrado");
        }
      } catch (err) {
        if (cancelled) return;
        console.error("Error loading video:", err);
        setError("Error al cargar el video");
      } finally {
        if (!cancelled && videoFetchRequestRef.current === requestId) {
          setLoading(false);
        }
      }
    }
    void fetchVideo();
    return () => {
      cancelled = true;
      if (statsTimer) clearTimeout(statsTimer);
      if (fullDataTimer) clearTimeout(fullDataTimer);
    };
  }, [id, moviePublicId, navigationTransitionFinished, urlParams?.t]);

  useEffect(() => {
    setResolvedPoster(undefined);
    setThumbnailFailed(false);
    try {
      const cachedPoster = normalizeMinioUrl(window.localStorage.getItem(posterCacheKey));
      if (cachedPoster) {
        logThumb("cache hit", { id, posterCacheKey, length: cachedPoster.length });
        setResolvedPoster(cachedPoster);
      } else {
        logThumb("cache miss", { id, posterCacheKey });
      }
    } catch {
      // Ignore localStorage read errors.
      logThumb("cache read error", { id, posterCacheKey });
    }
  }, [id, posterCacheKey]);

  useEffect(() => {
    if (!videoData?.video) return;

    const initialPoster = normalizeMinioUrl(videoData.video?.thumbnailUrl as string | undefined);
    if (!initialPoster) {
      logThumb("no thumbnailUrl from API", { id });
      setThumbnailFailed(true);
      return;
    }

    let cancelled = false;
    const image = document.createElement("img");

    image.onload = () => {
      if (!cancelled) {
        logThumb("thumbnailUrl OK", { id, initialPoster });
        setResolvedPoster(initialPoster);
        setThumbnailFailed(false);
      }
    };
    image.onerror = () => {
      if (!cancelled) {
        logThumb("thumbnailUrl failed, will generate from MP4", { id, initialPoster });
        setThumbnailFailed(true);
      }
    };
    image.src = initialPoster;

    return () => {
      cancelled = true;
    };
  }, [id, videoData?.video?.thumbnailUrl]);

  useEffect(() => {
    if (!videoData?.video) return;
    if (!thumbnailFailed || resolvedPoster) return;

    logThumb("starting canvas thumbnail generation", { id });
    let cancelled = false;
    const tempVideo = document.createElement("video");
    tempVideo.preload = "metadata";
    tempVideo.crossOrigin = "anonymous";
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.src = getLocalVideoStreamUrl(id, backendUrl);

    const cleanup = () => {
      tempVideo.removeAttribute("src");
      tempVideo.load();
    };

    const onLoadedData = () => {
      const targetTime =
        Number.isFinite(tempVideo.duration) && tempVideo.duration > 0
          ? Math.min(2, Math.max(0, tempVideo.duration * 0.25))
          : 2;
      tempVideo.currentTime = targetTime;
    };

    const onSeeked = () => {
      try {
        if (!tempVideo.videoWidth || !tempVideo.videoHeight) return;
        const canvas = document.createElement("canvas");
        const targetWidth = Math.min(640, tempVideo.videoWidth);
        canvas.width = targetWidth;
        canvas.height = Math.max(1, Math.round((tempVideo.videoHeight / tempVideo.videoWidth) * targetWidth));
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.drawImage(tempVideo, 0, 0, canvas.width, canvas.height);
        const thumb = canvas.toDataURL("image/jpeg", 0.85);
        if (!cancelled) {
          try {
            window.localStorage.setItem(posterCacheKey, thumb);
            const cachedPoster = window.localStorage.getItem(posterCacheKey) || undefined;
            logThumb("generated thumbnail saved to cache", { id, posterCacheKey, length: thumb.length, cacheReadable: Boolean(cachedPoster) });
            if (cachedPoster) {
              setResolvedPoster(cachedPoster);
            } else {
              logThumb("cache write/read verification failed; not using direct generated image", { id, posterCacheKey });
            }
          } catch {
            logThumb("cache write failed; fallback image not applied because policy is cache-first", { id, posterCacheKey, length: thumb.length });
          }
        }
      } catch {
        // Ignore canvas/CORS errors; UI fallback will still render.
        logThumb("canvas generation failed (likely CORS/read error)", { id });
      } finally {
        cleanup();
      }
    };

    const onError = () => {
      logThumb("temp video error while generating thumbnail", { id });
      cleanup();
    };

    tempVideo.addEventListener("loadeddata", onLoadedData, { once: true });
    tempVideo.addEventListener("seeked", onSeeked, { once: true });
    tempVideo.addEventListener("error", onError, { once: true });
    tempVideo.load();

    return () => {
      cancelled = true;
      tempVideo.removeEventListener("loadeddata", onLoadedData);
      tempVideo.removeEventListener("seeked", onSeeked);
      tempVideo.removeEventListener("error", onError);
      cleanup();
    };
  }, [videoData, resolvedPoster, thumbnailFailed, id, backendUrl, posterCacheKey]);

  useEffect(() => {
    return () => {
      document.title = "YouTube";
    };
  }, []);

  useEffect(() => {
    const title = videoData?.video?.title?.trim();
    document.title = title ? `${title} - YouTube` : "YouTube";
  }, [videoData?.video?.title]);

  // Atajos de teclado para navegar por porcentaje o por los extremos del video.
  useEffect(() => {
    const handleKeyboardShortcuts = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)
      ) {
        return;
      }

      const video = document.getElementById("persistent-player-slot")?.querySelector("video")
        ?? document.querySelector("video");
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;

      if (e.key === "Home" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        video.currentTime = 0;
        return;
      }
      if (e.key === "End" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        video.currentTime = video.duration;
        return;
      }
      if (e.key >= "0" && e.key <= "9" && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const percent = parseInt(e.key) * 10;
        video.currentTime = (percent / 100) * video.duration;
      }
    };

    window.addEventListener('keydown', handleKeyboardShortcuts);
    return () => window.removeEventListener('keydown', handleKeyboardShortcuts);
  }, []);

  if (!navigationTransitionFinished || (loading && !videoData)) {
    return (
      <div className="mx-auto flex min-h-[80vh] max-w-[1800px] flex-col gap-4 px-0 py-2 sm:gap-6 sm:px-4 sm:py-4 lg:flex-row lg:px-6">
        <div className="min-w-0 flex-1">
          <div
            id="persistent-player-slot"
            data-watch-video-id={id}
            data-watch-player-placeholder
            data-watch-video-player-transition
            className="relative aspect-video w-full overflow-hidden rounded-xl bg-black"
            style={{
              viewTransitionName: hasPersistentVideoHandoff
                ? "none"
                : fromWatchRecommendation
                  ? WATCH_RECOMMENDATION_TRANSITION_NAME
                  : "watch-video-player",
              ...(navigationAspectRatio ? {
                aspectRatio: `${navigationAspectRatio} / 1`,
                ...(maxPlayerHeight > 0 ? {
                  width: `min(100%, ${maxPlayerHeight * navigationAspectRatio}px)`,
                  marginInline: "auto",
                } : {}),
              } : {}),
            }}
          />
          <p role="status" className="mt-4 text-center text-text-secondary">Cargando video...</p>
        </div>
        <aside aria-hidden="true" className="w-full shrink-0 self-start px-3 sm:px-0 lg:w-[402px]">
          <div className="flex flex-col gap-3">
            {[...Array(5)].map((_, index) => (
              <div key={index} className="flex animate-pulse gap-2">
                <div className="h-[94px] w-[168px] shrink-0 rounded-lg bg-white/10" />
                <div className="flex-1 space-y-2 py-1">
                  <div className="h-4 w-3/4 rounded bg-white/10" />
                  <div className="h-3 w-1/2 rounded bg-white/10" />
                  <div className="h-3 w-1/3 rounded bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    );
  }

  if (error || !videoData) {
    return (
      <div className="min-h-[80vh] w-full flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[720px] flex flex-col items-center text-center">
          <Image
            src="/img/unavailable_video_dark_theme.png"
            alt="Video no disponible"
            width={640}
            height={360}
            priority
            className="w-full h-auto max-w-[460px] sm:max-w-[520px]"
          />
          <p className="mt-6 text-xl sm:text-2xl font-semibold text-foreground">{error || "Este video ya no esta disponible"}</p>
          <Link
            href="/"
            aria-label="VOLVER A LA PAGINA PRINCIPAL"
            className="mt-6 inline-flex items-center justify-center rounded-full border border-white/30 bg-white/5 px-5 py-2.5 text-sm font-semibold tracking-wide text-white hover:bg-white/10 transition-colors backdrop-blur-sm"
          >
            VOLVER A LA PAGINA PRINCIPAL
          </Link>
        </div>
      </div>
    );
  }

  const { video, channel } = videoData;
  const originalVideoUrl = moviePublicId ? null : getValidOriginalUrl(video.sourceUrl);
  return (
    <div className={`flex flex-col ${theaterMode ? "gap-4 sm:gap-6 px-0 sm:px-4 lg:px-6" : "lg:flex-row gap-4 sm:gap-6 px-0 sm:px-4 lg:px-6"} py-2 sm:py-4 ${theaterMode ? "max-w-[1520px]" : "max-w-[1800px]"} mx-auto`}> 
      <div className="flex-1 min-w-0">
        <div
          data-watch-video-player-transition
          data-watch-video-id={id}
          className={`relative overflow-visible w-full ${theaterMode ? "mx-auto max-w-[1360px]" : ""}`}
          style={{
            viewTransitionName: hasPersistentVideoHandoff
              ? "none"
              : fromWatchRecommendation
                ? WATCH_RECOMMENDATION_TRANSITION_NAME
                : "watch-video-player",
            ...(playerType === "html5" && effectivePlayerAspectRatio && maxPlayerHeight > 0 ? {
              width: `min(100%, ${maxPlayerHeight * effectivePlayerAspectRatio}px)`,
              marginInline: "auto",
            } : {}),
          }}
        >
          {playerType === "html5" && cinematicState.enabled && (
            <div className="pointer-events-none absolute inset-[-10%] z-0 overflow-visible">

              {cinematicState.mode === "segmentado" ? (
                <>
                  <div className="absolute left-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at left center, ${rgbToRgba(cinematicState.leftColor, 0.76)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.26)} 42%, transparent 76%)` }} />
                  <div className="absolute right-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at right center, ${rgbToRgba(cinematicState.rightColor, 0.76)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.26)} 42%, transparent 76%)` }} />
                </>
              ) : cinematicState.mode === "anillo" ? (
                <>
                  <div className="absolute left-[4%] top-[-12%] h-[34%] w-[92%] blur-[108px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.topLeftColor, 0.54)} 0%, ${rgbToRgba(cinematicState.topColor, 0.7)} 50%, ${rgbToRgba(cinematicState.topRightColor, 0.54)} 100%)` }} />
                  <div className="absolute left-[4%] bottom-[-12%] h-[34%] w-[92%] blur-[108px] opacity-93 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.bottomLeftColor, 0.52)} 0%, ${rgbToRgba(cinematicState.bottomColor, 0.66)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.52)} 100%)` }} />
                  <div className="absolute left-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topLeftColor, 0.52)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.74)} 50%, ${rgbToRgba(cinematicState.bottomLeftColor, 0.52)} 100%)` }} />
                  <div className="absolute right-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topRightColor, 0.52)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.74)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.52)} 100%)` }} />
                  <div className="absolute left-[-10%] top-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-94 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.topLeftColor, 0.74)} 0%, transparent 72%)` }} />
                  <div className="absolute right-[-10%] top-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-94 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.topRightColor, 0.74)} 0%, transparent 72%)` }} />
                  <div className="absolute left-[-10%] bottom-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-92 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.bottomLeftColor, 0.72)} 0%, transparent 72%)` }} />
                  <div className="absolute right-[-10%] bottom-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-92 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.bottomRightColor, 0.72)} 0%, transparent 72%)` }} />
                </>
              ) : cinematicState.mode === "pegado" ? (
                <>
                  <div className="absolute left-[6%] top-[6%] h-[20%] w-[88%] blur-[84px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.topLeftColor, 0.58)} 0%, ${rgbToRgba(cinematicState.topColor, 0.82)} 50%, ${rgbToRgba(cinematicState.topRightColor, 0.58)} 100%)` }} />
                  <div className="absolute left-[6%] bottom-[6%] h-[20%] w-[88%] blur-[84px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.bottomLeftColor, 0.56)} 0%, ${rgbToRgba(cinematicState.bottomColor, 0.78)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.56)} 100%)` }} />
                  <div className="absolute left-[6%] top-[6%] h-[88%] w-[18%] blur-[88px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topLeftColor, 0.56)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.82)} 50%, ${rgbToRgba(cinematicState.bottomLeftColor, 0.56)} 100%)` }} />
                  <div className="absolute right-[6%] top-[6%] h-[88%] w-[18%] blur-[88px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topRightColor, 0.56)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.82)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.56)} 100%)` }} />
                </>
              ) : null}
            </div>
          )}

          <div className={`relative z-10 w-full bg-transparent overflow-hidden ${theaterMode ? "rounded-none" : "rounded-none sm:rounded-xl"} ${playerType === "html5" ? "" : "aspect-video"}`}>
            {moviePublicId && playerType === "html5" && initialProgressPosition !== null ? (
              <MovieStreamUrlLocalPlayer
                key={`movie-${moviePublicId}`}
                videoSlug={id}
                moviePublicId={moviePublicId}
                backendUrl={backendUrl}
                poster={resolvedPoster}
                title={video.title}
                artist={channel?.name || "Películas"}
                initialTime={initialProgressPosition}
                theaterMode={theaterMode}
                onToggleTheaterMode={() => setTheaterMode((prev) => !prev)}
                onCinematicStateChange={setCinematicState}
                onAspectRatioChange={setPlayerAspectRatio}
                onEnded={handleVideoEnded}
              />
            ) : playerType === "html5" && initialProgressPosition === null ? (
              <div className="flex aspect-video w-full items-center justify-center bg-black text-sm text-text-secondary">
                Cargando progreso...
              </div>
            ) : playerType === "html5" ? (
              <StreamUrlLocalPlayer
                videoSlug={id}
                backendUrl={backendUrl}
                poster={resolvedPoster}
                title={video.title}
                description={video.description}
                artist={channel?.name || "Canal"}
                channelAvatar={channel?.avatarUrl || "https://api.dicebear.com/9.x/initials/svg?seed=CH&backgroundColor=ff0000"}
                theaterMode={theaterMode}
                initialTime={initialProgressPosition}
                initialAspectRatio={effectivePlayerAspectRatio}
                lockInitialAspectRatio={lockNavigationAspectRatio}
                onToggleTheaterMode={() => setTheaterMode((prev) => !prev)}
                onNextVideo={handleMediaNext}
                onPreviousVideo={handleMediaPrevious}
                onCinematicStateChange={setCinematicState}
                onAspectRatioChange={setPlayerAspectRatio}
                onTimeUpdate={(currentTime, duration) => {
                  actualizarProgreso(currentTime, duration);
                  registrarHistorial(currentTime, duration);
                }}
                onPause={detenerProgreso}
                onSeeked={(currentTime, duration) => detenerProgreso(currentTime, duration, true)}
                onEnded={handleVideoEnded}
                isPlaylist={!!listSlug}
                isLastVideoInPlaylist={isLastVideoInPlaylist}
                autoplayNext={autoplayEnabled}
                onAutoplayToggle={(enabled) => {
                  setAutoplayEnabled(enabled);
                  localStorage.setItem('yt_autoplay_enabled', String(enabled));
                }}
              />
            ) : playerType === "shaka" ? (
              <ShakaPlayer
                videoSlug={id}
                backendUrl={backendUrl}
                poster={resolvedPoster}
              />
            ) : null}
          </div>
        </div>

        <h1 className="text-lg sm:text-xl font-semibold mt-3 px-3 sm:px-0"> {video.title}</h1>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-3 px-3 sm:px-0"> 
          <div className="flex items-center gap-3 flex-wrap">
            <Link href={`/channel/${channel?.slug || '#'}`}>
              <Image
                src={channel?.avatarUrl || "https://api.dicebear.com/9.x/initials/svg?seed=CH&backgroundColor=ff0000"}
                alt={channel?.name || "Canal"}
                width={40}
                height={40}
                className="rounded-full"
              />
            </Link>
            <div>
              <div className="flex items-center gap-1">
                <Link href={`/channel/${channel?.slug || '#'}`} className="text-sm font-medium hover:text-foreground">
                  {channel?.name || "Canal"}
                </Link>
                {channel?.verified && <CheckCircle2 size={14} className="text-text-secondary" />}
              </div>
              <p className="text-xs text-text-secondary">{channel?.subscribers || "0"} subscribers</p>
            </div>
            <button
              onClick={() => setSubscribed(!subscribed)}
              className={`ml-0 sm:ml-4 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                subscribed ? "bg-surface-hover text-foreground" : "bg-white text-black hover:bg-gray-200"
              }`}
            >
              {subscribed ? "Subscribed" : "Subscribe"}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-surface-hover rounded-full">
              <button
                onClick={handleLikeToggle}
                disabled={likeStateLoading || likeActionPending}
                aria-pressed={liked}
                aria-label={liked ? "Quitar me gusta" : "Me gusta"}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-l-full border-r border-border hover:bg-[#353535] transition-colors ${
                  liked ? "text-yt-blue" : ""
                } ${
                  likeStateLoading || likeActionPending ? "cursor-wait opacity-70" : ""
                }`}
              >
                <ThumbsUp size={18} />
                <span className="text-sm font-medium">{(Number(video.likes) || 0) + likeCount}</span>
              </button>
              <button
                onClick={handleDislikeToggle}
                className={`px-3 sm:px-4 py-2 rounded-r-full hover:bg-[#353535] transition-colors ${
                  disliked ? "text-yt-blue" : ""
                }`}
              >
                <ThumbsDown size={18} />
              </button>
            </div>
            <button
              onClick={() => setShareModalOpen(true)}
              className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors"
            >
              <Share2 size={18} />
              <span className="hidden sm:inline text-sm font-medium">Share</span>
            </button>
            <div className="relative">
              <button
                ref={saveButtonRef}
                onClick={() => setSaveModalOpen((v) => !v)}
                className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors"
              >
                <Download size={18} />
                <span className="hidden sm:inline text-sm font-medium">Guardar</span>
              </button>
              <PopapPlaylists
                isOpen={saveModalOpen}
                onClose={() => setSaveModalOpen(false)}
                videoId={id}
                anchorRef={saveButtonRef}
              />
            </div>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Scissors size={18} />
              <span className="hidden sm:inline text-sm font-medium">Clip</span>
            </button>
            {originalVideoUrl && (
              <a
                href={originalVideoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors"
                aria-label={`Ver video original${video.plataforma?.nombre ? ` en ${video.plataforma.nombre}` : ""}`}
                title={`Ver video original${video.plataforma?.nombre ? ` en ${video.plataforma.nombre}` : ""}`}
              >
                <ExternalLink size={18} />
                <span className="text-sm font-medium">Original</span>
              </a>
            )}
            <button className="bg-surface-hover p-2 rounded-full hover:bg-[#353535] transition-colors">
              <MoreHorizontal size={18} />
            </button>
          </div>
        </div>

        <div>
          {isAdmin && !moviePublicId && (
            <div className="mb-2 flex justify-end px-3 sm:px-0">
              <button
                type="button"
                onClick={() => {
                  setEditedDescription(video.description ?? "");
                  setDescriptionEditorOpen(true);
                }}
                className="rounded-full bg-surface-hover px-4 py-2 text-sm font-medium transition-colors hover:bg-[#353535]"
              >
                Editar descripción
              </button>
            </div>
          )}
          <VideoDescription
            text={video.description}
            source={videoData}
            views={video.views}
            uploadedAt={video.uploadedAt}
            onTimestampClick={(seconds) => {
              const player = document.querySelector("video");
              if (!player) {
                toast.error("No se encontró el reproductor para saltar a ese tiempo");
                return;
              }
              player.currentTime = Math.min(seconds, Number.isFinite(player.duration) ? player.duration : seconds);
            }}
            expanded={descriptionExpanded}
            onExpandedChange={(expanded) => {
              setDescriptionExpanded(expanded);
              saveWatchViewState(id, { descriptionExpanded: expanded });
            }}
          />
        </div>

        {descriptionEditorOpen && isAdmin && !moviePublicId && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
            <form
              className="w-full max-w-2xl rounded-xl border border-border bg-surface-secondary p-5 shadow-2xl"
              onSubmit={(event) => {
                event.preventDefault();
                void saveVideoDescription();
              }}
            >
              <h2 className="mb-3 text-lg font-semibold">Editar descripción del video</h2>
              <textarea
                autoFocus
                value={editedDescription}
                onChange={(event) => setEditedDescription(event.target.value)}
                rows={12}
                className="w-full resize-y rounded-lg border border-border bg-black/30 p-3 text-sm text-foreground outline-none focus:border-yt-blue"
                aria-label="Descripción del video"
              />
              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingDescription}
                  onClick={() => setDescriptionEditorOpen(false)}
                  className="rounded-lg border border-border px-4 py-2 text-sm disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingDescription}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50"
                >
                  {savingDescription ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="px-3 sm:px-0">
          <CommentSection />
        </div>
      </div>

      <div className={`w-full shrink-0 px-3 sm:px-0 self-start ${theaterMode ? "mx-auto max-w-[1360px]" : "lg:w-[402px]"}`}>
        {/* Playlist (si hay una activa) */}
        {listSlug && (
          <ContenedorPlaylists
            listSlug={listSlug}
            currentVideoSlug={id}
            currentIndex={listIndex}
            onPlaylistData={handlePlaylistData}
          />
        )}

        {relatedShorts.length > 0 && <ContenedorShorts videos={relatedShorts} />}
        
        {/* Videos relacionados / recomendados */}
        <div className={`flex flex-col gap-3 ${listSlug ? 'mt-4' : ''}`}>
          {listSlug && relatedVideos.length > 0 && (
            <h3 className="text-sm font-medium text-white/70 px-1">Videos recomendados</h3>
          )}
          
          {relatedVideosLoading ? (
            <div className="flex flex-col gap-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="flex gap-2 animate-pulse">
                  <div className="w-[168px] h-[94px] bg-white/10 rounded-lg shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 bg-white/10 rounded w-3/4" />
                    <div className="h-3 bg-white/10 rounded w-1/2" />
                    <div className="h-3 bg-white/10 rounded w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : relatedVideos.length > 0 ? (
            relatedVideos.map((v) => (
              <VideoCardHorizontalWithPreview key={v.id} video={v} />
            ))
          ) : !listSlug ? (
            <div className="text-center py-8 text-white/50">
              <p className="text-sm">No hay videos relacionados disponibles</p>
            </div>
          ) : null}
        </div>
      </div>

      <PopapCompartir
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        videoId={id}
        currentTimeParam={urlParams?.t}
        title={video?.title}
      />
    </div>
  );
}
