"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, Trash2, PauseCircle, Clock, X } from "lucide-react";
import { sileo } from "@/lib/sileo";
import { ThemeToaster } from "@/components/ThemeToaster";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";

interface HistorialVideo {
  id: number;
  fechaHistorial: string;
  videoId: number;
  videoSlug: string;
  videoTitulo: string;
  durationSeconds: number;
  videoTipoId: number;
  videoTipo: string;
  ultimoSegundoVisto: number;
  segundosVistos: number;
  completado: boolean;
  inicioEn: string;
  terminoEn: string;
  thumbnailUrl: string | null;
  canalNombre: string;
  canalSlug: string;
  canalAvatarUrl: string | null;
  plataforma: {
    id: number;
    nombre: string;
    urlImg: string | null;
  } | null;
}

interface HistorialAgrupado {
  fecha: string;
  videos: HistorialVideo[];
}

function formatearFecha(fechaStr: string): string {
  const fecha = new Date(fechaStr);
  const hoy = new Date();
  const ayer = new Date();
  ayer.setDate(hoy.getDate() - 1);

  if (fecha.toDateString() === hoy.toDateString()) {
    return "Hoy";
  } else if (fecha.toDateString() === ayer.toDateString()) {
    return "Ayer";
  } else {
    return fecha.toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }
}

