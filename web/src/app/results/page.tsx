"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Users } from "lucide-react";
import { searchVideos } from "@/lib/data";
import { config, normalizeMinioUrl } from "@/lib/config";
import { readPlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";
import VideoCardWithPreviewShorts from "@/components/VideoCardWithPreviewshorts";
import MiniPlayer from "@/components/reproductor/videos/mp4/mini/StreamUrlLocal";

function SearchResults() {
  const searchParams = useSearchParams();
  const query = searchParams.get("search_query") || "";
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [platformIds, setPlatformIds] = useState<number[]>([]);
  const [platformFilterReady, setPlatformFilterReady] = useState(false);
  const [previewVideoId, setPreviewVideoId] = useState<string | null>(null);
  const hoverPreviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backendUrl = config.apiBaseUrl;

  useEffect(() => () => {
    if (hoverPreviewTimer.current) clearTimeout(hoverPreviewTimer.current);
  }, []);

  const handlePreviewEnter = (videoId: string) => {
    if (hoverPreviewTimer.current) clearTimeout(hoverPreviewTimer.current);
    window.dispatchEvent(new CustomEvent("youtube:recommendation-hover", {
      detail: { active: true, sourceId: videoId },
    }));
    hoverPreviewTimer.current = setTimeout(() => setPreviewVideoId(videoId), 500);
  };

  const handlePreviewLeave = (videoId: string) => {
    if (hoverPreviewTimer.current) clearTimeout(hoverPreviewTimer.current);
    setPreviewVideoId((currentId) => currentId === videoId ? null : currentId);
    window.dispatchEvent(new CustomEvent("youtube:recommendation-hover", {
      detail: { active: false, sourceId: videoId },
    }));
  };

  useEffect(() => {
    setPlatformIds(readPlatformIds());
    setPlatformFilterReady(true);
    return subscribeToPlatformFilter(setPlatformIds);
  }, []);

  useEffect(() => {
    async function fetchResults() {
      if (!query || !platformFilterReady) {
        setLoading(false);
        return;
      }
      
      setLoading(true);
      const data = await searchVideos(query, 0, 20, "all", platformIds);
      console.log("✨ [RESULTADOS] Progreso recibido del backend:", (data.videos || []).map((video: any) => ({
        slug: video.slug,
        titulo: video.titulo,
        durationSeconds: video.duration_seconds ?? video.durationSeconds,
        progreso: video.progreso,
      })));
      setResults(data);
      setLoading(false);
    }
    
    fetchResults();
  }, [query, platformIds, platformFilterReady]);

  if (!query) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-text-secondary">
        <p className="text-base sm:text-lg">Enter a search query to find videos</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-text-secondary">
        <p className="text-base sm:text-lg">Loading...</p>
      </div>
    );
  }

  const rawVideos = results?.videos || [];
  const rawChannels = results?.channels || [];

  // Formatear duración de segundos a MM:SS o HH:MM:SS
  const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`;
  };

  // Formatear vistas
  const formatViews = (views: number): string => {
    if (views >= 1000000) return `${(views / 1000000).toFixed(1)}M views`;
    if (views >= 1000) return `${(views / 1000).toFixed(1)}K views`;
    return `${views} views`;
  };

  // Formatear fecha
  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    return `${Math.floor(diffDays / 365)} years ago`;
  };

  // Separar shorts de videos normales
  const allVideos = rawVideos.map((v: any) => ({
    id: v.slug,
    title: v.titulo,
    thumbnail: normalizeMinioUrl(v.thumbnail_url) || '/placeholder-thumbnail.svg',
    duration: formatDuration(v.duration_seconds || 0),
    durationSeconds: v.duration_seconds || 0,
    progressMs: Number(v.progreso?.posicionMs) || 0,
    progressDurationMs: Number(v.progreso?.duracionMs) || (Number(v.duration_seconds) || 0) * 1000,
    progressCompleted: v.progreso?.completado === true,
    views: formatViews(v.extraido_vistas_total || 0),
    viewsCount: v.extraido_vistas_total || 0,
    uploadedAt: formatDate(v.creado_en),
    description: v.descripcion,
    plataforma: v.plataforma ? {
      id: v.plataforma_id,
      nombre: v.plataforma,
      urlImg: v.plataforma_url_img,
    } : null,
    videoTipoId: v.video_tipo_id,
    channel: {
      id: v.canal_slug,
      name: v.canal_nombre || 'Unknown',
      avatar: v.canal_avatar_url || '/placeholder-avatar.jpg',
      verified: v.canal_verificado || false,
    }
  }));

  // Filtrar shorts (video_tipo_id = 2) y videos normales
  const shorts = allVideos.filter((v: any) => v.videoTipoId === 2);
  const videos = allVideos.filter((v: any) => v.videoTipoId !== 2);
  const getProgressPercent = (video: any) => video.progressCompleted
    ? 100
    : video.progressDurationMs > 0
      ? Math.min(100, Math.max(0, (video.progressMs / video.progressDurationMs) * 100))
      : 0;
  const getVideoHref = (video: any, isShort = false) => {
    const resumeTimeSeconds = !video.progressCompleted ? Math.floor(video.progressMs / 1000) : 0;
    const path = isShort ? `/shorts/${video.id}` : `/watch?v=${video.id}`;
    const separator = isShort ? "?" : "&";
    return resumeTimeSeconds > 0 ? `${path}${separator}t=${resumeTimeSeconds}s` : path;
  };

  // Mapear canales del backend al formato esperado
  const channels = rawChannels.map((c: any) => ({
    id: c.slug,
    name: c.nombre,
    description: c.descripcion,
    avatar: c.canal_avatar_url || '/placeholder-avatar.jpg',
    subscribers: c.total_suscriptores || 0,
    verified: c.verificado || false,
  }));

  // Formatear suscriptores
  const formatSubscribers = (count: number): string => {
    if (count >= 1000000) return `${(count / 1000000).toFixed(1)}M`;
    if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
    return count.toString();
  };

  return (
    <div className="mx-auto max-w-[1440px] px-2 py-3 sm:px-4 sm:py-4 lg:px-6">
      {videos.length === 0 && shorts.length === 0 && channels.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-text-secondary text-center">
          <p className="text-base sm:text-lg">No results found for &quot;{query}&quot;</p>
          <p className="text-sm mt-2">Try different keywords or check your spelling</p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {/* Resultados de búsqueda header */}
          <div className="text-sm text-text-secondary">
            {videos.length > 0 && (
              <span>{videos.length} video{videos.length !== 1 ? 's' : ''}</span>
            )}
            {videos.length > 0 && shorts.length > 0 && <span> · </span>}
            {shorts.length > 0 && (
              <span>{shorts.length} short{shorts.length !== 1 ? 's' : ''}</span>
            )}
            {(videos.length > 0 || shorts.length > 0) && channels.length > 0 && <span> · </span>}
            {channels.length > 0 && (
              <span>{channels.length} channel{channels.length !== 1 ? 's' : ''}</span>
            )}
          </div>

          {/* Sección de Shorts */}
          {shorts.length > 0 && (
            <div className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <div className="w-1 h-5 bg-red-600 rounded-full" />
                Shorts
              </h2>
              <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                {shorts.map((short: any) => (
                  <div key={short.id} className="relative min-w-0">
                    <VideoCardWithPreviewShorts video={{
                      id: short.id,
                      title: short.title,
                      thumbnail: short.thumbnail,
                      duration: `${short.durationSeconds}s`,
                      durationSeconds: short.durationSeconds,
                      views: short.views,
                      uploadedAt: short.uploadedAt,
                      progressMs: short.progressMs,
                      progressDurationMs: short.progressDurationMs,
                      progressCompleted: short.progressCompleted,
                      channel: {
                        id: short.channel.id,
                        name: short.channel.name,
                        avatar: short.channel.avatar,
                        verified: short.channel.verified,
                      },
                    }} />
                    {short.plataforma && (
                      <div className="pointer-events-none absolute left-2 top-2 z-20">
                        {short.plataforma.urlImg && <img src={short.plataforma.urlImg} alt={short.plataforma.nombre} className="h-4 w-auto object-contain sm:h-5" />}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Sección de Canales */}
          {channels.length > 0 && (
            <div className="flex flex-col gap-4">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Users size={20} />
                Channels
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {channels.map((channel: any) => (
                  <Link
                    key={channel.id}
                    href={`/channel/${channel.id}`}
                    className="flex items-start gap-4 p-4 rounded-xl bg-surface hover:bg-surface-hover transition-colors group"
                  >
                    <div className="relative shrink-0">
                      <Image
                        src={channel.avatar}
                        alt={channel.name}
                        width={68}
                        height={68}
                        className="rounded-full"
                      />
                    </div>
                    <div className="flex flex-col min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h3 className="text-base font-medium line-clamp-1 group-hover:text-foreground">
                          {channel.name}
                        </h3>
                        {channel.verified && (
                          <CheckCircle2 size={14} className="text-text-secondary shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-text-secondary mt-1">
                        {formatSubscribers(channel.subscribers)} subscribers
                      </p>
                      {channel.description && (
                        <p className="text-xs text-text-secondary mt-2 line-clamp-2">
                          {channel.description}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Sección de Videos */}
          {videos.length > 0 && (
            <div className="flex flex-col gap-4">
              {(channels.length > 0 || shorts.length > 0) && (
                <h2 className="text-lg font-semibold">Videos</h2>
              )}
              <div className="flex flex-col gap-5 sm:gap-6">
                {videos.map((video: any) => (
                  <div key={video.id} className="group flex flex-col gap-3 sm:flex-row sm:gap-4">
                    <Link
                      href={getVideoHref(video)}
                      onMouseEnter={() => handlePreviewEnter(video.id)}
                      onMouseLeave={() => handlePreviewLeave(video.id)}
                      className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-surface sm:w-[38%] sm:min-w-[220px] sm:max-w-[440px]"
                    >
                      <Image
                        src={video.thumbnail}
                        alt={video.title}
                        fill
                        className={`object-cover transition-transform duration-200 ${previewVideoId === video.id ? "scale-105" : ""}`}
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 38vw, 440px"
                      />
                      {previewVideoId === video.id && (
                        <div
                          className="absolute inset-0 z-10"
                          draggable={false}
                          onDragStart={(event) => event.preventDefault()}
                          onMouseDown={(event) => event.stopPropagation()}
                          onMouseUp={(event) => { event.preventDefault(); event.stopPropagation(); }}
                          onPointerUp={(event) => { event.preventDefault(); event.stopPropagation(); }}
                        >
                          <MiniPlayer videoSlug={video.id} backendUrl={backendUrl} />
                        </div>
                      )}
                      {getProgressPercent(video) > 0 && previewVideoId !== video.id && (
                        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-10 h-1 bg-white/40">
                          <div className="h-full bg-red-600" style={{ width: `${getProgressPercent(video)}%` }} />
                        </div>
                      )}
                      {/* Logo de plataforma */}
                      {video.plataforma && (
                        <div className="absolute top-2 right-2 z-10">
                          {video.plataforma.urlImg && (
                            <img
                              src={video.plataforma.urlImg}
                              alt={video.plataforma.nombre}
                              className="h-5 w-auto object-contain sm:h-6"
                              title={`Extraído de ${video.plataforma.nombre}`}
                            />
                          )}
                        </div>
                      )}
                      <span className="absolute bottom-2 right-2 z-20 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
                        {video.duration}
                      </span>
                    </Link>
                    <div className="flex flex-col min-w-0 flex-1">
                      <Link href={getVideoHref(video)}>
                        <h3 className="text-base sm:text-lg font-normal leading-snug line-clamp-2 hover:text-foreground transition-colors">
                          {video.title}
                        </h3>
                      </Link>
                      <p className="text-xs text-text-secondary mt-1">
                        {video.views} · {video.uploadedAt}
                      </p>
                      <Link href={`/channel/${video.channel.id}`} className="flex items-center gap-2 mt-2 sm:mt-3 group/channel">
                        <Image
                          src={video.channel.avatar}
                          alt={video.channel.name}
                          width={24}
                          height={24}
                          className="rounded-full"
                        />
                        <span className="text-xs text-text-secondary group-hover/channel:text-foreground transition-colors line-clamp-1">
                          {video.channel.name}
                        </span>
                        {video.channel.verified && (
                          <CheckCircle2 size={12} className="text-text-secondary shrink-0" />
                        )}
                      </Link>
                      {video.description && (
                        <p className="text-xs text-text-secondary mt-2 line-clamp-2 hidden sm:block">
                          {video.description}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense fallback={<div className="flex items-center justify-center py-20 text-text-secondary">Loading...</div>}>
      <SearchResults />
    </Suspense>
  );
}
