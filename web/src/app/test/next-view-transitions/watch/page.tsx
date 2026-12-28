"use client";

import dynamic from "next/dynamic";
import { Link } from "next-view-transitions";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatApiErrorDetails, getVideoFromAPI } from "@/lib/data";
import { getApiUrl, getLocalVideoStreamUrl, normalizeMinioUrl } from "@/lib/config";
import { useAuth } from "@/context/AuthContext";
import { usePersistentSeriePlayer } from "@/components/modulos/test/next-view-transitions/PersistentSeriePlayerProvider";
import StreamUrlLocalPlayer from "@/components/modulos/test/next-view-transitions/videos/mp4/StreamUrlLocal";
import VideoCardWithPreview from "@/components/modulos/test/next-view-transitions/VideoCardWithPreview";
import ContenedorPlaylists from "@/components/modulos/test/next-view-transitions/watch/playlists/ContenedorPlaylists";
import ContenedorShorts from "@/components/modulos/test/next-view-transitions/watch/shorts/ContenedorShorts";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";

const ShakaPlayer = dynamic(
  () => import("@/components/modulos/test/next-view-transitions/videos/mp4/ShakaPlayer"),
  { ssr: false },
);

interface VideoDetails {
  video: {
    id: string;
    title: string;
    description: string;
    views: string;
    duration: string;
    uploadedAt: string;
    thumbnailUrl: string | null;
  };
  channel: {
    name: string;
    slug: string;
    verified: boolean;
    avatarUrl: string | null;
  };
  media: {
    format: string;
  } | null;
  progreso?: {
    posicionMs?: number;
    completado?: boolean;
  } | null;
}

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
  canal?: {
    nombre: string;
    slug: string;
    verificado: boolean;
    avatarUrl: string | null;
  } | null;
}

interface WatchShort {
  id: string;
  title: string;
  thumbnail: string | null;
  duration: string;
  durationSeconds: number;
  views: string;
  uploadedAt: string;
  progressMs?: number;
  progressDurationMs?: number;
  progressCompleted?: boolean;
  plataforma?: RecommendedVideo["plataforma"];
  channel: {
    id: string;
    name: string;
    avatar: string | null;
    verified: boolean;
  };
}

