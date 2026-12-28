"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatApiErrorDetails, getVideoFromAPI } from "@/lib/data";
import { getApiUrl, getLocalVideoStreamUrl, normalizeMinioUrl } from "@/lib/config";
import { useAuth } from "@/context/AuthContext";
import { usePersistentSeriePlayer } from "@/components/modulos/test/view_transitions_api/PersistentSeriePlayerProvider";
import VideoCardWithPreview from "@/components/modulos/test/view_transitions_api/VideoCardWithPreview";
import StreamUrlLocalPlayer from "@/components/modulos/test/view_transitions_api/videos/mp4/StreamUrlLocal";
import ContenedorPlaylists from "@/components/modulos/test/view_transitions_api/watch/playlists/ContenedorPlaylists";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";

const ShakaPlayer = dynamic(
  () => import("@/components/modulos/test/view_transitions_api/videos/mp4/ShakaPlayer"),
  { ssr: false },
);
const VideoDescription = dynamic(
  () => import("@/components/modulos/test/view_transitions_api/videos/mp4/watch/descripcion"),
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
        const requestOptions: RequestInit = {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            limitVideos: 16,
            limitShorts: 0,
            offset: 0,
            plataformaIds: platformIds,
            recent: false,
            canalId: isLoggedIn ? activeChannel?.canalId ?? null : null,
          }),
          signal: controller.signal,
        };
        const apiUrl = getApiUrl();
        let response = await fetch(`${apiUrl}/public/recomendaciones/watch`, requestOptions);
        if (response.status === 404) {
          response = await fetch(`${apiUrl}/public/recomendaciones`, requestOptions);
        }
        const data = await response.json() as {
          success: boolean;
          videos?: RecommendedVideo[];
          message?: string;
        };
        if (!response.ok || !data.success) {
          throw new Error(data.message || "No se pudieron cargar los videos relacionados");
        }
        if (!cancelled) {
          setRelatedVideos((data.videos || []).filter((item) => item.slug !== videoId).slice(0, 8));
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

  useEffect(() => {
    if (!videoId) return;
    let cancelled = false;
    let frame = 0;
    let observer: MutationObserver | undefined;

    const notifyWhenPlayerSlotExists = () => {
      const slot = document.getElementById("persistent-player-slot");
      const player = videoRef.current;
      if (!slot || !player || player.parentElement !== slot) return false;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (!cancelled) {
            window.dispatchEvent(new CustomEvent("youtube:watch-view-ready", {
              detail: { videoId },
            }));
          }
        });
      });
      return true;
    };

    if (!notifyWhenPlayerSlotExists()) {
      observer = new MutationObserver(() => {
        if (notifyWhenPlayerSlotExists()) observer?.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [videoId, videoRef]);

  const thumbnail = normalizeMinioUrl(video?.video.thumbnailUrl) ?? video?.video.thumbnailUrl ?? undefined;
  const transitionPoster = thumbnail ?? queryPoster ?? undefined;
  const hasAdoptedPreview = useMemo(() => {
    const activeVideo = videoRef.current;
    return Boolean(
      videoId
      && activeVideo?.dataset.persistentAdopted === "true"
      && activeVideo.dataset.persistentSource === getLocalVideoStreamUrl(videoId),
    );
  }, [playerElementVersion, videoId, videoRef]);
  const format = video?.media?.format?.toUpperCase();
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
        href="/test/view_transitions_api"
        className="mb-5 inline-flex items-center gap-2 rounded-full bg-chip-bg px-4 py-2 text-sm font-medium transition-colors hover:bg-surface-hover"
      >
        <span aria-hidden="true">←</span>
        Volver a recomendados
      </Link>

      {error && (
        <p role="alert" className="py-8 text-center text-red-400">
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
              <div className="mt-4">
                <VideoDescription
                  text={video.video.description}
                  source={video}
                  views={video.video.views}
                  uploadedAt={video.video.uploadedAt}
                  onTimestampClick={(seconds: number) => {
                    const player = videoRef.current;
                    if (player) {
                      player.currentTime = Math.min(
                        seconds,
                        Number.isFinite(player.duration) ? player.duration : seconds,
                      );
                    }
                  }}
                />
              </div>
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
            <div className="rounded-xl border border-border p-4">
              <p className="text-sm font-semibold">A continuación</p>
              <p className="mt-2 text-sm leading-6 text-text-secondary">
                Selecciona otro recomendado para probar la transición entre reproductores.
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
                    duration: formatDuration(related.durationSeconds),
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

export default function ViewTransitionsApiWatchPage() {
  return (
    <Suspense fallback={<p className="py-16 text-center text-text-secondary">Cargando video...</p>}>
      <WatchContent />
    </Suspense>
  );
}