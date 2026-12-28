"use client";

import { useEffect, useState } from "react";
import { X, Search } from "lucide-react";
import { getApiUrl } from "@/lib/config";

interface Plataforma {
  id: number;
  nombre: string;
  descripcion: string;
  activo: boolean;
  urlImg?: string | null;
  urlPagina?: string | null;
}

interface PopapPlataformasProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (plataforma: Plataforma) => void;
  currentPlataformaId?: number | null;
}

interface PlataformasResponse {
  success: boolean;
  plataformas?: Plataforma[];
  message?: string;
}

export default function PopapPlataformas({
  isOpen,
  onClose,
  onSelect,
  currentPlataformaId,
}: PopapPlataformasProps) {
  const [plataformas, setPlataformas] = useState<Plataforma[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const fetchPlataformas = async () => {
      try {
        setLoading(true);
        setError(null);
        const response = await fetch(`${getApiUrl()}/admin/plataformas`, {
          credentials: "include",
        });
        const data = (await response.json()) as PlataformasResponse;
        if (!response.ok || !data.success) {
          throw new Error(data.message || `Error HTTP ${response.status}`);
        }
        setPlataformas(data.plataformas || []);
      } catch (error) {
        console.error("Error fetching plataformas:", error);
        setError(error instanceof Error ? error.message : "No se pudieron cargar las plataformas");
      } finally {
        setLoading(false);
      }
    };

    fetchPlataformas();
  }, [isOpen]);

  const filteredPlataformas = plataformas.filter((p) =>
    p.nombre.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3">
      <div className="w-full max-w-md bg-studio-card rounded-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border">
          <h3 className="text-base font-medium">Seleccionar Plataforma</h3>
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
              placeholder="Buscar plataforma..."
              className="w-full bg-studio-input border border-border/70 rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:border-yt-blue"
            />
          </div>

          <div className="max-h-96 overflow-y-auto space-y-2">
            {error ? (
              <div className="text-center py-8 text-red-300 text-sm">{error}</div>
            ) : loading ? (
              <div className="text-center py-8 text-text-secondary text-sm">Cargando...</div>
            ) : filteredPlataformas.length === 0 ? (
              <div className="text-center py-8 text-text-secondary text-sm">
                No se encontraron plataformas
              </div>
            ) : (
              filteredPlataformas.map((plataforma) => (
                <button
                  key={plataforma.id}
                  onClick={() => {
                    onSelect(plataforma);
                    onClose();
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    currentPlataformaId === plataforma.id
                      ? "bg-blue-500/10 border-blue-500/50 text-blue-400"
                      : "bg-studio-input border-border/70 hover:border-yt-blue hover:bg-surface-hover"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={plataforma.urlImg || "/img/no_hay_imagen.png"}
                      alt={plataforma.nombre}
                      className="w-10 h-10 rounded object-contain bg-white/5"
                      loading="lazy"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (target.src.includes("no_hay_imagen.png")) {
                          target.src = "/img/error-404-not-found-text-design-vector.webp";
                        } else if (!target.src.includes("error-404")) {
                          target.src = "/img/no_hay_imagen.png";
                        }
                      }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{plataforma.nombre}</div>
                      {plataforma.descripcion && (
                        <div className="text-xs text-text-secondary mt-1 truncate">{plataforma.descripcion}</div>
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
