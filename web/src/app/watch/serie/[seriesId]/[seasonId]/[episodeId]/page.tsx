'use client';

import { useState, useEffect, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ShakaPlayerHls } from '@/components/reproductor/ShakaPlayerHlsSerie';
import StreamUrlLocalSeriePlayer, { type CinematicStatePayload } from '@/components/reproductor/serie/StreamUrlLocalSerie';
import { usePersistentSeriePlayer } from '@/components/reproductor/serie/PersistentSeriePlayerProvider';
import { useAuth } from '@/context/AuthContext';
import { config, normalizeMinioUrl } from '@/lib/config';
import { useMediaSession } from '@/hooks/useMediaSession';
import { clearCinematicLighting, syncCinematicLighting } from '@/lib/cinematic-lighting';
import { ChevronLeft, Play, Bookmark, Share2, ThumbsUp, ThumbsDown, X, ChevronDown, ArrowDownUp } from 'lucide-react';
import Link from 'next/link';

interface AvailableFormat {
  format: string; // 'HLS' | 'DASH' | 'MP4' | etc.
  storageProvider: string; // 'LOCAL' | 'MINIO' | 'S3' | 'CDN'
  isDefault: boolean;
  priority: number;
  availability: string; // 'AVAILABLE' | 'TRANSCODING' | 'UNAVAILABLE'
  manifestUrl?: string;
  mediaId: number;
}

interface EpisodeData {
  id: number;
  episodeNumber: number;
  title: string;
  description?: string;
  duration?: number;
  airDate?: string;
  thumbnailUrl?: string;
  mediaId?: number;
  mediaStatus?: string;
  storedInMinio: boolean;
  storedInLocal: boolean;
  dashManifestUrl?: string;
  hlsManifestUrl?: string;
  availableFormats?: AvailableFormat[];
  season: {
    id: number;
    seasonNumber: number;
    title: string;
    series: {
      id: number;
      title: string;
      slug: string;
    };
  };
  nextEpisode?: {
    id: number;
    episodeNumber: number;
    title: string;
    thumbnailUrl?: string;
  };
  previousEpisode?: {
    id: number;
    episodeNumber: number;
    title: string;
    thumbnailUrl?: string;
  };
}

interface Season {
  id: number;
  seasonNumber: number;
  title: string;
  episodeCount: number;
  episodes?: Episode[];
}

interface Episode {
  id: number;
  episodeNumber: number;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  duration?: number;
  airDate?: string;
}

const API_ROOT_URL = config.apiUrl;
const API_BASE_URL = `${API_ROOT_URL}/cliente/serie`;
const NGINX_URL = process.env.NEXT_PUBLIC_NGINX_URL || 'https://videonginx.jakdev.com';

function parseStartTimeSeconds(value: string | null): number | null {
  const match = value?.match(/^(\d+)s?$/i);
  return match ? Number(match[1]) : null;
}

