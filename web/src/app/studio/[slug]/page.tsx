"use client";

import { use, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  TrendingUp,
  Eye,
  Clock,
  Users,
  PlaySquare,
  ArrowRight,
  ThumbsUp,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canalService, type Canal } from "@/lib/canal-service";
import { MOCK_STUDIO_VIDEOS } from "@/lib/auth-types";

export default function StudioDashboard({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { account } = useAuth();
  const [channelAvatarUrl, setChannelAvatarUrl] = useState("");
  const [routeChannel, setRouteChannel] = useState<Canal | null>(null);

  const ownChannel = account?.channels.find((c) => c.id === slug);
  const channel = ownChannel ?? (routeChannel ? {
    name: routeChannel.nombre,
    handle: routeChannel.slug,
    avatar: routeChannel.avatarUrl,
    subscribersCount: routeChannel.suscriptoresCount,
    createdAt: routeChannel.creadoEn ?? "",
  } : undefined);
  const videos = MOCK_STUDIO_VIDEOS[slug] ?? [];

  const totalViews = videos.reduce((sum, v) => sum + v.views, 0);
  const totalLikes = videos.reduce((sum, v) => sum + v.likes, 0);
  const recentVideos = videos.slice(0, 3);
  useEffect(() => {
    let cancelled = false;

    const loadChannelAvatar = async () => {
      setRouteChannel(null);
      setChannelAvatarUrl("");
      try {
        const response = await canalService.getCanalBySlug(slug);
        if (!cancelled) {
          const canal = response.success ? response.canal ?? null : null;
          setRouteChannel(canal);
          setChannelAvatarUrl(canal?.avatarUrl?.trim() || "");
        }
      } catch {
        if (!cancelled) {
          setRouteChannel(null);
          setChannelAvatarUrl("");
        }
      }
    };

    void loadChannelAvatar();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
  };

  const stats = [
    {
      label: "Vistas totales",
      value: totalViews.toLocaleString(),
      icon: Eye,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Suscriptores",
      value: channel?.subscribersCount?.toLocaleString() ?? "0",
      icon: Users,
      color: "text-purple-400",
      bg: "bg-purple-400/10",
    },
    {
      label: "Videos",
      value: videos.length.toString(),
      icon: PlaySquare,
      color: "text-green-400",
      bg: "bg-green-400/10",
    },
    {
      label: "Me gusta totales",
      value: totalLikes.toLocaleString(),
      icon: ThumbsUp,
      color: "text-yellow-400",
      bg: "bg-yellow-400/10",
    },
  ];

  return (
    <div className="p-3 sm:p-6 max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-medium">Panel del canal</h1>
          <p className="text-sm text-text-secondary mt-1">
            Bienvenido de vuelta, {channel?.name}
          </p>
        </div>
        <Link
          href={`/studio/${slug}/upload`}
          className="flex items-center gap-2 bg-yt-blue text-black px-4 py-2 rounded-full text-sm font-medium hover:bg-yt-blue/90 transition-colors"
        >
          <PlaySquare size={16} />
          Subir video
        </Link>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="bg-studio-card rounded-xl p-4 sm:p-5 flex items-center gap-4"
          >
            <div className={`${stat.bg} p-3 rounded-full`}>
              <stat.icon size={20} className={stat.color} />
            </div>
            <div>
              <p className="text-2xl font-bold">{stat.value}</p>
              <p className="text-xs text-text-secondary">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {/* Recent videos */}
        <div className="lg:col-span-2 bg-[#272727] rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border">
            <h2 className="text-base font-medium">Contenido del canal</h2>
            <Link
              href={`/studio/${slug}/content`}
              className="flex items-center gap-1 text-xs text-yt-blue hover:underline"
            >
              Ver todo <ArrowRight size={12} />
            </Link>
          </div>

          {recentVideos.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-text-secondary">
              <PlaySquare size={48} className="mb-3" />
              <p className="text-sm">No tienes videos aún</p>
              <Link
                href={`/studio/${slug}/upload`}
                className="mt-3 text-xs text-yt-blue hover:underline"
              >
                Sube tu primer video
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {recentVideos.map((video) => (
                <div key={video.id} className="flex items-center gap-4 px-5 py-3">
                  <div className="relative w-24 h-[54px] rounded-lg overflow-hidden bg-surface shrink-0">
                    <Image
                      src={video.thumbnail}
                      alt={video.title}
                      fill
                      className="object-cover"
                      sizes="96px"
                    />
                    <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] px-0.5 rounded">
                      {video.duration}
                    </span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{video.title}</p>
                    <div className="flex items-center gap-3 mt-1">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          video.visibility === "public"
                            ? "bg-green-500/15 text-green-400"
                            : "bg-surface-hover text-text-secondary"
                        }`}
                      >
                        {video.visibility === "public" ? "Público" : "Privado"}
                      </span>
                      <span className="text-xs text-text-secondary">
                        {video.views} vistas
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-text-secondary shrink-0">
                    {new Date(video.publishedAt).toLocaleDateString("es-ES", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Analytics summary */}
        <div className="bg-studio-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-border">
            <h2 className="text-base font-medium">Resumen del canal</h2>
          </div>
          <div className="p-5">
            {channel && (
              <div className="flex flex-col items-center text-center mb-5">
                <Image
                  src={channelAvatarUrl || channel.avatar || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(channel.name)}&backgroundColor=6366f1`}
                  alt={channel.name}
                  width={64}
                  height={64}
                  className="rounded-full mb-3"
                />
                <p className="font-medium">{channel.name}</p>
                <p className="text-xs text-text-secondary">{channel.handle}</p>
                <p className="text-xs text-text-secondary mt-1">
                  Creado el{" "}
                  {new Date(channel.createdAt).toLocaleDateString("es-ES", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex justify-between items-center py-2 border-b border-border">
                <div className="flex items-center gap-2 text-sm text-text-secondary">
                  <TrendingUp size={14} /> Últimos 28 días
                </div>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Vistas</span>
                <span className="font-medium">{totalViews}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Tiempo de reproducción</span>
                <span className="font-medium">— h</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-text-secondary">Suscriptores</span>
                <span className="font-medium">
                  {channel?.subscribersCount ?? 0}
                </span>
              </div>
            </div>

            <Link
              href={`/studio/${slug}/analytics`}
              className="flex items-center justify-center gap-1 mt-5 text-xs text-yt-blue hover:underline"
            >
              Ver analíticas <ArrowRight size={12} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}




