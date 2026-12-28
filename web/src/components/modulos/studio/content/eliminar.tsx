"use client";

import { useState } from "react";
import { X, AlertTriangle, Loader2 } from "lucide-react";

interface EliminarVideoProps {
  videoId: string;
  videoTitle: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

export default function EliminarVideo({
  videoId,
  videoTitle,
  onClose,
  onSuccess,
  onError,
}: EliminarVideoProps) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);

    try {
      const apiUrl = "/api/backend";
      const response = await fetch(`${apiUrl}/videos/${videoId}`, {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (response.ok) {
        const data = (await response.json()) as { message?: string };
        onSuccess(data.message || "Video eliminado exitosamente");
        onClose();
      } else {
        const error = (await response.json()) as { message?: string };
        throw new Error(error.message || "Error al eliminar el video");
      }
    } catch (error) {
      onError(error instanceof Error ? error.message : "Error al eliminar el video");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-studio-card rounded-xl max-w-md w-full">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-lg font-medium">Eliminar video permanentemente</h2>
          <button
            onClick={onClose}
            disabled={deleting}
            className="p-1 rounded-full hover:bg-surface-hover transition-colors disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="flex items-start gap-4 mb-6">
            <div className="p-3 rounded-full bg-red-500/10">
              <AlertTriangle size={24} className="text-red-500" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-text-secondary mb-2">
                ¿Estás seguro de que quieres eliminar este video?
              </p>
              <p className="text-sm font-medium mb-2">{videoTitle}</p>
              <p className="text-sm text-text-secondary">
                Esta acción no se puede deshacer. El video se eliminará permanentemente
                junto con todos sus datos asociados (miniaturas, estadísticas, etc.).
              </p>
            </div>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              disabled={deleting}
              className="px-4 py-2 text-sm rounded-full hover:bg-surface-hover transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="px-4 py-2 bg-red-500 text-white text-sm font-medium rounded-full hover:bg-red-600 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {deleting && <Loader2 size={16} className="animate-spin" />}
              {deleting ? "Eliminando..." : "Eliminar permanentemente"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

