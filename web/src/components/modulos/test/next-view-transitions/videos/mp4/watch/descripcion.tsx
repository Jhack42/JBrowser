"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import * as linkify from "linkifyjs";
import { getApiUrl } from "@/lib/config";
import { parseVideoTimestamp } from "@/lib/video-chapters";

type MusicTrack = {
  id: string;
  title: string;
  artist: string;
  album?: string;
  image?: string;
};

type MediaReference = {
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
  href?: string;
};

type LinkPreview = {
  url: string;
  domain: string;
  title: string;
  description: string | null;
  image: string | null;
  siteName: string | null;
  favicon: string | null;
  canonicalUrl?: string | null;
};

type LinkPreviewState =
  | { status: "loading" }
  | { status: "loaded"; preview: LinkPreview }
  | { status: "unavailable" };

type VideoDescriptionProps = {
  text?: string | null;
  source?: any;
  views?: string | number | null;
  uploadedAt?: string | null;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onTimestampClick?: (seconds: number) => void;
};

const COLLAPSED_LINES = 3;
const LINE_HEIGHT_PX = 20;
const COLLAPSED_MAX_HEIGHT = COLLAPSED_LINES * LINE_HEIGHT_PX;
const SPECIAL_TOKEN_PATTERN = /(#[\p{L}\p{N}_]+|@[\p{L}\p{N}_]+)/gu;
const LINK_COLOR = "#3ea6ff";
const LINK_PREVIEWS_STORAGE_KEY = "yt_link_previews_enabled";

function normalizePreviewUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) return null;
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function isSafeExternalUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
  } catch {
    return false;
  }
}

function LinkPreviewCard({ preview }: { preview: LinkPreview }) {
  const assetUrl = (url: string) =>
    `${getApiUrl()}/public/link-preview/asset?url=${encodeURIComponent(url)}`;

  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noreferrer noopener"
      onClick={(event) => event.stopPropagation()}
      data-link-preview
      className="my-3 block max-w-lg overflow-hidden rounded-xl border border-white/10 bg-black/25 transition-colors hover:bg-black/35"
    >
      {isSafeExternalUrl(preview.image) && (
        <Image
          src={assetUrl(preview.image)}
          alt=""
          width={640}
          height={360}
          unoptimized
          loading="lazy"
          className="max-h-64 w-full bg-black/20 object-cover"
        />
      )}
      <div className="p-3">
        <p className="line-clamp-2 text-sm font-semibold text-white">{preview.title || preview.domain}</p>
        {preview.description && (
          <p className="mt-1 line-clamp-3 text-xs leading-5 text-white/70">{preview.description}</p>
        )}
        <span className="mt-2 flex min-w-0 items-center gap-1.5 text-xs text-[#3ea6ff]">
          {isSafeExternalUrl(preview.favicon) && (
            <Image src={assetUrl(preview.favicon)} alt="" width={16} height={16} unoptimized loading="lazy" className="h-4 w-4 shrink-0 rounded-sm" />
          )}
          <span className="truncate">{preview.siteName || preview.domain}</span>
          <span className="truncate text-white/50">{preview.url}</span>
        </span>
      </div>
    </a>
  );
}

function mentionToHref(mention: string) {
  return `/@${mention}`;
}

function parseSpecialTokens(text: string, keyPrefix: string): ReactNode[] {
  const segments: ReactNode[] = [];
  let lastIndex = 0;

  for (const match of text.matchAll(SPECIAL_TOKEN_PATTERN)) {
    const token = match[0];
    const start = match.index ?? 0;

    if (start > lastIndex) {
      segments.push(text.slice(lastIndex, start));
    }

    if (token.startsWith("#")) {
      const hashtag = token.slice(1);
      segments.push(
        <Link
          key={`${keyPrefix}-hashtag-${start}`}
          href={`/hashtag/${encodeURIComponent(hashtag)}`}
          onClick={(e) => e.stopPropagation()}
          className="text-[#3ea6ff] hover:underline"
          style={{ color: LINK_COLOR }}
        >
          {token}
        </Link>,
      );
    } else {
      const mention = token.slice(1);
      segments.push(
        <Link
          key={`${keyPrefix}-mention-${start}`}
          href={mentionToHref(mention)}
          onClick={(e) => e.stopPropagation()}
          className="text-[#3ea6ff] hover:underline"
          style={{ color: LINK_COLOR }}
        >
          {token}
        </Link>,
      );
    }

    lastIndex = start + token.length;
  }

  if (lastIndex < text.length) {
    segments.push(text.slice(lastIndex));
  }

  return segments;
}