function WatchContent() {
  const searchParams = useSearchParams();
  const videoId = searchParams.get("video");
  const listSlug = searchParams.get("list");
  const currentIndex = Number.parseInt(searchParams.get("index") || "1", 10) || 1;
  const timeParam = searchParams.get("t");
  const queryTitle = searchParams.get("title") || "Video";
  const queryChannel = searchParams.get("channel") || "Canal";
  const queryPoster = searchParams.get("poster");
  const { activeChannel, isLoggedIn } = useAuth();
  const { videoRef, playerElementVersion } = usePersistentSeriePlayer();
  const [video, setVideo] = useState<VideoDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [relatedVideos, setRelatedVideos] = useState<RecommendedVideo[]>([]);
  const [relatedShorts, setRelatedShorts] = useState<WatchShort[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  const [relatedError, setRelatedError] = useState<string | null>(null);
  const [platformIds, setPlatformIds] = useState<number[]>([]);
  const [platformFilterReady, setPlatformFilterReady] = useState(false);

  useEffect(() => {
    setPlatformIds(readPlatformIds());
    setPlatformFilterReady(true);
    return subscribeToPlatformFilter((nextPlatformIds) => {
      setPlatformIds(nextPlatformIds);
    });
  }, []);

  useEffect(() => {
    if (!videoId) {
      setVideo(null);
      setError("No se especificó un video.");
      setLoading(false);
      return;
    }

    let cancelled = false;
    setVideo(null);
    setError(null);
    setLoading(true);

    void getVideoFromAPI(
      videoId,
      activeChannel?.canalId ? String(activeChannel.canalId) : undefined,
      (details) => console.error("Error cargando el video de prueba:", formatApiErrorDetails(details)),
    ).then((result) => {
      if (cancelled) return;

      if (result && "video" in result && result.video) {
        setVideo(result as VideoDetails);
      } else if (result && "error" in result) {
        setError(result.error.message || "Este video no está disponible.");
      } else {
        setError("No se pudo cargar el video.");
      }
    }).catch((loadError: unknown) => {
      if (cancelled) return;
      console.error("Error cargando el video de prueba:", loadError);
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el video.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [activeChannel?.canalId, videoId]);

  useEffect(() => {
    if (!videoId || !platformFilterReady) return;

    const controller = new AbortController();
    let cancelled = false;
    const loadRelatedVideos = async () => {
      try {
        setRelatedLoading(true);
        setRelatedError(null);
        const apiUrl = getApiUrl();
        const requestOptions: RequestInit = {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            limitVideos: 16,
            limitShorts: 10,
            offset: 0,
            plataformaIds: platformIds,
            recent: false,
            canalId: isLoggedIn ? activeChannel?.canalId ?? null : null,
          }),
          signal: controller.signal,
        };
        let response = await fetch(`${apiUrl}/public/recomendaciones/watch`, requestOptions);
        if (response.status === 404) {
          response = await fetch(`${apiUrl}/public/recomendaciones`, requestOptions);
        }
        const data = await response.json() as {
          success: boolean;
          videos?: RecommendedVideo[];
          shorts?: RecommendedVideo[];
          message?: string;
        };
        if (!response.ok || !data.success) {
          throw new Error(data.message || "No se pudieron cargar los videos relacionados");
        }
        if (!cancelled) {
          setRelatedVideos((data.videos || []).filter((item) => item.slug !== videoId).slice(0, 8));
          setRelatedShorts((data.shorts || []).map((short) => ({
            id: short.slug,
            title: short.titulo,
            thumbnail: normalizeMinioUrl(short.thumbnailUrl) ?? short.thumbnailUrl,
            duration: `${short.durationSeconds}s`,
            durationSeconds: short.durationSeconds,
            views: short.vistas.toLocaleString("es-ES"),
            uploadedAt: new Date(short.creadoEn).toLocaleDateString("es-ES", { timeZone: "UTC" }),
            progressMs: short.progreso?.posicionMs,
            progressDurationMs: short.progreso?.duracionMs,
            progressCompleted: short.progreso?.completado,
            plataforma: short.plataforma,
            channel: {
              id: short.canal?.slug ?? "",
              name: short.canal?.nombre ?? "Canal",
              avatar: normalizeMinioUrl(short.canal?.avatarUrl) ?? short.canal?.avatarUrl ?? null,
              verified: short.canal?.verificado ?? false,
            },
          })));
        }
      } catch (loadError) {
        if (cancelled || (loadError instanceof DOMException && loadError.name === "AbortError")) return;
        console.error("Error cargando videos relacionados para la prueba:", loadError);
        setRelatedError(loadError instanceof Error ? loadError.message : "No se pudieron cargar los videos relacionados");
      } finally {
        if (!cancelled) setRelatedLoading(false);
      }
    };

    void loadRelatedVideos();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [activeChannel?.canalId, isLoggedIn, platformFilterReady, platformIds, videoId]);

  const thumbnail = normalizeMinioUrl(video?.video.thumbnailUrl) ?? video?.video.thumbnailUrl ?? undefined;
  const transitionPoster = thumbnail ?? queryPoster ?? undefined;
  const format = video?.media?.format?.toUpperCase();
  const hasAdoptedPreview = useMemo(() => {
    const activeVideo = videoRef.current;
    return Boolean(
      videoId
      && activeVideo?.dataset.persistentAdopted === "true"
      && activeVideo.dataset.persistentSource === getLocalVideoStreamUrl(videoId)
    );
  }, [playerElementVersion, videoId, videoRef]);
  const usesShaka = (format === "HLS" || format === "DASH") && !hasAdoptedPreview;
  const parsedTime = timeParam?.match(/^(\d+)s?$/);
  const initialTime = parsedTime
    ? Number(parsedTime[1])
    : video?.progreso && !video.progreso.completado
      ? Math.max(0, Number(video.progreso.posicionMs || 0) / 1000)
      : 0;

  return (
    <main className="mx-auto min-h-screen max-w-[1500px] px-4 py-6 text-foreground sm:px-8">
      <Link
        href="/test/next-view-transitions"
        className="mb-5 inline-flex items-center gap-2 rounded-full bg-chip-bg px-4 py-2 text-sm font-medium transition-colors hover:bg-surface-hover"
      >
        <span aria-hidden="true">←</span>
        Volver a recomendados
      </Link>

      {error && (
        <p role="alert" className="py-16 text-center text-red-400">
          {error}
        </p>
      )}

      {videoId && (
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
          <section>
            <div
              data-watch-video-player-transition
              className="relative aspect-video w-full overflow-hidden rounded-xl bg-black"
              style={{ viewTransitionName: "watch-video-player" }}
            >
              {video && usesShaka ? (
                <ShakaPlayer videoSlug={videoId} poster={transitionPoster} />
              ) : (
                <StreamUrlLocalPlayer
                  videoSlug={videoId}
                  poster={transitionPoster}
                  title={video?.video.title ?? queryTitle}
                  artist={video?.channel.name ?? queryChannel}
                  description={video?.video.description}
                  initialTime={initialTime}
                />
              )}
            </div>
            <h1 className="mt-4 text-xl font-bold sm:text-2xl">{video?.video.title ?? queryTitle}</h1>
            <p className="mt-2 text-sm text-text-secondary">
              {video?.channel.name ?? queryChannel}
              {video && ` · ${video.video.views} · ${video.video.uploadedAt}`}
            </p>
            {loading && (
              <p role="status" className="mt-2 text-sm text-text-secondary">
                Cargando detalles del video...
              </p>
            )}
            {video?.video.description && (
              <p className="mt-4 whitespace-pre-wrap rounded-xl bg-surface p-4 text-sm leading-6 text-text-secondary">
                {video.video.description}
              </p>
            )}
          </section>

          <aside aria-label="Videos relacionados" className="space-y-4">
            {listSlug && (
              <ContenedorPlaylists
                listSlug={listSlug}
                currentVideoSlug={videoId}
                currentIndex={currentIndex}
              />
            )}
            <ContenedorShorts videos={relatedShorts} />
            <div className="rounded-xl border border-border p-4">
              <p className="text-sm font-semibold">A continuación</p>
              <p className="mt-2 text-sm leading-6 text-text-secondary">
                Selecciona otro recomendado para probar la transición entre
                reproductores.
              </p>
            </div>
            {relatedLoading && relatedVideos.length === 0 && (
              <p role="status" className="py-6 text-center text-sm text-text-secondary">
                Cargando videos relacionados...
              </p>
            )}
            {relatedError && (
              <p role="alert" className="py-4 text-sm text-red-400">
                {relatedError}
              </p>
            )}
            <div className="space-y-6">
              {relatedVideos.map((related) => (
                <VideoCardWithPreview
                  key={related.id}
                  video={{
                    id: related.slug,
                    title: related.titulo,
                    thumbnail: normalizeMinioUrl(related.thumbnailUrl) ?? related.thumbnailUrl,
                    duration: `${Math.floor(related.durationSeconds / 60)}:${(related.durationSeconds % 60).toString().padStart(2, "0")}`,
                    durationSeconds: related.durationSeconds,
                    views: related.vistas.toLocaleString("es-ES"),
                    uploadedAt: new Date(related.creadoEn).toLocaleDateString("es-ES", { timeZone: "UTC" }),
                    plataforma: related.plataforma,
                    progressMs: related.progreso?.posicionMs,
                    progressDurationMs: related.progreso?.duracionMs,
                    progressCompleted: related.progreso?.completado,
                    channel: {
                      id: related.canal?.slug ?? "",
                      name: related.canal?.nombre ?? "Canal",
                      avatar: normalizeMinioUrl(related.canal?.avatarUrl) ?? related.canal?.avatarUrl ?? null,
                      verified: related.canal?.verificado ?? false,
                    },
                  }}
                />
              ))}
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}

export default function NextViewTransitionsWatchPage() {
  return (
    <Suspense fallback={<p className="py-16 text-center text-text-secondary">Cargando video...</p>}>
      <WatchContent />
    </Suspense>
  );
}
