"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, ListVideo, Lock, Globe, Plus, Trash2, ImageOff, MoreVertical, Pencil, ThumbsUp } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { sileo } from "@/lib/sileo";
import { ThemeToaster } from "@/components/ThemeToaster";
import EditarPlaylistModal from "@/components/modulos/playlists/editar";
import styles from "./page.module.css";

interface ApiResponse {
  success: boolean;
  playlists?: Playlist[];
  playlist?: {
    totalVideos: number;
  };
  videos?: LikedVideo[];
  message?: string;
  id?: number;
}

interface LikedVideo {
  videoSlug: string;
  thumbnailUrl: string | null;
}

interface Playlist {
  id: number;
  nombre: string;
  descripcion: string | null;
  slug: string;
  primerVideoSlug: string;
  privacidad: string;
  totalVideos: number;
  thumbnailUrl: string | null;
  creadoEn: string | null;
  canalId?: number;
  canalSlug?: string;
  esPropietario?: boolean;
  previewThumbnailUrls?: (string | null)[];
}

class PlaylistRequestError extends Error {
  constructor(message: string, readonly details: string) {
    super(message);
    this.name = "PlaylistRequestError";
  }
}

async function requestPlaylistsApi(
  url: string,
  init: RequestInit,
  operation: string,
): Promise<ApiResponse> {
  const method = init.method ?? "GET";
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    const reason = error instanceof Error ? error.stack || error.message : String(error);
    throw new PlaylistRequestError(
      "No se pudo conectar con el servidor",
      `${operation}\n${method} ${url}\nError de red:\n${reason}`,
    );
  }

  const responseText = await response.text();
  let data: ApiResponse | null = null;
  try {
    data = responseText ? JSON.parse(responseText) as ApiResponse : null;
  } catch {
    data = null;
  }

  if (!response.ok || !data || !data.success) {
    const message = data?.message || (response.ok
      ? "El servidor devolvió una respuesta inválida"
      : `Error HTTP ${response.status} ${response.statusText}`);
    const details = [
      operation,
      `${method} ${url}`,
      `HTTP ${response.status} ${response.statusText}`,
      `Mensaje: ${message}`,
      `Respuesta del servidor:\n${responseText || "(vacía)"}`,
    ].join("\n");
    throw new PlaylistRequestError(message, details);
  }

  return data;
}

function reportPlaylistError(operation: string, url: string, method: string, error: unknown) {
  const details = error instanceof PlaylistRequestError
    ? error.details
    : [
        operation,
        `${method} ${url}`,
        error instanceof Error ? error.stack || error.message : String(error),
      ].join("\n");
  console.error(operation, error);
  const description = error instanceof Error ? error.message : "Error inesperado";
  sileo.errorWithCopy(operation, details, description);
}