function rgbToRgba(color: string, alpha: number) {
  const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!match) return `rgba(24,24,24,${alpha})`;
  return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})`;
}

const resolveManifestUrl = (manifestUrl?: string): string | undefined => {
  if (!manifestUrl) return undefined;
  if (/^https?:\/\//i.test(manifestUrl)) return manifestUrl;
  return `${NGINX_URL.replace(/\/$/, '')}/${manifestUrl.replace(/^\//, '')}`;
};

const encodeImageUrl = (url: string | undefined): string | undefined => {
  if (!url) return undefined;
  try {
    const urlObj = new URL(normalizeMinioUrl(url) || url);
    const pathParts = urlObj.pathname.split('/').map(part => encodeURIComponent(decodeURIComponent(part)));
    urlObj.pathname = pathParts.join('/');
    return urlObj.toString();
  } catch {
    return url;
  }
};

export default function WatchEpisodePage() {
  const params = useParams<{ seriesId: string; seasonId: string; episodeId: string }>();
  const episodeKey = `series:episode:${params.seriesId}:${params.seasonId}:${params.episodeId}`;
  return <WatchEpisodeView key={episodeKey} params={params} />;
}

function WatchEpisodeView({ params }: { params: { seriesId: string; seasonId: string; episodeId: string } }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const startTimeSeconds = parseStartTimeSeconds(searchParams.get('t'));
  const { isLoggedIn, isLoading: authLoading } = useAuth();
  const { videoRef } = usePersistentSeriePlayer();
  const [episodeData, setEpisodeData] = useState<EpisodeData | null>(null);
  const [initialProgressMs, setInitialProgressMs] = useState<number | null>(null);
  const [playerReadyEpisodeId, setPlayerReadyEpisodeId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [likes, setLikes] = useState(3400);
  const [dislikes, setDislikes] = useState(91);
  const [userLiked, setUserLiked] = useState(false);
  const [userDisliked, setUserDisliked] = useState(false);
  const [showEpisodesModal, setShowEpisodesModal] = useState(true);
  const [episodesPosition, setEpisodesPosition] = useState<'right' | 'below'>('right');
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<number | null>(null);
  const [loadingSeasons, setLoadingSeasons] = useState(false);
  const [showSeasonDropdown, setShowSeasonDropdown] = useState(false);
  const [playerType, setPlayerType] = useState<'shaka-hls' | 'shaka-dash' | 'stream-url-local'>('shaka-hls');
  const [availablePlayers, setAvailablePlayers] = useState(0);
  const [localPlayerAvailable, setLocalPlayerAvailable] = useState(false);
  const [cinematicState, setCinematicState] = useState<CinematicStatePayload>({
    enabled: false,
    mode: 'off',
    centerColor: 'rgb(40, 40, 40)',
    leftColor: 'rgb(36, 36, 36)',
    rightColor: 'rgb(44, 44, 44)',
    topColor: 'rgb(42, 42, 42)',
    bottomColor: 'rgb(38, 38, 38)',
    topLeftColor: 'rgb(39, 39, 39)',
    topRightColor: 'rgb(41, 41, 41)',
    bottomLeftColor: 'rgb(37, 37, 37)',
    bottomRightColor: 'rgb(39, 39, 39)',
    samplePoints: [],
    sourceWidth: 0,
    sourceHeight: 0,
  });

  useEffect(() => {
    const lightingEnabled = playerType === 'stream-url-local' && cinematicState.enabled;
    syncCinematicLighting(cinematicState, lightingEnabled);
  }, [cinematicState, playerType]);

  useEffect(() => clearCinematicLighting, []);

  const mediaTitle = episodeData
    ? `${episodeData.season.series.title} - E${episodeData.episodeNumber}: ${episodeData.title}`
    : "Episodio";
  const nextEpisode = episodeData?.nextEpisode;
  const previousEpisode = episodeData?.previousEpisode;

  useMediaSession({
    enabled: Boolean(episodeData),
    id: episodeData?.id,
    title: mediaTitle,
    artist: episodeData?.season.series.title || "YouTube Series",
    album: "YouTube Series",
    artworkUrl: episodeData?.thumbnailUrl ? encodeImageUrl(episodeData.thumbnailUrl) : undefined,
    getMediaElement: () => videoRef.current,
    onNext: episodeData && nextEpisode
      ? () => router.push(`/watch/serie/${episodeData.season.series.id}/${episodeData.season.seasonNumber}/${nextEpisode.episodeNumber}`)
      : undefined,
    onPrevious: episodeData && previousEpisode
      ? () => {
          const video = videoRef.current;
          if (!video) return;
          if (video.currentTime > 3) {
            video.currentTime = 0;
            return;
          }
          router.push(`/watch/serie/${episodeData.season.series.id}/${episodeData.season.seasonNumber}/${previousEpisode.episodeNumber}`);
        }
      : undefined,
  });

  useEffect(() => {
    if (episodeData) document.title = `${mediaTitle} - YouTube`;
  }, [episodeData, mediaTitle]);

  useEffect(() => () => {
    document.title = "YouTube";
  }, []);

  useEffect(() => {
    const fetchEpisodeData = async () => {
      if (!params.seriesId || !params.seasonId || !params.episodeId) return;

      try {
        setLoading(true);
        setError(null);
        
        const response = await fetch(`${API_BASE_URL}/${params.seriesId}/season/${params.seasonId}/episode/${params.episodeId}`);
        const result: any = await response.json();

        if (result.success && result.data) {
          console.log('Episode Data:', result.data);
          console.log('Next Episode:', result.data.nextEpisode);
          console.log('Next Episode Thumbnail:', result.data.nextEpisode?.thumbnailUrl);
          console.log('Previous Episode:', result.data.previousEpisode);
          console.log('Previous Episode Thumbnail:', result.data.previousEpisode?.thumbnailUrl);
          setEpisodeData(result.data);
          
          // Determinar reproductores disponibles usando availableFormats
          const formats: AvailableFormat[] = result.data.availableFormats || [];
          const availableList = formats.filter(f => f.availability === 'AVAILABLE');
          
          const hlsAvailable = availableList.some(f => f.format.toUpperCase() === 'HLS');
          const dashAvailable = availableList.some(f => f.format.toUpperCase() === 'DASH');
          const localMp4Available = availableList.some(
            f => f.format.toUpperCase() === 'MP4' && f.storageProvider.toUpperCase() === 'LOCAL'
          );
          
          // Fallback: si no hay availableFormats, usar campos legacy
          const hlsFallback = !formats.length && !!result.data.hlsManifestUrl;
          const localFallback = !formats.length && result.data.storedInLocal;
          
          const hasHls = hlsAvailable || hlsFallback;
          const hasLocal = localMp4Available || localFallback;
          const hasDash = dashAvailable;
          
          let count = 0;
          let defaultPlayer: 'shaka-hls' | 'shaka-dash' | 'stream-url-local' = 'shaka-hls';
          
          if (hasHls) { count++; defaultPlayer = 'shaka-hls'; }
          if (hasDash) { count++; if (!hasHls) defaultPlayer = 'shaka-dash'; }
          if (hasLocal) { count++; if (!hasHls && !hasDash) defaultPlayer = 'stream-url-local'; }
          
          setAvailablePlayers(count);
          setLocalPlayerAvailable(hasLocal);
          setPlayerType(defaultPlayer);
          
          console.log('Reproductores disponibles:', { hlsAvailable: hasHls, dashAvailable: hasDash, localAvailable: hasLocal, defaultPlayer, count, formats: availableList });
        } else {
          setError(result.message || 'Error al cargar el episodio');
        }
      } catch (err) {
        console.error('Error fetching episode:', err);
        setError('Error al conectar con el servidor');
      } finally {
        setLoading(false);
      }
    };

    fetchEpisodeData();
  }, [params.seriesId, params.seasonId, params.episodeId]);

  useEffect(() => {
    if (!episodeData?.id || authLoading) return;
    if (startTimeSeconds !== null) {
      setInitialProgressMs(startTimeSeconds * 1000);
      return;
    }
    if (!isLoggedIn) {
      setInitialProgressMs(0);
      return;
    }

    const controller = new AbortController();
    const loadProgress = async () => {
      setInitialProgressMs(null);
      try {
        const response = await fetch(`${API_ROOT_URL}/youtube/series/episodes/${episodeData.id}/progress`, {
          credentials: 'include',
          signal: controller.signal,
        });
        const result = await response.json() as {
          success?: boolean;
          progress?: { positionMs?: number; completed?: boolean } | null;
        };
        if (!response.ok || !result.success) throw new Error('No se pudo cargar el progreso');
        setInitialProgressMs(result.progress?.completed ? 0 : Math.max(0, result.progress?.positionMs || 0));
      } catch (progressError) {
        if (controller.signal.aborted) return;
        console.error('Error cargando progreso del episodio:', progressError);
        setInitialProgressMs(0);
      }
    };

    void loadProgress();
    return () => controller.abort();
  }, [episodeData?.id, authLoading, isLoggedIn, startTimeSeconds]);

  useEffect(() => {
    if (!episodeData?.id || playerReadyEpisodeId !== episodeData.id || initialProgressMs === null || authLoading || !isLoggedIn) return;

    const video = videoRef.current;
    if (!video) return;
    let lastSavedAt = 0;
    let requestPending = false;

    const saveProgress = (keepalive = false, force = false) => {
      if (!Number.isFinite(video.duration) || video.duration <= 0 || video.seeking) return;
      const now = Date.now();
      if (!force && (video.paused || now - lastSavedAt < 5000)) return;
      if (requestPending && !keepalive) return;

      requestPending = true;
      lastSavedAt = now;
      void fetch(`${API_ROOT_URL}/youtube/series/episodes/${episodeData.id}/progress`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        keepalive,
        body: JSON.stringify({
          positionMs: Math.floor(video.currentTime * 1000),
          durationMs: Math.floor(video.duration * 1000),
        }),
      }).catch((saveError) => {
        console.error('Error guardando progreso del episodio:', saveError);
      }).finally(() => {
        requestPending = false;
      });
    };

    const forceSave = () => saveProgress(false, true);
    const saveOnExit = () => saveProgress(true, true);
    const saveWhenHidden = () => {
      if (document.visibilityState === 'hidden') saveOnExit();
    };
    const interval = window.setInterval(() => saveProgress(), 5000);
    video.addEventListener('play', forceSave);
    video.addEventListener('pause', forceSave);
    video.addEventListener('ended', forceSave);
    window.addEventListener('pagehide', saveOnExit);
    document.addEventListener('visibilitychange', saveWhenHidden);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', saveOnExit);
      document.removeEventListener('visibilitychange', saveWhenHidden);
      video.removeEventListener('play', forceSave);
      video.removeEventListener('pause', forceSave);
      video.removeEventListener('ended', forceSave);
      saveOnExit();
    };
  }, [episodeData?.id, playerReadyEpisodeId, initialProgressMs, authLoading, isLoggedIn, videoRef]);

  const fetchSeasons = async () => {
    if (!episodeData) return;
    
    try {
      setLoadingSeasons(true);
      const response = await fetch(`${API_BASE_URL}/${episodeData.season.series.id}`);
      const result: any = await response.json();
      
      if (result.success && result.data && result.data.seasons) {
        setSeasons(result.data.seasons);
        setSelectedSeasonId(episodeData.season.id);
      }
    } catch (err) {
      console.error('Error fetching seasons:', err);
    } finally {
      setLoadingSeasons(false);
    }
  };

  const fetchSeasonEpisodes = async (seasonId: number, seasonNumber: number) => {
    try {
      const response = await fetch(`${API_BASE_URL}/${episodeData?.season.series.id}`);
      const result: any = await response.json();
      
      console.log('Fetching season episodes for season:', seasonNumber);
      console.log('API Response:', result);
      
      if (result.success && result.data && result.data.seasons) {
        const targetSeason = result.data.seasons.find((s: any) => s.seasonNumber === seasonNumber);
        console.log('Target season found:', targetSeason);
        
        if (targetSeason && targetSeason.episodes) {
          const episodesWithThumbnails = targetSeason.episodes.map((ep: any) => {
            console.log(`Episode ${ep.episodeNumber} thumbnail:`, ep.thumbnailUrl);
            return {
              id: ep.id,
              episodeNumber: ep.episodeNumber,
              title: ep.title,
              description: ep.description,
              thumbnailUrl: ep.thumbnailUrl,
              duration: ep.duration,
              airDate: ep.airDate
            };
          });
          
          console.log('Episodes with thumbnails:', episodesWithThumbnails);
          
          setSeasons(prev => prev.map(season => 
            season.id === seasonId 
              ? { ...season, episodes: episodesWithThumbnails }
              : season
          ));
        }
      }
    } catch (err) {
      console.error('Error fetching season episodes:', err);
    }
  };

  useEffect(() => {
    if (showEpisodesModal && seasons.length === 0) {
      fetchSeasons();
    }
  }, [showEpisodesModal]);

  useEffect(() => {
    if (selectedSeasonId) {
      const selectedSeason = seasons.find(s => s.id === selectedSeasonId);
      if (selectedSeason && !selectedSeason.episodes) {
        fetchSeasonEpisodes(selectedSeasonId, selectedSeason.seasonNumber);
      }
    }
  }, [selectedSeasonId]);

  const getEpisodeThumbnail = (episodeNumber: number): string | undefined => {
    if (!episodeData) return undefined;
    const currentSeason = seasons.find(s => s.id === episodeData.season.id);
    if (!currentSeason?.episodes) return undefined;
    const episode = currentSeason.episodes.find(ep => ep.episodeNumber === episodeNumber);
    return episode?.thumbnailUrl;
  };

  useEffect(() => {
    if (episodeData && seasons.length === 0) {
      fetchSeasons();
    }
  }, [episodeData]);

  useEffect(() => {
    if (episodeData && episodeData.season.id) {
      const currentSeason = seasons.find(s => s.id === episodeData.season.id);
      if (currentSeason && !currentSeason.episodes) {
        fetchSeasonEpisodes(episodeData.season.id, episodeData.season.seasonNumber);
      }
    }
  }, [episodeData, seasons]);

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center px-4">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto mb-4"></div>
          <p className="text-gray-400 text-sm sm:text-base">Cargando episodio...</p>
        </div>
      </div>
    );
  }

  if (error || !episodeData) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center px-4">
        <div className="bg-gray-900 rounded-lg p-6 sm:p-8 text-center max-w-md w-full">
          <div className="text-red-500 mb-4 text-base sm:text-lg font-medium">{error || 'Episodio no encontrado'}</div>
          <Link 
            href={`/series/${params.seriesId}`}
            className="inline-flex items-center gap-2 text-orange-500 hover:text-orange-400 font-medium"
          >
            <ChevronLeft className="w-5 h-5" />
            Volver a la serie
          </Link>
        </div>
      </div>
    );
  }

  const formatDuration = (seconds?: number) => {
    if (!seconds) return '';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  };

  const hlsManifestUrl = resolveManifestUrl(
    episodeData.hlsManifestUrl || episodeData.availableFormats?.find((format) => format.format === 'HLS' && format.availability === 'AVAILABLE')?.manifestUrl
  );
  const dashManifestUrl = resolveManifestUrl(
    episodeData.dashManifestUrl || episodeData.availableFormats?.find((format) => format.format === 'DASH' && format.availability === 'AVAILABLE')?.manifestUrl
  );

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="mx-auto w-full max-w-[1600px] bg-black px-0 sm:px-4 lg:px-0">
        <div className={episodesPosition === 'right' ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6' : ''}>
          <div className="relative aspect-video min-w-0 w-full overflow-visible bg-[#111] lg:col-start-1 lg:row-start-1">
            {playerType === 'stream-url-local' && cinematicState.enabled && (
              <div className="pointer-events-none absolute inset-[-10%] z-0 overflow-visible">
                {cinematicState.mode === 'segmentado' ? (
                  <>
                    <div className="absolute left-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at left center, ${rgbToRgba(cinematicState.leftColor, 0.76)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.26)} 42%, transparent 76%)` }} />
                    <div className="absolute right-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at right center, ${rgbToRgba(cinematicState.rightColor, 0.76)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.26)} 42%, transparent 76%)` }} />
                  </>
                ) : cinematicState.mode === 'anillo' ? (
                  <>
                    <div className="absolute left-[4%] top-[-12%] h-[34%] w-[92%] blur-[108px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.topLeftColor, 0.54)} 0%, ${rgbToRgba(cinematicState.topColor, 0.7)} 50%, ${rgbToRgba(cinematicState.topRightColor, 0.54)} 100%)` }} />
                    <div className="absolute left-[4%] bottom-[-12%] h-[34%] w-[92%] blur-[108px] opacity-93 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.bottomLeftColor, 0.52)} 0%, ${rgbToRgba(cinematicState.bottomColor, 0.66)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.52)} 100%)` }} />
                    <div className="absolute left-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topLeftColor, 0.52)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.74)} 50%, ${rgbToRgba(cinematicState.bottomLeftColor, 0.52)} 100%)` }} />
                    <div className="absolute right-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topRightColor, 0.52)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.74)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.52)} 100%)` }} />
                  </>
                ) : cinematicState.mode === 'pegado' ? (
                  <>
                    <div className="absolute left-[6%] top-[6%] h-[20%] w-[88%] blur-[84px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.topLeftColor, 0.58)} 0%, ${rgbToRgba(cinematicState.topColor, 0.82)} 50%, ${rgbToRgba(cinematicState.topRightColor, 0.58)} 100%)` }} />
                    <div className="absolute left-[6%] bottom-[6%] h-[20%] w-[88%] blur-[84px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.bottomLeftColor, 0.56)} 0%, ${rgbToRgba(cinematicState.bottomColor, 0.78)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.56)} 100%)` }} />
                    <div className="absolute left-[6%] top-[6%] h-[88%] w-[18%] blur-[88px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topLeftColor, 0.56)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.82)} 50%, ${rgbToRgba(cinematicState.bottomLeftColor, 0.56)} 100%)` }} />
                    <div className="absolute right-[6%] top-[6%] h-[88%] w-[18%] blur-[88px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topRightColor, 0.56)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.82)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.56)} 100%)` }} />
                  </>
                ) : null}
              </div>
            )}
            <div className="relative z-10 h-full w-full">
            {initialProgressMs === null && <div className="flex h-full items-center justify-center text-sm text-gray-400">Cargando progreso...</div>}
            {initialProgressMs !== null && playerType === 'shaka-hls' && hlsManifestUrl && (
              <ShakaPlayerHls
                key={`hls-${episodeData.id}-${initialProgressMs}`}
                manifestUrl={hlsManifestUrl}
                title={`${episodeData.season.series.title} - E${episodeData.episodeNumber}: ${episodeData.title}`}
                autoplay={true}
                initialTimeSeconds={initialProgressMs / 1000}
                onPlaybackReady={() => setPlayerReadyEpisodeId(episodeData.id)}
                persistentId={`hls-${episodeData.id}`}
                persistentHref={`/watch/serie/${params.seriesId}/${params.seasonId}/${params.episodeId}`}
              />
            )}

            {initialProgressMs !== null && playerType === 'shaka-dash' && dashManifestUrl && (
              <ShakaPlayerHls
                key={`dash-${episodeData.id}-${initialProgressMs}`}
                manifestUrl={dashManifestUrl}
                title={`${episodeData.season.series.title} - E${episodeData.episodeNumber}: ${episodeData.title}`}
                autoplay={true}
                initialTimeSeconds={initialProgressMs / 1000}
                onPlaybackReady={() => setPlayerReadyEpisodeId(episodeData.id)}
                persistentId={`dash-${episodeData.id}`}
                persistentHref={`/watch/serie/${params.seriesId}/${params.seasonId}/${params.episodeId}`}
              />
            )}
            
            {initialProgressMs !== null && playerType === 'stream-url-local' && localPlayerAvailable && episodeData.id && (
              <StreamUrlLocalSeriePlayer
                key={`local-${episodeData.id}-${initialProgressMs}`}
                episodeId={episodeData.id}
                returnPath={`/watch/serie/${params.seriesId}/${params.seasonId}/${params.episodeId}`}
                initialTimeSeconds={initialProgressMs / 1000}
                onPlaybackReady={() => setPlayerReadyEpisodeId(episodeData.id)}
                onCinematicStateChange={setCinematicState}
              />
            )}
            </div>
          </div>

      {/* Content Below Video */}
      <div className={`px-4 py-4 sm:px-6 sm:py-6 ${episodesPosition === 'right' ? 'lg:contents' : ''}`}>
        <div className={`flex flex-col gap-6 lg:gap-8 ${episodesPosition === 'right' ? 'lg:contents' : 'lg:flex-row'}`}>
          {/* Main Content - Left Side */}
          <div className={`flex-1 ${episodesPosition === 'right' ? 'lg:col-start-1 lg:row-start-2' : ''}`}>
            {/* Series Title Link */}
            <Link 
              href={`/series/${episodeData.season.series.id}`}
              className="text-orange-500 hover:text-orange-400 text-xs sm:text-sm font-semibold transition-colors inline-block mb-2 sm:mb-3"
            >
              {episodeData.season.series.title}
            </Link>

            {/* Episode Title */}
            <h1 className="text-xl sm:text-2xl font-bold text-white mb-2 sm:mb-3">
              E{episodeData.episodeNumber} – {episodeData.title}
            </h1>

            {/* Player Selector */}
            {availablePlayers > 1 && (
              <div className="mb-3">
                <div className="inline-flex items-center gap-2 bg-gray-800 rounded-lg p-1">
                  {hlsManifestUrl && (
                    <button
                      onClick={() => setPlayerType('shaka-hls')}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                        playerType === 'shaka-hls'
                          ? 'bg-orange-600 text-white'
                          : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      HLS (Multi-Audio/Subs)
                    </button>
                  )}
                  {dashManifestUrl && (
                    <button
                      onClick={() => setPlayerType('shaka-dash')}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                        playerType === 'shaka-dash'
                          ? 'bg-orange-600 text-white'
                          : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      DASH
                    </button>
                  )}
                  {localPlayerAvailable && (
                    <button
                      onClick={() => setPlayerType('stream-url-local')}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                        playerType === 'stream-url-local'
                          ? 'bg-orange-600 text-white'
                          : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      Streaming Local
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Metadata */}
            <div className="flex items-center gap-2 text-gray-400 text-sm mb-3">
              <span className="bg-gray-700 px-2 py-0.5 rounded text-xs font-bold text-white">16+</span>
              <span>•</span>
              <span>Subtitulado</span>
              {episodeData.airDate && (
                <>
                  <span className="ml-1">Lanzado el {new Date(episodeData.airDate).toLocaleDateString('es-ES', { 
                    day: 'numeric', 
                    month: 'short', 
                    year: 'numeric' 
                  })}</span>
                </>
              )}
            </div>

            {/* Like/Dislike Buttons */}
            <div className="flex items-center gap-2.5 mb-5">
              <button
                onClick={() => {
                  if (userLiked) {
                    setUserLiked(false);
                    setLikes(prev => prev - 1);
                  } else {
                    setUserLiked(true);
                    setLikes(prev => prev + 1);
                    if (userDisliked) {
                      setUserDisliked(false);
                      setDislikes(prev => prev - 1);
                    }
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors ${
                  userLiked 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                <ThumbsUp className="w-4 h-4" fill={userLiked ? 'currentColor' : 'none'} />
                <span className="text-sm font-bold">{(likes / 1000).toFixed(1)}k</span>
              </button>
              <button
                onClick={() => {
                  if (userDisliked) {
                    setUserDisliked(false);
                    setDislikes(prev => prev - 1);
                  } else {
                    setUserDisliked(true);
                    setDislikes(prev => prev + 1);
                    if (userLiked) {
                      setUserLiked(false);
                      setLikes(prev => prev - 1);
                    }
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded transition-colors ${
                  userDisliked 
                    ? 'bg-blue-600 text-white' 
                    : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                }`}
              >
                <ThumbsDown className="w-4 h-4" fill={userDisliked ? 'currentColor' : 'none'} />
                <span className="text-sm font-bold">{dislikes}</span>
              </button>
              <button className="ml-auto p-1.5 hover:bg-gray-800 rounded transition-colors">
                <Share2 className="w-4 h-4 text-gray-300" />
              </button>
            </div>

            {/* Description */}
            {episodeData.description && (
              <div className="mb-5">
                <p className={`text-gray-300 text-sm leading-relaxed ${
                  showFullDescription ? '' : 'line-clamp-2'
                }`}>
                  {episodeData.description}
                </p>
                <button
                  onClick={() => setShowFullDescription(!showFullDescription)}
                  className="text-orange-500 hover:text-orange-400 text-sm font-bold mt-1.5 transition-colors uppercase"
                >
                  {showFullDescription ? 'Ver menos' : 'Ver más'}
                </button>
              </div>
            )}
          </div>

          {/* Sidebar - Right Side */}
          <div className={`w-full flex-shrink-0 lg:w-[320px] ${episodesPosition === 'right' ? 'lg:col-start-2 lg:row-span-2 lg:row-start-1' : ''}`}>
            {!showEpisodesModal ? (
              <div className="space-y-5">
                {/* Bookmark Icon */}
                <div className="flex justify-end">
                  <button className="p-1.5 hover:bg-gray-800 rounded transition-colors">
                    <Bookmark className="w-5 h-5 text-orange-500" fill="currentColor" />
                  </button>
                </div>

                {/* Next Episode */}
                {episodeData.nextEpisode && (
                  <div>
                    <h3 className="text-white font-bold text-[10px] sm:text-xs mb-2 sm:mb-2.5 uppercase tracking-wide">Siguiente Episodio</h3>
                    <Link
                      href={`/watch/serie/${episodeData.season.series.id}/${episodeData.season.seasonNumber}/${episodeData.nextEpisode.episodeNumber}`}
                      className="flex gap-2 sm:gap-3 group"
                    >
                      <div className="relative w-[120px] sm:w-[150px] aspect-video bg-gray-800 rounded overflow-hidden flex-shrink-0">
                        {episodeData.nextEpisode.thumbnailUrl ? (
                          <img 
                            src={encodeImageUrl(episodeData.nextEpisode.thumbnailUrl)} 
                            alt={episodeData.nextEpisode.title}
                            className="object-cover w-full h-full"
                          />
                        ) : (
                          <div className="w-full h-full bg-gray-800 flex items-center justify-center">
                            <Play className="h-6 sm:h-8 w-6 sm:w-8 text-gray-600" />
                          </div>
                        )}
                        <div className="absolute bottom-1 sm:bottom-1.5 right-1 sm:right-1.5 bg-black bg-opacity-90 px-1 sm:px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-bold">
                          23m
                        </div>
                      </div>
                      <div className="flex-1 flex flex-col justify-center">
                        <div className="text-sm font-bold text-white mb-1 line-clamp-2">
                          E{episodeData.nextEpisode.episodeNumber} – {episodeData.nextEpisode.title}
                        </div>
                        <div className="text-xs text-gray-400">
                          Subtitulado
                        </div>
                      </div>
                    </Link>
                  </div>
                )}

                {/* Previous Episode */}
                {episodeData.previousEpisode && (
                  <div>
                    <h3 className="text-white font-bold text-[10px] sm:text-xs mb-2 sm:mb-2.5 uppercase tracking-wide">Episodio Anterior</h3>
                    <Link
                      href={`/watch/serie/${episodeData.season.series.id}/${episodeData.season.seasonNumber}/${episodeData.previousEpisode.episodeNumber}`}
                      className="flex gap-2 sm:gap-3 group"
                    >
                      <div className="relative w-[120px] sm:w-[150px] aspect-video bg-gray-800 rounded overflow-hidden flex-shrink-0">
                        {episodeData.previousEpisode.thumbnailUrl ? (
                          <img 
                            src={encodeImageUrl(episodeData.previousEpisode.thumbnailUrl)} 
                            alt={episodeData.previousEpisode.title}
                            className="object-cover w-full h-full"
                          />
                        ) : (
                          <div className="w-full h-full bg-gray-800 flex items-center justify-center">
                            <Play className="h-6 sm:h-8 w-6 sm:w-8 text-gray-600" />
                          </div>
                        )}
                        <div className="absolute bottom-1 sm:bottom-1.5 right-1 sm:right-1.5 bg-black bg-opacity-90 px-1 sm:px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-bold">
                          Visto
                        </div>
                      </div>
                      <div className="flex-1 flex flex-col justify-center">
                        <div className="text-sm font-bold text-white mb-1 line-clamp-2">
                          E{episodeData.previousEpisode.episodeNumber} – {episodeData.previousEpisode.title}
                        </div>
                        <div className="text-xs text-gray-400">
                          Subtitulado
                        </div>
                      </div>
                    </Link>
                  </div>
                )}

                {/* View More Episodes Button */}
                <button
                  onClick={() => setShowEpisodesModal(true)}
                  className="flex items-center justify-center gap-2 w-full px-3 sm:px-4 py-2 sm:py-2.5 border-2 border-white hover:bg-white hover:text-black rounded transition-colors text-[10px] sm:text-xs font-bold uppercase"
                >
                  <Play className="w-3.5 h-3.5" />
                  Ver más episodios
                </button>
              </div>
            ) : (
              /* Episodes List View - Inline in Sidebar */
              <div className="bg-gray-900 rounded-lg overflow-hidden flex flex-col max-h-[800px]">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800 bg-gray-950">
                  <div className="flex-1">
                    <div className="relative">
                      <button
                        onClick={() => setShowSeasonDropdown(!showSeasonDropdown)}
                        className="flex items-center gap-2 text-cyan-400 hover:text-cyan-300 font-bold transition-colors"
                      >
                        <span className="text-base">
                          {seasons.find(s => s.id === selectedSeasonId)?.title || episodeData?.season.title}
                        </span>
                        <ChevronDown className={`w-5 h-5 transition-transform ${showSeasonDropdown ? 'rotate-180' : ''}`} />
                      </button>
                      
                      {/* Season Dropdown */}
                      {showSeasonDropdown && (
                        <div className="absolute top-full left-0 mt-2 w-72 bg-gray-800 rounded-lg shadow-xl z-10 max-h-60 overflow-y-auto">
                          {seasons.map((season) => (
                            <button
                              key={season.id}
                              onClick={() => {
                                setSelectedSeasonId(season.id);
                                setShowSeasonDropdown(false);
                              }}
                              className={`w-full text-left px-4 py-3 hover:bg-gray-700 transition-colors border-b border-gray-700 last:border-b-0 ${
                                selectedSeasonId === season.id ? 'bg-gray-700' : ''
                              }`}
                            >
                              <div className="font-bold text-white text-sm">{season.title}</div>
                              <div className="text-xs text-gray-400 mt-0.5">{season.episodeCount} Episodios</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="ml-4 flex items-center gap-1">
                    <button
                      onClick={() => setEpisodesPosition(episodesPosition === 'right' ? 'below' : 'right')}
                      className="rounded p-1 text-gray-400 transition-colors hover:bg-gray-800 hover:text-white"
                      title={episodesPosition === 'right' ? 'Mostrar episodios debajo del video' : 'Mostrar episodios a la derecha del video'}
                      aria-label={episodesPosition === 'right' ? 'Mostrar episodios debajo del video' : 'Mostrar episodios a la derecha del video'}
                    >
                      <ArrowDownUp className="h-5 w-5" />
                    </button>
                    <button
                      onClick={() => setShowEpisodesModal(false)}
                      className="rounded p-1 hover:bg-gray-800 transition-colors"
                      title="Cerrar lista de episodios"
                      aria-label="Cerrar lista de episodios"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Episodes List */}
                <div className="flex-1 overflow-y-auto">
                  {loadingSeasons ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-800">
                      {seasons.find(s => s.id === selectedSeasonId)?.episodes?.map((episode) => {
                        const isCurrentEpisode = episode.id === episodeData?.id;
                        return (
                          <Link
                            key={episode.id}
                            href={`/watch/serie/${episodeData?.season.series.id}/${seasons.find(s => s.id === selectedSeasonId)?.seasonNumber}/${episode.episodeNumber}`}
                            onClick={() => setShowEpisodesModal(false)}
                            className="flex gap-3 px-3 py-2.5 hover:bg-gray-800 transition-colors group"
                          >
                            {/* Thumbnail */}
                            <div className="relative w-[150px] aspect-video bg-muted rounded overflow-hidden flex-shrink-0">
                              {episode.thumbnailUrl ? (
                                <img 
                                  src={encodeImageUrl(episode.thumbnailUrl)} 
                                  alt={episode.title}
                                  className="object-cover w-full h-full"
                                  onLoad={() => {
                                    console.log(`✓ Thumbnail loaded for E${episode.episodeNumber}:`, episode.thumbnailUrl);
                                  }}
                                  onError={(e) => {
                                    console.error(`✗ Failed to load thumbnail for E${episode.episodeNumber}:`, episode.thumbnailUrl);
                                    console.error('Encoded URL:', encodeImageUrl(episode.thumbnailUrl));
                                  }}
                                />
                              ) : (
                                <div className="w-full h-full bg-muted flex items-center justify-center">
                                  <Play className="h-8 w-8 text-muted-foreground" />
                                </div>
                              )}
                              {isCurrentEpisode && (
                                <div className="absolute top-1 left-1 bg-orange-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                                  REPRODUCIENDO
                                </div>
                              )}
                              {episode.duration && (
                                <div className="absolute bottom-1 right-1 bg-black bg-opacity-80 px-1 py-0.5 rounded text-[10px] font-medium">
                                  {formatDuration(episode.duration)}
                                </div>
                              )}
                            </div>

                            {/* Episode Info */}
                            <div className="flex-1 min-w-0 flex flex-col justify-start pt-0.5">
                              <div className={`font-bold text-sm mb-1 line-clamp-2 leading-snug ${
                                isCurrentEpisode ? 'text-orange-500' : 'text-white'
                              }`}>
                                E{episode.episodeNumber} – {episode.title}
                              </div>
                              <div className="text-xs text-gray-400">
                                Subtitulado
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      </div>
      </div>

    </div>
  );
}
