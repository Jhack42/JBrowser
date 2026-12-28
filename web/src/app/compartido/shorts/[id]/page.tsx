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

function trimDescription(value?: string | null, maxLength: number = 160) {
  const normalized = (value || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "Mira este short.";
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

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const origin = await getSiteOrigin();
  const shareUrl = `${origin}/compartido/shorts/${id}`;
  const shortUrl = `${origin}/shorts/${id}`;
  const data = await getVideoFromAPI(id);

  if (!data?.video) {
    return {
      title: "Short",
      description: "Mira este short.",
      alternates: { canonical: shortUrl },
      robots: { index: false, follow: true },
      openGraph: {
        title: "Short",
        description: "Mira este short.",
        url: shareUrl,
        type: "video.other",
      },
      twitter: {
        card: "summary_large_image",
        title: "Short",
        description: "Mira este short.",
      },
    };
  }

  const title = data.video.title || "Short";
  const description = trimDescription(data.video.description);
  const imageUrl = toAbsoluteUrl(data.video.thumbnailUrl, origin);
  const videoUrl = toAbsoluteUrl(data.video.streamUrl, origin);
  const channelName = data.channel?.name;

  return {
    title,
    description,
    alternates: { canonical: shortUrl },
    robots: { index: false, follow: true },
    openGraph: {
      title,
      description,
      url: shareUrl,
      siteName: channelName || "Short",
      type: "video.other",
      images: imageUrl
        ? [
            {
              url: imageUrl,
              width: 1080,
              height: 1920,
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

export default async function SharedShortPage({ params }: PageProps) {
  const { id } = await params;
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent");
  const data = await getVideoFromAPI(id);

  if (!data?.video) {
    return (
      <main className="min-h-screen bg-black px-6 py-16 text-white">
        <div className="mx-auto max-w-2xl rounded-3xl border border-white/10 bg-white/[0.04] p-8 text-center">
          <h1 className="text-2xl font-semibold">Short no disponible</h1>
          <p className="mt-3 text-sm text-white/65">No se pudo cargar el contenido compartido.</p>
          <Link
            href="/shorts"
            className="mt-6 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black transition-colors hover:bg-white/85"
          >
            Ver shorts
          </Link>
        </div>
      </main>
    );
  }

  const { video, channel } = data;
  const shortHref = `/shorts/${id}`;

  if (!isPreviewBot(userAgent)) {
    redirect(shortHref);
  }

  return (
    <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.04] shadow-2xl">
        <div className="relative mx-auto aspect-[9/16] max-h-[70vh] w-full bg-black">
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
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/90 shadow-lg">
              <div className="ml-1 h-0 w-0 border-y-[12px] border-y-transparent border-l-[20px] border-l-black" />
            </div>
          </div>
        </div>

        <div className="p-6">
          <p className="text-xs font-medium uppercase tracking-[0.24em] text-white/50">Compartido</p>
          <h1 className="mt-3 text-xl font-semibold">{video.title}</h1>
          <p className="mt-3 text-sm leading-6 text-white/70">{trimDescription(video.description, 220)}</p>

          <div className="mt-5 flex items-center gap-3">
            <div className="relative h-11 w-11 overflow-hidden rounded-full bg-white/10">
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
              <p className="text-xs text-white/55">{video.views} • {video.uploadedAt}</p>
            </div>
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href={shortHref}
              className="inline-flex rounded-full bg-white px-5 py-3 text-sm font-medium text-black transition-colors hover:bg-white/85"
            >
              Ver short
            </Link>
            <Link
              href="/shorts"
              className="inline-flex rounded-full bg-white/10 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-white/15"
            >
              Ir a shorts
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