function parseDescriptionContent(
  text: string,
  onTimestampClick?: (seconds: number) => void,
  previews: Record<string, LinkPreviewState> = {},
): ReactNode[] {
  const normalized = text.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  return lines.flatMap((line, lineIndex) => {
    const segments: ReactNode[] = [];
    const timestampMatch = line.match(/^([\s\p{P}\p{S}\p{C}]*)(\d+:\d{2}(?::\d{2})?)(.*)$/u);
    let remainingLine = line;

    if (timestampMatch) {
      const [, leadingText, timestamp, trailingText] = timestampMatch;
      const seconds = parseVideoTimestamp(timestamp);
      if (seconds !== null) {
        segments.push(leadingText);
        segments.push(
          <button
            key={`timestamp-${lineIndex}`}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onTimestampClick?.(seconds);
            }}
            className="text-[#3ea6ff] hover:underline"
            style={{ color: LINK_COLOR }}
            aria-label={`Ir a ${timestamp}`}
          >
            {timestamp}
          </button>,
        );
        remainingLine = trailingText;
      }
    }

    const urlMatches = linkify.find(remainingLine, "url");
    let lastIndex = 0;

    for (const match of urlMatches) {
      if (match.start > lastIndex) {
        segments.push(...parseSpecialTokens(remainingLine.slice(lastIndex, match.start), `line-${lineIndex}-text-${lastIndex}`));
      }

      const previewUrl = normalizePreviewUrl(match.href);
      const previewState = previewUrl ? previews[previewUrl] : undefined;
      const domain = previewUrl ? new URL(previewUrl).hostname.replace(/^www\./, "") : "";
      const previewCard = previewState?.status === "loading" ? (
        <div role="status" data-link-preview className="my-2 block w-full max-w-lg animate-pulse rounded-xl border border-white/10 bg-black/20 p-3 text-xs text-white/60">
          Cargando vista previa…
        </div>
      ) : previewState?.status === "loaded" ? (
        <LinkPreviewCard preview={{ ...previewState.preview, url: match.href }} />
      ) : previewState?.status === "unavailable" && previewUrl ? (
        <LinkPreviewCard
          preview={{
            url: match.href,
            domain,
            title: domain,
            description: null,
            image: null,
            siteName: null,
            favicon: null,
          }}
        />
      ) : null;

      segments.push(
        <span key={`url-${lineIndex}-${match.start}`} className="flex w-full max-w-lg flex-col">
          <a
            href={match.href}
            target="_blank"
            rel="noreferrer noopener"
            onClick={(e) => e.stopPropagation()}
            className="break-all text-[#3ea6ff] hover:underline"
            style={{ color: LINK_COLOR }}
          >
            {match.value}
          </a>
          {previewCard}
        </span>,
      );

      lastIndex = match.end;
    }

    if (lastIndex < remainingLine.length) {
      segments.push(...parseSpecialTokens(remainingLine.slice(lastIndex), `line-${lineIndex}-tail-${lastIndex}`));
    }

    if (lineIndex < lines.length - 1) {
      segments.push(<br key={`br-${lineIndex}`} />);
    }

    return segments;
  });
}

