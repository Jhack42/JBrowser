"use client";

import { useEffect, useState } from "react";
import { ExternalLink, RefreshCw, X } from "lucide-react";
import { getApiUrl } from "@/lib/config";

interface VideoDetailsResponse {
  success: boolean;
  video?: any;
  canal?: any;
  media?: any;
  thumbnails?: any[];
  message?: string;
}

export default function DetallesAdminVideo({
  videoId,
  videoYoutubeId,
  videoTitle,
}: {
  videoId: number;
  videoYoutubeId: string;
  videoTitle: string;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<VideoDetailsResponse | null>(null);

  useEffect(() => {
    if (!open) return;

    const fetchDetails = async () => {
      try {
        setLoading(true);
        const apiUrl = getApiUrl();
        const res = await fetch(`${apiUrl}/admin/videos/${videoId}`, {
          credentials: "include",
        });
        const json = (await res.json()) as VideoDetailsResponse;
        setData(json);
      } catch (e) {
        console.error("Error fetching video details", e);
        setData({ success: false, message: "Error obteniendo detalles" });
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [open, videoId]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center px-3 py-2 sm:py-1.5 bg-studio-input hover:bg-surface-hover rounded text-xs transition-colors border border-border"
      >
        Detalles
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3">
          <div className="w-full max-w-3xl bg-studio-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{videoTitle}</p>
                <p className="text-xs text-text-secondary truncate">ID: {videoYoutubeId}</p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-2 rounded hover:bg-white/10 transition-colors"
                aria-label="Cerrar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 sm:p-5">
              {loading ? (
                <div className="flex items-center justify-center py-10">
                  <RefreshCw size={22} className="animate-spin text-text-secondary" />
                </div>
              ) : !data?.success ? (
                <div className="py-6 text-sm text-text-secondary">{data?.message || "No se pudo cargar"}</div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    {data?.canal?.avatarUrl ? (
                      <img
                        src={data.canal.avatarUrl}
                        alt={data.canal.nombre || "Canal"}
                        className="w-10 h-10 rounded-full object-cover bg-black/30"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-black/30" />
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{data?.canal?.nombre}</p>
                      <p className="text-xs text-text-secondary truncate">{data?.canal?.slug}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-black/20 rounded-lg p-3">
                      <p className="text-xs text-text-secondary">Visibilidad</p>
                      <p className="text-sm font-medium mt-1">{data?.video?.visibility ?? ""}</p>
                    </div>
                    <div className="bg-black/20 rounded-lg p-3">
                      <p className="text-xs text-text-secondary">Estado media</p>
                      <p className="text-sm font-medium mt-1">{data?.media?.status ?? ""}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-black/20 rounded-lg p-3">
                      <p className="text-xs text-text-secondary">Vistas</p>
                      <p className="text-sm font-medium mt-1">{data?.video?.views ?? 0}</p>
                    </div>
                    <div className="bg-black/20 rounded-lg p-3">
                      <p className="text-xs text-text-secondary">Likes</p>
                      <p className="text-sm font-medium mt-1">{data?.video?.likes ?? 0}</p>
                    </div>
                    <div className="bg-black/20 rounded-lg p-3">
                      <p className="text-xs text-text-secondary">Comentarios</p>
                      <p className="text-sm font-medium mt-1">{data?.video?.comments ?? 0}</p>
                    </div>
                    <div className="bg-black/20 rounded-lg p-3">
                      <p className="text-xs text-text-secondary">Compartidos</p>
                      <p className="text-sm font-medium mt-1">{data?.video?.shares ?? 0}</p>
                    </div>
                  </div>

                  <div className="bg-black/20 rounded-lg p-3">
                    <p className="text-xs text-text-secondary">Descripción</p>
                    <p className="text-sm mt-1 whitespace-pre-wrap break-words">{data?.video?.description ?? ""}</p>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <a
                      href={`/watch?v=${videoYoutubeId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded bg-yt-blue hover:bg-blue-600 text-xs font-medium transition-colors"
                    >
                      <ExternalLink size={14} />
                      Abrir
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