export default function FeedPlaylistsPage() {
  const router = useRouter();
  const { activeChannel, isLoggedIn, isLoading } = useAuth();

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [newNombre, setNewNombre] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [likedSummary, setLikedSummary] = useState({
    thumbnailUrl: null as string | null,
    totalVideos: 0,
    previewThumbnailUrls: [] as (string | null)[],
  });

  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn) {
      router.push("/login");
      return;
    }
    if (activeChannel) loadPlaylists();
  }, [isLoading, isLoggedIn, activeChannel]);

  const loadPlaylists = async () => {
    if (!activeChannel) return;
    setLoading(true);
    setError("");
    const url = `${getApiUrl()}/canales/${activeChannel.canalId}/playlists`;
    const likedUrl = `${getApiUrl()}/canales/${activeChannel.canalId}/likes`;
    try {
      const [data, likedData] = await Promise.all([
        requestPlaylistsApi(url, {
          credentials: "include",
        }, "No se pudieron cargar las playlists"),
        requestPlaylistsApi(likedUrl, {
          credentials: "include",
        }, "No se pudieron cargar los videos que te gustan").catch((likedError) => {
          console.error("No se pudieron cargar los videos que te gustan:", likedError);
          return null;
        }),
      ]);
      const loadedPlaylists = (data.playlists ?? []).map((playlist) => ({
        ...playlist,
        thumbnailUrl: normalizeMinioUrl(playlist.thumbnailUrl) ?? playlist.thumbnailUrl,
        previewThumbnailUrls: (playlist.previewThumbnailUrls ?? [])
          .slice(0, Math.min(Math.max(playlist.totalVideos - 1, 0), 2))
          .map((thumbnailUrl) => normalizeMinioUrl(thumbnailUrl) ?? thumbnailUrl),
      }));
      setPlaylists(loadedPlaylists);
      setLikedSummary({
        thumbnailUrl: normalizeMinioUrl(likedData?.videos?.[0]?.thumbnailUrl)
          ?? likedData?.videos?.[0]?.thumbnailUrl
          ?? null,
        totalVideos: likedData?.playlist?.totalVideos
          ?? likedData?.videos?.length
          ?? 0,
        previewThumbnailUrls: likedData?.videos?.slice(1, 3)
          .map((video) => normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl) ?? [],
      });
    } catch (error) {
      setError(error instanceof PlaylistRequestError ? error.message : "Error al cargar las playlists");
      reportPlaylistError("No se pudieron cargar las playlists", url, "GET", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNombre.trim() || !activeChannel) return;
    setCreating(true);
    const url = `${getApiUrl()}/canales/${activeChannel.canalId}/playlists`;
    try {
      await requestPlaylistsApi(url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: newNombre.trim(), descripcion: newDesc.trim() || null }),
      }, "No se pudo crear la playlist");
      setNewNombre("");
      setNewDesc("");
      setShowForm(false);
      await loadPlaylists();
    } catch (error) {
      reportPlaylistError("No se pudo crear la playlist", url, "POST", error);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (playlistId: number) => {
    if (!activeChannel) return;
    if (!confirm("¿Eliminar esta playlist? Esta acción no se puede deshacer.")) return;
    setDeletingId(playlistId);
    const url = `${getApiUrl()}/canales/${activeChannel.canalId}/playlists/${playlistId}`;
    try {
      await requestPlaylistsApi(url, { method: "DELETE", credentials: "include" },
        "No se pudo eliminar la playlist");
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    } catch (error) {
      reportPlaylistError("No se pudo eliminar la playlist", url, "DELETE", error);
    } finally {
      setDeletingId(null);
    }
  };

  if (isLoading || !isLoggedIn || !activeChannel) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="animate-spin text-text-secondary" size={32} />
      </div>
    );
  }

  return (
    <>
    <ThemeToaster />
    <div className="max-w-[1284px] mx-auto px-3 sm:px-4 py-6">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <h1 className="text-xl font-bold">Playlists</h1>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="ml-auto flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-white/15 text-sm font-medium rounded-full transition-colors border border-white/10"
        >
          <Plus size={16} />
          Nueva playlist
        </button>
      </div>

      {/* Create form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-6 p-4 bg-[#212121] rounded-xl border border-white/10 flex flex-col gap-3 max-w-lg"
        >
          <h2 className="text-sm font-semibold">Nueva playlist</h2>
          <input
            type="text"
            placeholder="Título"
            value={newNombre}
            onChange={(e) => setNewNombre(e.target.value)}
            maxLength={150}
            required
            autoFocus
            className="w-full bg-transparent border-b border-white/20 focus:border-white/60 outline-none text-sm py-1 transition-colors"
          />
          <textarea
            placeholder="Descripción (opcional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            rows={2}
            className="w-full bg-transparent border-b border-white/20 focus:border-white/60 outline-none text-sm py-1 resize-none transition-colors"
          />
          <div className="flex gap-2 justify-end mt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm rounded-full hover:bg-white/10 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating || !newNombre.trim()}
              className="px-5 py-2 text-sm rounded-full bg-white/10 hover:bg-white/20 font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {creating && <Loader2 size={14} className="animate-spin" />}
              Crear
            </button>
          </div>
        </form>
      )}

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-text-secondary" size={32} />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <p className="text-text-secondary">{error}</p>
          <button onClick={loadPlaylists} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm transition-colors">
            Reintentar
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
            <LikedVideosCard likedSummary={likedSummary} />
            {playlists.map((playlist) => (
              <PlaylistCard
                key={playlist.id}
                playlist={playlist}
                activeChannelId={activeChannel.canalId}
                activeChannelSlug={activeChannel.id}
                onDelete={handleDelete}
                onEdit={setEditingPlaylist}
                deletingId={deletingId}
              />
            ))}
          </div>
          {playlists.length === 0 && (
            <p className="mt-8 text-center text-sm text-text-secondary">
              Aún no tienes otras playlists.
            </p>
          )}
        </>
      )}

      {/* Edit modal */}
      {editingPlaylist && activeChannel && (
        <EditarPlaylistModal
          playlist={editingPlaylist}
          canalId={activeChannel.canalId!}
          onClose={() => setEditingPlaylist(null)}
          onSaved={(updated) => {
            setPlaylists((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
            setEditingPlaylist(null);
          }}
        />
      )}
    </div>
    </>
  );
}

function PlaylistThumbnail({
  href,
  imageUrl,
  alt,
  totalVideos,
  backImageUrls,
  isLiked = false,
}: {
  href: string;
  imageUrl: string | null;
  alt: string;
  totalVideos: number;
  backImageUrls: (string | null)[];
  isLiked?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const backCardCount = Math.min(Math.max(totalVideos - 1, 0), 2);

  return (
    <div
      className={`relative isolate aspect-video w-full ${styles.stack}`}
    >
      {/* Capa trasera 2 */}
      {backCardCount > 1 && (
        <div
          className={`pointer-events-none absolute inset-x-3 top-[-7px] bottom-[7px] overflow-hidden rounded-xl border-t border-white/10 bg-[#383838] ${styles.backLayerTwo}`}
        >
          {backImageUrls[1] && (
            <Image
              src={backImageUrls[1]}
              alt=""
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
              className="object-cover"
            />
          )}
        </div>
      )}

      {/* Capa trasera 1 */}
      {backCardCount > 0 && (
        <div
          className={`pointer-events-none absolute inset-x-1.5 top-[-4px] bottom-[4px] overflow-hidden rounded-xl border-t border-white/10 bg-[#505050] ${styles.backLayerOne}`}
        >
          {backImageUrls[0] && (
            <Image
              src={backImageUrls[0]}
              alt=""
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
              className="object-cover"
            />
          )}
        </div>
      )}

      {/* Tarjeta principal */}
      <Link
        href={href}
        className="absolute inset-0 z-10 block overflow-hidden rounded-xl bg-[#272727] shadow-lg"
      >
        {imageUrl && !imgError ? (
          <Image
            src={imageUrl}
            alt={alt}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
            className={`object-cover ${styles.mainImage}`}
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-purple-600/30 to-pink-500/30 text-white/60">
            {isLiked ? <ThumbsUp size={32} /> : <ImageOff size={28} />}
          </div>
        )}

        {/* Contador de videos */}
        <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-md bg-black/75 px-2 py-1 text-white backdrop-blur-sm">
          <ListVideo size={13} />
          <span className="text-[11px] font-semibold">
            {totalVideos} {totalVideos === 1 ? "video" : "videos"}
          </span>
        </div>
      </Link>
    </div>
  );
}

function LikedVideosCard({
  likedSummary,
}: {
  likedSummary: {
    thumbnailUrl: string | null;
    totalVideos: number;
    previewThumbnailUrls: (string | null)[];
  };
}) {
  return (
    <div className="group flex flex-col">
      <PlaylistThumbnail
        href="/playlist?list=LL"
        imageUrl={likedSummary.thumbnailUrl}
        alt="Videos que te gustan"
        totalVideos={likedSummary.totalVideos}
        backImageUrls={likedSummary.previewThumbnailUrls}
        isLiked
      />

      <div className="mt-2 px-0.5">
        <Link
          href="/playlist?list=LL"
          className="block text-sm font-medium line-clamp-2 leading-snug hover:text-white/70 transition-colors"
        >
          Videos que te gustan
        </Link>
        <p className="mt-0.5 text-xs text-text-secondary">Playlist privada</p>
        <Link
          href="/playlist?list=LL"
          className="inline-block mt-0.5 text-xs text-text-secondary hover:text-foreground transition-colors"
        >
          Ver playlist completa
        </Link>
      </div>
    </div>
  );
}

function PlaylistCard({
  playlist,
  activeChannelId,
  activeChannelSlug,
  onDelete,
  onEdit,
  deletingId,
}: {
  playlist: Playlist;
  activeChannelId: number | undefined;
  activeChannelSlug: string;
  onDelete: (id: number) => void;
  onEdit: (p: Playlist) => void;
  deletingId: number | null;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const isPrivate = playlist.privacidad?.toLowerCase().includes("priv");
  const isUnlisted = playlist.privacidad?.toLowerCase().includes("list");
  const hasOwnershipData = playlist.canalId !== undefined
    || playlist.canalSlug !== undefined
    || playlist.esPropietario !== undefined;
  const isOwned = !hasOwnershipData
    || playlist.esPropietario === true
    || (playlist.canalId !== undefined && playlist.canalId === activeChannelId)
    || (playlist.canalSlug !== undefined && playlist.canalSlug === activeChannelSlug);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="group flex flex-col">
      {/* Miniatura con efecto de tarjetas apiladas */}
      <PlaylistThumbnail
        href={
          playlist.slug && playlist.primerVideoSlug
            ? `/watch?v=${playlist.primerVideoSlug}&list=${playlist.slug}&index=1`
            : "#"
        }
        imageUrl={playlist.thumbnailUrl}
        alt={playlist.nombre}
        totalVideos={playlist.totalVideos}
        backImageUrls={playlist.previewThumbnailUrls ?? []}
      />

      {/* Info row */}
      <div className="flex items-start gap-2 mt-2 px-0.5">
        <div className="flex-1 min-w-0">
          <Link
            href={(playlist.slug && playlist.primerVideoSlug)
              ? `/watch?v=${playlist.primerVideoSlug}&list=${playlist.slug}&index=1`
              : `/playlist?list=${encodeURIComponent(playlist.slug)}`}
            className="text-sm font-medium line-clamp-2 leading-snug hover:text-white/70 transition-colors"
          >
            {playlist.nombre}
          </Link>
          <div className="flex items-center gap-1 text-xs text-text-secondary mt-0.5">
            <span>Playlist</span>
            <span>·</span>
            {isPrivate ? (
              <><Lock size={10} /><span>Privado</span></>
            ) : isUnlisted ? (
              <><Lock size={10} /><span>No listado</span></>
            ) : (
              <><Globe size={10} /><span>Público</span></>
            )}
          </div>
          {isOwned && playlist.slug && (
            <Link
              href={`/playlist?list=${encodeURIComponent(playlist.slug)}`}
              className="inline-block text-xs text-text-secondary hover:text-foreground mt-0.5 transition-colors"
            >
              Ver playlist completa
            </Link>
          )}
        </div>

        {/* 3-dot menu */}
        <div className="relative shrink-0" ref={menuRef}>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="p-1.5 rounded-full hover:bg-white/10 transition-colors text-text-secondary hover:text-foreground opacity-0 group-hover:opacity-100 focus:opacity-100"
          >
            <MoreVertical size={18} />
          </button>
          {menuOpen && (
            <div className="absolute right-0 top-8 z-30 w-44 bg-[#282828] rounded-xl shadow-xl border border-white/10 overflow-hidden py-1">
              <button
                onClick={() => { setMenuOpen(false); onEdit(playlist); }}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-white/10 transition-colors text-left"
              >
                <Pencil size={15} />
                Editar la playlist
              </button>
              <button
                onClick={() => { setMenuOpen(false); onDelete(playlist.id); }}
                disabled={deletingId === playlist.id}
                className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-400 hover:bg-white/10 transition-colors text-left disabled:opacity-50"
              >
                {deletingId === playlist.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                Eliminar playlist
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