function formatearDuracion(segundos: number): string {
  const horas = Math.floor(segundos / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  const segs = segundos % 60;
  
  if (horas > 0) {
    return `${horas}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
  }
  return `${minutos}:${segs.toString().padStart(2, '0')}`;
}

export default function HistoryPage() {
  const { account, activeChannel, isLoggedIn, isLoading } = useAuth();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [historial, setHistorial] = useState<HistorialAgrupado[]>([]);
  const [loadingHistorial, setLoadingHistorial] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);
  const [platformIds, setPlatformIds] = useState<number[]>([]);
  const hasFetchedRef = useRef(false);
  const requestIdRef = useRef(0);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const DIAS_POR_PAGINA = 2;

  const fetchHistorial = async (
    currentOffset: number,
    isLoadMore: boolean = false,
    selectedPlatformIds: number[] = platformIds,
  ) => {
    // Prevenir llamadas duplicadas
    if (isLoadMore && loadingMore) return;
    const requestId = ++requestIdRef.current;
    
    try {
      if (isLoadMore) {
        setLoadingMore(true);
      } else {
        setLoadingHistorial(true);
        setLoadingMore(false);
      }
      
      const apiUrl = getApiUrl();
      const canalId = activeChannel?.canalId;
      if (!canalId) {
        setLoadingHistorial(false);
        setLoadingMore(false);
        return;
      }
      const params = new URLSearchParams({
        offset: currentOffset.toString(),
        limit: DIAS_POR_PAGINA.toString(),
      });
      selectedPlatformIds.forEach((platformId) => params.append("plataformaIds", platformId.toString()));
      const response = await fetch(`${apiUrl}/canales/${canalId}/historial?${params}`, {
        credentials: "include",
      });
      const data = await response.json().catch(() => null) as { 
        success: boolean; 
        historial?: HistorialAgrupado[]; 
        hasMore?: boolean;
        message?: string;
      } | null;

      if (requestId !== requestIdRef.current) return;

      if (!response.ok) {
        throw new Error(data?.message || `Error del servidor (${response.status})`);
      }
      if (!data) throw new Error("El servidor devolvió una respuesta inválida");
      
      if (data.success) {
        if (isLoadMore) {
          setHistorial(prev => [...prev, ...(data.historial || [])]);
        } else {
          setHistorial(data.historial || []);
        }
        setHasMore(data.hasMore ?? false);
        setOffset(currentOffset + DIAS_POR_PAGINA);
      } else {
        throw new Error(data.message || "Error al cargar historial");
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error("Error fetching historial:", err);
      const message = err instanceof Error ? err.message : "Error al cargar el historial";
      setError(message);
      sileo.error({ title: "No se pudo cargar el historial", description: message });
    } finally {
      if (requestId === requestIdRef.current) {
        setLoadingHistorial(false);
        setLoadingMore(false);
      }
    }
  };

  useEffect(() => {
    setPlatformIds(readPlatformIds());
    return subscribeToPlatformFilter(setPlatformIds);
  }, []);

  // Cargar historial cuando cambia el canal activo
  useEffect(() => {
    if (!isLoggedIn || !activeChannel?.canalId) {
      setLoadingHistorial(false);
      setHistorial([]);
      return;
    }

    // Resetear estados antes de cargar
    setHistorial([]);
    setOffset(0);
    setHasMore(true);
    setError(null);
    hasFetchedRef.current = false;
    
    fetchHistorial(0, false, platformIds);
  }, [isLoggedIn, activeChannel?.canalId, platformIds]);

  // Infinite scroll observer
  useEffect(() => {
    if (!loadMoreRef.current || !hasMore || loadingMore) return;

    observerRef.current = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore) {
          fetchHistorial(offset, true);
        }
      },
      { threshold: 0.1 }
    );

    observerRef.current.observe(loadMoreRef.current);

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [hasMore, loadingMore, offset]);

  if (isLoading) {
    return (
      <>
        <ThemeToaster />
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-text-secondary">Cargando...</p>
          </div>
        </div>
      </>
    );
  }

  if (!isLoggedIn || !account) {
    return (
      <>
        <ThemeToaster />
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <Clock size={64} className="text-text-secondary" />
          <p className="text-lg sm:text-xl font-medium text-center px-4">Inicia sesion para ver tu historial</p>
          <Link href="/login" className="px-6 py-2 bg-yt-blue text-black rounded-full text-sm font-medium hover:bg-yt-blue/90">
            Iniciar sesion
          </Link>
        </div>
      </>
    );
  }

  const filtered = historial.flatMap(grupo => 
    grupo.videos.filter(video => 
      video.videoTitulo.toLowerCase().includes(search.toLowerCase()) || 
      video.canalNombre.toLowerCase().includes(search.toLowerCase())
    ).map(video => ({ ...video, fecha: grupo.fecha }))
  );

  const grouped = filtered.reduce((acc, video) => {
    const fecha = formatearFecha(video.fechaHistorial);
    if (!acc[fecha]) acc[fecha] = [];
    acc[fecha].push(video);
    return acc;
  }, {} as Record<string, typeof filtered>);

  return (
    <>
    <ThemeToaster />
    <div className="max-w-[1200px] mx-auto px-3 sm:px-6 py-4 sm:py-6 flex flex-col lg:flex-row gap-6 lg:gap-8">
      <div className="flex-1 min-w-0 order-2 lg:order-1">
        <h1 className="text-xl sm:text-2xl font-medium mb-5 sm:mb-6">Historial de reproducciones</h1>

        <div className="relative mb-6">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
          <input
            type="text"
            placeholder="Buscar en el historial de reproducciones"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-surface-hover border border-border rounded-lg pl-9 pr-9 sm:pr-4 py-2.5 text-sm outline-none focus:border-yt-blue placeholder-text-secondary"
          />
          {search && (
            <button onClick={() => setSearch("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-foreground">
              <X size={16} />
            </button>
          )}
        </div>

        {loadingHistorial ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-20 text-red-400">
            <p>{error}</p>
          </div>
        ) : Object.entries(grouped).length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center text-text-secondary">
            <Clock size={32} />
            <p className="mt-3 text-sm">No hay reproducciones para las plataformas seleccionadas.</p>
          </div>
        ) : Object.entries(grouped).map(([date, items]) => {
          // Separar shorts de videos normales (ya vienen ordenados por terminoEn desde el backend)
          const shorts = items.filter(item => item.videoTipoId === 2);
          const videos = items.filter(item => item.videoTipoId !== 2);
          
          return (
          <div key={date} className="mb-8">
            <h2 className="text-sm font-medium text-text-secondary mb-3 capitalize">{date}</h2>
            
            {/* Mostrar Shorts si existen */}
            {shorts.length > 0 && (
              <div className="mb-6">
                <h3 className="text-sm font-medium text-red-500 mb-3 flex items-center gap-2">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M10 14.65v-5.3L15 12l-5 2.65zm7.77-4.33c-.77-.32-1.2-.5-1.2-.5L18 9.06c1.84-.96 2.53-3.23 1.56-5.06s-3.24-2.53-5.07-1.56L6 6.94c-1.29.68-2.07 2.04-2 3.49.07 1.42.93 2.67 2.22 3.25.03.01 1.2.5 1.2.5L6 14.93c-1.83.97-2.53 3.24-1.56 5.07.97 1.83 3.24 2.53 5.07 1.56l8.5-4.5c1.29-.68 2.06-2.04 1.99-3.49-.07-1.42-.94-2.68-2.23-3.25z"/>
                  </svg>
                  Shorts
                </h3>
                <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-surface-hover scrollbar-track-transparent">
                  {shorts.map((item) => {
                    const porcentajeVisto = item.durationSeconds > 0 
                      ? Math.round((item.ultimoSegundoVisto / item.durationSeconds) * 100)
                      : 0;
                    
                    const videoUrl = !item.completado && item.ultimoSegundoVisto > 0
                      ? `/shorts/${item.videoSlug}?t=${item.ultimoSegundoVisto}s`
                      : `/shorts/${item.videoSlug}`;
                    
                    return (
                      <div key={item.id} className="flex-shrink-0 w-[160px] group">
                        <Link href={videoUrl} className="relative block w-full aspect-[9/16] rounded-xl overflow-hidden bg-surface">
                          {item.thumbnailUrl ? (
                            <Image
                              src={normalizeMinioUrl(item.thumbnailUrl) || item.thumbnailUrl}
                              alt={item.videoTitulo}
                              fill
                              className="object-cover group-hover:scale-105 transition-transform duration-200"
                              sizes="160px"
                            />
                          ) : (
                            <div className="w-full h-full bg-surface-hover flex items-center justify-center">
                              <Clock size={24} className="text-text-secondary" />
                            </div>
                          )}
                          <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded">
                            {formatearDuracion(item.durationSeconds)}
                          </span>
                          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                            <div className="h-full bg-yt-red" style={{ width: `${porcentajeVisto}%` }} />
                          </div>
                        </Link>
                        <div className="mt-2">
                          <Link href={videoUrl} className="flex items-start gap-1.5 text-sm font-medium line-clamp-2 hover:text-text-secondary transition-colors">
                            {item.plataforma?.urlImg && (
                              <Image
                                src={normalizeMinioUrl(item.plataforma.urlImg) || item.plataforma.urlImg}
                                alt={item.plataforma.nombre}
                                title={item.plataforma.nombre}
                                width={16}
                                height={16}
                                className="object-contain shrink-0 mt-0.5"
                              />
                            )}
                            <span className="line-clamp-2">{item.videoTitulo}</span>
                          </Link>
                          <div className="flex items-center gap-2 mt-1 min-w-0">
                            <Link href={`/@${item.canalSlug}`} className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs text-text-secondary hover:text-foreground transition-colors line-clamp-1">{item.canalNombre}</span>
                            </Link>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            
            {/* Mostrar videos normales */}
            {videos.length > 0 && (
            <div className="flex flex-col gap-3">
              {videos.map((item) => {
                const porcentajeVisto = item.durationSeconds > 0 
                  ? Math.round((item.ultimoSegundoVisto / item.durationSeconds) * 100)
                  : 0;
                
                // Construir URL con parámetro de tiempo si existe
                const videoUrl = !item.completado && item.ultimoSegundoVisto > 0 
                  ? `/watch?v=${item.videoSlug}&t=${item.ultimoSegundoVisto}s`
                  : `/watch?v=${item.videoSlug}`;
                const canalAvatarUrl = normalizeMinioUrl(item.canalAvatarUrl) || item.canalAvatarUrl ||
                  `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(item.canalNombre)}&backgroundColor=ff0000`;
                const plataformaUrl = item.plataforma?.urlImg
                  ? normalizeMinioUrl(item.plataforma.urlImg) || item.plataforma.urlImg
                  : null;
                
                return (
                  <div key={item.id} className="flex gap-3 group">
                    <Link href={videoUrl} className="relative shrink-0 w-[42vw] max-w-[160px] aspect-video rounded-lg overflow-hidden bg-surface">
                      {item.thumbnailUrl ? (
                        <Image
                          src={normalizeMinioUrl(item.thumbnailUrl) || item.thumbnailUrl}
                          alt={item.videoTitulo}
                          fill
                          className="object-cover group-hover:scale-105 transition-transform duration-200"
                          sizes="(max-width: 640px) 42vw, 160px"
                        />
                      ) : (
                        <div className="w-full h-full bg-surface-hover flex items-center justify-center">
                          <Clock size={24} className="text-text-secondary" />
                        </div>
                      )}
                      <span className="absolute bottom-1 right-1 bg-black/80 text-white text-xs px-1 rounded">
                        {formatearDuracion(item.durationSeconds)}
                      </span>
                      <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/20">
                        <div className="h-full bg-yt-red" style={{ width: `${porcentajeVisto}%` }} />
                      </div>
                    </Link>
                    <div className="flex-1 min-w-0">
                      <Link href={videoUrl} className="flex items-start gap-1.5 text-sm font-medium line-clamp-2 hover:text-text-secondary transition-colors">
                        {plataformaUrl && item.plataforma && (
                          <Image
                            src={plataformaUrl}
                            alt={item.plataforma.nombre}
                            title={item.plataforma.nombre}
                            width={16}
                            height={16}
                            className="object-contain shrink-0 mt-0.5"
                          />
                        )}
                        <span className="line-clamp-2">{item.videoTitulo}</span>
                      </Link>
                      <div className="flex items-center gap-2 mt-1 min-w-0">
                        <Link href={`/@${item.canalSlug}`} className="flex items-center gap-1.5 min-w-0">
                          <Image
                            src={canalAvatarUrl}
                            alt={item.canalNombre}
                            width={20}
                            height={20}
                            className="rounded-full shrink-0"
                          />
                          <span className="text-xs text-text-secondary hover:text-foreground transition-colors line-clamp-1">{item.canalNombre}</span>
                        </Link>
                      </div>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {item.terminoEn && new Date(item.terminoEn).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                        {item.completado && <span className="ml-2 text-green-500">Completado</span>}
                      </p>
                    </div>
                    <button className="opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity p-1 h-fit rounded-full hover:bg-surface-hover mt-1 shrink-0">
                      <X size={16} className="text-text-secondary" />
                    </button>
                  </div>
                );
              })}
            </div>
            )}
          </div>
          );
        })}

        {filtered.length === 0 && !loadingHistorial && (
          <div className="flex flex-col items-center justify-center py-20 text-text-secondary">
            <Clock size={48} className="mb-4" />
            <p className="text-center">
              {search ? `No se encontraron resultados para "${search}"` : "No hay historial disponible"}
            </p>
          </div>
        )}

        {/* Infinite scroll trigger */}
        {hasMore && !search && (
          <div ref={loadMoreRef} className="flex items-center justify-center py-8">
            {loadingMore && (
              <div className="flex flex-col items-center gap-3">
                <div className="w-8 h-8 border-3 border-yt-blue border-t-transparent rounded-full animate-spin" />
                <p className="text-sm text-text-secondary">Cargando más días...</p>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="w-full lg:w-[240px] shrink-0 order-1 lg:order-2">
        <div className="lg:sticky lg:top-20">
          <h3 className="text-sm font-medium mb-4">Gestionar historial</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            <button className="flex items-center gap-3 px-4 py-2.5 bg-surface-hover rounded-lg hover:bg-[#353535] transition-colors text-sm">
              <Trash2 size={16} />
              Borrar todo el historial
            </button>
            <button className="flex items-center gap-3 px-4 py-2.5 bg-surface-hover rounded-lg hover:bg-[#353535] transition-colors text-sm">
              <PauseCircle size={16} />
              Pausar el historial
            </button>
          </div>
          <div className="mt-4 sm:mt-6 p-4 bg-surface-hover rounded-lg">
            <p className="text-xs text-text-secondary">
              Mostrando historial del canal: <strong className="text-foreground">{activeChannel?.name || 'Selecciona un canal'}</strong>
            </p>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
