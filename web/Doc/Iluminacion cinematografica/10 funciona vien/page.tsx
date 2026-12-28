"use client";

import { use, useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Download,
  Scissors,
  MoreHorizontal,
  CheckCircle2,
} from "lucide-react";
import { getVideoFastFromAPI, getVideoFromAPI, getRelatedVideos, registerVideoStats } from "@/lib/data";
import VideoCard from "@/components/VideoCard";
import CommentSection from "@/components/CommentSection";
import StreamUrlLocalPlayer from "@/components/reproductor/videos/mp4/StreamUrlLocal";
import VideojsPlayer from "@/components/reproductor/videos/mp4/Videojs";
import ShakaPlayer from "@/components/reproductor/videos/mp4/ShakaPlayer";
import PlyrPlayer from "@/components/reproductor/videos/mp4/Plyr";
import { useAuth } from "@/context/AuthContext";

function getImageMimeType(url: string) {
  const cleanUrl = url.split("?")[0].toLowerCase();
  if (cleanUrl.endsWith(".png")) return "image/png";
  if (cleanUrl.endsWith(".webp")) return "image/webp";
  if (cleanUrl.endsWith(".jpeg") || cleanUrl.endsWith(".jpg")) return "image/jpeg";
  return "image/jpeg";
}

function rgbToRgba(color: string, alpha: number) {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!m) return `rgba(24,24,24,${alpha})`;
  return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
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

