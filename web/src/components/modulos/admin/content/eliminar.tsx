"use client";

import { useState } from "react";
import { Trash2, X } from "lucide-react";
import { sileo } from "@/lib/sileo";
import { getApiUrl } from "@/lib/config";

export default function EliminarAdminVideo({
  videoId,
  videoYoutubeId,
  videoTitle,
  onDeleted,
}: {
  videoId: number;
  videoYoutubeId: string;
  videoTitle: string;
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    try {
      setDeleting(true);
      
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/videos/${videoId}`, {
        method: "DELETE",
        credentials: "include",
      });

      const data = (await response.json()) as { success: boolean; message?: string };

      if (data.success) {
        console.log(`✅ Video ${videoYoutubeId} eliminado exitosamente`);
        onDeleted?.();
        setOpen(false);
        
        // Recargar la página para actualizar la lista
        window.location.reload();
      } else {
        console.error("❌ Error eliminando video:", data.message);
        sileo.error({ title: "Error al eliminar el video", description: data.message || "Error desconocido" });
      }
    } catch (error) {
      console.error("❌ Error eliminando video:", error);
      sileo.error({ title: "Error al eliminar el video", description: "Por favor intenta de nuevo." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center px-3 py-2 sm:py-1.5 bg-red-500/15 hover:bg-red-500/25 text-red-200 rounded text-xs transition-colors"
      >
        Eliminar
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3">
          <div className="w-full max-w-lg bg-studio-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">Eliminar video</p>
                <p className="text-xs text-text-secondary truncate">{videoTitle}</p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded hover:bg-white/10 transition-colors"
                aria-label="Cerrar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="text-sm text-text-secondary">
                Vas a eliminar el video <span className="text-white font-medium">{videoYoutubeId}</span> (db: {videoId}).
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  onClick={() => setOpen(false)}
                  className="px-3 py-2 rounded bg-white/10 hover:bg-white/15 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded bg-red-500 hover:bg-red-600 disabled:bg-gray-600 text-xs font-medium"
                >
                  <Trash2 size={14} />
                  {deleting ? "Eliminando..." : "Confirmar"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
