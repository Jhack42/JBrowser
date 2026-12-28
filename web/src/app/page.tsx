"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import VideoCardWithPreview from "@/components/VideoCardWithPreview";
import VideoCardWithPreviewShorts from "@/components/VideoCardWithPreviewshorts";
import Shorts from "@/components/modulos/inicio/shorts";
import Stream from "@/components/modulos/inicio/stream";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";

type HomeView = "recommended" | "recent" | "watched" | "shorts" | "stream";

function getHomeView(value: string | null): HomeView {
  if (value === "recent" || value === "watched" || value === "shorts" || value === "stream") return value;
  return "recommended";
}

interface Video {
  id: number;
  slug: string;
  titulo: string;
  descripcion: string;
  durationSeconds: number;
  vistas: number;
  likes: number;
  comentarios: number;
  creadoEn: string;
  videoTipoId: number;
  videoTipo: string;
  thumbnailUrl: string | null;
  progreso?: {
    posicionMs: number;
    duracionMs: number;
    completado: boolean;
  } | null;
  plataforma?: {
    id: number;
    nombre: string;
    urlImg: string | null;
  } | null;
  canal: {
    id: number;
    nombre: string;
    slug: string;
    verificado: boolean;
    avatarUrl: string | null;
  };
}

interface HomeCache {
  videos: Video[];
  shorts: Video[];
  feedView: "recommended" | "recent";
  platformIds: number[];
  canalId: number | null;
}

interface WatchedVideo {
  id: number;
  slug: string;
  titulo: string;
  durationSeconds: number;
  videoTipoId: number | null;
  thumbnailUrl: string | null;
  vistas: number;
  creadoEn: string | null;
  canalNombre: string;
  canalSlug: string;
  canalVerificado: boolean;
  plataforma: Video["plataforma"];
  vecesVisto: number;
  ultimaVisualizacion: string | null;
}

let inMemoryHomeCache: HomeCache | null = null;

function readHomeCache(): HomeCache | null {
  return inMemoryHomeCache;
}

function writeHomeCache(cache: HomeCache) {
  inMemoryHomeCache = cache;
}

function HomeContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeChannel, isLoggedIn, isLoading: authLoading } = useAuth();
  const activeView = getHomeView(searchParams.get("view"));
  const [videos, setVideos] = useState<Video[]>([]);
  const [shorts, setShorts] = useState<Video[]>([]);
  const [watchedVideos, setWatchedVideos] = useState<WatchedVideo[]>([]);
  const [watchedShorts, setWatchedShorts] = useState<WatchedVideo[]>([]);
  const [loadingWatched, setLoadingWatched] = useState(false);
  const [watchedError, setWatchedError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const homeCacheRef = useRef<HomeCache | null>(null);

  useEffect(() => {
    if (authLoading) return;

    let controller: AbortController | null = null;
    let cancelled = false;

    const loadVideos = async (selectedPlatformIds: number[]) => {
      if (activeView === "watched" || activeView === "shorts" || activeView === "stream") {
        setLoading(false);
        return;
      }
      controller?.abort();
      const requestId = ++requestIdRef.current;
      const canalId = isLoggedIn ? activeChannel?.canalId ?? null : null;
      const cached = readHomeCache();
      if (cached && cached.feedView === activeView && cached.canalId === canalId && JSON.stringify(cached.platformIds) === JSON.stringify(selectedPlatformIds)) {
        homeCacheRef.current = cached;
        setVideos(cached.videos);
        setShorts(cached.shorts);
        setError(null);
        setLoading(false);
        return;
      }

      controller = new AbortController();
      try {
        setLoading(true);
        setError(null);
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/public/recomendaciones`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ limitVideos: 100, limitShorts: 50, plataformaIds: selectedPlatformIds, recent: activeView === "recent", canalId }),
          signal: controller.signal,
        });
        let data: {
          success: boolean;
          videos?: Video[]; 
          shorts?: Video[];
          message?: string;
        };
        try {
          data = await response.json() as typeof data;
        } catch (parseError) {
          if (!response.ok) {
            throw new Error(`El backend respondió HTTP ${response.status} sin un JSON válido.`);
          }
          throw parseError;
        }

        if (!response.ok) {
          throw new Error(data.message || `La API respondió HTTP ${response.status}`);
        }

        if (cancelled || requestId !== requestIdRef.current) return;
        
        if (data.success) {
          const nextVideos = data.videos || [];
          const nextShorts = data.shorts || [];
          setVideos(nextVideos);
          setShorts(nextShorts);
          const cache = {
            videos: nextVideos,
            shorts: nextShorts,
            feedView: activeView,
            platformIds: selectedPlatformIds,
            canalId,
          };
          homeCacheRef.current = cache;
          writeHomeCache(cache);
        } else {
          setError(data.message || "Error al cargar videos");
        }
      } catch (err) {
        if (cancelled || requestId !== requestIdRef.current || (err instanceof DOMException && err.name === "AbortError")) return;
        console.error("Error fetching videos:", err);
        setError(err instanceof Error ? err.message : "Error al cargar los videos");
      } finally {
        if (!cancelled && requestId === requestIdRef.current) setLoading(false);
      }
    };

    const initialPlatformIds = readPlatformIds();
    void loadVideos(initialPlatformIds);
    const unsubscribe = subscribeToPlatformFilter((nextIds) => {
      void loadVideos(nextIds);
    });

    return () => {
      cancelled = true;
      controller?.abort();
      unsubscribe();
    };
  }, [activeView, activeChannel?.canalId, authLoading, isLoggedIn]);

  useEffect(() => {
    if (activeView !== "watched") return;
    if (!isLoggedIn || !activeChannel?.canalId) {
      setWatchedVideos([]);
      setWatchedShorts([]);
      setLoadingWatched(false);
      return;
    }

    const controller = new AbortController();
    const loadWatchedVideos = async () => {
      try {
        setLoadingWatched(true);
        setWatchedError(null);
        const platformIds = readPlatformIds();
        const params = new URLSearchParams({ offset: "0", limit: "100" });
        platformIds.forEach((id) => params.append("plataformaIds", id.toString()));
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/canales/${activeChannel.canalId}/mas-vistos?${params}`, {
          credentials: "include",
          signal: controller.signal,
        });
        const data = await response.json() as {
          success: boolean;
          videos?: WatchedVideo[];
          shorts?: WatchedVideo[];
          message?: string;
        };
        if (!response.ok || !data.success) throw new Error(data.message || "No se pudo cargar tu historial");
        setWatchedVideos(data.videos || []);
        setWatchedShorts(data.shorts || []);
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        console.error("Error cargando videos más vistos por el usuario:", loadError);
        setWatchedError(loadError instanceof Error ? loadError.message : "No se pudo cargar tu historial");
      } finally {
        if (!controller.signal.aborted) setLoadingWatched(false);
      }
    };

    void loadWatchedVideos();
    return () => controller.abort();
  }, [activeView, activeChannel?.canalId, isLoggedIn]);

  const views: Array<{ id: HomeView; label: string }> = [
    { id: "recommended", label: "Recomendados" },
    { id: "recent", label: "Recién añadidos" },
    { id: "watched", label: "Más vistos" },
    { id: "shorts", label: "Shorts" },
    { id: "stream", label: "Stream" },
  ];

  const selectView = (view: HomeView) => {
    const params = new URLSearchParams(searchParams.toString());
    if (view === "recommended") {
      params.delete("view");
    } else {
      params.set("view", view);
    }

    const query = params.toString();
    router.replace(query ? `/?${query}` : "/", { scroll: false });
  };

  const hasHomeContent = videos.length > 0 || shorts.length > 0;
  if (loading && !hasHomeContent && (activeView === "recommended" || activeView === "recent")) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-secondary">Cargando videos...</p>
        </div>
      </div>
    );
  }

  if (error && !hasHomeContent && (activeView === "recommended" || activeView === "recent")) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-red-400">
        <p>{error}</p>
      </div>
    );
  }

  return (
    <div className="pb-4 sm:pb-6 md:pb-8">
      <div className="sticky top-14 bg-background z-10 px-2 sm:px-4">
        <div role="tablist" aria-label="Contenido del inicio" className="flex gap-2 overflow-x-auto hide-scrollbar py-2.5 sm:py-3 px-2 sm:px-1">
          {views.map((view) => (
            <button
              key={view.id}
              type="button"
              role="tab"
              aria-selected={activeView === view.id}
              onClick={() => selectView(view.id)}
              className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${activeView === view.id ? "bg-chip-active-bg text-chip-active-text" : "bg-chip-bg text-foreground hover:bg-surface-hover"}`}
            >
              {view.label}
            </button>
          ))}
        </div>
      </div>

      {error && hasHomeContent && (activeView === "recommended" || activeView === "recent") && (
        <p role="status" className="px-4 py-2 text-sm text-red-400">{error}</p>
      )}

      {activeView === "shorts" && <Shorts videos={shorts} />}
      {activeView === "recent" && shorts.length > 0 && (
        <Shorts videos={shorts} title="Shorts recién añadidos" layout="carousel" />
      )}
      {activeView === "stream" && <Stream />}

      {activeView === "watched" && (
        <div className="px-2 py-4 sm:px-4">
          {loadingWatched ? <p className="py-12 text-center text-text-secondary">Cargando tu historial...</p> : watchedError ? <p className="py-12 text-center text-red-400">{watchedError}</p> : !isLoggedIn ? <p className="py-12 text-center text-text-secondary">Inicia sesión para ver tus videos más vistos.</p> : watchedVideos.length === 0 && watchedShorts.length === 0 ? <p className="py-12 text-center text-text-secondary">Aún no hay videos en tu historial.</p> : (
            <>
              {watchedShorts.length > 0 && (
                <Shorts
                  videos={watchedShorts.map((video) => ({
                    id: video.id,
                    slug: video.slug,
                    titulo: video.titulo,
                    durationSeconds: video.durationSeconds,
                    vistas: video.vistas,
                    creadoEn: video.creadoEn ?? video.ultimaVisualizacion ?? "",
                    thumbnailUrl: video.thumbnailUrl,
                    plataforma: video.plataforma,
                    canal: {
                      nombre: video.canalNombre,
                      slug: video.canalSlug,
                      verificado: video.canalVerificado,
                      avatarUrl: null,
                    },
                  }))}
                  title="Shorts más vistos"
                  layout="carousel"
                />
              )}
              {watchedVideos.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-2 sm:gap-x-3 md:gap-x-4 gap-y-4 sm:gap-y-6 md:gap-y-8">
                  {watchedVideos.map((video) => (
                    <div key={video.slug}>
                      <VideoCardWithPreview video={{
                        id: video.slug,
                        title: video.titulo,
                        thumbnail: normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl,
                        duration: `${Math.floor(video.durationSeconds / 60)}:${(video.durationSeconds % 60).toString().padStart(2, "0")}`,
                        views: `Visto ${video.vecesVisto} días`,
                        uploadedAt: video.ultimaVisualizacion ? new Date(video.ultimaVisualizacion).toLocaleDateString("es-ES") : "",
                        plataforma: video.plataforma,
                        channel: { id: video.canalSlug, name: video.canalNombre, avatar: null, verified: video.canalVerificado },
                      }} />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {(activeView === "recommended" || activeView === "recent") && activeView === "recommended" && shorts.length > 0 && (
        <div className="mt-3 sm:mt-4 md:mt-6">
          <div className="flex items-center gap-2 mb-2 sm:mb-3 md:mb-4 px-2 sm:px-4">
            <div className="w-1 h-4 sm:h-5 bg-red-600 rounded-full" />
            <h2 className="text-base sm:text-lg md:text-xl font-semibold">Shorts</h2>
          </div>
          <div className="relative -mx-2 sm:mx-0">
            <div className="flex gap-2 sm:gap-2.5 md:gap-3 overflow-x-auto px-2 sm:px-4 pb-3 sm:pb-4 scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-transparent snap-x snap-mandatory">
              {shorts.map((short) => (
                <div key={short.id} className="relative flex-shrink-0 w-[140px] xs:w-[150px] sm:w-[165px] md:w-[180px] snap-start">
                  <VideoCardWithPreviewShorts
                    video={{
                      id: short.slug,
                      title: short.titulo,
                      thumbnail: normalizeMinioUrl(short.thumbnailUrl) ?? short.thumbnailUrl,
                      duration: `${short.durationSeconds}s`,
                      durationSeconds: short.durationSeconds,
                      views: short.vistas >= 1000000
                        ? `${(short.vistas / 1000000).toFixed(1)}M`
                        : short.vistas >= 1000
                          ? `${(short.vistas / 1000).toFixed(1)}K`
                          : short.vistas.toString(),
                      uploadedAt: new Date(short.creadoEn).toLocaleDateString(),
                      plataforma: short.plataforma,
                      progressMs: short.progreso?.posicionMs,
                      progressDurationMs: short.progreso?.duracionMs,
                      progressCompleted: short.progreso?.completado,
                      channel: {
                        id: short.canal.slug,
                        name: short.canal.nombre,
                        avatar: short.canal.avatarUrl,
                        verified: short.canal.verificado,
                      },
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {(activeView === "recommended" || activeView === "recent") && <div className="mt-4 sm:mt-6 md:mt-8 px-2 sm:px-4">
        {videos.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-2 sm:gap-x-3 md:gap-x-4 gap-y-4 sm:gap-y-6 md:gap-y-8">
            {videos.map((video) => (
              <div key={video.id} className="relative">
                <VideoCardWithPreview 
                  video={{
                    id: video.slug,
                    title: video.titulo,
                    thumbnail: normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl,
                    duration: `${Math.floor(video.durationSeconds / 60)}:${(video.durationSeconds % 60).toString().padStart(2, "0")}`,
                    durationSeconds: video.durationSeconds,
                    views: video.vistas >= 1000000 
                      ? `${(video.vistas / 1000000).toFixed(1)}M` 
                      : video.vistas >= 1000 
                        ? `${(video.vistas / 1000).toFixed(1)}K` 
                        : video.vistas.toString(),
                    uploadedAt: new Date(video.creadoEn).toLocaleDateString(),
                    plataforma: video.plataforma,
                    progressMs: video.progreso?.posicionMs,
                    progressDurationMs: video.progreso?.duracionMs,
                    progressCompleted: video.progreso?.completado,
                    channel: {
                      id: video.canal.slug,
                      name: video.canal.nombre,
                      avatar: video.canal.avatarUrl,
                      verified: video.canal.verificado,
                    },
                  }} 
                />
              </div>
            ))}
          </div>
        )}
        {videos.length === 0 && !loading && (
          <div className="flex flex-col items-center justify-center py-12 sm:py-16 md:py-20 text-text-secondary">
            <p className="text-sm sm:text-base md:text-lg">No hay videos disponibles.</p>
          </div>
        )}
      </div>}
    </div>
  );
}

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}