function extractMusicTracks(source: any): MusicTrack[] {
  const candidates = [
    source?.video?.musicTracks,
    source?.video?.music_tracks,
    source?.video?.music,
    source?.musicTracks,
    source?.music_tracks,
    source?.music,
  ];

  for (const candidate of candidates) {
    if (!Array.isArray(candidate)) continue;

    return candidate
      .map((track: any, index: number): MusicTrack | null => {
        const title = track?.title ?? track?.nombre ?? track?.song ?? track?.trackTitle;
        const artist = track?.artist ?? track?.artista ?? track?.author ?? track?.trackArtist;
        if (!title || !artist) return null;

        return {
          id: String(track?.id ?? track?.musicId ?? `${title}-${artist}-${index}`),
          title: String(title),
          artist: String(artist),
          album: track?.album ? String(track.album) : undefined,
          image: track?.image ? String(track.image) : track?.thumbnail ? String(track.thumbnail) : undefined,
        };
      })
      .filter((track: MusicTrack | null): track is MusicTrack => track !== null);
  }

  return [];
}

function extractMediaReferences(source: any, type: "movie" | "series"): MediaReference[] {
  const candidates =
    type === "movie"
      ? [
          source?.video?.relatedMovies,
          source?.video?.related_movies,
          source?.video?.movies,
          source?.video?.peliculas,
          source?.relatedMovies,
          source?.related_movies,
          source?.movies,
          source?.peliculas,
        ]
      : [
          source?.video?.relatedSeries,
          source?.video?.related_series,
          source?.video?.series,
          source?.relatedSeries,
          source?.related_series,
          source?.series,
        ];

  for (const candidate of candidates) {
    if (!Array.isArray(candidate)) continue;

    return candidate
      .map((item: any, index: number): MediaReference | null => {
        const title = item?.title ?? item?.titulo ?? item?.name ?? item?.nombre;
        if (!title) return null;

        const subtitleParts = [
          item?.year ?? item?.anio,
          item?.genre ?? item?.genero,
          item?.seasonNumber ? `T${item.seasonNumber}` : null,
          item?.episodeNumber ? `E${item.episodeNumber}` : null,
        ].filter(Boolean);

        const href =
          item?.href ??
          item?.url ??
          item?.link ??
          (item?.slug ? `/${type === "movie" ? "pelicula" : "series"}/${item.slug}` : undefined) ??
          (item?.id ? `/${type === "movie" ? "pelicula" : "series"}/${item.id}` : undefined);

        return {
          id: String(item?.id ?? item?.slug ?? `${title}-${index}`),
          title: String(title),
          subtitle: subtitleParts.length > 0 ? subtitleParts.join(" • ") : undefined,
          image:
            item?.image ??
            item?.poster ??
            item?.posterUrl ??
            item?.thumbnail ??
            item?.thumbnailUrl ??
            undefined,
          href: href ? String(href) : undefined,
        };
      })
      .filter((item: MediaReference | null): item is MediaReference => item !== null);
  }

  return [];
}

