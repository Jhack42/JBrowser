"use client";

import { use, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, ListVideo, Lock, Globe, Plus, Trash2, ImageOff, ArrowLeft } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { config } from "@/lib/config";

interface Playlist {
  id: number;
  nombre: string;
  descripcion: string | null;
  privacidad: string;
  totalVideos: number;
  thumbnailUrl: string | null;
  creadoEn: string | null;
}

interface PlaylistsResponse {
  success?: boolean;
  playlists?: Playlist[];
  message?: string;
}

export default function ChannelPlaylistsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: slug } = use(params);
  const router = useRouter();
  const { activeChannel, isLoggedIn } = useAuth();

  const isOwnChannel = isLoggedIn && activeChannel?.id === slug;

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [newNombre, setNewNombre] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    loadPlaylists();
  }, [slug]);

  const loadPlaylists = async () => {
    setLoading(true);
    setError("");
    try {
      const endpoint = isOwnChannel && activeChannel
        ? `${config.apiUrl}/canales/${activeChannel.id}/playlists`
        : `${config.apiUrl}/public/canal/${slug}/playlists`;

      const res = await fetch(endpoint, { credentials: "include" });
      const data: PlaylistsResponse = await res.json();

      if (data.success) {
        setPlaylists(data.playlists ?? []);
      } else {
        setError(data.message || "No se pudieron cargar las playlists");
      }
    } catch {
      setError("Error al cargar las playlists");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNombre.trim() || !activeChannel) return;
    setCreating(true);
    try {
      const res = await fetch(`${config.apiUrl}/canales/${activeChannel.id}/playlists`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: newNombre.trim(), descripcion: newDesc.trim() || null }),
      });
      const data: PlaylistsResponse = await res.json();
      if (data.success) {
        setNewNombre("");
        setNewDesc("");
        setShowForm(false);
        await loadPlaylists();
      } else {
        alert(data.message || "Error al crear playlist");
      }
    } catch {
      alert("Error al crear playlist");
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (playlistId: number) => {
    if (!activeChannel) return;
    if (!confirm("¿Eliminar esta playlist? Esta acción no se puede deshacer.")) return;
    setDeletingId(playlistId);
    try {
      const res = await fetch(`${config.apiUrl}/canales/${activeChannel.id}/playlists/${playlistId}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data: PlaylistsResponse = await res.json();
      if (data.success) {
        setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      } else {
        alert(data.message || "Error al eliminar playlist");
      }
    } catch {
      alert("Error al eliminar playlist");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="max-w-[1284px] mx-auto px-3 sm:px-4 py-6">
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => router.push(`/channel/${slug}`)}
          className="p-2 rounded-full hover:bg-surface-hover transition-colors"
          title="Volver al canal"
        >
          <ArrowLeft size={20} />
        </button>
        <h1 className="text-xl font-bold">Playlists</h1>
        {isOwnChannel && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="ml-auto flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-full transition-colors"
          >
            <Plus size={16} />
            Nueva playlist
          </button>
        )}
      </div>

      {isOwnChannel && showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-6 p-4 bg-surface rounded-xl border border-border flex flex-col gap-3 max-w-lg"
        >
          <h2 className="text-sm font-semibold">Crear nueva playlist</h2>
          <input
            type="text"
            placeholder="Nombre de la playlist"
            value={newNombre}
            onChange={(e) => setNewNombre(e.target.value)}
            maxLength={250}
            required
            className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:border-blue-500"
          />
          <textarea
            placeholder="Descripción (opcional)"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            rows={2}
            className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg focus:outline-none focus:border-blue-500 resize-none"
          />
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm rounded-full bg-surface-hover hover:bg-[#353535] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating || !newNombre.trim()}
              className="px-4 py-2 text-sm rounded-full bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {creating && <Loader2 size={14} className="animate-spin" />}
              Crear
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-text-secondary" size={32} />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
          <p className="text-text-secondary">{error}</p>
          <button
            onClick={loadPlaylists}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm transition-colors"
          >
            Reintentar
          </button>
        </div>
      ) : playlists.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-text-secondary text-center gap-3">
          <ListVideo size={48} className="opacity-30" />
          <p className="text-base">
            {isOwnChannel ? "Aún no tienes playlists. ¡Crea una!" : "Este canal no tiene playlists públicas."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {playlists.map((playlist) => (
            <PlaylistCard
              key={playlist.id}
              playlist={playlist}
              isOwnChannel={isOwnChannel}
              onDelete={handleDelete}
              deletingId={deletingId}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function PlaylistCard({
  playlist,
  isOwnChannel,
  onDelete,
  deletingId,
}: {
  playlist: Playlist;
  isOwnChannel: boolean;
  onDelete: (id: number) => void;
  deletingId: number | null;
}) {
  const [imgError, setImgError] = useState(false);
  const isPrivate = playlist.privacidad?.toLowerCase().includes("priv");

  return (
    <div className="group flex flex-col rounded-xl overflow-hidden bg-surface border border-border hover:border-border/60 transition-colors">
      <div className="relative aspect-video bg-surface-hover">
        {playlist.thumbnailUrl && !imgError ? (
          <Image
            src={playlist.thumbnailUrl}
            alt={playlist.nombre}
            fill
            className="object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-text-secondary">
            <ImageOff size={28} className="mb-1 opacity-40" />
          </div>
        )}
        <div className="absolute bottom-1 right-1 bg-black/80 text-white text-xs px-2 py-0.5 rounded font-medium flex items-center gap-1">
          <ListVideo size={12} />
          {playlist.totalVideos}
        </div>
        {isPrivate && (
          <div className="absolute top-1 left-1 bg-black/70 text-white text-xs px-2 py-0.5 rounded flex items-center gap-1">
            <Lock size={10} />
            Privada
          </div>
        )}
      </div>

      <div className="p-3 flex flex-col gap-1 flex-1">
        <h3 className="text-sm font-medium line-clamp-2 leading-snug">{playlist.nombre}</h3>
        {playlist.descripcion && (
          <p className="text-xs text-text-secondary line-clamp-2">{playlist.descripcion}</p>
        )}
        <div className="flex items-center gap-1 mt-1 text-xs text-text-secondary">
          {isPrivate ? <Lock size={11} /> : <Globe size={11} />}
          <span>{playlist.privacidad}</span>
        </div>

        {isOwnChannel && (
          <button
            onClick={() => onDelete(playlist.id)}
            disabled={deletingId === playlist.id}
            className="mt-2 self-start flex items-center gap-1.5 text-xs text-red-400 hover:text-red-300 transition-colors disabled:opacity-50"
          >
            {deletingId === playlist.id ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <Trash2 size={12} />
            )}
            Eliminar
          </button>
        )}
      </div>
    </div>
  );
}
