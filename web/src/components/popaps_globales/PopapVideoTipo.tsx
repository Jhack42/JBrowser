"use client";

import { useEffect, useState } from "react";
import { X, Search } from "lucide-react";
import { getApiUrl } from "@/lib/config";

interface VideoTipo {
  id: number;
  nombre: string;
  descripcion: string;
  activo: boolean;
}

interface PopapVideoTipoProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (videoTipo: VideoTipo) => void;
  currentVideoTipoId?: number | null;
}

interface VideoTiposResponse {
  success: boolean;
  videoTipos?: VideoTipo[];
  message?: string;
}

export default function PopapVideoTipo({
  isOpen,
  onClose,
  onSelect,
  currentVideoTipoId,
}: PopapVideoTipoProps) {
  const [videoTipos, setVideoTipos] = useState<VideoTipo[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const fetchVideoTipos = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`${getApiUrl()}/admin/video-tipos`, {
          credentials: "include",
        });
        const data = (await response.json()) as VideoTiposResponse;
        if (!response.ok || !data.success) {
          throw new Error(data.message || `Error HTTP ${response.status}`);
        }
        setVideoTipos(data.videoTipos || []);
      } catch (error) {
        console.error("Error fetching video tipos:", error);
        setError(error instanceof Error ? error.message : "No se pudieron cargar los tipos de video");
      } finally {
        setLoading(false);
      }
    };

    fetchVideoTipos();
  }, [isOpen]);

  const filteredVideoTipos = videoTipos.filter((vt) =>
    vt.nombre.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getVideoTipoIcon = (nombre: string) => {
    switch (nombre.toLowerCase()) {
      case "short":
        return "📱";
      case "live":
        return "🔴";
      case "clip":
        return "✂️";
      default:
        return "🎬";
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3">
      <div className="w-full max-w-md bg-studio-card rounded-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
          <h3 className="text-base font-medium">Seleccionar Tipo de Video</h3>
          <button
            onClick={onClose}
            className="p-2 rounded hover:bg-white/10 transition-colors"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar tipo de video..."
              className="w-full bg-studio-input border border-border/70 rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:border-yt-blue"
            />
          </div>

          <div className="max-h-96 overflow-y-auto space-y-2">
            {error ? (
              <div className="text-center py-8 text-red-300 text-sm">{error}</div>
            ) : loading ? (
              <div className="text-center py-8 text-text-secondary text-sm">Cargando...</div>
            ) : filteredVideoTipos.length === 0 ? (
              <div className="text-center py-8 text-text-secondary text-sm">
                No se encontraron tipos de video
              </div>
            ) : (
              filteredVideoTipos.map((videoTipo) => (
                <button
                  key={videoTipo.id}
                  onClick={() => {
                    onSelect(videoTipo);
                    onClose();
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    currentVideoTipoId === videoTipo.id
                      ? videoTipo.nombre === "short"
                        ? "bg-pink-500/10 border-pink-500/50 text-pink-400"
                        : videoTipo.nombre === "live"
                        ? "bg-red-500/10 border-red-500/50 text-red-400"
                        : videoTipo.nombre === "clip"
                        ? "bg-orange-500/10 border-orange-500/50 text-orange-400"
                        : "bg-green-500/10 border-green-500/50 text-green-400"
                      : "bg-studio-input border-border/70 hover:border-yt-blue hover:bg-surface-hover"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{getVideoTipoIcon(videoTipo.nombre)}</span>
                    <div className="flex-1">
                      <div className="font-medium text-sm capitalize">{videoTipo.nombre}</div>
                      {videoTipo.descripcion && (
                        <div className="text-xs text-text-secondary mt-1">{videoTipo.descripcion}</div>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
