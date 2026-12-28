"use client";

import { useState, useEffect, useRef, RefObject } from "react";
import Image from "next/image";
import { Loader2, Plus, Bookmark, ImageOff, X } from "lucide-react";
import { usePopupPosition } from "@/hooks/usePopupPosition";
import { useAuth } from "@/context/AuthContext";
import { config } from "@/lib/config";
import PopapCrear from "@/components/modulos/watch/playlists/PopapCrear";

interface Playlist {
  id: number;
  nombre: string;
  privacidad: string;
  thumbnailUrl: string | null;
  contieneVideo?: boolean;
}

interface ApiResponse {
  success: boolean;
  playlists?: Playlist[];
  message?: string;
  id?: number;
}

interface PopapPlaylistsProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: string;
  anchorRef?: RefObject<HTMLElement | null>;
}

export default function PopapPlaylists({ isOpen, onClose, videoId, anchorRef }: PopapPlaylistsProps) {
  const { activeChannel, isLoggedIn } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);

  // Posicionamiento dinámico basado en el ancla
  const {
    refs,
    floatingStyles,
    mounted,
    FloatingPortal,
  } = usePopupPosition({
    anchorRef,
    placement: "right-start",
    isOpen,
  });

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState<number | null>(null);
  const [showCrear, setShowCrear] = useState(false);

  useEffect(() => {
    if (isOpen && isLoggedIn && activeChannel) {
      loadPlaylists();
    }
    if (!isOpen) {
      setShowCrear(false);
    }
  }, [isOpen, activeChannel]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    if (isOpen) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !showCrear) onClose();
    };
    if (isOpen) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, showCrear]);

  const loadPlaylists = async () => {
    if (!activeChannel) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${config.apiUrl}/canales/${activeChannel.canalId}/playlists/check-video/${videoId}`,
        { credentials: "include" }
      );
      const data = await res.json() as ApiResponse;
      if (data.success) setPlaylists(data.playlists ?? []);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
    }
  };

  const toggleVideo = async (playlistId: number, currentlyIn: boolean) => {
    if (!activeChannel) return;
    setToggling(playlistId);
    try {
      const endpoint = currentlyIn
        ? `${config.apiUrl}/canales/${activeChannel.canalId}/playlists/${playlistId}/videos/${videoId}`
        : `${config.apiUrl}/canales/${activeChannel.canalId}/playlists/${playlistId}/videos`;

      await fetch(endpoint, {
        method: currentlyIn ? "DELETE" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: currentlyIn ? undefined : JSON.stringify({ videoSlug: videoId }),
      });

      setPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, contieneVideo: !currentlyIn } : p))
      );
    } catch {
      // silently fail
    } finally {
      setToggling(null);
    }
  };

  if (!isOpen || !mounted) return null;

  return (
    <FloatingPortal>
      <div
        ref={(node) => {
          refs.setFloating(node);
          // @ts-ignore
          containerRef.current = node;
        }}
        style={floatingStyles}
        className="z-[9999] w-[340px] max-h-[calc(100vh-32px)] bg-[#282828] rounded-xl shadow-2xl border border-white/10 overflow-hidden flex flex-col"
      >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-4 pb-2">
        <h3 className="text-base font-semibold">Guardar en...</h3>
        <button
          onClick={onClose}
          className="p-1 rounded-full hover:bg-white/10 text-white/60 hover:text-white transition-colors"
        >
          <X size={16} />
        </button>
      </div>

      {/* Playlist list - con scrollbar y límite de altura */}
      <div className="flex-1 overflow-y-auto min-h-0 max-h-[min(280px,50vh)] scrollbar-thin scrollbar-thumb-white/20 scrollbar-track-transparent">
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={24} className="animate-spin text-white/40" />
          </div>
        ) : !isLoggedIn || !activeChannel ? (
          <p className="text-sm text-white/50 px-4 py-6 text-center">
            Inicia sesión para guardar en playlists
          </p>
        ) : playlists.length === 0 ? (
          <p className="text-sm text-white/50 px-4 py-6 text-center">
            No tienes playlists. ¡Crea una!
          </p>
        ) : (
          playlists.map((pl) => (
            <PlaylistRow
              key={pl.id}
              playlist={pl}
              toggling={toggling === pl.id}
              onToggle={() => toggleVideo(pl.id, !!pl.contieneVideo)}
            />
          ))
        )}
      </div>

      {/* Nueva playlist button */}
      <button
        onClick={() => setShowCrear(true)}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 border-t border-white/10 text-sm font-medium hover:bg-white/10 transition-colors"
      >
        <Plus size={16} />
        Nueva playlist
      </button>

      {/* Create modal */}
      <PopapCrear
        isOpen={showCrear}
        onClose={() => setShowCrear(false)}
        videoId={videoId}
        onCreated={(newPl) => {
          setPlaylists((prev) => [newPl, ...prev]);
          setShowCrear(false);
        }}
      />
    </div>
    </FloatingPortal>
  );
}

function PlaylistRow({
  playlist,
  toggling,
  onToggle,
}: {
  playlist: Playlist;
  toggling: boolean;
  onToggle: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  const saved = !!playlist.contieneVideo;

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/5 transition-colors">
      {/* Thumbnail */}
      <div className="relative w-12 h-9 rounded overflow-hidden shrink-0 bg-white/10">
        {playlist.thumbnailUrl && !imgError ? (
          <Image
            src={playlist.thumbnailUrl}
            alt={playlist.nombre}
            fill
            className="object-cover"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-white/20">
            <ImageOff size={14} />
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{playlist.nombre}</p>
        <p className="text-xs text-white/40">{playlist.privacidad}</p>
      </div>

      {/* Toggle bookmark */}
      <button
        onClick={onToggle}
        disabled={toggling}
        className={`p-1.5 rounded-full transition-colors shrink-0 ${
          saved
            ? "text-blue-400 hover:bg-blue-400/10"
            : "text-white/40 hover:bg-white/10 hover:text-white"
        }`}
        title={saved ? "Quitar de playlist" : "Guardar en playlist"}
      >
        {toggling ? (
          <Loader2 size={18} className="animate-spin" />
        ) : (
          <Bookmark size={18} className={saved ? "fill-blue-400" : ""} />
        )}
      </button>
    </div>
  );
}
