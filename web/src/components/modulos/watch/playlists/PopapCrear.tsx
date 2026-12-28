"use client";

import { useState, useEffect } from "react";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { config } from "@/lib/config";

interface PopapCrearProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (newPlaylist: { id: number; nombre: string; privacidad: string; thumbnailUrl: null; contieneVideo: boolean }) => void;
  videoId?: string;
}

interface CreateResponse {
  success: boolean;
  message?: string;
  id?: number;
}

const VISIBILIDAD_OPTIONS = ["Pública", "No listada", "Privada"];

export default function PopapCrear({ isOpen, onClose, onCreated, videoId }: PopapCrearProps) {
  const { activeChannel } = useAuth();
  const [titulo, setTitulo] = useState("");
  const [visibilidad, setVisibilidad] = useState("Pública");
  const [colaborar, setColaborar] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setTitulo("");
      setVisibilidad("Pública");
      setColaborar(false);
    }
  }, [isOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (isOpen) document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  const handleCreate = async () => {
    if (!titulo.trim() || !activeChannel) return;
    setCreating(true);
    try {
      const res = await fetch(`${config.apiUrl}/canales/${activeChannel.canalId}/playlists`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: titulo.trim(),
          privacidad: visibilidad,
          colaborar,
        }),
      });
      const data = await res.json() as CreateResponse;
      if (data.success && data.id) {
        onCreated({
          id: data.id,
          nombre: titulo.trim(),
          privacidad: visibilidad,
          thumbnailUrl: null,
          contieneVideo: !!videoId,
        });
        onClose();
      }
    } catch {
      // silently fail
    } finally {
      setCreating(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-[360px] mx-4 bg-[#212121] rounded-2xl shadow-2xl overflow-hidden">
        {/* Title */}
        <div className="px-6 pt-6 pb-4">
          <h2 className="text-xl font-bold">Nueva playlist</h2>
        </div>

        {/* Título input */}
        <div className="px-6 pb-4">
          <input
            type="text"
            placeholder="Elige un título"
            value={titulo}
            onChange={(e) => setTitulo(e.target.value)}
            maxLength={150}
            autoFocus
            className="w-full bg-transparent border border-white/20 focus:border-white/50 rounded-lg px-4 py-3 text-sm outline-none transition-colors placeholder:text-white/30"
          />
        </div>

        {/* Visibilidad select */}
        <div className="px-6 pb-4">
          <div className="relative border border-white/20 rounded-lg overflow-hidden">
            <label className="absolute top-2 left-4 text-[10px] text-white/40 uppercase tracking-wide">
              Visibilidad
            </label>
            <select
              value={visibilidad}
              onChange={(e) => setVisibilidad(e.target.value)}
              className="w-full bg-transparent pt-6 pb-2.5 px-4 text-sm appearance-none outline-none cursor-pointer"
            >
              {VISIBILIDAD_OPTIONS.map((opt) => (
                <option key={opt} value={opt} className="bg-[#212121]">{opt}</option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-white/60 text-base">
              ∨
            </div>
          </div>
        </div>

        {/* Colaborar toggle */}
        <div className="px-6 pb-6 flex items-center justify-between">
          <span className="text-sm font-medium">Colaborar</span>
          <button
            type="button"
            onClick={() => setColaborar((v) => !v)}
            className={`relative w-12 h-6 rounded-full transition-colors duration-200 focus:outline-none ${
              colaborar ? "bg-blue-500" : "bg-white/20"
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform duration-200 ${
                colaborar ? "translate-x-6" : "translate-x-0"
              }`}
            />
          </button>
        </div>

        {/* Divider */}
        <div className="h-px bg-white/10 mx-0" />

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 px-4 py-3">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-full text-sm font-semibold border border-white/20 hover:bg-white/10 transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={handleCreate}
            disabled={creating || !titulo.trim()}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-white/15 hover:bg-white/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {creating && <Loader2 size={13} className="animate-spin" />}
            Crear
          </button>
        </div>
      </div>
    </div>
  );
}
