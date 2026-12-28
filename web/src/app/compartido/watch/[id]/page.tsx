import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getVideoFromAPI } from "@/lib/data";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ id: string }>;
};

function trimDescription(value?: string | null, maxLength: number = 180) {
  const normalized = (value || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "Mira este video.";
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

function toAbsoluteUrl(url: string | undefined | null, origin: string) {
  if (!url) return undefined;
  try {
    return new URL(url, origin).toString();
  } catch {
    return undefined;
  }
}

async function getSiteOrigin() {
  const envSiteUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_APP_URL;

  if (envSiteUrl) {
    try {
      return new URL(envSiteUrl).origin;
    } catch {
      // fall through
    }
  }

  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3000";
  const proto = requestHeaders.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function isPreviewBot(userAgent: string | null) {
  if (!userAgent) return false;

  const normalized = userAgent.toLowerCase();
  return [
    "whatsapp",
    "facebookexternalhit",
    "meta-externalagent",
    "meta-externalfetcher",
    "twitterbot",
    "xbot",
    "telegrambot",
    "discordbot",
    "linkedinbot",
    "slackbot",
    "skypeuripreview",
    "googlebot",
    "bingbot",
    "crawler",
    "spider",
    "bot",
  ].some((token) => normalized.includes(token));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const origin = await getSiteOrigin();
  const shareUrl = `${origin}/compartido/watch/${id}`;
  const watchUrl = `${origin}/watch?v=${encodeURIComponent(id)}`;
  const data = await getVideoFromAPI(id);

  if (!data?.video) {
    return {
      title: "Video",
      description: "Mira este video.",
      alternates: { canonical: watchUrl },
      robots: { index: false, follow: true },
      openGraph: {
        title: "Video",
        description: "Mira este video.",
        url: shareUrl,
        type: "video.other",
      },
      twitter: {
        card: "summary_large_image",
        title: "Video",
        description: "Mira este video.",
      },
    };
  }

  const title = data.video.title || "Video";
  const description = trimDescription(data.video.description);
  const imageUrl = toAbsoluteUrl(data.video.thumbnailUrl, origin);
  const videoUrl = toAbsoluteUrl(data.video.streamUrl, origin);
  const channelName = data.channel?.name;

  return {
    title,
    description,
    alternates: { canonical: watchUrl },
    robots: { index: false, follow: true },
    openGraph: {
      title,
      description,
      url: shareUrl,
      siteName: channelName || "Video",
      type: "video.other",
      images: imageUrl
        ? [
            {
              url: imageUrl,
              width: 1200,
              height: 630,
              alt: title,
            },
          ]
        : undefined,
      videos: videoUrl
        ? [
            {
              url: videoUrl,
              secureUrl: videoUrl.startsWith("https://") ? videoUrl : undefined,
              type: "video/mp4",
            },
          ]
        : undefined,
    },
    twitter: {
      card: imageUrl ? "summary_large_image" : "summary",
      title,
      description,
      images: imageUrl ? [imageUrl] : undefined,
    },
  };
}

export default async function SharedWatchPage({ params }: PageProps) {
  const { id } = await params;
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent");
  const data = await getVideoFromAPI(id);

  if (!data?.video) {
    return (
      <main className="min-h-screen bg-background px-6 py-16 text-foreground">
        <div className="mx-auto max-w-2xl rounded-3xl border border-border bg-surface p-8 text-center">
          <h1 className="text-2xl font-semibold">Video no disponible</h1>
          <p className="mt-3 text-sm text-text-secondary">No se pudo cargar el contenido compartido.</p>
          <Link
            href="/"
            className="mt-6 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black transition-colors hover:bg-gray-200"
          >
            Ir al inicio
          </Link>
        </div>
      </main>
    );
  }

  const { video, channel } = data;
  const watchHref = `/watch?v=${encodeURIComponent(id)}`;

  if (!isPreviewBot(userAgent)) {
    redirect(watchHref);
  }

  return (
    <main className="min-h-screen bg-background px-4 py-10 text-foreground sm:px-6">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-[28px] border border-border bg-surface shadow-2xl">
        <div className="relative aspect-video bg-black">
          {video.thumbnailUrl ? (
            <Image
              src={video.thumbnailUrl}
              alt={video.title}
              fill
              priority
              unoptimized
              className="object-cover"
            />
          ) : null}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/90 shadow-lg">
              <div className="ml-1 h-0 w-0 border-y-[12px] border-y-transparent border-l-[20px] border-l-black" />
            </div>
          </div>
          <div className="absolute bottom-4 right-4 rounded-md bg-black/80 px-2 py-1 text-xs font-medium text-white">
            {video.duration}
          </div>
        </div>

        <div className="p-6 sm:p-8">
          <p className="text-xs font-medium uppercase tracking-[0.24em] text-text-secondary">Compartido</p>
          <h1 className="mt-3 text-2xl font-semibold sm:text-3xl">{video.title}</h1>
          <p className="mt-3 text-sm leading-6 text-text-secondary">{trimDescription(video.description, 260)}</p>

          <div className="mt-5 flex items-center gap-3">
            <div className="relative h-11 w-11 overflow-hidden rounded-full bg-surface-hover">
              <Image
                src={channel?.avatarUrl || "https://api.dicebear.com/9.x/initials/svg?seed=CH&backgroundColor=ff0000"}
                alt={channel?.name || "Canal"}
                fill
                unoptimized
                className="object-cover"
              />
            </div>
            <div>
              <p className="text-sm font-medium">{channel?.name || "Canal"}</p>
              <p className="text-xs text-text-secondary">{video.views} • {video.uploadedAt}</p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href={watchHref}
              className="inline-flex rounded-full bg-white px-5 py-3 text-sm font-medium text-black transition-colors hover:bg-gray-200"
            >
              Ver video
            </Link>
            <Link
              href="/"
              className="inline-flex rounded-full bg-surface-hover px-5 py-3 text-sm font-medium text-foreground transition-colors hover:bg-[#353535]"
            >
              Ir al inicio
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
