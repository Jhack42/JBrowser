
"use client";

import { use, useEffect, useMemo, useState } from "react";
import type { MouseEvent } from "react";

import Link from "next/link";
import Image from "next/image";
import { Link as TransitionLink } from "next-view-transitions";
import { useRouter } from "next/navigation";

import {
  ListVideo,
  Loader2,
  Play,
  Shuffle,
  X,
  MoreVertical,
  Video,
  Clapperboard,
  Pencil,
  Plus,
  Share2,
  UserCircle,
  GripVertical,
  ChevronDown,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { config, normalizeMinioUrl } from "@/lib/config";

// ==================================================
// TYPES
// ==================================================

interface PlaylistVideo {
  videoSlug: string;
  titulo: string;
  duracionSegundos: number;
  nOrden: number;
  canalNombre: string;
  canalSlug: string;
  thumbnailUrl: string | null;
}

interface Playlist {
  id: number;
  nombre: string;
  descripcion: string | null;
  slug: string;
  privacidad: string;
  canalNombre: string;
  canalSlug: string;
  totalVideos: number;
  esPropietario?: boolean;
}

interface PlaylistResponse {
  success: boolean;
  playlist?: Playlist;
  videos?: PlaylistVideo[];
  message?: string;
}

interface PlaylistSearchParams {
  list?: string;
}

type FilterType = "all" | "videos" | "shorts";

type SortMode = "manual" | "title" | "title-desc";

// ==================================================
// HELPERS
// ==================================================

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`;
  }

  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
}

function getThumbnail(url: string | null): string | null {
  if (!url) return null;

  return normalizeMinioUrl(url) ?? url;
}

// ==================================================
// COMPONENT
// ==================================================

export default function PlaylistPage({
  searchParams,
}: {
  searchParams: Promise<PlaylistSearchParams>;
}) {
  const { list } = use(searchParams);

  const router = useRouter();

  const {
    activeChannel,
    isLoggedIn,
    isLoading: authLoading,
  } = useAuth();

  // ------------------------------------------------
  // STATES
  // ------------------------------------------------

  const [playlist, setPlaylist] = useState<Playlist | null>(null);

  const [videos, setVideos] = useState<PlaylistVideo[]>([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [filter, setFilter] = useState<FilterType>("all");

  const [sortMode, setSortMode] = useState<SortMode>("manual");

  const [showUnavailableNotice, setShowUnavailableNotice] = useState(true);

  // ------------------------------------------------
  // PLAYLIST OWNERSHIP
  // ------------------------------------------------

  const isPlaylistOwner = !!(
    playlist?.esPropietario
    || (
      activeChannel
      && playlist?.canalSlug
      && playlist.canalSlug === activeChannel.id
    )
  );

  // ------------------------------------------------
  // OWNER ACTIONS
  // ------------------------------------------------

  // Acciones pendientes de conectar con tu lógica.

  const handleOwnerAction = (
    action: "add" | "edit" | "share" | "more"
  ) => {
    console.info(`Playlist owner action: ${action}`);
  };

  // ==================================================
  // LOAD PLAYLIST
  // ==================================================

  useEffect(() => {
    if (authLoading) return;

    if (!list) {
      setError("No se especificó una playlist.");
      setLoading(false);
      return;
    }

    if (list === "LL" && !isLoggedIn) {
      router.push("/login");
      return;
    }

    const channelId = activeChannel?.canalId;

    if (list === "LL" && !channelId) {
      setPlaylist(null);
      setVideos([]);
      setError("Selecciona un canal para ver los videos que te gustan.");
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    let cancelled = false;

    setLoading(true);
    setError("");

    const loadPlaylist = async () => {
      try {
        const isLikedVideos = list === "LL";

        const url = isLikedVideos
          ? `${config.apiUrl}/canales/${channelId}/likes`
          : `${config.apiUrl}/public/playlists/${encodeURIComponent(list)}`;

        const response = await fetch(url, {
          credentials: isLikedVideos ? "include" : undefined,
          signal: controller.signal,
        });

        const data = await response.json() as PlaylistResponse;

        if (!response.ok || !data.success || !data.playlist) {
          throw new Error(
            data.message || "No se pudo cargar la playlist."
          );
        }

        if (cancelled) return;

        setPlaylist(data.playlist);
        setVideos(data.videos ?? []);

        // Restablecer controles al cargar otra playlist.
        setFilter("all");
        setSortMode("manual");
        setShowUnavailableNotice(true);

      } catch (loadError) {
        if (
          cancelled ||
          (
            loadError instanceof DOMException &&
            loadError.name === "AbortError"
          )
        ) {
          return;
        }

        setError(
          loadError instanceof Error
            ? loadError.message
            : "No se pudo cargar la playlist."
        );

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void loadPlaylist();

    return () => {
      cancelled = true;
      controller.abort();
    };

  }, [
    activeChannel?.canalId,
    authLoading,
    isLoggedIn,
    list,
    router,
  ]);

  // ==================================================
  // FILTER AND SORT VIDEOS
  // ==================================================

  const displayedVideos = useMemo(() => {
    const result = videos
      .map((video, index) => ({
        video,
        index,
      }))
      .filter(({ video }) => {
        if (filter === "shorts") {
          return video.duracionSegundos <= 60;
        }

        if (filter === "videos") {
          return video.duracionSegundos > 60;
        }

        return true;
      });

    // Alphabetical order.
    if (sortMode === "title") {
      result.sort((a, b) =>
        a.video.titulo.localeCompare(
          b.video.titulo,
          "es"
        )
      );
    }

    // Reverse alphabetical order.
    if (sortMode === "title-desc") {
      result.sort((a, b) =>
        b.video.titulo.localeCompare(
          a.video.titulo,
          "es"
        )
      );
    }

    // Manual preserves the API order.
    return result;

  }, [videos, filter, sortMode]);

  // ==================================================
  // PLAYBACK
  // ==================================================

  const firstVideo = videos[0];

  const getWatchHref = (index: number) => {
    const video = videos[index];

    return (
      `/watch?v=${encodeURIComponent(video.videoSlug)}` +
      `&list=${encodeURIComponent(list ?? "")}` +
      `&index=${index + 1}`
    );
  };

  const playHref = firstVideo
    ? getWatchHref(0)
    : null;

  const handlePlayAll = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    const firstCard = document.querySelector<HTMLElement>(
      '[data-playlist-first-video="true"] [data-video-transition-target]'
    );

    if (firstCard) {
      firstCard.style.viewTransitionName = "watch-video-player";
    }
  };

  const handleShuffle = () => {
    if (videos.length === 0) return;

    const randomIndex = Math.floor(
      Math.random() * videos.length
    );

    router.push(getWatchHref(randomIndex));
  };

  // ==================================================
  // LOADING
  // ==================================================

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2
          className="animate-spin text-text-secondary"
          size={32}
        />
      </div>
    );
  }

  // ==================================================
  // ERROR
  // ==================================================

  if (error || !playlist) {
    return (
      <div className="
        mx-auto flex min-h-[50vh] max-w-3xl
        flex-col items-center justify-center
        gap-3 px-4 text-center
      ">
        <ListVideo
          size={40}
          className="text-text-secondary"
        />

        <p className="text-text-secondary">
          {error || "No se encontró la playlist."}
        </p>

        {list !== "LL" && (
          <Link
            href="/feed/playlists"
            className="text-sm text-blue-400 hover:underline"
          >
            Volver a tus playlists
          </Link>
        )}
      </div>
    );
  }

  // ==================================================
  // PLAYLIST DATA
  // ==================================================

  const cover = getThumbnail(
    videos[0]?.thumbnailUrl ?? null
  );

  const totalVideos = playlist.totalVideos ?? videos.length;

  // ==================================================
  // MAIN UI
  // ==================================================

  return (
    <main className="
      mx-auto w-full max-w-[1800px]
      px-4 py-5 sm:px-6 lg:px-8
    ">

      <div className="
        grid grid-cols-1 items-start gap-6
        lg:grid-cols-[330px_minmax(0,1fr)]
        lg:gap-9
      ">

        {/* ==========================================
            LEFT: PLAYLIST SIDEBAR
        ========================================== */}

        <aside className="
          relative isolate min-w-0 overflow-hidden
          rounded-2xl border border-border
          bg-[#202127]
          lg:sticky lg:top-20
        ">

          {/* Background blurred thumbnail */}

          {cover && (
            <div className="pointer-events-none absolute inset-0 -z-10">
              <Image
                src={cover}
                alt=""
                fill
                sizes="330px"
                className="
                  scale-110 object-cover
                  opacity-40 blur-3xl
                "
                aria-hidden="true"
              />
            </div>
          )}

          {/* Dark gradient */}

          <div className="
            pointer-events-none absolute inset-0 -z-10
            bg-gradient-to-b
            from-black/20 via-black/45 to-black/90
          " />

          {/* Playlist thumbnail */}

          <div className="
            relative mx-5 mt-5
            aspect-video overflow-hidden
            rounded-xl bg-white/5
          ">

            {cover ? (
              <Image
                src={cover}
                alt={`Portada de ${playlist.nombre}`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 290px"
                className="object-cover"
              />
            ) : (
              <div className="
                flex h-full items-center justify-center
                text-white/50
              ">
                <ListVideo size={48} />
              </div>
            )}

            {/* Edit cover */}

            {isPlaylistOwner && (
              <button
                type="button"
                onClick={() => handleOwnerAction("edit")}
                aria-label="Editar portada"
                className="
                  absolute bottom-2 right-2
                  flex size-10 items-center justify-center
                  rounded-full bg-white text-black
                  shadow-lg transition-transform
                  hover:scale-105
                "
              >
                <Pencil size={19} />
              </button>
            )}

          </div>

          {/* Playlist information */}

          <div className="relative p-5">

            {/* Title */}

            <h1 className="
              text-2xl font-bold leading-tight
              tracking-tight text-white
            ">
              {playlist.nombre}
            </h1>

            {/* Owner information */}

            {isPlaylistOwner ? (
              <div className="mt-3 flex items-center gap-2">

                <div className="
                  flex size-7 shrink-0 items-center
                  justify-center overflow-hidden
                  rounded-full bg-white/10
                ">
                  <UserCircle
                    size={23}
                    className="text-white/80"
                  />
                </div>

                <span className="text-sm font-semibold text-white">
                  de {playlist.canalNombre}
                </span>

              </div>
            ) : (
              <p className="
                mt-3 text-sm font-semibold text-white
              ">
                {playlist.canalNombre}
              </p>
            )}

            {/* Metadata */}

            <p className="
              mt-1 text-xs leading-relaxed text-white/65
            ">

              {isPlaylistOwner ? (
                <>
                  Playlist
                  {" · "}
                  {playlist.privacidad === "PUBLICA"
                    ? "Pública"
                    : playlist.privacidad === "PRIVADA"
                      ? "Privado"
                      : "No listado"}
                  {" · "}
                  {totalVideos} {totalVideos === 1 ? "video" : "videos"}
                  {" · "}
                  Sin vistas
                </>
              ) : (
                <>
                  {totalVideos.toLocaleString("es-PE")} videos
                  {" · "}
                  {playlist.privacidad === "PUBLICA"
                    ? "Pública"
                    : "Playlist"}
                </>
              )}

            </p>

            {/* Description */}

            {playlist.descripcion && (
              <p className="
                mt-3 line-clamp-3
                text-sm leading-relaxed text-white/70
              ">
                {playlist.descripcion}
              </p>
            )}

            {/* ======================================
                OWNER ACTIONS
            ====================================== */}

            {isPlaylistOwner ? (

              <div className="
                mt-6 flex items-center gap-2
              ">

                {/* Play */}

                {playHref && (
                  <TransitionLink
                    href={playHref}
                    onClick={handlePlayAll}
                    title="Reproducir playlist"
                    className="
                      flex h-10 min-w-0 flex-1
                      items-center justify-center gap-2
                      overflow-hidden rounded-full
                      bg-white px-3 text-sm
                      font-semibold text-black
                      transition-opacity hover:opacity-85
                    "
                  >
                    <Play
                      size={18}
                      fill="currentColor"
                    />

                    <span className="truncate">
                      Reproducir
                    </span>
                  </TransitionLink>
                )}

                {/* Add videos */}

                <button
                  type="button"
                  onClick={() => handleOwnerAction("add")}
                  title="Agregar videos"
                  aria-label="Agregar videos"
                  className="
                    flex size-10 shrink-0
                    items-center justify-center
                    rounded-full bg-white/10
                    text-white transition-colors
                    hover:bg-white/20
                  "
                >
                  <Plus size={22} />
                </button>

                {/* Edit playlist */}

                <button
                  type="button"
                  onClick={() => handleOwnerAction("edit")}
                  title="Editar playlist"
                  aria-label="Editar playlist"
                  className="
                    flex size-10 shrink-0
                    items-center justify-center
                    rounded-full bg-white/10
                    text-white transition-colors
                    hover:bg-white/20
                  "
                >
                  <Pencil size={19} />
                </button>

                {/* Share */}

                <button
                  type="button"
                  onClick={() => handleOwnerAction("share")}
                  title="Compartir playlist"
                  aria-label="Compartir playlist"
                  className="
                    flex size-10 shrink-0
                    items-center justify-center
                    rounded-full bg-white/10
                    text-white transition-colors
                    hover:bg-white/20
                  "
                >
                  <Share2 size={19} />
                </button>

                {/* More */}

                <button
                  type="button"
                  onClick={() => handleOwnerAction("more")}
                  title="Más opciones"
                  aria-label="Más opciones"
                  className="
                    flex size-10 shrink-0
                    items-center justify-center
                    rounded-full bg-white/10
                    text-white transition-colors
                    hover:bg-white/20
                  "
                >
                  <MoreVertical size={20} />
                </button>

              </div>

            ) : (

              /* ======================================
                  VISITOR ACTIONS
              ====================================== */

              <div className="
                mt-6 flex flex-wrap gap-2
              ">

                {playHref && (
                  <TransitionLink
                    href={playHref}
                    onClick={handlePlayAll}
                    className="
                      inline-flex h-10 flex-1
                      items-center justify-center gap-2
                      rounded-full bg-white px-4
                      text-sm font-semibold text-black
                      transition-opacity hover:opacity-85
                    "
                  >
                    <Play
                      size={18}
                      fill="currentColor"
                    />

                    Reproducir todo
                  </TransitionLink>
                )}

                <button
                  type="button"
                  onClick={handleShuffle}
                  disabled={videos.length === 0}
                  className="
                    inline-flex h-10 flex-1
                    items-center justify-center gap-2
                    rounded-full bg-white/10 px-4
                    text-sm font-semibold text-white
                    transition-colors hover:bg-white/20
                    disabled:cursor-not-allowed
                    disabled:opacity-40
                  "
                >
                  <Shuffle size={17} />
                  Aleatorio
                </button>

              </div>

            )}

          </div>

        </aside>

        {/* ==========================================
            RIGHT: VIDEO LIST
        ========================================== */}

        <section
          className="min-w-0"
          aria-label="Videos de la playlist"
        >

          {/* ======================================
              OWNER TOOLBAR
          ====================================== */}

          {isPlaylistOwner && (
            <div className="
              mb-4 flex items-center justify-between
            ">

              <div className="relative">

                <select
                  value={sortMode}
                  onChange={(event) =>
                    setSortMode(event.target.value as SortMode)
                  }
                  aria-label="Ordenar videos"
                  className="
                    h-9 appearance-none rounded-lg
                    bg-[#272727] py-2 pl-3 pr-9
                    text-sm font-medium text-white
                    outline-none transition-colors
                    hover:bg-[#383838]
                    focus-visible:ring-2
                    focus-visible:ring-white/50
                  "
                >
                  <option value="manual">Manual</option>
                  <option value="title">Título (A-Z)</option>
                  <option value="title-desc">Título (Z-A)</option>
                </select>

                <ChevronDown
                  size={16}
                  className="
                    pointer-events-none absolute right-2.5
                    top-1/2 -translate-y-1/2 text-white
                  "
                />

              </div>

            </div>
          )}

          {/* ======================================
              UNAVAILABLE VIDEOS NOTICE
          ====================================== */}

          {!isPlaylistOwner && showUnavailableNotice && (
            <div className="
              mb-5 flex min-h-[50px]
              items-center justify-between
              gap-4 rounded-sm bg-[#272727]
              px-4 py-3 text-sm text-white
            ">

              <span>
                Se ocultaron los videos no disponibles
              </span>

              <button
                type="button"
                onClick={() => setShowUnavailableNotice(false)}
                aria-label="Cerrar aviso"
                className="
                  rounded-full p-1
                  text-white/80 transition-colors
                  hover:bg-white/10 hover:text-white
                "
              >
                <X size={19} />
              </button>

            </div>
          )}

          {/* ======================================
              VISITOR FILTERS
          ====================================== */}

          {!isPlaylistOwner && (
            <div className="
              mb-5 flex items-center gap-2
              overflow-x-auto pb-1
            ">

              {([
                { id: "all", label: "Todos" },
                { id: "videos", label: "Videos" },
                { id: "shorts", label: "Shorts" },
              ] as const).map((item) => {

                const active = filter === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`
                      shrink-0 rounded-lg px-3.5 py-2
                      text-sm font-medium
                      transition-colors
                      ${
                        active
                          ? "bg-white text-black"
                          : "bg-[#272727] text-white hover:bg-[#3f3f3f]"
                      }
                    `}
                  >
                    {item.label}
                  </button>
                );
              })}

            </div>
          )}

          {/* ======================================
              VIDEO COUNT (VISITOR)
          ====================================== */}

          {!isPlaylistOwner && (
            <div className="
              mb-2 flex items-center justify-between
              border-b border-border pb-3
            ">

              <h2 className="text-base font-semibold">
                Videos
              </h2>

              <span className="text-xs text-text-secondary">
                {displayedVideos.length.toLocaleString("es-PE")} en la lista
              </span>

            </div>
          )}

          {/* ======================================
              EMPTY STATE
          ====================================== */}

          {displayedVideos.length === 0 ? (

            <div className="
              mt-6 flex flex-col items-center
              justify-center rounded-xl
              border border-border px-5 py-16
              text-center text-text-secondary
            ">

              <ListVideo
                size={42}
                className="mb-4 opacity-40"
              />

              <p className="text-sm">
                {videos.length === 0
                  ? list === "LL"
                    ? "Todavía no tienes videos que te gusten."
                    : "Esta playlist todavía no tiene videos."
                  : "No hay videos en esta categoría."}
              </p>

            </div>

          ) : (

            /* ======================================
                VIDEO ITEMS
            ====================================== */

            <ol className="flex flex-col">

              {displayedVideos.map(({ video, index }) => {

                const thumbnail = getThumbnail(
                  video.thumbnailUrl
                );

                return (
                  <li
                    key={`${video.videoSlug}-${index}`}
                    data-playlist-first-video={
                      index === 0 ? "true" : undefined
                    }
                    className="
                      group relative flex min-w-0
                      items-start gap-2
                      border-b border-border
                      py-2 last:border-b-0
                    "
                  >

                    {/* ==================================
                        DRAG HANDLE + THUMBNAIL
                    ================================== */}

                    <div className="
                      flex shrink-0 items-center gap-2
                    ">

                      {isPlaylistOwner && (
                        <button
                          type="button"
                          aria-label="Reordenar video"
                          title="Reordenar video"
                          className="
                            flex size-7 shrink-0
                            items-center justify-center
                            cursor-grab text-text-secondary
                            transition-colors
                            hover:text-foreground
                            active:cursor-grabbing
                          "
                        >
                          <GripVertical size={20} />
                        </button>
                      )}

                      {/* Thumbnail */}

                      <TransitionLink
                        href={getWatchHref(index)}
                        className="
                          relative block w-[184px]
                          shrink-0 aspect-video
                          overflow-hidden rounded-lg
                          bg-[#272727]
                        "
                      >

                        {thumbnail ? (
                          <Image
                            src={thumbnail}
                            alt={video.titulo}
                            fill
                            sizes="184px"
                            className="
                              object-cover
                              transition-transform duration-300
                              group-hover:scale-105
                            "
                            data-video-transition-target
                          />
                        ) : (
                          <div className="
                            flex h-full items-center
                            justify-center text-white/40
                          ">
                            <Video size={32} />
                          </div>
                        )}

                        {/* Duration */}

                        <span className="
                          absolute bottom-1 right-1
                          rounded bg-black/85
                          px-1 py-0.5
                          text-[11px] font-semibold text-white
                        ">
                          {formatDuration(video.duracionSegundos)}
                        </span>

                      </TransitionLink>

                    </div>

                    {/* ==================================
                        VIDEO INFORMATION
                    ================================== */}

                    <div className="
                      flex min-w-0 flex-1
                      flex-col gap-1 pt-0.5
                    ">

                      <TransitionLink
                        href={getWatchHref(index)}
                        className="
                          line-clamp-2
                          text-sm font-semibold
                          leading-[1.45] text-foreground
                          transition-colors
                          hover:text-white
                        "
                      >
                        {video.titulo}
                      </TransitionLink>

                      <Link
                        href={`/channel/${encodeURIComponent(video.canalSlug)}`}
                        className="
                          mt-0.5 w-fit truncate
                          text-xs text-text-secondary
                          transition-colors
                          hover:text-foreground
                        "
                      >
                        {video.canalNombre}
                      </Link>

                      <div className="
                        flex items-center gap-1
                        text-xs text-text-secondary
                      ">
                        <Clapperboard size={12} />

                        <span>
                          {index + 1} en la playlist
                        </span>
                      </div>

                    </div>

                    {/* ==================================
                        MORE OPTIONS
                    ================================== */}

                    <button
                      type="button"
                      aria-label={`Más opciones: ${video.titulo}`}
                      className="
                        shrink-0 rounded-full p-2
                        text-text-secondary
                        opacity-100 transition-colors
                        hover:bg-white/10 hover:text-foreground
                        lg:opacity-0
                        lg:group-hover:opacity-100
                        focus-visible:opacity-100
                      "
                    >
                      <MoreVertical size={19} />
                    </button>

                  </li>
                );
              })}

            </ol>

          )}

        </section>

      </div>

    </main>
  );
}
