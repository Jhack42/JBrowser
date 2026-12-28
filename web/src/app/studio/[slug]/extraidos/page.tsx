"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  PlaySquare,
  CheckCircle2,
  Clock,
  XCircle,
  RefreshCw,
  AlertCircle,
  ArrowLeft,
  Stethoscope,
} from "lucide-react";
import YouTubeDiacnosticoModal from "@/components/YouTubeDiacnosticoModal";
import { getApiUrl } from "@/lib/config";

interface ExtractedVideo {
  id: number;
  videoId: string;
  slug: string;
  title: string;
  description: string;
  duration: number;
  active: boolean;
  createdAt: string;
  extractedAt: string;
  localPath: string | null;
  mediaStatus: string;
  fileSize: number;
  thumbnailUrl: string | null;
}

interface CanalResponse {
  success: boolean;
  canal: {
    id: number;
    nombre: string;
    slug: string;
  };
}

interface VideosResponse {
  success: boolean;
  videos?: ExtractedVideo[];
}

const THUMBNAIL_FALLBACK = '/img/error-404-not-found-text-design-vector.webp';
const THUMBNAIL_EMPTY = '/img/no_hay_imagen.png';

export default function VideosExtraidosPage() {
  const params = useParams();
  const slug = params.slug as string;

  const [canalId, setCanalId] = useState<number | null>(null);
  const [canalNombre, setCanalNombre] = useState<string>("");
  const [extractedVideos, setExtractedVideos] = useState<ExtractedVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnosticResults, setDiagnosticResults] = useState<any>(null);
  const [diagnosticModalOpen, setDiagnosticModalOpen] = useState(false);
  const [selectedVideo, setSelectedVideo] = useState<ExtractedVideo | null>(null);
  const [failedThumbnails, setFailedThumbnails] = useState<Set<string>>(new Set());
  const [readyThumbnails, setReadyThumbnails] = useState<Set<string>>(new Set());
  const [thumbnailRefreshToken, setThumbnailRefreshToken] = useState(0);

  useEffect(() => {
    const fetchCanalId = async () => {
      try {
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/canales/slug/${slug}`, {
          credentials: "include",
        });
        const data = (await response.json()) as CanalResponse;
        if (data.success && data.canal) {
          setCanalId(data.canal.id);
          setCanalNombre(data.canal.nombre);
        }
      } catch (error) {
        console.error("Error fetching canal ID:", error);
      }
    };

    if (slug) {
      fetchCanalId();
    }
  }, [slug]);

  useEffect(() => {
    const fetchExtractedVideos = async () => {
      if (!canalId) return;

      try {
        setLoading(true);
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/canales/${canalId}/videos-extraidos`, {
          credentials: "include",
        });
        const data = (await response.json()) as VideosResponse;
        if (data.success) {
          setExtractedVideos(data.videos || []);
          setFailedThumbnails(new Set());
          setReadyThumbnails(new Set());
          setThumbnailRefreshToken((prev) => prev + 1);
        }
      } catch (error) {
        console.error("Error fetching extracted videos:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchExtractedVideos();
  }, [canalId]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "N/A";
    const mb = bytes / (1024 * 1024);
    if (mb < 1024) return `${mb.toFixed(2)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  };

  const getThumbnailKey = (video: ExtractedVideo) => `${video.id}:${video.thumbnailUrl ?? ""}`;

  const getThumbnailSrc = (video: ExtractedVideo) => {
    if (!video.thumbnailUrl) return THUMBNAIL_FALLBACK;
    const separator = video.thumbnailUrl.includes("?") ? "&" : "?";
    return `${video.thumbnailUrl}${separator}t=${thumbnailRefreshToken}`;
  };

  const handleOpenDiagnostic = (video: ExtractedVideo, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedVideo(video);
    setDiagnosticModalOpen(true);
  };

  const handleCloseDiagnostic = () => {
    setDiagnosticModalOpen(false);
    setSelectedVideo(null);
    if (canalId) {
      const apiUrl = getApiUrl();
      fetch(`${apiUrl}/canales/${canalId}/videos-extraidos`, {
        credentials: "include",
      })
        .then((res) => res.json() as Promise<VideosResponse>)
        .then((data) => {
          if (data.success) {
            setExtractedVideos(data.videos || []);
            setFailedThumbnails(new Set());
            setReadyThumbnails(new Set());
            setThumbnailRefreshToken((prev) => prev + 1);
          }
        })
        .catch((err) => console.error("Error reloading videos:", err));
    }
  };

  const handleDiagnose = async () => {
    if (!canalId) return;

    setDiagnosing(true);
    setDiagnosticResults(null);

    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/canales/${canalId}/videos-extraidos/diagnosticar`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json();
      setDiagnosticResults(data);

      const videosResponse = await fetch(`${apiUrl}/canales/${canalId}/videos-extraidos`, {
        credentials: "include",
      });
      const videosData = (await videosResponse.json()) as VideosResponse;
      if (videosData.success) {
        setExtractedVideos(videosData.videos || []);
        setFailedThumbnails(new Set());
        setReadyThumbnails(new Set());
        setThumbnailRefreshToken((prev) => prev + 1);
      }
    } catch (error) {
      console.error("Error diagnosing videos:", error);
    } finally {
      setDiagnosing(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "READY":
        return <CheckCircle2 size={16} className="text-green-400" />;
      case "PENDING":
        return <Clock size={16} className="text-yellow-400" />;
      case "ERROR":
        return <XCircle size={16} className="text-red-400" />;
      default:
        return <AlertCircle size={16} className="text-gray-400" />;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case "READY":
        return "Listo";
      case "PENDING":
        return "Pendiente";
      case "ERROR":
        return "Error";
      default:
        return "Desconocido";
    }
  };

  const pendingCount = extractedVideos.filter((v) => v.mediaStatus === "PENDING").length;
  const errorCount = extractedVideos.filter((v) => v.mediaStatus === "ERROR").length;
  const readyCount = extractedVideos.filter((v) => v.mediaStatus === "READY").length;

  return (
    <div className="min-h-screen bg-studio-bg text-foreground">
      <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6">
        <header className="mb-5 sm:mb-7">
          <Link
            href={`/studio/${slug}`}
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-text-secondary hover:text-foreground mb-3 sm:mb-4"
          >
            <ArrowLeft size={16} />
            Volver al dashboard
          </Link>
          <div className="flex flex-col gap-1 sm:gap-2">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Videos Extraidos</h1>
            <p className="text-sm sm:text-base text-text-secondary">Canal: {canalNombre || slug}</p>
          </div>
        </header>

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5 sm:mb-6">
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="text-xl sm:text-2xl font-bold leading-none">{extractedVideos.length}</div>
            <div className="text-xs sm:text-sm text-text-secondary mt-1">Total</div>
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="text-xl sm:text-2xl font-bold text-green-400 leading-none">{readyCount}</div>
            <div className="text-xs sm:text-sm text-text-secondary mt-1">Listos</div>
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="text-xl sm:text-2xl font-bold text-yellow-400 leading-none">{pendingCount}</div>
            <div className="text-xs sm:text-sm text-text-secondary mt-1">Pendientes</div>
          </div>
          <div className="bg-studio-card rounded-xl p-3 sm:p-4">
            <div className="text-xl sm:text-2xl font-bold text-red-400 leading-none">{errorCount}</div>
            <div className="text-xs sm:text-sm text-text-secondary mt-1">Errores</div>
          </div>
        </section>

        <section className="bg-studio-card rounded-xl p-4 sm:p-5 mb-5 sm:mb-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="font-semibold text-base sm:text-lg">Diagnostico y reparacion</h3>
              <p className="text-sm text-text-secondary mt-1 max-w-2xl">
                Verifica archivos locales, actualiza estados y extrae datos faltantes.
              </p>
            </div>
            <button
              onClick={handleDiagnose}
              disabled={diagnosing || loading}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-yt-blue hover:brightness-110 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-all text-sm font-medium text-white dark:text-black"
            >
              <RefreshCw size={16} className={diagnosing ? "animate-spin" : ""} />
              {diagnosing ? "Diagnosticando..." : "Diagnosticar"}
            </button>
          </div>

          {diagnosticResults && (
            <div className="mt-4 p-4 bg-studio-input rounded-lg border border-border/70">
              <h4 className="font-medium mb-3 text-sm sm:text-base">Resultados del diagnostico</h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-text-secondary text-xs mb-1">Videos verificados</p>
                  <p className="font-semibold text-base">{diagnosticResults.total || 0}</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-text-secondary text-xs mb-1">Estados actualizados</p>
                  <p className="font-semibold text-base text-green-400">{diagnosticResults.updated || 0}</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3">
                  <p className="text-text-secondary text-xs mb-1">Archivos faltantes</p>
                  <p className="font-semibold text-base text-red-400">{diagnosticResults.missing || 0}</p>
                </div>
              </div>
              {diagnosticResults.message && <p className="text-sm text-text-secondary mt-3">{diagnosticResults.message}</p>}
            </div>
          )}
        </section>

        <section className="bg-studio-card rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-border flex items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-medium">Todos los videos</h2>
            <span className="text-xs sm:text-sm text-text-secondary">{extractedVideos.length} items</span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-14">
              <RefreshCw size={24} className="animate-spin text-text-secondary" />
            </div>
          ) : extractedVideos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 px-5 text-center">
              <PlaySquare size={48} className="text-text-secondary mb-3" />
              <p className="text-text-secondary mb-2">No hay videos extraidos</p>
              <Link href={`/studio/${slug}/upload`} className="text-sm text-yt-blue hover:underline">
                Extrae tu primer video de YouTube
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {extractedVideos.map((video) => (
                <article key={`${video.id}:${video.videoId}:${video.extractedAt}:${video.thumbnailUrl ?? "no-thumb"}`} className="p-4 sm:px-5 sm:py-4 hover:bg-surface-hover/70 transition-colors">
                  <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
                    <Link
                      href={`/watch?v=${video.videoId}`}
                      target="_blank"
                      className="relative w-full sm:w-40 aspect-video sm:h-[90px] sm:aspect-auto rounded-lg overflow-hidden bg-surface shrink-0"
                    >
                      {!readyThumbnails.has(getThumbnailKey(video)) && (
                        <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35">
                          <div className="h-6 w-6 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                        </div>
                      )}
                      {video.thumbnailUrl ? (
                        <img
                          key={`${getThumbnailKey(video)}:${thumbnailRefreshToken}`}
                          src={failedThumbnails.has(getThumbnailKey(video)) ? THUMBNAIL_FALLBACK : getThumbnailSrc(video)}
                          alt={video.title}
                          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${readyThumbnails.has(getThumbnailKey(video)) ? "opacity-100" : "opacity-0"}`}
                          loading="lazy"
                          onLoad={(event) => {
                            const thumbnailKey = getThumbnailKey(video);
                            const currentSrc = event.currentTarget.currentSrc || event.currentTarget.src;

                            if (currentSrc.includes(THUMBNAIL_FALLBACK)) {
                              setReadyThumbnails((prev) => {
                                if (prev.has(thumbnailKey)) return prev;
                                const next = new Set(prev);
                                next.add(thumbnailKey);
                                return next;
                              });
                              return;
                            }

                            setFailedThumbnails((prev) => {
                              if (!prev.has(thumbnailKey)) return prev;
                              const next = new Set(prev);
                              next.delete(thumbnailKey);
                              return next;
                            });
                            setReadyThumbnails((prev) => {
                              if (prev.has(thumbnailKey)) return prev;
                              const next = new Set(prev);
                              next.add(thumbnailKey);
                              return next;
                            });
                          }}
                          onError={() => {
                            const thumbnailKey = getThumbnailKey(video);
                            setReadyThumbnails((prev) => {
                              if (!prev.has(thumbnailKey)) return prev;
                              const next = new Set(prev);
                              next.delete(thumbnailKey);
                              return next;
                            });
                            setFailedThumbnails((prev) => {
                              if (prev.has(thumbnailKey)) return prev;
                              const next = new Set(prev);
                              next.add(thumbnailKey);
                              return next;
                            });
                          }}
                        />
                      ) : (
                        <img
                          src={THUMBNAIL_EMPTY}
                          alt="Video sin miniatura"
                          className="absolute inset-0 h-full w-full object-cover"
                          loading="lazy"
                        />
                      )}
                      <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[11px] px-1.5 py-0.5 rounded">
                        {formatDuration(video.duration)}
                      </span>
                    </Link>

                    <div className="min-w-0 flex-1">
                      <Link href={`/watch?v=${video.videoId}`} target="_blank" className="block">
                        <h3 className="text-sm sm:text-base font-medium line-clamp-2 hover:text-yt-blue transition-colors">
                          {video.title}
                        </h3>
                      </Link>

                      <div className="mt-2 flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm">
                        <span className="text-text-secondary">ID: {video.videoId}</span>
                        <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/20">
                          {getStatusIcon(video.mediaStatus)}
                          <span
                            className={
                              video.mediaStatus === "READY"
                                ? "text-green-400"
                                : video.mediaStatus === "PENDING"
                                ? "text-yellow-400"
                                : "text-red-400"
                            }
                          >
                            {getStatusText(video.mediaStatus)}
                          </span>
                        </div>
                        {video.fileSize > 0 && <span className="text-text-secondary">{formatFileSize(video.fileSize)}</span>}
                      </div>

                      {video.localPath && (
                        <p className="mt-2 text-[11px] sm:text-xs text-text-secondary truncate">{video.localPath}</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between sm:flex-col sm:items-end sm:justify-start gap-2 sm:gap-2 shrink-0">
                      <button
                        onClick={(e) => handleOpenDiagnostic(video, e)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3 py-2 sm:py-1.5 bg-studio-input hover:bg-surface-hover rounded text-xs transition-colors border border-border"
                      >
                        <Stethoscope size={14} />
                        Diagnosticar
                      </button>
                      <p className="text-[11px] sm:text-xs text-text-secondary text-right">
                        {new Date(video.extractedAt).toLocaleDateString("es-ES", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {selectedVideo && (
        <YouTubeDiacnosticoModal
          isOpen={diagnosticModalOpen}
          onClose={handleCloseDiagnostic}
          videoId={selectedVideo.id}
          videoTitle={selectedVideo.title}
          videoYoutubeId={selectedVideo.videoId}
          onRedownload={() => {
            console.log("Re-descargar video:", selectedVideo.videoId);
          }}
        />
      )}
    </div>
  );
}








