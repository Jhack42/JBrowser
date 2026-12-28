"use client";

import { useEffect, useRef, useState } from "react";
import VideoCardWithPreview from "@/components/modulos/test/view_transitions_api/VideoCardWithPreview";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";

interface RecommendedVideo {
  id: number;
  slug: string;
  titulo: string;
  durationSeconds: number;
  vistas: number;
  creadoEn: string;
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
    nombre: string;
    slug: string;
    verificado: boolean;
    avatarUrl: string | null;
  };
}

function formatViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)} M de visualizaciones`;
  if (views >= 1_000) return `${(views / 1_000).toFixed(1)} mil visualizaciones`;
  return `${views} visualizaciones`;
}

function formatDuration(seconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`;
  }
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

export default function ViewTransitionsApiDemoPage() {
  const { activeChannel, isLoggedIn, isLoading: authLoading } = useAuth();
  const [videos, setVideos] = useState<RecommendedVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;
    let controller: AbortController | null = null;

    const loadRecommendations = async (platformIds: number[]) => {
      controller?.abort();
      controller = new AbortController();
      const requestId = ++requestIdRef.current;
      const canalId = isLoggedIn ? activeChannel?.canalId ?? null : null;

      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`${getApiUrl()}/public/recomendaciones`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            limitVideos: 100,
            limitShorts: 50,
            plataformaIds: platformIds,
            recent: false,
            canalId,
          }),
          signal: controller.signal,
        });
        const data = await response.json() as {
          success: boolean;
          videos?: RecommendedVideo[];
          message?: string;
        };
        if (!response.ok || !data.success) {
          throw new Error(data.message || "No se pudieron cargar las recomendaciones");
        }
        if (cancelled || requestId !== requestIdRef.current) return;
        setVideos(data.videos || []);
      } catch (loadError) {
        if (
          cancelled
          || requestId !== requestIdRef.current
          || (loadError instanceof DOMException && loadError.name === "AbortError")
        ) {
          return;
        }
        console.error("Error cargando recomendaciones para la prueba:", loadError);
        setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las recomendaciones");
      } finally {
        if (!cancelled && requestId === requestIdRef.current) setLoading(false);
      }
    };

    void loadRecommendations(readPlatformIds());
    const unsubscribe = subscribeToPlatformFilter((platformIds) => {
      void loadRecommendations(platformIds);
    });

    return () => {
      cancelled = true;
      controller?.abort();
      unsubscribe();
    };
  }, [activeChannel?.canalId, authLoading, isLoggedIn]);

  return (
    <main className="mx-auto min-h-screen max-w-[1500px] px-4 py-8 text-foreground sm:px-8">
      <header className="mb-8">
        <p className="mb-2 text-sm font-medium uppercase tracking-[0.18em] text-red-500">
          Experimento · View Transitions API nativa
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Recomendados</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-text-secondary sm:text-base">
          Son las recomendaciones reales del inicio. Selecciona un video para
          probar la transición nativa de la miniatura al reproductor.
        </p>
      </header>

      {loading && videos.length === 0 && (
        <p role="status" className="py-16 text-center text-text-secondary">
          Cargando videos recomendados...
        </p>
      )}
      {error && (
        <p role="alert" className="py-8 text-center text-red-400">
          {error}
        </p>
      )}
      {!loading && !error && videos.length === 0 && (
        <p className="py-16 text-center text-text-secondary">
          No hay videos recomendados disponibles.
        </p>
      )}

      {videos.length > 0 && (
        <section
          aria-label="Videos recomendados"
          className="grid grid-cols-1 gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {videos.map((video) => (
            <div key={video.id} className="relative">
              <VideoCardWithPreview
                video={{
                  id: video.slug,
                  title: video.titulo,
                  thumbnail: normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl,
                  duration: formatDuration(video.durationSeconds),
                  durationSeconds: video.durationSeconds,
                  views: formatViews(video.vistas),
                  uploadedAt: new Date(video.creadoEn).toLocaleDateString("es-ES", { timeZone: "UTC" }),
                  plataforma: video.plataforma,
                  progressMs: video.progreso?.posicionMs,
                  progressDurationMs: video.progreso?.duracionMs,
                  progressCompleted: video.progreso?.completado,
                  channel: {
                    id: video.canal.slug,
                    name: video.canal.nombre,
                    avatar: normalizeMinioUrl(video.canal.avatarUrl) ?? video.canal.avatarUrl,
                    verified: video.canal.verificado,
                  },
                }}
              />
            </div>
          ))}
        </section>
      )}
    </main>
  );
}