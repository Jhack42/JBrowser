"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Save, X, ChevronRight } from "lucide-react";
import PopapPlataformas from "@/components/popaps_globales/PopapPlataformas";
import PopapVideoTipo from "@/components/popaps_globales/PopapVideoTipo";
import PopapVideosExtraidos from "@/components/popaps_globales/PopapVideosExtraidos";
import { getApiUrl } from "@/lib/config";

interface VisibilityOption {
  id: number;
  nombre: string;
  descripcion?: string;
}

interface VideoDetailsResponse {
  success: boolean;
  video?: any;
  canal?: any;
  canalExtractor?: {
    id: number;
    nombre: string;
    slug: string;
  } | null;
  plataforma?: {
    id: number;
    nombre: string;
  } | null;
  videoTipo?: {
    id: number;
    nombre: string;
  } | null;
  media?: any;
  thumbnails?: any[];
  message?: string;
}

interface VisibilidadesResponse {
  success: boolean;
  visibilidades?: VisibilityOption[];
  message?: string;
}

export default function EditarAdminVideo({
  videoId,
  videoYoutubeId,
  initialTitle,
  initialDescription,
  onSaved,
}: {
  videoId: number;
  videoYoutubeId: string;
  initialTitle: string;
  initialDescription: string;
  onSaved?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<VideoDetailsResponse | null>(null);
  const [visibilidades, setVisibilidades] = useState<VisibilityOption[]>([]);

  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState(initialDescription);
  const [videosVisibilidadId, setVideosVisibilidadId] = useState<number | "">("");
  const [plataformasId, setPlataformasId] = useState<number | null>(null);
  const [videoTipoId, setVideoTipoId] = useState<number | null>(null);
  const [canalExtractorId, setCanalExtractorId] = useState<number | null>(null);

  const [selectedPlataformaNombre, setSelectedPlataformaNombre] = useState<string | null>(null);
  const [selectedVideoTipoNombre, setSelectedVideoTipoNombre] = useState<string | null>(null);
  const [selectedCanalExtractorNombre, setSelectedCanalExtractorNombre] = useState<string | null>(null);

  const [showPlataformasPopup, setShowPlataformasPopup] = useState(false);
  const [showVideoTipoPopup, setShowVideoTipoPopup] = useState(false);
  const [showCanalExtractorPopup, setShowCanalExtractorPopup] = useState(false);

  useEffect(() => {
    setTitle(initialTitle);
    setDescription(initialDescription);
  }, [initialTitle, initialDescription]);

  useEffect(() => {
    if (!open) return;

    const fetchAll = async () => {
      try {
        setLoading(true);
        setError(null);

        const apiUrl = getApiUrl();
        const [detailsRes, visRes] = await Promise.all([
          fetch(`${apiUrl}/admin/videos/${videoId}`, { credentials: "include" }),
          fetch(`${apiUrl}/public/videos/visibilidades`, { credentials: "include" }),
        ]);

        const detailsJson = (await detailsRes.json()) as VideoDetailsResponse;
        const visJson = (await visRes.json()) as VisibilidadesResponse;

        setDetails(detailsJson);
        if (visJson.success) {
          setVisibilidades(visJson.visibilidades || []);
        } else {
          setVisibilidades([]);
        }

        if (detailsJson.success && detailsJson.video) {
          if (typeof detailsJson.video.title === "string") setTitle(detailsJson.video.title);
          if (typeof detailsJson.video.description === "string") setDescription(detailsJson.video.description);
          if (detailsJson.video.videosVisibilidadId != null) {
            setVideosVisibilidadId(Number(detailsJson.video.videosVisibilidadId));
          }
          if (detailsJson.video.plataformasId != null) {
            setPlataformasId(Number(detailsJson.video.plataformasId));
          }
          if (detailsJson.video.videoTipoId != null) {
            setVideoTipoId(Number(detailsJson.video.videoTipoId));
          }
          if (detailsJson.canalExtractor?.id != null) {
            setCanalExtractorId(Number(detailsJson.canalExtractor.id));
          }
          if (detailsJson.plataforma?.nombre) {
            setSelectedPlataformaNombre(detailsJson.plataforma.nombre);
          }
          if (detailsJson.videoTipo?.nombre) {
            setSelectedVideoTipoNombre(detailsJson.videoTipo.nombre);
          }
          if (detailsJson.canalExtractor?.nombre) {
            setSelectedCanalExtractorNombre(detailsJson.canalExtractor.nombre);
          }
        } else if (!detailsJson.success) {
          setError(detailsJson.message || "No se pudo cargar el video");
        }
      } catch (e) {
        console.error("Error fetching admin edit data", e);
        setError("Error cargando datos");
      } finally {
        setLoading(false);
      }
    };

    fetchAll();
  }, [open, videoId]);

  const currentVisibilityLabel = useMemo(() => {
    if (!videosVisibilidadId) return null;
    return visibilidades.find((v) => v.id === Number(videosVisibilidadId))?.nombre ?? null;
  }, [videosVisibilidadId, visibilidades]);

  const handleSave = async () => {
    try {
      setSaving(true);
      setError(null);
      const apiUrl = getApiUrl();
      const res = await fetch(`${apiUrl}/admin/videos/${videoId}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          titulo: title,
          descripcion: description,
          videosVisibilidadId: videosVisibilidadId === "" ? null : Number(videosVisibilidadId),
          plataformasId: plataformasId,
          videoTipoId: videoTipoId,
          canalExtractorId: canalExtractorId,
        }),
      });

      const json = (await res.json()) as { success: boolean; message?: string };
      if (!json.success) {
        setError(json.message || "No se pudo guardar");
        return;
      }

      onSaved?.();
      setOpen(false);
    } catch (e) {
      console.error("Error saving video", e);
      setError("Error guardando cambios");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center px-3 py-2 sm:py-1.5 bg-studio-input hover:bg-surface-hover rounded text-xs transition-colors border border-border"
      >
        Editar
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-3">
          <div className="w-full max-w-2xl bg-studio-card rounded-xl border border-border overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">Editar video</p>
                <p className="text-xs text-text-secondary truncate">
                  ID: {videoYoutubeId} (db: {videoId})
                  {currentVisibilityLabel ? ` · ${currentVisibilityLabel}` : ""}
                </p>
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
              {loading ? (
                <div className="flex items-center justify-center py-10">
                  <RefreshCw size={22} className="animate-spin text-text-secondary" />
                </div>
              ) : (
                <>
                  {error && <div className="text-sm text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg p-3">{error}</div>}

                  {details?.success && details?.canal && (
                    <div className="space-y-3">
                      <div className="flex items-center gap-3">
                        {details.canal.avatarUrl ? (
                          <img
                            src={details.canal.avatarUrl}
                            alt={details.canal.nombre || "Canal"}
                            className="w-10 h-10 rounded-full object-cover bg-black/30"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-black/30" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{details.canal.nombre}</p>
                          <p className="text-xs text-text-secondary truncate">{details.canal.slug}</p>
                        </div>
                      </div>

                      {/* Información adicional */}
                      <div className="flex flex-wrap gap-2">
                        {details.canalExtractor && (
                          <span className="px-2 py-1 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20 text-xs">
                            Extraído por: {details.canalExtractor.nombre}
                          </span>
                        )}
                        {details.plataforma && (
                          <span className="px-2 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20 text-xs">
                            {details.plataforma.nombre}
                          </span>
                        )}
                        {details.videoTipo && (
                          <span className={`px-2 py-1 rounded-full border text-xs ${
                            details.videoTipo.nombre === 'short' ? 'bg-pink-500/10 text-pink-400 border-pink-500/20' :
                            details.videoTipo.nombre === 'live' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
                            details.videoTipo.nombre === 'clip' ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' :
                            'bg-green-500/10 text-green-400 border-green-500/20'
                          }`}>
                            {details.videoTipo.nombre === 'short' ? '📱 Short' :
                             details.videoTipo.nombre === 'live' ? 'Live' :
                             details.videoTipo.nombre === 'clip' ? '✂️ Clip' :
                             '🎬 Standard'}
                          </span>
                        )}
                        {details.video?.extractedAt && (
                          <span className="px-2 py-1 rounded-full bg-black/20 text-text-secondary text-xs">
                            Extraído: {new Date(details.video.extractedAt).toLocaleDateString('es-ES', { 
                              day: 'numeric', 
                              month: 'short',
                              year: 'numeric'
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-text-secondary mb-1">Título</label>
                      <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2 text-sm outline-none focus:border-yt-blue"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-text-secondary mb-1">Visibilidad</label>
                        <select
                          value={videosVisibilidadId}
                          onChange={(e) => {
                            const v = e.target.value;
                            setVideosVisibilidadId(v === "" ? "" : Number(v));
                          }}
                          className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2 text-sm outline-none focus:border-yt-blue"
                        >
                          <option value="">Sin cambios</option>
                          {visibilidades.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.nombre}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-text-secondary mb-1">Plataforma</label>
                        <button
                          type="button"
                          onClick={() => setShowPlataformasPopup(true)}
                          className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2 text-sm outline-none hover:border-yt-blue transition-colors text-left flex items-center justify-between"
                        >
                          <span className={selectedPlataformaNombre ? "text-white" : "text-text-secondary"}>
                            {selectedPlataformaNombre || details?.plataforma?.nombre || "Seleccionar..."}
                          </span>
                          <ChevronRight size={16} className="text-text-secondary" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-text-secondary mb-1">Tipo de Video</label>
                        <button
                          type="button"
                          onClick={() => setShowVideoTipoPopup(true)}
                          className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2 text-sm outline-none hover:border-yt-blue transition-colors text-left flex items-center justify-between"
                        >
                          <span className={`capitalize ${selectedVideoTipoNombre ? "text-white" : "text-text-secondary"}`}>
                            {selectedVideoTipoNombre || details?.videoTipo?.nombre || "Seleccionar..."}
                          </span>
                          <ChevronRight size={16} className="text-text-secondary" />
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs text-text-secondary mb-1">Canal Extractor</label>
                        <button
                          type="button"
                          onClick={() => setShowCanalExtractorPopup(true)}
                          className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2 text-sm outline-none hover:border-yt-blue transition-colors text-left flex items-center justify-between"
                        >
                          <span className={selectedCanalExtractorNombre ? "text-white" : "text-text-secondary"}>
                            {selectedCanalExtractorNombre || details?.canalExtractor?.nombre || "Seleccionar..."}
                          </span>
                          <ChevronRight size={16} className="text-text-secondary" />
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-text-secondary mb-1">Descripción</label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={6}
                      className="w-full bg-studio-input border border-border/70 rounded-lg px-3 py-2 text-sm outline-none focus:border-yt-blue"
                    />
                  </div>

                  {details?.success && details?.video && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="bg-black/20 rounded-lg p-3">
                        <p className="text-xs text-text-secondary">Vistas</p>
                        <p className="text-sm font-medium mt-1">{details.video.views ?? 0}</p>
                      </div>
                      <div className="bg-black/20 rounded-lg p-3">
                        <p className="text-xs text-text-secondary">Likes</p>
                        <p className="text-sm font-medium mt-1">{details.video.likes ?? 0}</p>
                      </div>
                      <div className="bg-black/20 rounded-lg p-3">
                        <p className="text-xs text-text-secondary">Comentarios</p>
                        <p className="text-sm font-medium mt-1">{details.video.comments ?? 0}</p>
                      </div>
                      <div className="bg-black/20 rounded-lg p-3">
                        <p className="text-xs text-text-secondary">Compartidos</p>
                        <p className="text-sm font-medium mt-1">{details.video.shares ?? 0}</p>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      onClick={() => setOpen(false)}
                      className="px-3 py-2 rounded bg-white/10 hover:bg-white/15 text-xs font-medium"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={handleSave}
                      disabled={saving || loading}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded bg-yt-blue hover:bg-blue-600 disabled:bg-gray-600 text-xs font-medium"
                    >
                      <Save size={14} />
                      {saving ? "Guardando..." : "Guardar"}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <PopapPlataformas
        isOpen={showPlataformasPopup}
        onClose={() => setShowPlataformasPopup(false)}
        onSelect={(plataforma) => {
          setPlataformasId(plataforma.id);
          setSelectedPlataformaNombre(plataforma.nombre);
        }}
        currentPlataformaId={plataformasId}
      />

      <PopapVideoTipo
        isOpen={showVideoTipoPopup}
        onClose={() => setShowVideoTipoPopup(false)}
        onSelect={(videoTipo) => {
          setVideoTipoId(videoTipo.id);
          setSelectedVideoTipoNombre(videoTipo.nombre);
        }}
        currentVideoTipoId={videoTipoId}
      />

      <PopapVideosExtraidos
        isOpen={showCanalExtractorPopup}
        onClose={() => setShowCanalExtractorPopup(false)}
        onSelect={(canal) => {
          setCanalExtractorId(canal.id);
          setSelectedCanalExtractorNombre(canal.nombre);
        }}
        currentCanalExtractorId={canalExtractorId}
      />
    </>
  );
}
