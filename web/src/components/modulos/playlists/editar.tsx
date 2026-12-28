"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { X, Loader2, ImageOff } from "lucide-react";
import { config } from "@/lib/config";

interface Playlist {
  id: number;
  nombre: string;
  descripcion: string | null;
  privacidad: string;
  totalVideos: number;
  thumbnailUrl: string | null;
}

interface EditarPlaylistModalProps {
  playlist: Playlist;
  canalId: string | number;
  onClose: () => void;
  onSaved: (updated: Playlist) => void;
}

interface SaveResponse {
  success: boolean;
  message?: string;
}

const PRIVACIDAD_OPTIONS = ["Público", "No listado", "Privado"];

export default function EditarPlaylistModal({
  playlist,
  canalId,
  onClose,
  onSaved,
}: EditarPlaylistModalProps) {
  const [nombre, setNombre] = useState(playlist.nombre);
  const [descripcion, setDescripcion] = useState(playlist.descripcion ?? "");
  const [privacidad, setPrivacidad] = useState(playlist.privacidad);
  const [saving, setSaving] = useState(false);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSave = async () => {
    if (!nombre.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`${config.apiUrl}/canales/${canalId}/playlists/${playlist.id}`, {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombre.trim(),
          descripcion: descripcion.trim() || null,
          privacidad: privacidad,
        }),
      });
      const data = await res.json() as SaveResponse;
      if (data.success) {
        onSaved({ ...playlist, nombre: nombre.trim(), descripcion: descripcion.trim() || null, privacidad });
        onClose();
      } else {
        alert(data.message || "Error al guardar");
      }
    } catch {
      alert("Error al guardar la playlist");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="relative w-full max-w-[420px] mx-4 bg-[#212121] rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="text-base font-medium">Editar la playlist</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 transition-colors text-white/70 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Thumbnail preview */}
        <div className="relative w-full aspect-video bg-black">
          {playlist.thumbnailUrl && !imgError ? (
            <Image
              src={playlist.thumbnailUrl}
              alt={playlist.nombre}
              fill
              className="object-cover"
              onError={() => setImgError(true)}
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-white/30 gap-2">
              <ImageOff size={36} />
              <span className="text-xs">Sin miniatura</span>
            </div>
          )}
        </div>

        {/* Form */}
        <div className="px-5 py-4 flex flex-col gap-4">
          {/* Título */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-white/50">Título</label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={150}
              className="w-full bg-transparent border-b border-white/20 focus:border-white/60 outline-none text-sm py-1 transition-colors"
            />
            <span className="text-xs text-white/30 text-right">{nombre.length}/150</span>
          </div>

          {/* Descripción */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-white/50">Descripción</label>
            <textarea
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              maxLength={5000}
              rows={2}
              className="w-full bg-transparent border-b border-white/20 focus:border-white/60 outline-none text-sm py-1 resize-none transition-colors"
            />
            <span className="text-xs text-white/30 text-right">{descripcion.length}/5000</span>
          </div>

          {/* Privacidad */}
          <div className="flex flex-col gap-1">
            <label className="text-xs text-white/50">Privacidad</label>
            <div className="relative">
              <select
                value={privacidad}
                onChange={(e) => setPrivacidad(e.target.value)}
                className="w-full bg-[#2a2a2a] border border-white/15 rounded px-3 py-2 text-sm appearance-none focus:outline-none focus:border-white/40 transition-colors cursor-pointer"
              >
                {PRIVACIDAD_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
              <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-white/50">▾</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 pb-5 flex justify-end">
          <button
            onClick={handleSave}
            disabled={saving || !nombre.trim()}
            className="px-6 py-2 bg-white/10 hover:bg-white/20 text-white text-sm font-medium rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
