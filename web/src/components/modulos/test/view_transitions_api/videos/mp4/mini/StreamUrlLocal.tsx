"use client";

import { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { Volume2, VolumeX, Play, RotateCcw, Settings2, Check, RotateCcw as RotateCcwIcon } from "lucide-react";
import { config, getLocalVideoStreamUrl } from "@/lib/config";

// Estilos para el slider de progreso
const sliderStyles = `
  .mini-slider{-webkit-appearance:none;appearance:none;height:4px;border-radius:2px;outline:none;cursor:pointer}
  .mini-slider::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:10px;height:10px;border-radius:50%;background:#ef4444;opacity:0;transition:opacity .15s ease}
  .mini-slider::-moz-range-thumb{width:10px;height:10px;border-radius:50%;background:#ef4444;border:none;opacity:0;transition:opacity .15s ease}
  .mini-slider:hover::-webkit-slider-thumb,.mini-slider:active::-webkit-slider-thumb{opacity:1}
  .mini-slider:hover::-moz-range-thumb,.mini-slider:active::-moz-range-thumb{opacity:1}
`;

interface VideoInfo {
  id: number;
  videoIdNumeric: number;
  slug: string;
  titulo: string;
  duration: number;
  canalId?: number;
}

interface MiniPlayerProps {
  videoSlug: string;
  backendUrl?: string;
  onEnded?: (currentTime: number, duration: number) => void;
  initialTime?: number | null;
  showAudioToggle?: boolean; // Mostrar/ocultar botón de audio (la preferencia es global)
  // Callbacks para seguimiento de progreso (igual que StreamUrlLocal principal)
  onTimeUpdate?: (currentTime: number, duration: number) => void;
  onPause?: (currentTime: number, duration: number) => void;
  onSeeked?: (currentTime: number, duration: number) => void;
}

const COOKIE_KEY_AUDIO = 'miniplayer_audio_enabled'; // 'true' = con sonido, 'false' = sin sonido
const STORAGE_KEY_CONTINUE = 'miniplayer_continue_preference'; // 'true' = continuar, 'false' = reiniciar
const PROGRESS_INTERVAL = 5000; // 5 segundos
const AUDIO_COORDINATION_STORAGE_KEY = 'youtube:audio-coordination';
const AUDIO_COORDINATION_EVENT = 'youtube:audio-coordination-change';

function updateAudioCoordination(cardId: string, video: boolean, audio: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const current = JSON.parse(localStorage.getItem(AUDIO_COORDINATION_STORAGE_KEY) || '{}');
    const cards = current.cards && typeof current.cards === 'object' ? current.cards : {};
    const next = {
      floating: current.floating || { video: false, audio: false },
      cards: { ...cards, [cardId]: { video, audio } },
    };
    localStorage.setItem(AUDIO_COORDINATION_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(AUDIO_COORDINATION_EVENT, { detail: next }));
  } catch {
    // La coordinación es auxiliar; la reproducción no debe fallar si el storage no está disponible.
  }
}

// Helpers para cookies
function setCookie(name: string, value: string, days = 365) {
  if (typeof window === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getCookie(name: string): string | null {
  if (typeof window === 'undefined') return null;
  const match = document.cookie.match(new RegExp('(^| )' + name + '=([^;]+)'));
  return match ? decodeURIComponent(match[2]) : null;
}

function deleteCookie(name: string) {
  if (typeof window === 'undefined') return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}

// Obtener canalId desde sessionStorage
function getCanalIdFromStorage(): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = sessionStorage.getItem('yt_clone_auth');
    if (stored) {
      const { canalId } = JSON.parse(stored);
      return canalId ? parseInt(canalId) : null;
    }
  } catch (e) {
    console.error('[MiniPlayer] Error leyendo sessionStorage:', e);
  }
  return null;
}

