import Link from "next/link";
import Image from "next/image";
import { type Video } from "@/lib/data";
import { CheckCircle2, ImageOff } from "lucide-react";
import { useState } from "react";

interface VideoCardProps {
  video: Video;
  horizontal?: boolean;
}

export default function VideoCard({ video, horizontal = false }: VideoCardProps) {
  const [imageError, setImageError] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  if (horizontal) {
    return (
      <Link href={`/watch?v=${video.id}`} className="flex gap-2.5 group">
        <div className="relative shrink-0 w-[42vw] max-w-[168px] aspect-video rounded-lg overflow-hidden bg-surface">
          {imageError ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-surface-hover text-text-secondary">
              <ImageOff size={24} className="mb-1" />
              <span className="text-[10px] text-center px-2">Imagen no disponible</span>
            </div>
          ) : (
            <Image
              src={video.thumbnail}
              alt={video.title}
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-200"
              sizes="(max-width: 640px) 42vw, 168px"
              unoptimized
              onError={() => setImageError(true)}
            />
          )}
          <span className="absolute bottom-1 right-1 bg-black/80 text-white text-xs px-1 rounded font-medium">
            {video.duration}
          </span>
        </div>
        <div className="flex flex-col min-w-0">
          <h3 className="text-[13px] sm:text-sm font-medium leading-snug line-clamp-2">{video.title}</h3>
          <span className="text-xs text-text-secondary mt-1 line-clamp-1">{video.channel.name}</span>
          <span className="text-xs text-text-secondary line-clamp-1">
            {video.views} · {video.uploadedAt}
          </span>
        </div>
      </Link>
    );
  }

  return (
    <div className="group">
      <Link href={`/watch?v=${video.id}`}>
        <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-surface">
          {imageError ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-surface-hover text-text-secondary">
              <ImageOff size={32} className="mb-2" />
              <span className="text-xs text-center px-4">Imagen no disponible</span>
            </div>
          ) : (
            <Image
              src={video.thumbnail}
              alt={video.title}
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-200"
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              unoptimized
              onError={() => setImageError(true)}
            />
          )}
          <span className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1.5 py-0.5 rounded font-medium">
            {video.duration}
          </span>
        </div>
      </Link>
      <div className="flex gap-3 mt-2.5 sm:mt-3">
        <Link href={`/channel/${video.channel.id}`} className="shrink-0">
          {avatarError ? (
            <div className="w-9 h-9 rounded-full bg-surface-hover flex items-center justify-center">
              <ImageOff size={16} className="text-text-secondary" />
            </div>
          ) : (
            <Image
              src={video.channel.avatar}
              alt={video.channel.name}
              width={36}
              height={36}
              className="rounded-full"
              unoptimized
              onError={() => setAvatarError(true)}
            />
          )}
        </Link>
        <div className="min-w-0">
          <Link href={`/watch?v=${video.id}`}>
            <h3 className="text-sm font-medium leading-snug line-clamp-2 hover:text-foreground">{video.title}</h3>
          </Link>
          <div className="flex items-center gap-1 mt-1 min-w-0">
            {video.plataforma?.urlImg && (
              <Image
                src={video.plataforma.urlImg}
                alt=""
                width={14}
                height={14}
                className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
                unoptimized
              />
            )}
            <Link
              href={`/channel/${video.channel.id}`}
              className="text-xs text-text-secondary hover:text-foreground transition-colors line-clamp-1"
            >
              {video.channel.name}
            </Link>
            {video.channel.verified && <CheckCircle2 size={12} className="text-text-secondary shrink-0" />}
          </div>
          <p className="text-xs text-text-secondary line-clamp-1">
            {video.views} · {video.uploadedAt}
          </p>
        </div>
      </div>
    </div>
  );
}