function MediaReferenceCard({ item }: { item: MediaReference }) {
  const content = (
    <>
      {item.image ? (
        <Image
          src={item.image}
          alt={item.title}
          width={44}
          height={44}
          className="h-11 w-11 rounded-lg object-cover"
        />
      ) : (
        <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 text-xs text-white/60">
          {item.title.slice(0, 1).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{item.title}</p>
        {item.subtitle && <p className="truncate text-xs text-white/70">{item.subtitle}</p>}
      </div>
    </>
  );

  if (!item.href) {
    return <div className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2">{content}</div>;
  }

  const isExternal = item.href.startsWith("http://") || item.href.startsWith("https://");

  if (isExternal) {
    return (
      <a
        href={item.href}
        target="_blank"
        rel="noreferrer noopener"
        className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2 transition-colors hover:bg-black/30"
        onClick={(e) => e.stopPropagation()}
      >
        {content}
      </a>
    );
  }

  return (
    <Link
      href={item.href}
      className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2 transition-colors hover:bg-black/30"
      onClick={(e) => e.stopPropagation()}
    >
      {content}
    </Link>
  );
}

export default function VideoDescription({ text, source, views, uploadedAt, expanded: initialExpanded, onExpandedChange, onTimestampClick }: VideoDescriptionProps) {
  const descriptionText = typeof text === "string" ? text : "";
  const musicTracks = useMemo(() => extractMusicTracks(source), [source]);
  const relatedMovies = useMemo(() => extractMediaReferences(source, "movie"), [source]);
  const relatedSeries = useMemo(() => extractMediaReferences(source, "series"), [source]);
  const previewUrls = useMemo(
    () => [...new Set(linkify.find(descriptionText, "url").map((match) => normalizePreviewUrl(match.href)).filter((url): url is string => url !== null))],
    [descriptionText],
  );
  const [linkPreviews, setLinkPreviews] = useState<Record<string, LinkPreviewState>>({});
  const parsedDescription = useMemo(
    () => parseDescriptionContent(descriptionText, onTimestampClick, linkPreviews),
    [descriptionText, linkPreviews, onTimestampClick],
  );
  const contentRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(initialExpanded ?? false);
  const [canExpand, setCanExpand] = useState(false);
  const [collapsedHeight, setCollapsedHeight] = useState(COLLAPSED_MAX_HEIGHT);
  const [linkPreviewsEnabled, setLinkPreviewsEnabled] = useState(true);
  const [previewPreferenceLoaded, setPreviewPreferenceLoaded] = useState(false);

  useEffect(() => {
    setExpanded(initialExpanded ?? false);
  }, [descriptionText]);

  useEffect(() => {
    try {
      setLinkPreviewsEnabled(localStorage.getItem(LINK_PREVIEWS_STORAGE_KEY) !== "false");
    } catch (error) {
      console.warn("No se pudo leer la preferencia de vistas previas", error);
    } finally {
      setPreviewPreferenceLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!previewPreferenceLoaded) return;
    if (!linkPreviewsEnabled || previewUrls.length === 0) {
      setLinkPreviews({});
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    setLinkPreviews(Object.fromEntries(previewUrls.map((url) => [url, { status: "loading" as const }])));

    previewUrls.forEach(async (url) => {
      try {
        const response = await fetch(`${getApiUrl()}/public/link-preview`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Preview request failed: ${response.status}`);
        const result = await response.json() as { success?: boolean; data?: LinkPreview };
        const preview = result.data;
        if (!result.success || !preview) throw new Error("Preview metadata unavailable");
        if (!isSafeExternalUrl(preview.url)) throw new Error("Invalid preview URL");
        if (cancelled) return;
        setLinkPreviews((current) => ({ ...current, [url]: { status: "loaded", preview } }));
      } catch {
        if (!cancelled) {
          setLinkPreviews((current) => ({ ...current, [url]: { status: "unavailable" } }));
        }
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [linkPreviewsEnabled, previewPreferenceLoaded, previewUrls]);

  useEffect(() => {
    const content = contentRef.current;
    if (!content) return;

    const updateExpandableState = () => {
      let nextCollapsedHeight = COLLAPSED_MAX_HEIGHT;
      const contentTop = content.getBoundingClientRect().top;

      content.querySelectorAll<HTMLElement>("[data-link-preview]").forEach((preview) => {
        const marginBottom = Number.parseFloat(window.getComputedStyle(preview).marginBottom) || 0;
        const previewBottom = preview.getBoundingClientRect().bottom - contentTop + marginBottom;
        nextCollapsedHeight = Math.max(nextCollapsedHeight, previewBottom);
      });

      setCollapsedHeight(nextCollapsedHeight);
      setCanExpand(content.scrollHeight > nextCollapsedHeight + 1);
    };

    updateExpandableState();
    window.addEventListener("resize", updateExpandableState);
    return () => window.removeEventListener("resize", updateExpandableState);
  }, [descriptionText, musicTracks.length, relatedMovies.length, relatedSeries.length, expanded, linkPreviews]);

  const toggle = () => {
    if (!canExpand) return;
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);
    onExpandedChange?.(nextExpanded);
  };

  const toggleLinkPreviews = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    const enabled = !linkPreviewsEnabled;
    setLinkPreviewsEnabled(enabled);
    try {
      localStorage.setItem(LINK_PREVIEWS_STORAGE_KEY, String(enabled));
    } catch (error) {
      console.warn("No se pudo guardar la preferencia de vistas previas", error);
    }
  };

  const isCollapsedInteractive = canExpand && !expanded;

  return (
    <div
      className={`mt-4 rounded-none sm:rounded-xl p-3 transition-colors ${!expanded ? "bg-surface-hover hover:bg-[#3f0000]" : "bg-surface-hover"} ${isCollapsedInteractive ? "cursor-pointer" : "cursor-default"}`}
      onClick={isCollapsedInteractive ? toggle : undefined}
      role={isCollapsedInteractive ? "button" : undefined}
      tabIndex={isCollapsedInteractive ? 0 : -1}
      onKeyDown={(e) => {
        if (!isCollapsedInteractive) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggle();
        }
      }}
      aria-expanded={canExpand ? expanded : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-2 text-sm font-medium">
          <span>{views}</span>
          <span>{uploadedAt}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-white/75">Vistas previas</span>
          <button
            type="button"
            role="switch"
            aria-checked={linkPreviewsEnabled}
            aria-label={linkPreviewsEnabled ? "Desactivar vistas previas de enlaces" : "Activar vistas previas de enlaces"}
            title={linkPreviewsEnabled ? "Vistas previas activadas" : "Vistas previas desactivadas"}
            onClick={toggleLinkPreviews}
            className="relative h-5 w-9 rounded-full bg-white/20 transition-colors duration-200 hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3ea6ff] focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            <span
              aria-hidden="true"
              className={`absolute inset-0 rounded-full transition-colors duration-200 ${
                linkPreviewsEnabled ? "bg-white/90" : "bg-black/40"
              }`}
            />
            <span
              aria-hidden="true"
              className={`absolute left-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full shadow-md transition-all duration-200 ${
                linkPreviewsEnabled ? "translate-x-4 bg-black" : "translate-x-0 bg-white"
              }`}
            >
              {linkPreviewsEnabled ? (
                <Eye className="h-2.5 w-2.5 text-white" />
              ) : (
                <EyeOff className="h-2.5 w-2.5 text-black" />
              )}
            </span>
          </button>
        </div>
      </div>

      <div
        ref={contentRef}
        className="mt-2 overflow-hidden text-sm leading-5"
        style={{ maxHeight: expanded ? "none" : `${collapsedHeight}px` }}
      >
        <div className="whitespace-pre-wrap break-words">
          {parsedDescription}
        </div>
      </div>

      {musicTracks.length > 0 && (
        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">Musica</p>
          <div className="mt-2 space-y-2">
            {musicTracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center gap-3 rounded-xl bg-black/20 px-3 py-2"
                onClick={(e) => e.stopPropagation()}
              >
                {track.image ? (
                  <Image
                    src={track.image}
                    alt={track.title}
                    width={44}
                    height={44}
                    className="h-11 w-11 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white/10 text-xs text-white/60">
                    ♪
                  </div>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{track.title}</p>
                  <p className="truncate text-xs text-white/70">{track.artist}</p>
                  {track.album && <p className="truncate text-xs text-white/50">{track.album}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {relatedSeries.length > 0 && (
        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">Series relacionadas</p>
          <div className="mt-2 space-y-2">
            {relatedSeries.map((item) => (
              <MediaReferenceCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      )}

      {relatedMovies.length > 0 && (
        <div className="mt-4 border-t border-white/10 pt-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/70">Peliculas relacionadas</p>
          <div className="mt-2 space-y-2">
            {relatedMovies.map((item) => (
              <MediaReferenceCard key={item.id} item={item} />
            ))}
          </div>
        </div>
      )}

      {canExpand && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          className="mt-2 text-sm font-medium hover:text-text-secondary transition-colors"
        >
          {expanded ? "Mostrar menos" : "...más"}
        </button>
      )}
    </div>
  );
}