export default function MiniPlayer({ 
  videoSlug, 
  backendUrl = config.apiBaseUrl, 
  onEnded, 
  initialTime,
  showAudioToggle = true,
  onTimeUpdate,
  onPause,
  onSeeked
}: MiniPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoHostRef = useRef<HTMLDivElement>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null);
  const [error, setError] = useState(false);
  // Preferencia de audio global (cookie) - compartida entre TODOS los MiniPlayers
  const [isMuted, setIsMuted] = useState(() => {
    if (typeof window === 'undefined') return true;
    const saved = getCookie(COOKIE_KEY_AUDIO);
    // Por defecto: true (sin sonido) si no hay preferencia guardada
    return saved === null ? true : saved !== 'true';
  });
  
  // Estado para métricas (igual que page.tsx)
  const [progresoIniciado, setProgresoIniciado] = useState(false);
  const progresoIniciadoRef = useRef(false);
  const lastProgressUpdateRef = useRef<number>(0);
  const lastRegisteredSecondRef = useRef<number>(0);
  const pauseProgressUpdatesRef = useRef<boolean>(false);
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const initialPositionSetRef = useRef(false);
  const canalIdRef = useRef<number | null>(null);
  const recommendationMuteRef = useRef(false);
  const mutedBeforeRecommendationRef = useRef(false);
  
  // Estado para "Continuar donde se quedó"
  const [savedProgress, setSavedProgress] = useState<{ posicionMs: number; completado: boolean } | null>(null);
  const [showContinuePrompt, setShowContinuePrompt] = useState(false);
  
  // Posición inicial del progreso (obtenida del backend, como en page.tsx)
  const [initialProgressPosition, setInitialProgressPosition] = useState<number | null>(null);
  
  // Cargar preferencia de continuar desde localStorage
  const [continuePreference, setContinuePreference] = useState<'continue' | 'restart' | null>(() => {
    if (typeof window === 'undefined') return null;
    const saved = localStorage.getItem(STORAGE_KEY_CONTINUE);
    if (saved === 'true') return 'continue';
    if (saved === 'false') return 'restart';
    return null;
  });
  
  // Estado para mostrar menú de configuración
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);

  // Estados para barra de progreso
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  // Obtener URL del video
  useEffect(() => {
    const url = getLocalVideoStreamUrl(videoSlug, backendUrl);
    setVideoUrl(url);
    
    // Resetear estado cuando cambia el video
    setShowContinuePrompt(false);
    setInitialProgressPosition(null);
    setSavedProgress(null);
    initialPositionSetRef.current = false; // Resetear flag de posición inicial
    progresoIniciadoRef.current = false;
  }, [videoSlug, backendUrl]);

  useLayoutEffect(() => {
    const host = videoHostRef.current;
    if (!host || !videoUrl) return;

    const video = document.createElement("video");
    video.className = "absolute inset-0 w-full h-full object-cover rounded-lg";
    video.muted = isMuted;
    video.loop = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = videoUrl;
    videoRef.current = video;
    host.appendChild(video);

    return () => {
      const transferPending = video.dataset.persistentAdoptionPending === "true";
      if (video.dataset.persistentAdopted === "true" || transferPending) {
        if (process.env.NODE_ENV !== "production") {
          console.log("[persistent-player][preview] cleanup-preserved", {
            adopted: video.dataset.persistentAdopted === "true",
            transferPending,
            currentTime: video.currentTime,
            paused: video.paused,
            muted: video.muted,
            src: video.src,
            currentSrc: video.currentSrc,
            readyState: video.readyState,
            networkState: video.networkState,
          });
        }
        return;
      }
      if (process.env.NODE_ENV !== "production") {
        console.log("[persistent-player][preview] cleanup-disposing", {
          currentTime: video.currentTime,
          paused: video.paused,
          muted: video.muted,
          src: video.src,
          currentSrc: video.currentSrc,
          readyState: video.readyState,
          networkState: video.networkState,
        });
      }
      video.pause();
      video.removeAttribute("src");
      video.load();
      video.remove();
      if (videoRef.current === video) videoRef.current = null;
    };
  }, [videoUrl]);

  // Obtener información del video y progreso guardado
  useEffect(() => {
    const fetchVideoInfo = async () => {
      try {
        // Obtener canalId
        canalIdRef.current = getCanalIdFromStorage();
        const canalId = canalIdRef.current;
        
        const apiUrl = "/api/backend";
        
        // Obtener info del video CON progreso si hay canalId
        const queryParams = canalId ? `?canalId=${canalId}` : '';
        const response = await fetch(`${apiUrl}/public/videos/${videoSlug}${queryParams}`, {
          cache: 'no-store',
        });
        
        if (response.ok) {
          const result = await response.json() as { 
            success: boolean; 
            data?: { video?: any; progreso?: { posicionMs: number; completado: boolean } | null } 
          };
          if (result.success && result.data?.video) {
            const v = result.data.video;
            const videoDuration = v.durationSeconds || v.duracionSegundos || v.duration || 0;
            setVideoInfo({
              id: v.id,
              videoIdNumeric: v.id,
              slug: v.slug,
              titulo: v.titulo,
              duration: videoDuration,
              canalId: v.canal?.id || v.canalId,
            });
            
            console.log('[MiniPlayer] Video raw data:', { 
              id: v.id, 
              durationSeconds: v.durationSeconds,
              duracionSegundos: v.duracionSegundos,
              duration: v.duration,
              finalDuration: videoDuration
            });
            
            // Extraer progreso del backend (igual que page.tsx)
            const progreso = result.data?.progreso;
            if (progreso && progreso.posicionMs && !progreso.completado && progreso.posicionMs > 5000) {
              const posicionSegundos = Math.floor(progreso.posicionMs / 1000);
              setSavedProgress(progreso);
              
              // Aplicar preferencia del usuario
              const savedPreference = localStorage.getItem(STORAGE_KEY_CONTINUE);
              if (savedPreference === 'true') {
                // Usuario prefiere siempre continuar
                setInitialProgressPosition(posicionSegundos);
                console.log('[MiniPlayer][PROGRESO] Auto-continuando desde:', posicionSegundos, 'segundos (preferencia guardada)');
              } else if (savedPreference === 'false') {
                // Usuario prefiere siempre reiniciar
                setInitialProgressPosition(0);
                console.log('[MiniPlayer][PROGRESO] Auto-reiniciando desde el principio (preferencia guardada)');
              } else {
                // No hay preferencia, mostrar prompt
                setShowContinuePrompt(true);
                setInitialProgressPosition(posicionSegundos);
                console.log('[MiniPlayer][PROGRESO] Mostrando prompt - progreso:', posicionSegundos, 'segundos');
              }
            } else {
              setInitialProgressPosition(0);
              console.log('[MiniPlayer][PROGRESO] Iniciando desde el principio (sin progreso)');
            }
            
            console.log('[MiniPlayer] Video info cargada:', { videoId: v.id, duration: v.durationSeconds });
          }
        }
      } catch (err) {
        console.error('[MiniPlayer] Error cargando info del video:', err);
      }
    };
    
    fetchVideoInfo();
  }, [videoSlug]);

  // === SISTEMA DE PROGRESO ===
  
  // Iniciar progreso
  const iniciarProgreso = useCallback(async () => {
    const canalId = canalIdRef.current;
    if (!canalId || !videoInfo?.videoIdNumeric || progresoIniciadoRef.current) return;
    
    try {
      const apiUrl = "/api/backend";
      const duracionMs = videoInfo.duration * 1000;
      
      const response = await fetch(`${apiUrl}/canales/${canalId}/progreso/iniciar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoInfo.videoIdNumeric,
          duracionMs,
        }),
      });
      
      if (response.ok) {
        const data: any = await response.json();
        progresoIniciadoRef.current = true;
        setProgresoIniciado(true);
        console.log('[MiniPlayer][PROGRESO] Iniciado:', data);
        
        // Usar posicionMs de la respuesta para iniciar desde donde se quedó
        if (data?.posicionMs && data.posicionMs > 5000) {
          const posicionSegundos = Math.floor(data.posicionMs / 1000);
          console.log('[MiniPlayer][PROGRESO] Iniciar desde posición recibida:', posicionSegundos, 'segundos');
          setInitialProgressPosition(posicionSegundos);
        }
        
        // Iniciar actualizaciones periódicas (progreso + historial)
        progressIntervalRef.current = setInterval(() => {
          const video = videoRef.current;
          if (video && video.currentTime > 0) {
            actualizarProgreso(video.currentTime, video.duration || videoInfo.duration);
            // También registrar en historial (igual que page.tsx)
            registrarHistorial(video.currentTime, video.duration || videoInfo.duration);
          }
        }, PROGRESS_INTERVAL);
        
        // Registrar historial inicial
        registrarHistorial(0, videoInfo.duration);
      }
    } catch (err) {
      console.error('[MiniPlayer] Error iniciando progreso:', err);
    }
  }, [videoInfo]);

  // Actualizar progreso (igual que page.tsx - cada 5 segundos)
  const actualizarProgreso = useCallback(async (currentTime: number, duration: number) => {
    const canalId = canalIdRef.current;
    if (!canalId || !videoInfo?.videoIdNumeric || !progresoIniciadoRef.current) return;
    
    // Pausar actualizaciones si se acaba de hacer un seek manual
    if (pauseProgressUpdatesRef.current) return;
    
    // Solo actualizar cada 5 segundos (igual que page.tsx)
    const ahora = Date.now();
    if (ahora - lastProgressUpdateRef.current < 5000) return;
    
    try {
      const apiUrl = "/api/backend";
      const posicionMs = Math.floor(currentTime * 1000);
      const duracionMs = Math.floor((duration || videoInfo.duration) * 1000);
      
      console.log(`[MiniPlayer][PROGRESO] Actualización automática (cada 5s) - Posición: ${Math.floor(currentTime)}s`);
      
      fetch(`${apiUrl}/canales/${canalId}/progreso/actualizar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoInfo.videoIdNumeric,
          posicionMs,
          duracionMs,
        }),
      }).catch(err => console.error('[MiniPlayer] Error actualizando progreso:', err));
      
      lastProgressUpdateRef.current = ahora;
    } catch (err) {
      console.error('[MiniPlayer] Error en actualizarProgreso:', err);
    }
  }, [videoInfo]);

  // Detener progreso (pause, ended, cerrar pestaña, seek manual)
  const detenerProgreso = useCallback(async (currentTime: number, duration: number, isManualSeek: boolean = false) => {
    const canalId = canalIdRef.current;
    if (!canalId || !videoInfo?.videoIdNumeric || !progresoIniciadoRef.current) return;
    
    try {
      const apiUrl = "/api/backend";
      const posicionMs = Math.floor(currentTime * 1000);
      const duracionMs = Math.floor((duration || videoInfo.duration) * 1000);
      
      console.log('[MiniPlayer][PROGRESO][DETENER] Guardando posición:', {
        segundos: currentTime.toFixed(2),
        posicionMs,
        duracionMs,
        isManualSeek
      });
      
      // Si es un seek manual, pausar actualizaciones automáticas por 3 segundos (igual que page.tsx)
      if (isManualSeek) {
        pauseProgressUpdatesRef.current = true;
        setTimeout(() => {
          pauseProgressUpdatesRef.current = false;
          console.log('[MiniPlayer][PROGRESO] Actualizaciones automáticas reactivadas');
        }, 3000);
      }
      
      await fetch(`${apiUrl}/canales/${canalId}/progreso/detener`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoInfo.videoIdNumeric,
          posicionMs,
          duracionMs,
        }),
      });
      
      console.log('[MiniPlayer][PROGRESO][DETENER] ✓ Guardado exitoso');
    } catch (err) {
      console.error('[MiniPlayer] Error deteniendo progreso:', err);
    }
  }, [videoInfo]);

  // Guardar posición inmediatamente después de seek manual (llama a detenerProgreso con isManualSeek=true)
  const guardarPosicionSeek = useCallback(async (currentTime: number, duration: number) => {
    // Reutilizar detenerProgreso con flag isManualSeek=true (igual que page.tsx)
    await detenerProgreso(currentTime, duration, true);
  }, [detenerProgreso]);

  // Obtener progreso actual del backend (llamado en cada hover para posición fresca)
  const obtenerProgresoActual = useCallback(async () => {
    const canalId = canalIdRef.current;
    if (!canalId || !videoInfo?.videoIdNumeric) return null;
    
    try {
      const apiUrl = "/api/backend";
      
      console.log('[MiniPlayer][PROGRESO] Consultando posición actual del backend...');
      
      const res = await fetch(`${apiUrl}/canales/${canalId}/progreso/${videoInfo.videoIdNumeric}`, {
        credentials: "include",
      });
      
      if (!res.ok) {
        console.log('[MiniPlayer][PROGRESO] No se pudo obtener progreso');
        return null;
      }
      
      const data: any = await res.json();
      
      if (data?.progreso && data.progreso.posicionMs && !data.progreso.completado) {
        const posicionSegundos = Math.floor(data.progreso.posicionMs / 1000);
        console.log('[MiniPlayer][PROGRESO] Posición obtenida del backend:', posicionSegundos, 'segundos');
        return posicionSegundos;
      }
      
      console.log('[MiniPlayer][PROGRESO] Sin progreso previo o completado');
      return 0;
    } catch (err) {
      console.error('[MiniPlayer] Error obteniendo progreso:', err);
      return null;
    }
  }, [videoInfo]);

  // Registrar historial (igual que page.tsx - con ultimoSegundoVisto y segundosVistos)
  const registrarHistorial = useCallback(async (currentTime: number, duration: number) => {
    const canalId = canalIdRef.current;
    if (!canalId || !videoInfo?.videoIdNumeric) return;
    
    // Permitir siempre la llamada inicial (currentTime = 0)
    // Evitar llamadas duplicadas si el segundo no ha cambiado significativamente
    if (currentTime !== 0 && Math.abs(currentTime - lastRegisteredSecondRef.current) < 5) return;
    
    try {
      const apiUrl = "/api/backend";
      const completado = duration > 0 && (currentTime / duration) > 0.9;
      
      if (currentTime === 0) {
        console.log(`[MiniPlayer][HISTORIAL] Llamada inicial al cargar - Actualizando actualizado_en`);
      } else {
        console.log(`[MiniPlayer][HISTORIAL] Actualización - Segundo: ${Math.floor(currentTime)}s, Completado: ${completado}`);
      }
      
      fetch(`${apiUrl}/canales/${canalId}/historial/registrar`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: videoInfo.videoIdNumeric,
          ultimoSegundoVisto: Math.floor(currentTime),
          segundosVistos: Math.floor(currentTime),
          completado,
        }),
      })
        .then(res => res.json())
        .then((data: any) => {
          console.log("[MiniPlayer][HISTORIAL] Respuesta:", data);
          if (data.registro) {
            console.log("[MiniPlayer][HISTORIAL] Registro actualizado - ID:", data.registro.id_historial_videos_vistos,
              "ultimo_segundo_visto:", data.registro.ultimo_segundo_visto,
              "actualizado_en:", data.registro.actualizado_en);
          }
        })
        .catch(err => console.error('[MiniPlayer] Error registrando historial:', err));
      
      lastRegisteredSecondRef.current = currentTime;
    } catch (err) {
      console.error('[MiniPlayer] Error en registrarHistorial:', err);
    }
  }, [videoInfo]);

  // Función para continuar desde la posición guardada
  const handleContinue = () => {
    if (savedProgress && videoRef.current) {
      const posicionSegundos = savedProgress.posicionMs / 1000;
      videoRef.current.currentTime = posicionSegundos;
      console.log('[MiniPlayer] Continuando desde:', posicionSegundos, 'segundos');
    }
    setShowContinuePrompt(false);
    // Guardar preferencia: siempre continuar
    localStorage.setItem(STORAGE_KEY_CONTINUE, 'true');
    setContinuePreference('continue');
    console.log('[MiniPlayer] Preferencia guardada: continuar donde se quedó');
  };

  // Función para iniciar desde el principio
  const handleRestart = () => {
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
    }
    setInitialProgressPosition(0); // Resetear la posición inicial
    setShowContinuePrompt(false);
    // Guardar preferencia: siempre reiniciar
    localStorage.setItem(STORAGE_KEY_CONTINUE, 'false');
    setContinuePreference('restart');
    console.log('[MiniPlayer] Preferencia guardada: reiniciar desde el principio');
  };

  // Guardar progreso al cerrar pestaña (igual que page.tsx)
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (progresoIniciadoRef.current && videoInfo?.videoIdNumeric) {
        const video = videoRef.current;
        if (video) {
          // Usar sendBeacon para asegurar que se envíe antes de cerrar
          const apiUrl = "/api/backend";
          const canalId = canalIdRef.current;
          if (canalId) {
            const posicionMs = Math.floor(video.currentTime * 1000);
            const duracionMs = Math.floor((video.duration || videoInfo.duration) * 1000);
            const data = JSON.stringify({
              videoId: videoInfo.videoIdNumeric,
              posicionMs,
              duracionMs,
            });
            
            // Intentar con sendBeacon primero (más confiable para beforeunload)
            const blob = new Blob([data], { type: "application/json" });
            const success = navigator.sendBeacon?.(
              `${apiUrl}/canales/${canalId}/progreso/detener`,
              blob
            );
            
            // Fallback a fetch sincrónico si sendBeacon no está disponible o falló
            if (!success) {
              fetch(`${apiUrl}/canales/${canalId}/progreso/detener`, {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: data,
                keepalive: true,
              });
            }
            
            console.log('[MiniPlayer][PROGRESO][BEFOREUNLOAD] Guardando posición:', posicionMs, 'ms');
          }
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [videoInfo]);

  // Set initial playback position from saved progress (igual que StreamUrlLocal principal)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    
    // Usar initialTime prop si se proporciona, sino usar initialProgressPosition del estado
    const targetPosition = initialTime ?? initialProgressPosition;
    // Solo aplicar si hay una posición válida (permitir 0 para reiniciar desde el principio)
    if (targetPosition === null || targetPosition === undefined) return;
    if (targetPosition < 0) return;

    const setInitialPosition = () => {
      if (video.dataset.persistentAdopted === "true") return;
      if (video.readyState >= 1 && Number.isFinite(video.duration) && video.duration > 0) {
        const targetTime = Math.min(targetPosition, video.duration - 1);

        // Set flag BEFORE changing currentTime
        ;(video as any).__isSettingInitialPosition = true;

        video.currentTime = targetTime;
        console.log('[MiniPlayer][PROGRESO] Video iniciado en:', targetTime, 'segundos');

        // Reset flag after seeked event has had time to fire
        setTimeout(() => {
          ;(video as any).__isSettingInitialPosition = false;
        }, 500);
      }
    };

    if (video.readyState >= 1) {
      setInitialPosition();
    } else {
      video.addEventListener('loadedmetadata', setInitialPosition, { once: true });
    }

    return () => {
      video.removeEventListener('loadedmetadata', setInitialPosition);
      delete (video as any).__isSettingInitialPosition;
    };
  }, [initialTime, initialProgressPosition, videoUrl]);

  // Configurar video y eventos
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoUrl) return;

    video.muted = isMuted;
    video.loop = true;
    video.playsInline = true;
    video.playbackRate = 1;

    const playVideo = async () => {
      if (video.dataset.persistentAdopted === "true") return;
      try {
        // Solo setear posición inicial una vez (igual que page.tsx)
        if (!initialPositionSetRef.current && initialProgressPosition !== null && initialProgressPosition > 0 && video.duration) {
          const targetTime = Math.min(initialProgressPosition, video.duration - 1);
          console.log('[MiniPlayer][PROGRESO] Preparando inicio desde:', targetTime, 'segundos');
          
          // Hacer seek ANTES de reproducir para evitar el salto visible
          (video as any).__isSettingInitialPosition = true;
          video.currentTime = targetTime;
          setCurrentTime(targetTime);
          initialPositionSetRef.current = true; // Marcar como seteado
          
          // Esperar un momento para que el seek se aplique
          await new Promise(resolve => setTimeout(resolve, 50));
          
          (video as any).__isSettingInitialPosition = false;
        }
        if (video.dataset.persistentAdopted === "true") return;
        
        await video.play();
        // Iniciar el seguimiento de progreso después de reproducir
        iniciarProgreso();
      } catch (err) {
        console.log("[MiniPlayer] Autoplay blocked:", err);
      }
    };

    // Evento pause - guardar progreso
    const handlePause = () => {
      console.log('[MiniPlayer] Video paused at:', video.currentTime);
      // No guardar si es la posición inicial automática
      if ((video as any).__isSettingInitialPosition) {
        console.log('[MiniPlayer] Ignorando pause durante posición inicial');
        return;
      }
      const currentTime = video.currentTime || 0;
      const vidDuration = video.duration || videoInfo?.duration || 0;
      detenerProgreso(currentTime, vidDuration);
      // Notificar al componente padre
      if (onPause && vidDuration > 0) {
        onPause(currentTime, vidDuration);
      }
    };

    // Eventos del video
    const handlePlay = () => {
      console.log('[MiniPlayer] Video started playing');
    };

    const handleEnded = () => {
      const currentTime = video.currentTime || 0;
      const vidDuration = video.duration || videoInfo?.duration || 0;
      console.log('[MiniPlayer] Video ended');
      detenerProgreso(currentTime, vidDuration);
      onEnded?.(currentTime, vidDuration);
    };

    // Actualizar tiempo actual y duración
    const handleTimeUpdate = () => {
      const currentTime = video.currentTime || 0;
      const vidDuration = video.duration || videoInfo?.duration || 0;
      setCurrentTime(currentTime);
      if (video.duration && Number.isFinite(video.duration)) {
        setDuration(video.duration);
      }
      // Notificar al componente padre (igual que StreamUrlLocal principal)
      if (onTimeUpdate && vidDuration > 0) {
        onTimeUpdate(currentTime, vidDuration);
      }
    };

    const handleLoadedMetadata = () => {
      if (video.dataset.persistentAdopted === "true") return;
      if (video.duration && Number.isFinite(video.duration)) {
        setDuration(video.duration);
        console.log('[MiniPlayer] Duración cargada:', video.duration);
      }
    };

    // Detectar seek manual y guardar posición (igual que page.tsx)
    const handleSeeked = () => {
      // Ignorar si es la posición inicial automática
      if ((video as any).__isSettingInitialPosition) {
        console.log('[MiniPlayer] Ignorando seeked automático (posición inicial)');
        return;
      }
      
      const currentTime = video.currentTime || 0;
      const vidDuration = video.duration || videoInfo?.duration || 0;
      console.log('[MiniPlayer][PROGRESO] Seeked manual detectado en:', currentTime, 'segundos');
      guardarPosicionSeek(currentTime, vidDuration);
      // Notificar al componente padre
      if (onSeeked && vidDuration > 0) {
        onSeeked(currentTime, vidDuration);
      }
    };

    video.addEventListener("canplay", playVideo);
    video.addEventListener("play", handlePlay);
    video.addEventListener("pause", handlePause);
    video.addEventListener("seeked", handleSeeked);
    video.addEventListener("ended", handleEnded);
    video.addEventListener("timeupdate", handleTimeUpdate);
    video.addEventListener("loadedmetadata", handleLoadedMetadata);
    video.addEventListener("durationchange", handleLoadedMetadata);

    return () => {
      video.removeEventListener("canplay", playVideo);
      video.removeEventListener("play", handlePlay);
      video.removeEventListener("pause", handlePause);
      video.removeEventListener("seeked", handleSeeked);
      video.removeEventListener("ended", handleEnded);
      video.removeEventListener("timeupdate", handleTimeUpdate);
      video.removeEventListener("loadedmetadata", handleLoadedMetadata);
      video.removeEventListener("durationchange", handleLoadedMetadata);
      
      // Guardar progreso al desmontar
      if (video.currentTime > 0) {
        detenerProgreso(video.currentTime, video.duration || videoInfo?.duration || 0);
      }
      
      // Limpiar interval
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
        progressIntervalRef.current = null;
      }
    };
  }, [videoUrl, onEnded, onTimeUpdate, onPause, onSeeked, iniciarProgreso, detenerProgreso, guardarPosicionSeek, obtenerProgresoActual, isMuted]);

  useEffect(() => {
    const handleRecommendationHover = (event: Event) => {
      const detail = (event as CustomEvent<{ active?: boolean; sourceId?: string }>).detail;
      if (!detail) return;

      const video = videoRef.current;
      if (!video) return;

      if (detail.active) {
        if (detail.sourceId === videoSlug) {
          recommendationMuteRef.current = false;
          video.muted = isMuted;
          updateAudioCoordination(videoSlug, !video.paused && !video.ended, !video.muted);
          return;
        }

        if (recommendationMuteRef.current) return;
        recommendationMuteRef.current = true;
        mutedBeforeRecommendationRef.current = video.muted;
        video.muted = true;
        updateAudioCoordination(videoSlug, !video.paused && !video.ended, false);
        return;
      }

      if (detail.sourceId === videoSlug) {
        recommendationMuteRef.current = false;
        video.muted = true;
        updateAudioCoordination(videoSlug, !video.paused && !video.ended, false);
        return;
      }

      if (!recommendationMuteRef.current) return;
      recommendationMuteRef.current = false;
      if (!mutedBeforeRecommendationRef.current) {
        video.muted = isMuted;
      }
      updateAudioCoordination(videoSlug, !video.paused && !video.ended, !video.muted);
    };

    window.addEventListener('youtube:recommendation-hover', handleRecommendationHover);
    return () => window.removeEventListener('youtube:recommendation-hover', handleRecommendationHover);
  }, [isMuted, videoSlug]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.dataset.previewPlaying = "false";
    const handlePlaying = () => {
      video.dataset.previewPlaying = "true";
    };
    const handleStopped = () => {
      video.dataset.previewPlaying = "false";
    };
    video.addEventListener("playing", handlePlaying);
    video.addEventListener("pause", handleStopped);
    video.addEventListener("ended", handleStopped);
    return () => {
      video.removeEventListener("playing", handlePlaying);
      video.removeEventListener("pause", handleStopped);
      video.removeEventListener("ended", handleStopped);
    };
  }, [videoUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const syncCardState = () => updateAudioCoordination(videoSlug, !video.paused && !video.ended, !video.muted);
    video.addEventListener('play', syncCardState);
    video.addEventListener('pause', syncCardState);
    video.addEventListener('volumechange', syncCardState);
    syncCardState();
    return () => {
      video.removeEventListener('play', syncCardState);
      video.removeEventListener('pause', syncCardState);
      video.removeEventListener('volumechange', syncCardState);
      updateAudioCoordination(videoSlug, false, false);
    };
  }, [videoSlug, videoUrl]);

  // Toggle audio sin causar re-render completo - guardar preferencia solo si persistAudio es true
  const toggleAudio = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const video = videoRef.current;
    const newMutedState = !isMuted;
    if (video) {
      video.muted = newMutedState;
      setIsMuted(newMutedState);
      // Guardar preferencia en cookie (global para todos los MiniPlayers)
      setCookie(COOKIE_KEY_AUDIO, String(!newMutedState));
    }
  };

  // Handler para actualizar posición al pasar el cursor (hover)
  // Solo actualiza si el video no ha comenzado a reproducirse aún (initialPositionSetRef = false)
  const handleMouseEnter = async () => {
    // Si ya se seteó la posición inicial y el video está reproduciéndose, no hacer nada
    if (initialPositionSetRef.current && progresoIniciadoRef.current) {
      return;
    }
    
    console.log('[MiniPlayer] Mouse enter - Obteniendo posición actualizada...');
    const posicionActual = await obtenerProgresoActual();
    
    if (posicionActual !== null && posicionActual >= 0) {
      const video = videoRef.current;
      if (video && Number.isFinite(video.duration)) {
        // Solo actualizar si hay una diferencia significativa (> 5 segundos) o si no se ha seteado posición inicial
        const diferencia = Math.abs(video.currentTime - posicionActual);
        if (!initialPositionSetRef.current || diferencia > 5) {
          const targetTime = Math.min(posicionActual, video.duration - 1);
          console.log('[MiniPlayer][PROGRESO] Actualizando posición tras hover:', targetTime, 'segundos (dif:', diferencia.toFixed(1), ')');
          
          // Marcar como posición inicial para evitar guardar el seek
          (video as any).__isSettingInitialPosition = true;
          video.currentTime = targetTime;
          setCurrentTime(targetTime);
          initialPositionSetRef.current = true;
          
          // Resetear flag después del seek
          setTimeout(() => {
            (video as any).__isSettingInitialPosition = false;
          }, 500);
        } else {
          console.log('[MiniPlayer][PROGRESO] Posición similar, no se actualiza (dif:', diferencia.toFixed(1), ')');
        }
      }
    }
  };

  if (error || !videoUrl) {
    return null;
  }

  // Formatear tiempo en MM:SS
  const formatTime = (seconds: number): string => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Handler para cambiar posición del video (seek)
  const handleSeekChange = (value: string) => {
    const video = videoRef.current;
    if (!video) return;
    
    const newTime = parseFloat(value);
    if (Number.isFinite(newTime) && newTime >= 0 && newTime <= (duration || 0)) {
      video.currentTime = newTime;
      setCurrentTime(newTime);
      console.log('[MiniPlayer] Seek a:', newTime, 'segundos');
      
      // Guardar posición inmediatamente tras seek manual
      guardarPosicionSeek(newTime, duration || videoInfo?.duration || 0);
    }
  };

  return (
    <>
      {/* Estilos del slider */}
      <style>{sliderStyles}</style>
      
      {/* Contenedor principal con hover detection */}
      <div
        className="absolute inset-0 w-full h-full"
        draggable={false}
        onDragStart={(e) => e.preventDefault()}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={() => {
          // Limpiar flags cuando el cursor sale completamente del MiniPlayer
          (window as any).__miniPlayerDragging = false;
          (window as any).__miniPlayerOverControls = false;
          console.log('[MiniPlayer] Cursor salió del MiniPlayer - Flags limpiados');
        }}
      >
        <div ref={videoHostRef} className="absolute inset-0" />
      
      {/* Overlay de "Continuar donde se quedó" */}
      {showContinuePrompt && savedProgress && (
        <div 
          className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm rounded-lg"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
        >
          <p className="text-white text-xs font-medium mb-3 px-2 text-center">
            Continuar desde {formatTime(savedProgress.posicionMs / 1000)}?
          </p>
          <div className="flex gap-2">
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleContinue();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white text-black text-xs font-medium rounded-full hover:bg-white/90 transition-colors"
            >
              <Play className="h-3 w-3" fill="currentColor" />
              Continuar
            </button>
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                handleRestart();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white/20 text-white text-xs font-medium rounded-full hover:bg-white/30 transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              Desde el inicio
            </button>
          </div>
        </div>
      )}
      
      {/* Botón de sonido - esquina superior derecha */}
      <button
        onClick={toggleAudio}
        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
        className="absolute top-2 right-2 z-30 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 transition-colors"
        aria-label={isMuted ? "Activar sonido" : "Desactivar sonido"}
      >
        {isMuted ? (
          <VolumeX className="h-4 w-4 text-white" />
        ) : (
          <Volume2 className="h-4 w-4 text-white" />
        )}
      </button>
      
      {/* Botón de configuración - debajo del botón de audio */}
      <div 
        className="absolute top-11 right-2 z-[100]"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
      >
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setShowSettingsMenu(!showSettingsMenu);
          }}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-black/60 hover:bg-black/80 transition-colors"
          aria-label="Configuración de reproducción"
          title="Configurar comportamiento al iniciar"
        >
          <Settings2 className="h-3.5 w-3.5 text-white" />
        </button>
        
        {/* Menú de configuración - z-[9999] para superponerse sobre todo incluyendo videos vecinos */}
        {showSettingsMenu && (
          <div 
            className="absolute top-full right-0 mt-1 w-56 bg-black/95 backdrop-blur-sm rounded-lg overflow-hidden shadow-2xl z-[9999] border border-white/10"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
          >
            <div className="px-3 py-2 border-b border-white/10">
              <p className="text-white text-xs font-medium">Al iniciar video:</p>
            </div>
            
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                localStorage.setItem(STORAGE_KEY_CONTINUE, 'true');
                setContinuePreference('continue');
                setShowSettingsMenu(false);
                console.log('[MiniPlayer] Preferencia actualizada: continuar');
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors ${
                continuePreference === 'continue' 
                  ? 'bg-white/20 text-white' 
                  : 'text-white/70 hover:bg-white/10'
              }`}
            >
              <Check className={`h-3 w-3 ${continuePreference === 'continue' ? 'opacity-100' : 'opacity-0'}`} />
              <span className={continuePreference === 'continue' ? 'ml-0' : 'ml-4'}>Continuar donde quedó</span>
            </button>
            
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                localStorage.setItem(STORAGE_KEY_CONTINUE, 'false');
                setContinuePreference('restart');
                setShowSettingsMenu(false);
                console.log('[MiniPlayer] Preferencia actualizada: reiniciar');
              }}
              className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors ${
                continuePreference === 'restart' 
                  ? 'bg-white/20 text-white' 
                  : 'text-white/70 hover:bg-white/10'
              }`}
            >
              <Check className={`h-3 w-3 ${continuePreference === 'restart' ? 'opacity-100' : 'opacity-0'}`} />
              <span className={continuePreference === 'restart' ? 'ml-0' : 'ml-4'}>Iniciar desde el principio</span>
            </button>
            
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                localStorage.removeItem(STORAGE_KEY_CONTINUE);
                setContinuePreference(null);
                setShowSettingsMenu(false);
                console.log('[MiniPlayer] Preferencia restablecida - se mostrará prompt');
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white/70 hover:bg-white/10 transition-colors border-t border-white/10"
            >
              <RotateCcwIcon className="h-3 w-3" />
              <span>Restablecer (preguntar siempre)</span>
            </button>
          </div>
        )}
      </div>
      
      {/* Barra de progreso - parte inferior */}
      <div
        className="absolute bottom-0 left-0 right-0 z-20 px-2 pb-1 pt-2 bg-gradient-to-t from-black/60 to-transparent"
        onMouseEnter={() => {
          (window as any).__miniPlayerOverControls = true;
          console.log('[MiniPlayer] Cursor sobre área de controles - NAVEGACIÓN BLOQUEADA');
        }}
        onMouseLeave={() => {
          (window as any).__miniPlayerOverControls = false;
          // Limpiar también el flag de dragging por si acaso quedó activo
          (window as any).__miniPlayerDragging = false;
          console.log('[MiniPlayer] Cursor salió de área de controles - NAVEGACIÓN PERMITIDA');
        }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
      >
        <input
          type="range"
          min={0}
          max={duration || 0}
          step={0.1}
          value={Math.min(currentTime, duration || 0)}
          onChange={(e) => handleSeekChange(e.target.value)}
          onMouseDown={(e) => {
            e.stopPropagation();
            (window as any).__miniPlayerDragging = true;
            console.log('[MiniPlayer] 🔒 Drag iniciado - REDIRECCIÓN BLOQUEADA');

            // Escuchar el mouseup global para reactivar cuando se suelte en cualquier lugar
            const handleGlobalMouseUp = () => {
              (window as any).__miniPlayerDragging = false;
              console.log('[MiniPlayer] 🔓 Drag terminado - REDIRECCIÓN REACTIVADA');
              window.removeEventListener('mouseup', handleGlobalMouseUp);
              window.removeEventListener('touchend', handleGlobalMouseUp);
            };

            window.addEventListener('mouseup', handleGlobalMouseUp, { once: true });
            window.addEventListener('touchend', handleGlobalMouseUp, { once: true });
          }}
          onMouseUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onPointerUp={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}
          className="mini-slider w-full"
          style={{
            background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${duration > 0 ? (currentTime / duration) * 100 : 0}%, rgba(255,255,255,0.3) ${duration > 0 ? (currentTime / duration) * 100 : 0}%, rgba(255,255,255,0.3) 100%)`
          }}
        />
        {/* Tiempo actual / duración */}
        <div className="flex justify-between text-[10px] text-white/80 mt-0.5 px-0.5">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>
      </div>{/* Cierre del contenedor onMouseEnter */}
    </>
  );
}