export default function WatchPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const { id } = use(params);
  const urlParams = use(searchParams);
  const { account, isLoggedIn, activeChannel } = useAuth();
  const [videoData, setVideoData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRegisteredSecond, setLastRegisteredSecond] = useState(0);
  const [progresoIniciado, setProgresoIniciado] = useState(false);
  const lastProgressUpdateRef = useRef<number>(0);
  const pauseProgressUpdatesRef = useRef<boolean>(false);
  const [initialProgressPosition, setInitialProgressPosition] = useState<number | null>(null);
  const [resolvedPoster, setResolvedPoster] = useState<string | undefined>(undefined);
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  const relatedVideos = getRelatedVideos(id);
  const [showMore, setShowMore] = useState(false);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [playerType, setPlayerType] = useState<"html5" | "videojs" | "shaka" | "plyr">("html5");
  const [theaterMode, setTheaterMode] = useState(false);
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
  const backendUrl = process.env.NGINX_API_URL?.replace("/api", "") || "http://localhost:9011";
  const posterCacheKey = `watch:generated-poster:${id}`;
  const logThumb = (...args: unknown[]) => console.log("[thumb-flow][watch]", ...args);

  // Iniciar progreso de reproducción
  const iniciarProgreso = async () => {
    if (!isLoggedIn || !activeChannel?.canalId || !videoData?.video?.videoIdNumeric) return;
    if (progresoIniciado) return;
    
    try {
      const apiUrl = process.env.NGINX_API_URL || "http://localhost:9011/api";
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
        const data = await response.json();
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
      const apiUrl = process.env.NGINX_API_URL || "http://localhost:9011/api";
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
      const apiUrl = process.env.NGINX_API_URL || "http://localhost:9011/api";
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
      const apiUrl = process.env.NGINX_API_URL || "http://localhost:9011/api";
      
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
    async function fetchVideo() {
      try {
        setLoading(true);
        
        // Verificar si hay parámetro de tiempo en la URL (&t=XXs)
        const timeParam = urlParams?.t;
        let timeFromUrl: number | null = null;
        
        if (timeParam) {
          // Parsear el tiempo desde la URL (formato: "296s" o "296")
          const timeMatch = timeParam.match(/^(\d+)s?$/);
          if (timeMatch) {
            timeFromUrl = parseInt(timeMatch[1], 10);
            console.log("[WATCH] Tiempo desde URL:", timeFromUrl, "segundos");
          }
        }
        
        // Obtener canalId desde sessionStorage directamente (más rápido que esperar AuthContext)
        let canalIdNumerico: string | undefined = activeChannel?.canalId?.toString();
        
        // Si activeChannel no está disponible aún, leer de sessionStorage
        if (!canalIdNumerico && typeof window !== 'undefined') {
          try {
            const stored = sessionStorage.getItem('yt_clone_auth');
            if (stored) {
              const { canalId } = JSON.parse(stored);
              if (canalId) {
                canalIdNumerico = canalId.toString();
                console.log("[WATCH] CanalId obtenido de sessionStorage:", canalIdNumerico);
              }
            }
          } catch (e) {
            // Ignorar errores de parsing
          }
        }
        
        // Si hay tiempo en URL, no enviar canalId para evitar consulta de progreso
        const canalIdParaAPI = timeFromUrl !== null ? undefined : canalIdNumerico;
        
        console.log("[WATCH] Cargando video con canalId:", canalIdParaAPI, "timeFromUrl:", timeFromUrl);
        
        const fastData = await getVideoFastFromAPI(id, canalIdParaAPI);
        if (fastData && typeof fastData === "object" && "error" in (fastData as any) && (fastData as any).error) {
          const err = (fastData as any).error as { status?: number; message?: string };
          setError(err.message || "Este video no está disponible públicamente");
          setVideoData(null);
          return;
        }

        if (fastData) {
          setVideoData(fastData);
          setError(null);
          
          // Prioridad 1: Tiempo desde URL (historial)
          if (timeFromUrl !== null) {
            setInitialProgressPosition(timeFromUrl);
            console.log("[PROGRESO] Iniciando desde URL:", timeFromUrl, "segundos");
          }
          // Prioridad 2: Progreso guardado del backend
          else if (fastData.progreso && fastData.progreso.posicionMs && !fastData.progreso.completado) {
            const posicionSegundos = Math.floor(fastData.progreso.posicionMs / 1000);
            setInitialProgressPosition(posicionSegundos);
            console.log("[PROGRESO] Continuando desde backend:", posicionSegundos, "segundos");
          } 
          // Prioridad 3: Inicio del video
          else {
            setInitialProgressPosition(0);
          }
          
          registerVideoStats(id, { watchTimeSegundos: 0 });

          const fullData = await getVideoFromAPI(id, canalIdParaAPI);
          if (fullData && typeof fullData === "object" && "error" in (fullData as any) && (fullData as any).error) {
            const err = (fullData as any).error as { status?: number; message?: string };
            setError(err.message || "Este video no está disponible públicamente");
            setVideoData(null);
            return;
          }
          if (fullData) {
            // Solo actualizar progreso si NO viene de URL
            if (timeFromUrl === null && fullData.progreso && fullData.progreso.posicionMs && !fullData.progreso.completado) {
              const posicionSegundos = Math.floor(fullData.progreso.posicionMs / 1000);
              setInitialProgressPosition(posicionSegundos);
            }
            setVideoData(fullData);
          }
        } else {
          setError("Video no encontrado");
        }
      } catch (err) {
        console.error("Error loading video:", err);
        setError("Error al cargar el video");
      } finally {
        setLoading(false);
      }
    }
    fetchVideo();
  }, [id]); // Solo re-ejecutar cuando cambia el video, no cuando cambia activeChannel

  useEffect(() => {
    setResolvedPoster(undefined);
    setThumbnailFailed(false);
    try {
      const cachedPoster = window.localStorage.getItem(posterCacheKey) || undefined;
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

    const initialPoster = videoData.video?.thumbnailUrl as string | undefined;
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
  }, [videoData]);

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
    tempVideo.src = `${backendUrl}/api/streaming-local/videos/${id}`;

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
    if (typeof window === "undefined" || !("mediaSession" in navigator) || !videoData) return;

    const thumbnail = resolvedPoster;
    const artwork = thumbnail
      ? [
          {
            src: new URL(thumbnail, window.location.origin).toString(),
            sizes: "512x512",
            type: getImageMimeType(thumbnail),
          },
        ]
      : [];

    navigator.mediaSession.metadata = new MediaMetadata({
      title: videoData.video?.title || "Video",
      artist: videoData.channel?.name || "Canal",
      album: "YouTube",
      artwork,
    });
  }, [videoData, resolvedPoster]);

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
          console.log(`[KEYBOARD] Navegando a ${percent}% (${newTime.toFixed(1)}s)`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyboardShortcuts);
    return () => window.removeEventListener('keydown', handleKeyboardShortcuts);
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <p className="text-xl text-text-secondary">Cargando video...</p>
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

  const { video, channel, media } = videoData;

  return (
    <div className={`flex flex-col ${theaterMode ? "gap-4 sm:gap-6 px-0 sm:px-4 lg:px-6" : "lg:flex-row gap-4 sm:gap-6 px-0 sm:px-4 lg:px-6"} py-2 sm:py-4 ${theaterMode ? "max-w-[1520px]" : "max-w-[1800px]"} mx-auto`}> 
      <div className="flex-1 min-w-0">
        <div
          className={`relative overflow-visible w-full transition-all duration-150 ${theaterMode ? "mx-auto max-w-[1360px]" : ""}`}
          style={undefined}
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
            {playerType === "html5" ? (
              <StreamUrlLocalPlayer
                videoSlug={id}
                backendUrl={backendUrl}
                poster={resolvedPoster}
                title={video.title}
                artist={channel?.name || "Canal"}
                channelAvatar={channel?.avatarUrl || "https://api.dicebear.com/9.x/initials/svg?seed=CH&backgroundColor=ff0000"}
                theaterMode={theaterMode}
                initialTime={initialProgressPosition}
                onToggleTheaterMode={() => setTheaterMode((prev) => !prev)}
                onCinematicStateChange={setCinematicState}
                onTimeUpdate={(currentTime, duration) => {
                  actualizarProgreso(currentTime, duration);
                  registrarHistorial(currentTime, duration);
                }}
                onPause={detenerProgreso}
                onSeeked={(currentTime, duration) => detenerProgreso(currentTime, duration, true)}
                onEnded={detenerProgreso}
              />
            ) : playerType === "videojs" ? (
              <VideojsPlayer
                videoSlug={id}
                backendUrl={backendUrl}
                poster={resolvedPoster}
              />
            ) : playerType === "shaka" ? (
              <ShakaPlayer
                videoSlug={id}
                backendUrl={backendUrl}
                poster={resolvedPoster}
              />
            ) : (
              <PlyrPlayer
                videoSlug={id}
                backendUrl={backendUrl}
                poster={resolvedPoster}
              />
            )}
          </div>
        </div>

        <div className="mt-2 sm:mt-3 p-2 sm:p-3 bg-surface-secondary rounded-none sm:rounded-lg border-y sm:border border-border"> 
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-text-secondary">Formato:</span>
              <span className="text-sm font-medium bg-blue-500/10 text-blue-400 px-3 py-1 rounded-full">
                {media?.format || "MP4"}
              </span>
            </div>

            <div className="hidden sm:block h-4 w-px bg-border" />

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-text-secondary">Reproductor:</span>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button
                  onClick={() => setPlayerType("html5")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "html5"
                      ? "bg-green-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  HTML5 Native
                </button>
                <button
                  onClick={() => setPlayerType("videojs")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "videojs"
                      ? "bg-blue-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  Video.js
                </button>
                <button
                  onClick={() => setPlayerType("shaka")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "shaka"
                      ? "bg-purple-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  Shaka Player
                </button>
                <button
                  onClick={() => setPlayerType("plyr")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "plyr"
                      ? "bg-orange-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  Plyr
                </button>
              </div>
            </div>

            <div className="hidden sm:block h-4 w-px bg-border" />

            <div className="flex items-center gap-2">
              <span className="text-sm text-text-secondary">Almacenamiento:</span>
              <span className="text-xs font-medium bg-green-500/10 text-green-400 px-3 py-1 rounded-full flex items-center gap-1">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                </svg>
                Servidor Local
              </span>
            </div>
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
                onClick={() => {
                  setLiked(!liked);
                  if (disliked) setDisliked(false);
                }}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-l-full border-r border-border hover:bg-[#353535] transition-colors ${
                  liked ? "text-yt-blue" : ""
                }`}
              >
                <ThumbsUp size={18} />
                <span className="text-sm font-medium">{video.likes || 0}</span>
              </button>
              <button
                onClick={() => {
                  setDisliked(!disliked);
                  if (liked) setLiked(false);
                }}
                className={`px-3 sm:px-4 py-2 rounded-r-full hover:bg-[#353535] transition-colors ${
                  disliked ? "text-yt-blue" : ""
                }`}
              >
                <ThumbsDown size={18} />
              </button>
            </div>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Share2 size={18} />
              <span className="hidden sm:inline text-sm font-medium">Share</span>
            </button>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Download size={18} />
              <span className="hidden sm:inline text-sm font-medium">Download</span>
            </button>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Scissors size={18} />
              <span className="hidden sm:inline text-sm font-medium">Clip</span>
            </button>
            <button className="bg-surface-hover p-2 rounded-full hover:bg-[#353535] transition-colors">
              <MoreHorizontal size={18} />
            </button>
          </div>
        </div>

        <div className="mt-4 bg-surface-hover rounded-none sm:rounded-xl p-3"> 
          <div className="flex gap-2 text-sm font-medium">
            <span>{video.views}</span>
            <span>{video.uploadedAt}</span>
          </div>
          <p className={`text-sm mt-2 whitespace-pre-wrap ${!showMore ? "line-clamp-2" : ""}`}>
            {video.description}
          </p>
          <button
            onClick={() => setShowMore(!showMore)}
            className="text-sm font-medium mt-1 hover:text-text-secondary transition-colors"
          >
            {showMore ? "Show less" : "...more"}
          </button>
        </div>

        <div className="px-3 sm:px-0">
          <CommentSection />
        </div>
      </div>

      <div className={`w-full shrink-0 px-3 sm:px-0 ${theaterMode ? "mx-auto max-w-[1360px]" : "lg:w-[402px]"}`}> 
        <div className="flex flex-col gap-3">
          {relatedVideos.map((v) => (
            <VideoCard key={v.id} video={v} horizontal />
          ))}
        </div>
      </div>
    </div>
  );
}













