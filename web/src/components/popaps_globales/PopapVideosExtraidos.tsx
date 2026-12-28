"use client";

import { useEffect, useState } from "react";
import { X, Search } from "lucide-react";
import { getApiUrl } from "@/lib/config";

interface Canal {
  id: number;
  nombre: string;
  slug: string;
  avatarUrl: string | null;
  activo: boolean;
}

interface PopapVideosExtraidosProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (canal: Canal) => void;
  currentCanalExtractorId?: number | null;
}

interface CanalesResponse {
  success: boolean;
  canales?: Canal[];
  message?: string;
}

export default function PopapVideosExtraidos({
  isOpen,
  onClose,
  onSelect,
  currentCanalExtractorId,
}: PopapVideosExtraidosProps) {
  const [canales, setCanales] = useState<Canal[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const fetchCanales = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`${getApiUrl()}/admin/canales`, {
          credentials: "include",
        });
        const data = (await response.json()) as CanalesResponse;
        if (!response.ok || !data.success) {
          throw new Error(data.message || `Error HTTP ${response.status}`);
        }
        setCanales(data.canales || []);
      } catch (error) {
        console.error("Error fetching canales:", error);
        setError(error instanceof Error ? error.message : "No se pudieron cargar los canales");
      } finally {
        setLoading(false);
      }
    };

    fetchCanales();
  }, [isOpen]);

  const filteredCanales = canales.filter(
    (c) =>
      c.nombre.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.slug.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3">
      <div className="w-full max-w-md bg-studio-card rounded-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
          <h3 className="text-base font-medium">Seleccionar Canal Extractor</h3>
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
              placeholder="Buscar canal..."
              className="w-full bg-studio-input border border-border/70 rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:border-yt-blue"
            />
          </div>

          <div className="max-h-96 overflow-y-auto space-y-2">
            {error ? (
              <div className="text-center py-8 text-red-300 text-sm">{error}</div>
            ) : loading ? (
              <div className="text-center py-8 text-text-secondary text-sm">Cargando...</div>
            ) : filteredCanales.length === 0 ? (
              <div className="text-center py-8 text-text-secondary text-sm">
                No se encontraron canales
              </div>
            ) : (
              filteredCanales.map((canal) => (
                <button
                  key={canal.id}
                  onClick={() => {
                    onSelect(canal);
                    onClose();
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    currentCanalExtractorId === canal.id
                      ? "bg-purple-500/10 border-purple-500/50 text-purple-400"
                      : "bg-studio-input border-border/70 hover:border-yt-blue hover:bg-surface-hover"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    {canal.avatarUrl ? (
                      <img
                        src={canal.avatarUrl}
                        alt={canal.nombre}
                        className="w-10 h-10 rounded-full object-cover bg-black/30"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-black/30" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{canal.nombre}</div>
                      <div className="text-xs text-text-secondary truncate">{canal.slug}</div>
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
