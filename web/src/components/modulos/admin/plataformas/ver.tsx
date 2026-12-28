"use client";

import { X, Globe, CheckCircle, XCircle, Calendar, Link as LinkIcon } from "lucide-react";

interface Plataforma {
  id: number;
  nombre: string;
  urlPagina: string | null;
  urlImg: string | null;
  descripcion: string | null;
  activo: boolean;
  creadoEn?: string;
  actualizadoEn?: string;
}

interface VerPlataformaProps {
  plataforma: Plataforma;
  onClose: () => void;
  onEdit?: () => void;
}

export default function VerPlataforma({ plataforma, onClose, onEdit }: VerPlataformaProps) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-studio-card rounded-xl w-full max-w-lg border border-border">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-medium">Detalles de la plataforma</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-surface-hover rounded transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex items-center gap-4">
            {plataforma.urlImg ? (
              <img
                src={plataforma.urlImg}
                alt={plataforma.nombre}
                className="w-20 h-20 object-contain rounded-lg bg-studio-input p-2"
              />
            ) : (
              <div className="w-20 h-20 rounded-lg bg-studio-input flex items-center justify-center">
                <Globe size={32} className="text-text-secondary" />
              </div>
            )}
            <div>
              <h3 className="text-xl font-medium">{plataforma.nombre}</h3>
              <div className="flex items-center gap-2 mt-1">
                {plataforma.activo ? (
                  <span className="flex items-center gap-1 text-xs text-green-400 bg-green-400/10 px-2 py-1 rounded-full">
                    <CheckCircle size={12} />
                    Activa
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-red-400 bg-red-400/10 px-2 py-1 rounded-full">
                    <XCircle size={12} />
                    Inactiva
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="text-xs text-text-secondary uppercase tracking-wider">ID</label>
              <p className="text-sm mt-1">{plataforma.id}</p>
            </div>

            {plataforma.descripcion && (
              <div>
                <label className="text-xs text-text-secondary uppercase tracking-wider">Descripción</label>
                <p className="text-sm mt-1">{plataforma.descripcion}</p>
              </div>
            )}

            {plataforma.urlPagina && (
              <div>
                <label className="text-xs text-text-secondary uppercase tracking-wider flex items-center gap-1">
                  <LinkIcon size={12} />
                  URL de la página
                </label>
                <a
                  href={plataforma.urlPagina}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-400 hover:text-blue-300 mt-1 block break-all"
                >
                  {plataforma.urlPagina}
                </a>
              </div>
            )}

            {plataforma.urlImg && (
              <div>
                <label className="text-xs text-text-secondary uppercase tracking-wider">URL de la imagen</label>
                <p className="text-sm text-text-secondary mt-1 break-all">{plataforma.urlImg}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
              {plataforma.creadoEn && (
                <div>
                  <label className="text-xs text-text-secondary uppercase tracking-wider flex items-center gap-1">
                    <Calendar size={12} />
                    Creado
                  </label>
                  <p className="text-sm mt-1">
                    {new Date(plataforma.creadoEn).toLocaleDateString("es-ES", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                </div>
              )}
              {plataforma.actualizadoEn && (
                <div>
                  <label className="text-xs text-text-secondary uppercase tracking-wider flex items-center gap-1">
                    <Calendar size={12} />
                    Actualizado
                  </label>
                  <p className="text-sm mt-1">
                    {new Date(plataforma.actualizadoEn).toLocaleDateString("es-ES", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                    })}
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-studio-input hover:bg-surface-hover text-foreground px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Cerrar
            </button>
            {onEdit && (
              <button
                onClick={onEdit}
                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
              >
                Editar plataforma
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
