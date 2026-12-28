"use client";

import { use, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  Download,
  Scissors,
  MoreHorizontal,
  CheckCircle2,
} from "lucide-react";
import { getVideoFromAPI, getRelatedVideos } from "@/lib/data";
import VideoCard from "@/components/VideoCard";
import CommentSection from "@/components/CommentSection";
import StreamUrlLocalPlayer from "@/components/reproductor/videos/mp4/StreamUrlLocal";
import VideojsPlayer from "@/components/reproductor/videos/mp4/Videojs";
import ShakaPlayer from "@/components/reproductor/videos/mp4/ShakaPlayer";
import PlyrPlayer from "@/components/reproductor/videos/mp4/Plyr";

function getImageMimeType(url: string) {
  const cleanUrl = url.split("?")[0].toLowerCase();
  if (cleanUrl.endsWith(".png")) return "image/png";
  if (cleanUrl.endsWith(".webp")) return "image/webp";
  if (cleanUrl.endsWith(".jpeg") || cleanUrl.endsWith(".jpg")) return "image/jpeg";
  return "image/jpeg";
}

function rgbToRgba(color: string, alpha: number) {
  const m = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
  if (!m) return `rgba(24,24,24,${alpha})`;
  return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${alpha})`;
}

type CinematicMode = "off" | "segmentado" | "anillo" | "pegado";

type Side = "top" | "right" | "bottom" | "left";

type CinematicSamplePoint = {
  id: string;
  side: Side;
  x: number;
  y: number;
  color: string;
};

type CinematicState = {
  enabled: boolean;
  mode: CinematicMode;
  centerColor: string;
  leftColor: string;
  rightColor: string;
  topColor: string;
  bottomColor: string;
  topLeftColor: string;
  topRightColor: string;
  bottomLeftColor: string;
  bottomRightColor: string;
  samplePoints: CinematicSamplePoint[];
  sourceWidth: number;
  sourceHeight: number;
};

export default function WatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [videoData, setVideoData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const relatedVideos = getRelatedVideos(id);
  const [showMore, setShowMore] = useState(false);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [playerType, setPlayerType] = useState<"html5" | "videojs" | "shaka" | "plyr">("html5");
  const [theaterMode, setTheaterMode] = useState(false);
  const [cinematicState, setCinematicState] = useState<CinematicState>({
    enabled: false,
    mode: "off",
    centerColor: "rgb(40, 40, 40)",
    leftColor: "rgb(36, 36, 36)",
    rightColor: "rgb(44, 44, 44)",
    topColor: "rgb(42, 42, 42)",
    bottomColor: "rgb(38, 38, 38)",
    topLeftColor: "rgb(39, 39, 39)",
    topRightColor: "rgb(41, 41, 41)",
    bottomLeftColor: "rgb(37, 37, 37)",
    bottomRightColor: "rgb(39, 39, 39)",
    samplePoints: [],
    sourceWidth: 0,
    sourceHeight: 0,
  });

  useEffect(() => {
    if (playerType !== "html5" && theaterMode) {
      setTheaterMode(false);
    }
  }, [playerType, theaterMode]);

  useEffect(() => {
    if (playerType !== "html5") {
      setCinematicState({
        enabled: false,
        mode: "off",
        centerColor: "rgb(40, 40, 40)",
        leftColor: "rgb(36, 36, 36)",
        rightColor: "rgb(44, 44, 44)",
        topColor: "rgb(42, 42, 42)",
        bottomColor: "rgb(38, 38, 38)",
        topLeftColor: "rgb(39, 39, 39)",
        topRightColor: "rgb(41, 41, 41)",
        bottomLeftColor: "rgb(37, 37, 37)",
        bottomRightColor: "rgb(39, 39, 39)",
    samplePoints: [],
    sourceWidth: 0,
    sourceHeight: 0,
  });
    }
  }, [playerType]);
  useEffect(() => {
    async function fetchVideo() {
      try {
        setLoading(true);
        const data = await getVideoFromAPI(id);
        if (data) {
          setVideoData(data);
        } else {
          setError("Video no encontrado");
        }
      } catch (err) {
        console.error("Error loading video:", err);
        setError("Error al cargar el video");
      } finally {
        setLoading(false);
      }
    }
    fetchVideo();
  }, [id]);

  useEffect(() => {
    if (typeof window === "undefined" || !("mediaSession" in navigator) || !videoData) return;

    const thumbnail = videoData.video?.thumbnailUrl;
    const artwork = thumbnail
      ? [
          {
            src: new URL(thumbnail, window.location.origin).toString(),
            sizes: "512x512",
            type: getImageMimeType(thumbnail),
          },
        ]
      : [];

    navigator.mediaSession.metadata = new MediaMetadata({
      title: videoData.video?.title || "Video",
      artist: videoData.channel?.name || "Canal",
      album: "YouTube",
      artwork,
    });
  }, [videoData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <p className="text-xl text-text-secondary">Cargando video...</p>
      </div>
    );
  }

  if (error || !videoData) {
    return (
      <div className="min-h-[80vh] w-full flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[720px] flex flex-col items-center text-center">
          <Image
            src="/img/unavailable_video_dark_theme.png"
            alt="Video no disponible"
            width={640}
            height={360}
            priority
            className="w-full h-auto max-w-[460px] sm:max-w-[520px]"
          />
          <p className="mt-6 text-xl sm:text-2xl font-semibold text-foreground">Este video ya no esta disponible</p>
          <Link
            href="/"
            aria-label="VOLVER A LA PAGINA PRINCIPAL"
            className="mt-6 inline-flex items-center justify-center rounded-full border border-white/30 bg-white/5 px-5 py-2.5 text-sm font-semibold tracking-wide text-white hover:bg-white/10 transition-colors backdrop-blur-sm"
          >
            VOLVER A LA PAGINA PRINCIPAL
          </Link>
        </div>
      </div>
    );
  }

  const { video, channel, media } = videoData;

  return (
    <div className={`flex flex-col ${theaterMode ? "gap-4 sm:gap-6 px-0 sm:px-4 lg:px-6" : "lg:flex-row gap-4 sm:gap-6 px-0 sm:px-4 lg:px-6"} py-2 sm:py-4 ${theaterMode ? "max-w-[1520px]" : "max-w-[1800px]"} mx-auto`}> 
      <div className="flex-1 min-w-0">
        <div
          className={`relative overflow-visible w-full transition-all duration-150 ${theaterMode ? "mx-auto max-w-[1360px]" : ""}`}
          style={undefined}
        >
          {playerType === "html5" && cinematicState.enabled && (
            <div className={`pointer-events-none absolute overflow-visible ${cinematicState.mode === "pegado" ? "inset-0 z-20" : "inset-[-10%] z-0"}`}>

              {cinematicState.mode === "segmentado" ? (
                <>
                  <div className="absolute left-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at left center, ${rgbToRgba(cinematicState.leftColor, 0.76)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.26)} 42%, transparent 76%)` }} />
                  <div className="absolute right-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at right center, ${rgbToRgba(cinematicState.rightColor, 0.76)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.26)} 42%, transparent 76%)` }} />
                </>
              ) : cinematicState.mode === "anillo" ? (
                <>
                  <div className="absolute left-[4%] top-[-12%] h-[34%] w-[92%] blur-[108px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.topLeftColor, 0.54)} 0%, ${rgbToRgba(cinematicState.topColor, 0.7)} 50%, ${rgbToRgba(cinematicState.topRightColor, 0.54)} 100%)` }} />
                  <div className="absolute left-[4%] bottom-[-12%] h-[34%] w-[92%] blur-[108px] opacity-93 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(cinematicState.bottomLeftColor, 0.52)} 0%, ${rgbToRgba(cinematicState.bottomColor, 0.66)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.52)} 100%)` }} />
                  <div className="absolute left-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topLeftColor, 0.52)} 0%, ${rgbToRgba(cinematicState.leftColor, 0.74)} 50%, ${rgbToRgba(cinematicState.bottomLeftColor, 0.52)} 100%)` }} />
                  <div className="absolute right-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(cinematicState.topRightColor, 0.52)} 0%, ${rgbToRgba(cinematicState.rightColor, 0.74)} 50%, ${rgbToRgba(cinematicState.bottomRightColor, 0.52)} 100%)` }} />
                  <div className="absolute left-[-10%] top-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-94 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.topLeftColor, 0.74)} 0%, transparent 72%)` }} />
                  <div className="absolute right-[-10%] top-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-94 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.topRightColor, 0.74)} 0%, transparent 72%)` }} />
                  <div className="absolute left-[-10%] bottom-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-92 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.bottomLeftColor, 0.72)} 0%, transparent 72%)` }} />
                  <div className="absolute right-[-10%] bottom-[-10%] h-[38%] w-[38%] rounded-full blur-[104px] opacity-92 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(circle, ${rgbToRgba(cinematicState.bottomRightColor, 0.72)} 0%, transparent 72%)` }} />
                </>
              ) : cinematicState.mode === "pegado" ? (
                <>
                  {cinematicState.samplePoints.map((point) => {
                    const w = Math.max(1, cinematicState.sourceWidth)
                    const h = Math.max(1, cinematicState.sourceHeight)
                    const px = (point.x / w) * 100
                    const py = (point.y / h) * 100

                    let left: string
                    let top: string
                    let haloW: string
                    let haloH: string

                    if (point.side === "top") {
                      left = `${px}%`
                      top = "0%"
                      haloW = "18%"
                      haloH = "50%"
                    } else if (point.side === "bottom") {
                      left = `${px}%`
                      top = "100%"
                      haloW = "18%"
                      haloH = "50%"
                    } else if (point.side === "left") {
                      left = "0%"
                      top = `${py}%`
                      haloW = "24%"
                      haloH = "32%"
                    } else {
                      left = "100%"
                      top = `${py}%`
                      haloW = "24%"
                      haloH = "32%"
                    }

                    return (
                      <div
                        key={point.id}
                        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full blur-[60px] opacity-90 mix-blend-screen transition-[left,top,background] duration-120"
                        style={{
                          left,
                          top,
                          width: haloW,
                          height: haloH,
                          background: `radial-gradient(circle, ${rgbToRgba(point.color, 0.82)} 0%, ${rgbToRgba(point.color, 0.30)} 40%, transparent 72%)`,
                        }}
                      />
                    )
                  })}
                </>) : null}
            </div>
          )}

          <div className={`relative z-10 w-full bg-transparent overflow-hidden ${theaterMode ? "rounded-none" : "rounded-none sm:rounded-xl"} ${playerType === "html5" ? "" : "aspect-video"}`}>
            {playerType === "html5" ? (
              <StreamUrlLocalPlayer
                videoSlug={id}
                backendUrl={process.env.NGINX_API_URL?.replace("/api", "") || "http://localhost:9011"}
                poster={video.thumbnailUrl}
                title={video.title}
                artist={channel.name}
                channelAvatar={channel.avatarUrl}
                theaterMode={theaterMode}
                onToggleTheaterMode={() => setTheaterMode((prev) => !prev)}
                onCinematicStateChange={setCinematicState}
              />
            ) : playerType === "videojs" ? (
              <VideojsPlayer
                videoSlug={id}
                backendUrl={process.env.NGINX_API_URL?.replace("/api", "") || "http://localhost:9011"}
                poster={video.thumbnailUrl}
              />
            ) : playerType === "shaka" ? (
              <ShakaPlayer
                videoSlug={id}
                backendUrl={process.env.NGINX_API_URL?.replace("/api", "") || "http://localhost:9011"}
                poster={video.thumbnailUrl}
              />
            ) : (
              <PlyrPlayer
                videoSlug={id}
                backendUrl={process.env.NGINX_API_URL?.replace("/api", "") || "http://localhost:9011"}
                poster={video.thumbnailUrl}
              />
            )}
          </div>
        </div>

        <div className="mt-2 sm:mt-3 p-2 sm:p-3 bg-surface-secondary rounded-none sm:rounded-lg border-y sm:border border-border"> 
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-text-secondary">Formato:</span>
              <span className="text-sm font-medium bg-blue-500/10 text-blue-400 px-3 py-1 rounded-full">
                {media?.format || "MP4"}
              </span>
            </div>

            <div className="hidden sm:block h-4 w-px bg-border" />

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm text-text-secondary">Reproductor:</span>
              <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button
                  onClick={() => setPlayerType("html5")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "html5"
                      ? "bg-green-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  HTML5 Native
                </button>
                <button
                  onClick={() => setPlayerType("videojs")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "videojs"
                      ? "bg-blue-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  Video.js
                </button>
                <button
                  onClick={() => setPlayerType("shaka")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "shaka"
                      ? "bg-purple-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  Shaka Player
                </button>
                <button
                  onClick={() => setPlayerType("plyr")}
                  className={`text-xs px-3 py-2 sm:py-1 rounded-full transition-colors whitespace-nowrap ${
                    playerType === "plyr"
                      ? "bg-orange-600 text-white"
                      : "bg-surface-tertiary text-text-secondary hover:bg-surface-hover"
                  }`}
                >
                  Plyr
                </button>
              </div>
            </div>

            <div className="hidden sm:block h-4 w-px bg-border" />

            <div className="flex items-center gap-2">
              <span className="text-sm text-text-secondary">Almacenamiento:</span>
              <span className="text-xs font-medium bg-green-500/10 text-green-400 px-3 py-1 rounded-full flex items-center gap-1">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z" />
                </svg>
                Servidor Local
              </span>
            </div>
          </div>
        </div>

        <h1 className="text-lg sm:text-xl font-semibold mt-3 px-3 sm:px-0"> {video.title}</h1>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-3 px-3 sm:px-0"> 
          <div className="flex items-center gap-3 flex-wrap">
            <Link href={`/channel/${channel.slug}`}>
              <Image
                src={channel.avatarUrl || "https://api.dicebear.com/9.x/initials/svg?seed=CH&backgroundColor=ff0000"}
                alt={channel.name}
                width={40}
                height={40}
                className="rounded-full"
              />
            </Link>
            <div>
              <div className="flex items-center gap-1">
                <Link href={`/channel/${channel.slug}`} className="text-sm font-medium hover:text-foreground">
                  {channel.name}
                </Link>
                {channel.verified && <CheckCircle2 size={14} className="text-text-secondary" />}
              </div>
              <p className="text-xs text-text-secondary">{channel.subscribers} subscribers</p>
            </div>
            <button
              onClick={() => setSubscribed(!subscribed)}
              className={`ml-0 sm:ml-4 px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                subscribed ? "bg-surface-hover text-foreground" : "bg-white text-black hover:bg-gray-200"
              }`}
            >
              {subscribed ? "Subscribed" : "Subscribe"}
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center bg-surface-hover rounded-full">
              <button
                onClick={() => {
                  setLiked(!liked);
                  if (disliked) setDisliked(false);
                }}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 rounded-l-full border-r border-border hover:bg-[#353535] transition-colors ${
                  liked ? "text-yt-blue" : ""
                }`}
              >
                <ThumbsUp size={18} />
                <span className="text-sm font-medium">{video.likes || 0}</span>
              </button>
              <button
                onClick={() => {
                  setDisliked(!disliked);
                  if (liked) setLiked(false);
                }}
                className={`px-3 sm:px-4 py-2 rounded-r-full hover:bg-[#353535] transition-colors ${
                  disliked ? "text-yt-blue" : ""
                }`}
              >
                <ThumbsDown size={18} />
              </button>
            </div>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Share2 size={18} />
              <span className="hidden sm:inline text-sm font-medium">Share</span>
            </button>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Download size={18} />
              <span className="hidden sm:inline text-sm font-medium">Download</span>
            </button>
            <button className="flex items-center gap-2 bg-surface-hover px-3 sm:px-4 py-2 rounded-full hover:bg-[#353535] transition-colors">
              <Scissors size={18} />
              <span className="hidden sm:inline text-sm font-medium">Clip</span>
            </button>
            <button className="bg-surface-hover p-2 rounded-full hover:bg-[#353535] transition-colors">
              <MoreHorizontal size={18} />
            </button>
          </div>
        </div>

        <div className="mt-4 bg-surface-hover rounded-none sm:rounded-xl p-3"> 
          <div className="flex gap-2 text-sm font-medium">
            <span>{video.views}</span>
            <span>{video.uploadedAt}</span>
          </div>
          <p className={`text-sm mt-2 whitespace-pre-wrap ${!showMore ? "line-clamp-2" : ""}`}>
            {video.description}
          </p>
          <button
            onClick={() => setShowMore(!showMore)}
            className="text-sm font-medium mt-1 hover:text-text-secondary transition-colors"
          >
            {showMore ? "Show less" : "...more"}
          </button>
        </div>

        <div className="px-3 sm:px-0">
          <CommentSection />
        </div>
      </div>

      <div className={`w-full shrink-0 px-3 sm:px-0 ${theaterMode ? "mx-auto max-w-[1360px]" : "lg:w-[402px]"}`}> 
        <div className="flex flex-col gap-3">
          {relatedVideos.map((v) => (
            <VideoCard key={v.id} video={v} horizontal />
          ))}
        </div>
      </div>
    </div>
  );
}













