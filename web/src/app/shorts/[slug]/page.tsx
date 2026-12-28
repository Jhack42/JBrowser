"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useRef } from "react";
import {
  formatApiErrorDetails,
  getVideoFastFromAPI,
  getVideoFromAPI,
  registerVideoStats,
  type ApiErrorDetails,
} from "@/lib/data";
import { config } from "@/lib/config";
import { sileo } from "@/lib/sileo";
import { useAuth } from "@/context/AuthContext";
import { usePersistentSeriePlayer } from "@/components/reproductor/serie/PersistentSeriePlayerProvider";
import { useMediaSession } from "@/hooks/useMediaSession";
import { SHORTS_PLAYER_TRANSITION_NAME } from "@/lib/watch-navigation-transition";
import Celulares from "@/components/modulos/shorts/celualres";
import Monitores from "@/components/modulos/shorts/monitores";
import Tablets from "@/components/modulos/shorts/tablets";
import type { ShortsCinematicState, ShortsLayoutProps, ShortsViewport } from "@/components/modulos/shorts/types";

function notifyShortApiError(title: string, details: ApiErrorDetails) {
  const formattedDetails = formatApiErrorDetails(details);
  console.error(`[SHORT][API] ${title}`, formattedDetails);
  sileo.errorWithCopy(title, formattedDetails);
}

async function reportShortApiResponse(title: string, method: string, url: string, response: Response) {
  if (response.ok) return;
  notifyShortApiError(title, {
    method,
    url,
    status: response.status,
    statusText: response.statusText,
    contentType: response.headers.get("content-type") || undefined,
    responseBody: await response.clone().text(),
  });
}

