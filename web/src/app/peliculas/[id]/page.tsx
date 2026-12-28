"use client";

import Link from "next/link";
import { ArrowLeft, CalendarDays, Clock3, Film, Play, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { ShakaPlayerHls } from "@/components/reproductor/pelicula/ShakaPlayerHls";
import { normalizeMinioUrl } from "@/lib/config";
import { useMediaSession } from "@/hooks/useMediaSession";

interface MovieDetails {
  id: number;
  publicId?: string;
  title: string;
  description?: string | null;
  synopsis?: string | null;
  tagline?: string | null;
  originalTitle?: string | null;
  year?: number | null;
  releaseDate?: string | null;
  country?: string | null;
  originalLanguage?: string | null;
  durationMinutes?: number | null;
  ageRating?: string | null;
  averageRating?: number | null;
  totalVotes?: number | null;
  totalViews?: number | null;
  isFeatured?: boolean;
  thumbnail?: { url?: string | null } | null;
  posters?: Array<{ id: number; url?: string | null }>;
  thumbnails?: Array<{ id: number; url?: string | null }>;
  backdrops?: Array<{ id: number; url?: string | null }>;
  genres?: Array<{ id: number; name: string }>;
  tags?: Array<{ id: number; name: string }>;
  media?: {
    status?: string;
    storedInLocal?: boolean;
    storedInMinio?: boolean;
    sourceDuration?: number | null;
    hlsManifestUrl?: string | null;
    dashManifestUrl?: string | null;
    streaming?: {
      hls?: string | null;
      dash?: string | null;
      localMp4?: string | null;
      minioMp4Direct?: string | null;
      minioMp4Proxy?: string | null;
    } | null;
  } | null;
  createdAt?: string;
}

const NGINX_URL = process.env.NEXT_PUBLIC_NGINX_URL || "https://videonginx.jakdev.com";

function encodeImageUrl(url?: string | null) {
  if (!url) return undefined;
  const normalizedUrl = normalizeMinioUrl(url) || url;

  try {
    const imageUrl = new URL(normalizedUrl);
    imageUrl.pathname = imageUrl.pathname
      .split("/")
      .map((part) => encodeURIComponent(decodeURIComponent(part)))
      .join("/");
    return imageUrl.toString();
  } catch {
    return normalizedUrl;
  }
}

function resolveManifestUrl(url?: string | null) {
  if (!url) return undefined;
  const normalizedUrl = normalizeMinioUrl(url) || url;
  if (/^https?:\/\//i.test(normalizedUrl)) return normalizedUrl;
  if (normalizedUrl.startsWith("/api/")) {
    return `/api/backend/${normalizedUrl.slice("/api/".length)}`;
  }
  return `${NGINX_URL.replace(/\/$/, "")}/${normalizedUrl.replace(/^\/+/, "")}`;
}

export default function PeliculaDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [movie, setMovie] = useState<MovieDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useMediaSession({
    enabled: Boolean(movie && (
      movie.media?.streaming?.hls ||
      movie.media?.streaming?.dash ||
      movie.media?.streaming?.localMp4 ||
      movie.media?.streaming?.minioMp4Direct ||
      movie.media?.streaming?.minioMp4Proxy ||
      movie.media?.hlsManifestUrl ||
      movie.media?.dashManifestUrl
    )),
    id: movie?.publicId || movie?.id,
    title: movie?.title || "Película",
    artist: movie?.originalTitle || "YouTube Películas",
    album: "YouTube Películas",
    artworkUrl: encodeImageUrl(movie?.posters?.[0]?.url || movie?.thumbnail?.url),
    getMediaElement: () => document.querySelector<HTMLMediaElement>("main video"),
  });

  useEffect(() => {
    document.title = movie?.title ? `${movie.title} - YouTube Películas` : "YouTube Películas";
  }, [movie?.title]);

  useEffect(() => () => {
    document.title = "YouTube";
  }, []);

  useEffect(() => {
    const loadMovie = async () => {
      const { id } = await params;
      try {
        const apiUrl = "/api/backend";
        const response = await fetch(`${apiUrl}/cliente/peliculas/${id}`);
        const result = await response.json() as { success?: boolean; data?: MovieDetails; message?: string };
        if (!response.ok || !result.success || !result.data) {
          throw new Error(result.message || "Película no encontrada");
        }
        setMovie(result.data);
      } catch (loadError) {
        console.error("Error cargando película:", loadError);
        setError("No se pudo cargar la película.");
      } finally {
        setLoading(false);
      }
    };

    loadMovie();
  }, [params]);

  if (loading) {
    return <div className="flex min-h-[60vh] items-center justify-center text-text-secondary">Cargando película...</div>;
  }

  if (error || !movie) {
    return (
      <main className="flex min-h-[70vh] flex-col items-center justify-center gap-5 bg-[#090a0b] px-4 text-center text-red-300">
        <p>{error || "Película no encontrada"}</p>
        <Link href="/peliculas" className="inline-flex items-center gap-2 text-sm text-white/65 transition hover:text-white">
          <ArrowLeft size={16} /> Volver a películas
        </Link>
      </main>
    );
  }

  const posterUrl = encodeImageUrl(movie.posters?.[0]?.url || movie.thumbnail?.url);
  const backdropUrl = encodeImageUrl(movie.backdrops?.[0]?.url || movie.thumbnails?.[0]?.url || posterUrl);
  const hlsManifestUrl = resolveManifestUrl(movie.media?.hlsManifestUrl || movie.media?.streaming?.hls);
  const dashManifestUrl = resolveManifestUrl(movie.media?.dashManifestUrl || movie.media?.streaming?.dash);
  const manifestUrl = hlsManifestUrl || dashManifestUrl;
  const hasMp4Stream = Boolean(
    movie.media?.streaming?.localMp4 ||
    movie.media?.streaming?.minioMp4Direct ||
    movie.media?.streaming?.minioMp4Proxy
  );
  const canPlayMovie = Boolean(manifestUrl || hasMp4Stream);
  const description = movie.synopsis || movie.description;
  const durationMinutes = movie.durationMinutes || (movie.media?.sourceDuration ? Math.round(movie.media.sourceDuration / 60) : undefined);
  const durationLabel = durationMinutes
    ? `${Math.floor(durationMinutes / 60)} h ${durationMinutes % 60} min`
    : undefined;

  return (
    <main className="min-h-screen overflow-hidden bg-[#090a0b] text-[#f0ece5]">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=DM+Sans:wght@400;500;600;700&display=swap');
        .movie-detail { font-family: 'DM Sans', sans-serif; }
        .movie-detail h1, .movie-detail .movie-serif { font-family: 'Cormorant Garamond', Georgia, serif; }
        @keyframes movie-enter { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        .movie-enter { animation: movie-enter .65s cubic-bezier(.22,1,.36,1) both; }
        @media (prefers-reduced-motion: reduce) { .movie-enter { animation: none; } }
      `}</style>
      <div className="movie-detail">
        <section className="relative isolate min-h-[720px] overflow-hidden sm:min-h-[780px]">
          {backdropUrl ? (
            <div
              className="absolute inset-0 -z-20 bg-cover bg-center opacity-55"
              style={{ backgroundImage: `url("${backdropUrl}")` }}
              role="img"
              aria-label={`Fondo de ${movie.title}`}
            />
          ) : (
            <div className="absolute inset-0 -z-20 bg-[#15130f]" />
          )}
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(9,10,11,.98)_0%,rgba(9,10,11,.82)_42%,rgba(9,10,11,.3)_100%)]" />
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(0deg,#090a0b_0%,rgba(9,10,11,.65)_24%,transparent_76%)]" />

          <div className="mx-auto flex min-h-[720px] max-w-[1440px] flex-col px-5 pb-14 pt-7 sm:min-h-[780px] sm:px-10 sm:pb-20 sm:pt-10 lg:px-16">
            <Link href="/peliculas" className="movie-enter inline-flex w-fit items-center gap-2 text-sm text-white/65 transition hover:text-white">
              <ArrowLeft size={16} /> Películas
            </Link>

            <div className="my-auto grid items-center gap-8 py-12 md:grid-cols-[190px_minmax(0,680px)] md:gap-12 lg:grid-cols-[250px_minmax(0,720px)] lg:gap-16">
              {posterUrl && (
                <div className="movie-enter relative hidden aspect-[2/3] overflow-hidden rounded-[4px] border border-white/15 shadow-[0_28px_80px_rgba(0,0,0,.75)] md:block">
                  {/* The backdrop and poster URLs come from the movie asset API. */}
                  <img src={posterUrl} alt={`Póster de ${movie.title}`} className="h-full w-full object-cover" />
                  {movie.isFeatured && <span className="absolute left-3 top-3 rounded-sm bg-[#c4a76a] px-2 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-[#111]">Destacada</span>}
                </div>
              )}

              <div className="movie-enter max-w-3xl">
                {movie.tagline && <p className="movie-serif mb-2 text-lg italic text-[#d0b87f]">{movie.tagline}</p>}
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.24em] text-[#c4a76a]">Película</p>
                <h1 className="max-w-3xl break-words text-5xl font-semibold leading-[.92] text-[#f3eee5] sm:text-6xl lg:text-7xl">{movie.title}</h1>
                {movie.originalTitle && movie.originalTitle !== movie.title && <p className="movie-serif mt-3 text-lg italic text-white/45">{movie.originalTitle}</p>}
                <div className="my-6 h-px w-12 bg-[#c4a76a]" />

                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-white/75">
                  {movie.year && <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} className="text-[#c4a76a]" />{movie.year}</span>}
                  {durationLabel && <span className="inline-flex items-center gap-1.5"><Clock3 size={13} className="text-[#c4a76a]" />{durationLabel}</span>}
                  {movie.ageRating && <span className="border border-white/20 px-2 py-1 text-[10px] uppercase tracking-wider">{movie.ageRating}</span>}
                  {movie.averageRating != null && movie.averageRating > 0 && <span className="inline-flex items-center gap-1 text-[#d8bc73]"><Star size={13} fill="currentColor" />{Number(movie.averageRating).toFixed(1)}</span>}
                  {movie.originalLanguage && <span className="uppercase tracking-wider text-white/50">{movie.originalLanguage}</span>}
                </div>

                {movie.genres && movie.genres.length > 0 && (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {movie.genres.map((genre) => <span key={genre.id} className="border border-white/20 px-2.5 py-1 text-[10px] uppercase tracking-[.12em] text-white/65">{genre.name}</span>)}
                  </div>
                )}

                {description && <p className="mt-6 max-w-2xl text-sm leading-7 text-white/65 sm:text-[15px]">{description}</p>}

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  {canPlayMovie ? (
                    <Link href={`/watch?v=peli-${encodeURIComponent(movie.publicId || String(movie.id))}`} className="inline-flex min-h-12 items-center gap-3 rounded-sm bg-[#c4a76a] px-6 text-xs font-bold uppercase tracking-[.12em] text-[#111] transition hover:bg-[#d8c28d]">
                      <Play size={16} fill="currentColor" /> Reproducir ahora
                    </Link>
                  ) : (
                    <span className="inline-flex min-h-12 items-center gap-3 rounded-sm border border-white/20 px-6 text-xs font-semibold uppercase tracking-[.1em] text-white/55">
                      <Film size={16} /> Reproducción no disponible
                    </span>
                  )}
                  {movie.totalViews != null && movie.totalViews > 0 && <span className="text-xs text-white/40">{movie.totalViews.toLocaleString("es-ES")} visualizaciones</span>}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-[1440px] gap-12 px-5 pb-16 sm:px-10 sm:pb-24 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-16 lg:px-16">
          <div className="min-w-0">
            <div id="reproductor" className="scroll-mt-8">
              <p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-[#c4a76a]">Ahora en reproducción</p>
              <div className="aspect-video overflow-hidden border border-white/10 bg-black shadow-[0_24px_70px_rgba(0,0,0,.35)]">
                {manifestUrl ? (
                  <ShakaPlayerHls manifestUrl={manifestUrl} title={movie.title} />
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white/45">
                    <Film size={36} />
                    <p className="text-sm">Esta película todavía no tiene un manifiesto de video.</p>
                  </div>
                )}
              </div>
            </div>
            {description && (
              <div className="mt-12 border-t border-white/10 pt-8">
                <p className="mb-3 text-[10px] font-bold uppercase tracking-[.2em] text-[#c4a76a]">Sinopsis</p>
                <p className="max-w-3xl text-sm leading-7 text-white/55">{description}</p>
              </div>
            )}
          </div>

          <aside className="h-fit border border-white/10 bg-white/[.025] px-6 py-5">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#c4a76a]">Ficha técnica</p>
            {[
              ["Estreno", movie.releaseDate ? new Date(movie.releaseDate).toLocaleDateString("es-ES", { year: "numeric", month: "long", day: "numeric" }) : movie.year?.toString()],
              ["País", movie.country],
              ["Idioma original", movie.originalLanguage?.toUpperCase()],
              ["Duración", durationLabel],
              ["Votos", movie.totalVotes ? movie.totalVotes.toLocaleString("es-ES") : undefined],
            ].filter((detail): detail is [string, string] => Boolean(detail[1])).map(([label, value]) => (
              <div key={label} className="border-b border-white/[.07] py-3 last:border-0">
                <p className="text-[9px] font-semibold uppercase tracking-[.16em] text-white/35">{label}</p>
                <p className="mt-1 break-words text-sm text-white/75">{value}</p>
              </div>
            ))}
            {movie.tags && movie.tags.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{movie.tags.map((tag) => <span key={tag.id} className="text-[10px] text-white/40">#{tag.name}</span>)}</div>}
          </aside>
        </section>
      </div>
    </main>
  );
}