function formatCount(value?: number | string | null) {
  const num = typeof value === "string" ? Number(value) : value;
  if (!num || Number.isNaN(num)) return "0";
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(".0", "")}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1).replace(".0", "")}K`;
  return num.toLocaleString("es-PE");
}

export default function ShortPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const slug = params.slug as string;
  const { account, isLoggedIn, activeChannel } = useAuth();
  const { videoRef } = usePersistentSeriePlayer();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [videoData, setVideoData] = useState<any>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [lastRegisteredSecond, setLastRegisteredSecond] = useState(0);
  const [progresoIniciado, setProgresoIniciado] = useState(false);
  const lastProgressUpdateRef = useRef<number>(0);
  const pauseProgressUpdatesRef = useRef<boolean>(false);
  const [initialProgressPosition, setInitialProgressPosition] = useState<number | null>(null);
  const [resolvedPoster, setResolvedPoster] = useState<string | undefined>(undefined);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const [viewport, setViewport] = useState<ShortsViewport | null>(null);
  const [playerAspectRatio, setPlayerAspectRatio] = useState(9 / 16);
  const [maxPlayerHeight, setMaxPlayerHeight] = useState(0);
  const [cinematicState, setCinematicState] = useState<ShortsCinematicState>({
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
  const backendUrl = config.apiBaseUrl;
  const posterCacheKey = `short:generated-poster:${slug}`;
  const logThumb = (...args: unknown[]) => console.log('[thumb-flow][short]', ...args);
  const reportVideoApiError = (details: ApiErrorDetails) => {
    notifyShortApiError("Error de API al cargar el Short", details);
  };

  useEffect(() => {
    const mobileQuery = window.matchMedia("(max-width: 639px)");
    const tabletQuery = window.matchMedia("(min-width: 640px) and (max-width: 1023px)");
    const updateViewport = () => {
      setViewport(mobileQuery.matches ? "mobile" : tabletQuery.matches ? "tablet" : "monitor");
    };

    updateViewport();
    mobileQuery.addEventListener("change", updateViewport);
    tabletQuery.addEventListener("change", updateViewport);
    return () => {
      mobileQuery.removeEventListener("change", updateViewport);
      tabletQuery.removeEventListener("change", updateViewport);
    };
  }, []);

  useEffect(() => {
    const updateMaxPlayerHeight = () => setMaxPlayerHeight(Math.max(1, window.innerHeight - 120));
    updateMaxPlayerHeight();
    window.addEventListener("resize", updateMaxPlayerHeight);
    return () => window.removeEventListener("resize", updateMaxPlayerHeight);
  }, []);

  // Iniciar progreso de reproducción
  const iniciarProgreso = async () => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (progresoIniciado) return;
    
    try {
      const apiUrl = "/api/backend";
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
      await reportShortApiResponse(
        "No se pudo iniciar el progreso del Short",
        "POST",
        `${apiUrl}/canales/${activeChannel.canalId}/progreso/iniciar`,
        response,
      );
      
      if (response.ok) {
        const data = await response.json();
        setProgresoIniciado(true);
        console.log("[PROGRESO][SHORT] Iniciado:", data);
      }
    } catch (err) {
      notifyShortApiError("Error iniciando el progreso del Short", {
        method: "POST",
        url: `/api/backend/canales/${activeChannel.canalId}/progreso/iniciar`,
        error: err,
      });
    }
  };

  // Actualizar progreso periódicamente
  const actualizarProgreso = async (currentTime: number, duration: number) => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (!progresoIniciado) return;
    
    if (pauseProgressUpdatesRef.current) return;
    
    const ahora = Date.now();
    if (ahora - lastProgressUpdateRef.current < 5000) return;
    
    try {
      const apiUrl = "/api/backend";
      const posicionMs = Math.floor(currentTime * 1000);
      const duracionMs = Math.floor(duration * 1000);
      
      console.log(`[PROGRESO][SHORT] Actualización automática (cada 5s) - Posición: ${Math.floor(currentTime)}s`);
      
      const requestUrl = `${apiUrl}/canales/${activeChannel.canalId}/progreso/actualizar`;
      fetch(requestUrl, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoData.video.videoIdNumeric,
          posicionMs,
          duracionMs,
        }),
      })
        .then(response => reportShortApiResponse(
          "No se pudo actualizar el progreso del Short",
          "POST",
          requestUrl,
          response,
        ))
        .catch(err => notifyShortApiError("Error actualizando el progreso del Short", {
          method: "POST",
          url: requestUrl,
          error: err,
        }));
      
      lastProgressUpdateRef.current = ahora;
    } catch (err) {
      notifyShortApiError("Error actualizando el progreso del Short", {
        method: "POST",
        url: `/api/backend/canales/${activeChannel.canalId}/progreso/actualizar`,
        error: err,
      });
    }
  };

  // Detener progreso (pause, ended, cerrar pestaña, seek manual)
  const detenerProgreso = async (currentTime: number, duration: number, isManualSeek: boolean = false) => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (!progresoIniciado) return;
    
    try {
      const apiUrl = "/api/backend";
      const posicionMs = Math.floor(currentTime * 1000);
      const duracionMs = Math.floor(duration * 1000);
      
      console.log("[PROGRESO][SHORT][DETENER] ⚡ Guardando posición:", {
        segundos: currentTime.toFixed(2),
        posicionMs,
        duracionMs,
        videoId: videoData.video.videoIdNumeric,
        isManualSeek
      });
      
      if (isManualSeek) {
        pauseProgressUpdatesRef.current = true;
        setTimeout(() => {
          pauseProgressUpdatesRef.current = false;
          console.log("[PROGRESO][SHORT] Actualizaciones automáticas reactivadas");
        }, 3000);
      }
      
      const requestUrl = `${apiUrl}/canales/${activeChannel.canalId}/progreso/detener`;
      const response = await fetch(requestUrl, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoData.video.videoIdNumeric,
          posicionMs,
          duracionMs,
        }),
      });
      await reportShortApiResponse(
        "No se pudo detener el progreso del Short",
        "POST",
        requestUrl,
        response,
      );
      
      if (response.ok) console.log("[PROGRESO][SHORT][DETENER] ✓ Guardado exitoso");
    } catch (err) {
      notifyShortApiError("Error deteniendo el progreso del Short", {
        method: "POST",
        url: `/api/backend/canales/${activeChannel.canalId}/progreso/detener`,
        error: err,
      });
    }
  };

  // Registrar historial diario (mantener para estadísticas)
  const registrarHistorial = async (currentTime: number, duration: number) => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    
    // Permitir siempre la llamada inicial (currentTime = 0)
    if (currentTime !== 0 && Math.abs(currentTime - lastRegisteredSecond) < 5) return;
    
    try {
      const completado = currentTime >= duration - 5;
      const apiUrl = "/api/backend";
      
      if (currentTime === 0) {
        console.log(`[HISTORIAL][SHORT] LLAMADA INICIAL al cargar la página - Actualizando actualizado_en`);
      } else {
        console.log(`[HISTORIAL][SHORT] Actualización automática (cada 5s) - Segundo: ${Math.floor(currentTime)}s, Completado: ${completado}`);
      }
      
      const requestUrl = `${apiUrl}/canales/${activeChannel.canalId}/historial/registrar`;
      fetch(requestUrl, {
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
        .then(async res => {
          await reportShortApiResponse("No se pudo registrar el historial del Short", "POST", requestUrl, res);
          if (!res.ok) return null;
          return res.json();
        })
        .then((data: any) => {
          if (!data) return;
          console.log("[HISTORIAL][SHORT] ✓ Respuesta del servidor:", data);
          if (data.registro) {
            console.log("[HISTORIAL][SHORT] ✓ Registro actualizado:", {
              id: data.registro.id_historial_videos_vistos,
              ultimo_segundo_visto: data.registro.ultimo_segundo_visto,
              segundos_vistos: data.registro.segundos_vistos,
              completado: data.registro.completado,
              actualizado_en: data.registro.actualizado_en
            });
          }
        })
        .catch(err => notifyShortApiError("Error registrando el historial del Short", {
          method: "POST",
          url: requestUrl,
          error: err,
        }));
      
      setLastRegisteredSecond(currentTime);
    } catch (err) {
      notifyShortApiError("Error registrando el historial del Short", {
        method: "POST",
        url: `/api/backend/canales/${activeChannel.canalId}/historial/registrar`,
        error: err,
      });
    }
  };

  useEffect(() => {
    const fetchVideoData = async () => {
      try {
        setLoading(true);
        setError(null);
        
        const timeParam = searchParams?.get('t');
        let timeFromUrl: number | null = null;
        
        if (timeParam) {
          const timeMatch = timeParam.match(/^(\d+)s?$/);
          if (timeMatch) {
            timeFromUrl = parseInt(timeMatch[1], 10);
            console.log("[SHORT] Tiempo desde URL:", timeFromUrl, "segundos");
          }
        }
        
        let canalIdNumerico: string | undefined = activeChannel?.canalId?.toString();
        
        if (!canalIdNumerico && typeof window !== 'undefined') {
          try {
            const stored = sessionStorage.getItem('yt_clone_auth');
            if (stored) {
              const { canalId } = JSON.parse(stored);
              if (canalId) {
                canalIdNumerico = canalId.toString();
                console.log("[SHORT] CanalId obtenido de sessionStorage:", canalIdNumerico);
              }
            }
          } catch (e) {
            // Ignorar errores de parsing
          }
        }
        
        const canalIdParaAPI = timeFromUrl !== null ? undefined : canalIdNumerico;
        
        console.log("[SHORT] Cargando video con canalId:", canalIdParaAPI, "timeFromUrl:", timeFromUrl);
        
        const fastData = await getVideoFastFromAPI(slug, canalIdParaAPI, reportVideoApiError);
        
        if (fastData && typeof fastData === "object" && "error" in (fastData as any) && (fastData as any).error) {
          const err = (fastData as any).error as { status?: number; message?: string };
          setError(err.message || "Este video no está disponible públicamente");
          setVideoData(null);
          return;
        }

        if (fastData) {
          setVideoData(fastData);
          setError(null);
          
          if (timeFromUrl !== null) {
            setInitialProgressPosition(timeFromUrl);
            console.log("[PROGRESO][SHORT] Iniciando desde URL:", timeFromUrl, "segundos");
          }
          else if (fastData.progreso && fastData.progreso.posicionMs && !fastData.progreso.completado) {
            const posicionSegundos = Math.floor(fastData.progreso.posicionMs / 1000);
            setInitialProgressPosition(posicionSegundos);
            console.log("[PROGRESO][SHORT] Continuando desde backend:", posicionSegundos, "segundos");
          } 
          else {
            setInitialProgressPosition(0);
          }
          
          registerVideoStats(slug, { watchTimeSegundos: 0 }, reportVideoApiError);

          const fullData = await getVideoFromAPI(slug, canalIdParaAPI, reportVideoApiError);
          if (fullData && typeof fullData === "object" && "error" in (fullData as any) && (fullData as any).error) {
            const err = (fullData as any).error as { status?: number; message?: string };
            setError(err.message || "Este video no está disponible públicamente");
            setVideoData(null);
            return;
          }
          if (fullData) {
            if (timeFromUrl === null && fullData.progreso && fullData.progreso.posicionMs && !fullData.progreso.completado) {
              const posicionSegundos = Math.floor(fullData.progreso.posicionMs / 1000);
              setInitialProgressPosition(posicionSegundos);
            }
            setVideoData(fullData);
          }
          return;
        }

        setError("Video no encontrado");
      } catch (err) {
        notifyShortApiError("Error cargando los datos del Short", {
          method: "GET",
          url: `/shorts/${encodeURIComponent(slug)}`,
          error: err,
        });
        setError("Error al cargar el video");
      } finally {
        setLoading(false);
      }
    };

    if (slug) {
      fetchVideoData();
    }
  }, [slug]);

  // Iniciar progreso cuando el video carga
  useEffect(() => {
    if (videoData && isLoggedIn && activeChannel?.canalId) {
      iniciarProgreso();
      // Registrar inicio en historial (actualiza actualizado_en)
      registrarHistorial(0, videoData.video.duration || 0);
    }
  }, [videoData, isLoggedIn, activeChannel]);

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
  }, [progresoIniciado, videoData]);

  // Sistema de miniaturas: 1) Cache check
  useEffect(() => {
    setResolvedPoster(undefined);
    setThumbnailFailed(false);
    try {
      const cachedPoster = window.localStorage.getItem(posterCacheKey) || undefined;
      if (cachedPoster) {
        logThumb("cache hit", { slug, posterCacheKey, length: cachedPoster.length });
        setResolvedPoster(cachedPoster);
      } else {
        logThumb("cache miss", { slug, posterCacheKey });
      }
    } catch {
      logThumb("cache read error", { slug, posterCacheKey });
    }
  }, [slug, posterCacheKey]);

  // Sistema de miniaturas: 2) Validación de thumbnailUrl de API
  useEffect(() => {
    if (!videoData?.video) return;

    const initialPoster = videoData.video?.thumbnailUrl as string | undefined;
    if (!initialPoster) {
      logThumb("no thumbnailUrl from API", { slug });
      setThumbnailFailed(true);
      return;
    }

    let cancelled = false;
    const image = document.createElement("img");

    image.onload = () => {
      if (!cancelled) {
        logThumb("thumbnailUrl OK", { slug, initialPoster });
        setResolvedPoster(initialPoster);
        setThumbnailFailed(false);
      }
    };
    image.onerror = () => {
      if (!cancelled) {
        logThumb("thumbnailUrl failed, will generate from MP4", { slug, initialPoster });
        setThumbnailFailed(true);
      }
    };
    image.src = initialPoster;

    return () => {
      cancelled = true;
    };
  }, [videoData]);

  // Sistema de miniaturas: 3) Generación canvas fallback
  useEffect(() => {
    if (!videoData?.video) return;
    if (!thumbnailFailed || resolvedPoster) return;

    logThumb("starting canvas thumbnail generation", { slug });
    let cancelled = false;
    const tempVideo = document.createElement("video");
    tempVideo.preload = "metadata";
    tempVideo.crossOrigin = "anonymous";
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.src = `${backendUrl}/api/streaming-local/videos/${slug}`;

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
            logThumb("generated thumbnail saved to cache", { slug, posterCacheKey, length: thumb.length, cacheReadable: Boolean(cachedPoster) });
            if (cachedPoster) {
              setResolvedPoster(cachedPoster);
            } else {
              logThumb("cache write/read verification failed; not using direct generated image", { slug, posterCacheKey });
            }
          } catch {
            logThumb("cache write failed; fallback image not applied because policy is cache-first", { slug, posterCacheKey, length: thumb.length });
          }
        }
      } catch {
        logThumb("canvas generation failed (likely CORS/read error)", { slug });
      } finally {
        cleanup();
      }
    };

    const onError = () => {
      logThumb("temp video error while generating thumbnail", { slug });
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
  }, [videoData, resolvedPoster, thumbnailFailed, slug, backendUrl, posterCacheKey]);

  // Atajos de teclado numéricos (0-9) para navegar por porcentaje
  useEffect(() => {
    const handleKeyboardShortcuts = (e: KeyboardEvent) => {
      // Ignorar si el usuario está escribiendo en un input/textarea
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) {
        return;
      }

      // Teclas numéricas 0-9 para navegar por porcentaje
      if (e.key >= '0' && e.key <= '9') {
        const video = document.querySelector('video');
        if (video && video.duration) {
          const percent = parseInt(e.key) * 10;
          const newTime = (percent / 100) * video.duration;
          video.currentTime = newTime;
          console.log(`[KEYBOARD][SHORT] Navegando a ${percent}% (${newTime.toFixed(1)}s)`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyboardShortcuts);
    return () => window.removeEventListener('keydown', handleKeyboardShortcuts);
  }, []);

  const channelSlug = videoData?.channel?.slug || videoData?.video?.channelSlug || "";
  const channelName = videoData?.channel?.nombre || videoData?.video?.channelName || "Canal";
  const channelAvatar = videoData?.channel?.avatar || videoData?.video?.channelAvatar || "";
  const videoTitle = videoData?.video?.titulo || videoData?.video?.title || "";
  const videoDescription = videoData?.video?.descripcion || videoData?.video?.description || "";
  const likes = videoData?.video?.like_count || videoData?.video?.likes || 0;
  const comments = videoData?.video?.comment_count || videoData?.video?.comments || 0;

  useMediaSession({
    enabled: Boolean(videoData),
    id: slug,
    title: videoTitle || "Short",
    artist: channelName,
    album: "YouTube Shorts",
    artworkUrl: resolvedPoster,
    getMediaElement: () => videoRef.current,
    onPrevious: () => {
      const video = videoRef.current;
      if (video) video.currentTime = 0;
    },
  });

  useEffect(() => {
    document.title = videoTitle ? `${videoTitle} - YouTube Shorts` : "YouTube Shorts";
  }, [videoTitle]);

  useEffect(() => () => {
    document.title = "YouTube";
  }, []);

  const layoutProps: ShortsLayoutProps = {
    status: loading ? "loading" : error || !videoData ? "error" : "ready",
    error: error || (!videoData ? "Video no encontrado" : null),
    slug,
    backendUrl,
    poster: resolvedPoster,
    videoTitle,
    channelName,
    channelAvatar,
    channelSlug,
    videoDescription,
    likes: formatCount(likes),
    comments: formatCount(comments),
    initialTime: initialProgressPosition,
    aspectRatio: playerAspectRatio,
    maxPlayerHeight,
    onAspectRatioChange: setPlayerAspectRatio,
    onCinematicStateChange: setCinematicState,
    cinematicState,
    onTimeUpdate: (currentTime, duration) => {
      actualizarProgreso(currentTime, duration);
      registrarHistorial(currentTime, duration);
    },
    onPause: detenerProgreso,
    onSeeked: (currentTime, duration) => detenerProgreso(currentTime, duration, true),
    onEnded: detenerProgreso,
    onBack: () => router.back(),
    shareModalOpen,
    onShareOpen: () => setShareModalOpen(true),
    onShareClose: () => setShareModalOpen(false),
    currentTimeParam: searchParams?.get("t"),
  };

  if (!viewport) {
    return (
      <div className="relative flex min-h-[calc(100dvh-3.5rem)] items-center justify-center bg-[#080808] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 w-full max-w-[600px] -translate-x-1/2 bg-black sm:inset-y-auto sm:top-1/2 sm:h-[min(900px,calc(100dvh-7.5rem))] sm:w-auto sm:aspect-[9/16] sm:-translate-y-1/2 sm:rounded-xl"
          style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
        />
        <div className="flex items-center gap-4">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-white/20 border-t-white" />
          <p className="text-sm text-white/70">Cargando short</p>
        </div>
      </div>
    );
  }
  if (viewport === "mobile") return <Celulares {...layoutProps} />;
  if (viewport === "tablet") return <Tablets {...layoutProps} />;
  return <Monitores {...layoutProps} />;
}
