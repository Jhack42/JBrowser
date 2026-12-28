"use client";

import { useEffect, useState } from "react";
import { X, Trash2, Loader2, AlertTriangle, Link2Off, CheckSquare, Square } from "lucide-react";
import { toast } from "sonner";
import { getApiUrl } from "@/lib/config";

interface Plataforma {
  id: number;
  nombre: string;
  urlImg: string | null;
}

interface EliminarPlataformaProps {
  plataforma: Plataforma;
  onClose: () => void;
  onSuccess: () => void;
}

interface ImpactoEliminacion {
  canales: Array<{ id: number; nombre: string; slug: string; videos: number }>;
  totalCanales: number;
  totalVideos: number;
}

interface CanalVideo {
  id: number;
  slug: string;
  titulo: string;
  vistas: number;
  creadoEn: string;
}

export default function EliminarPlataforma({ plataforma, onClose, onSuccess }: EliminarPlataformaProps) {
  const [deleting, setDeleting] = useState(false);
  const [loadingImpacto, setLoadingImpacto] = useState(true);
  const [impacto, setImpacto] = useState<ImpactoEliminacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedChannelIds, setSelectedChannelIds] = useState<Set<number>>(new Set());
  const [selectedVideoIds, setSelectedVideoIds] = useState<Set<number>>(new Set());
  const [channelVideos, setChannelVideos] = useState<Record<number, CanalVideo[]>>({});
  const [loadingChannelVideos, setLoadingChannelVideos] = useState<Set<number>>(new Set());
  const [channelVideoErrors, setChannelVideoErrors] = useState<Record<number, string>>({});

  useEffect(() => {
    const loadImpacto = async () => {
      try {
        setLoadingImpacto(true);
        setError(null);
        const response = await fetch(
          `${getApiUrl()}/admin/plataformas/${plataforma.id}/impacto-eliminacion`,
          { credentials: "include" }
        );
        const data = await response.json() as {
          success: boolean;
          canales?: ImpactoEliminacion["canales"];
          totalCanales?: number;
          totalVideos?: number;
          message?: string;
        };
        if (!response.ok || !data.success) {
          throw new Error(data.message || `Error HTTP ${response.status}`);
        }
        setImpacto({
          canales: data.canales || [],
          totalCanales: data.totalCanales || 0,
          totalVideos: data.totalVideos || 0,
        });
      } catch (loadError) {
        console.error("Error cargando asociaciones de plataforma:", loadError);
        setError(loadError instanceof Error ? loadError.message : "No se pudieron cargar las asociaciones");
      } finally {
        setLoadingImpacto(false);
      }
    };

    loadImpacto();
  }, [plataforma.id]);

  const loadChannelVideos = async (canalId: number) => {
    if (channelVideos[canalId] || loadingChannelVideos.has(canalId)) return;
    setLoadingChannelVideos((current) => new Set(current).add(canalId));
    setChannelVideoErrors((current) => {
      const next = { ...current };
      delete next[canalId];
      return next;
    });
    try {
      const response = await fetch(
        `${getApiUrl()}/admin/plataformas/${plataforma.id}/canales/${canalId}/videos`,
        { credentials: "include" }
      );
      const data = await response.json() as {
        success: boolean;
        videos?: CanalVideo[];
        message?: string;
      };
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      setChannelVideos((current) => ({ ...current, [canalId]: data.videos || [] }));
    } catch (loadError) {
      console.error("Error cargando videos del canal:", loadError);
      setChannelVideoErrors((current) => ({
        ...current,
        [canalId]: loadError instanceof Error ? loadError.message : "No se pudieron cargar los videos",
      }));
    } finally {
      setLoadingChannelVideos((current) => {
        const next = new Set(current);
        next.delete(canalId);
        return next;
      });
    }
  };

  const toggleChannel = (canalId: number, selected: boolean) => {
    setSelectedChannelIds((current) => {
      const next = new Set(current);
      if (selected) next.add(canalId);
      else next.delete(canalId);
      return next;
    });
    if (selected) {
      void loadChannelVideos(canalId);
      return;
    }
    const channelVideoIds = new Set((channelVideos[canalId] || []).map((video) => video.id));
    const otherSelectedChannelVideoIds = new Set(
      [...selectedChannelIds]
        .filter((selectedId) => selectedId !== canalId)
        .flatMap((selectedId) => (channelVideos[selectedId] || []).map((video) => video.id))
    );
    setSelectedVideoIds((current) => new Set(
      [...current].filter((videoId) => !channelVideoIds.has(videoId) || otherSelectedChannelVideoIds.has(videoId))
    ));
  };

  const toggleAllChannels = (selected: boolean) => {
    const channels = impacto?.canales || [];
    setSelectedChannelIds(selected ? new Set(channels.map((canal) => canal.id)) : new Set());
    if (selected) {
      channels.forEach((canal) => void loadChannelVideos(canal.id));
      return;
    }
    setSelectedVideoIds(new Set());
  };

  const toggleVideo = (videoId: number, selected: boolean) => {
    setSelectedVideoIds((current) => {
      const next = new Set(current);
      if (selected) next.add(videoId);
      else next.delete(videoId);
      return next;
    });
  };

  const toggleAllChannelVideos = (canalId: number, selected: boolean) => {
    const videoIds = (channelVideos[canalId] || []).map((video) => video.id);
    setSelectedVideoIds((current) => {
      const next = new Set(current);
      videoIds.forEach((videoId) => {
        if (selected) next.add(videoId);
        else next.delete(videoId);
      });
      return next;
    });
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      const apiUrl = getApiUrl();
      
      const response = await fetch(`${apiUrl}/admin/plataformas/${plataforma.id}`, {
        method: "DELETE",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          canalesSeleccionados: [...selectedChannelIds],
          videosSeleccionados: [...selectedVideoIds],
        }),
      });
      
      const data = await response.json() as {
        success: boolean;
        message?: string;
        canalesDesvinculados?: number;
        videosDesvinculados?: number;
      };
      if (!response.ok || !data.success) {
        throw new Error(data.message || `Error HTTP ${response.status}`);
      }
      toast.success(
        `${data.message || "Plataforma eliminada"} (${selectedChannelIds.size} canales y ${selectedVideoIds.size} videos borrados)`
      );
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Error eliminando plataforma:", error);
      toast.error(error instanceof Error ? error.message : "Error al eliminar la plataforma");
    } finally {
      setDeleting(false);
    }
  };

  const allChannelsSelected = Boolean(
    impacto?.canales.length && selectedChannelIds.size === impacto.canales.length
  );
  const selectedChannelVideosPending = [...selectedChannelIds].some(
    (canalId) => loadingChannelVideos.has(canalId) || !channelVideos[canalId]
  );

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-studio-card rounded-xl w-full max-w-3xl max-h-[92vh] border border-border flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-medium flex items-center gap-2">
            <AlertTriangle size={20} className="text-red-400" />
            Eliminar plataforma
          </h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-surface-hover rounded transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
            <p className="text-sm text-red-300">
              Se eliminará la plataforma. Los canales que marques también se borrarán; sus videos solo se borrarán si los seleccionas. Los demás videos de esos canales se conservarán sin canal. Los canales no marcados se conservarán y solo perderán su asociación a la plataforma.
            </p>
          </div>

          <div className="flex items-center gap-3 p-4 bg-studio-input rounded-lg">
            {plataforma.urlImg ? (
              <img
                src={plataforma.urlImg}
                alt={plataforma.nombre}
                className="w-12 h-12 object-contain"
              />
            ) : (
              <div className="w-12 h-12 rounded bg-surface flex items-center justify-center">
                <Trash2 size={24} className="text-text-secondary" />
              </div>
            )}
            <div>
              <p className="text-sm font-medium">{plataforma.nombre}</p>
              <p className="text-xs text-text-secondary">ID: {plataforma.id}</p>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-studio-input p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Link2Off size={16} className="text-amber-400" />
                  Canales y videos asociados
                </div>
                {!loadingImpacto && impacto && (
                  <p className="mt-1 text-xs text-text-secondary">
                    {impacto.totalCanales} canales · {impacto.totalVideos} videos
                  </p>
                )}
              </div>
              {impacto && impacto.canales.length > 0 && (
                <button
                  type="button"
                  onClick={() => toggleAllChannels(!allChannelsSelected)}
                  disabled={loadingImpacto}
                  className="inline-flex items-center gap-2 self-start rounded-md border border-border px-3 py-1.5 text-xs hover:bg-surface-hover disabled:opacity-50"
                >
                  {allChannelsSelected ? <CheckSquare size={15} /> : <Square size={15} />}
                  {allChannelsSelected ? "Quitar selección" : "Seleccionar todos los canales"}
                </button>
              )}
            </div>
            {loadingImpacto ? (
              <div className="flex items-center gap-2 py-2 text-sm text-text-secondary">
                <Loader2 size={16} className="animate-spin" />
                Cargando canales y videos...
              </div>
            ) : error ? (
              <p className="text-sm text-red-300">{error}</p>
            ) : impacto ? (
              impacto.canales.length === 0 ? (
                <p className="py-2 text-sm text-text-secondary">No hay canales asociados a esta plataforma.</p>
              ) : (
                <ul className="max-h-[45vh] overflow-y-auto divide-y divide-border">
                  {impacto.canales.map((canal) => {
                    const selected = selectedChannelIds.has(canal.id);
                    const videos = channelVideos[canal.id] || [];
                    const allVideosSelected = videos.length > 0 && videos.every((video) => selectedVideoIds.has(video.id));
                    return (
                      <li key={canal.id} className="py-2">
                        <label className="flex cursor-pointer items-start gap-3 rounded-md px-2 py-2 hover:bg-surface-hover">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={(event) => toggleChannel(canal.id, event.target.checked)}
                            className="mt-0.5 accent-red-500"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                              <span className="truncate text-sm font-medium">{canal.nombre}</span>
                              <span className="shrink-0 text-xs text-text-secondary">
                                {canal.videos} {canal.videos === 1 ? "video" : "videos"}
                              </span>
                            </span>
                            <span className="block truncate text-xs text-text-secondary">{canal.slug}</span>
                          </span>
                        </label>

                        {selected && (
                          <div className="ml-6 mt-1 border-l border-border pl-3">
                            {loadingChannelVideos.has(canal.id) ? (
                              <p className="flex items-center gap-2 py-2 text-xs text-text-secondary">
                                <Loader2 size={14} className="animate-spin" />
                                Cargando videos...
                              </p>
                            ) : channelVideoErrors[canal.id] ? (
                              <div className="flex items-center justify-between gap-2 py-2">
                                <p className="text-xs text-red-300">{channelVideoErrors[canal.id]}</p>
                                <button
                                  type="button"
                                  onClick={() => void loadChannelVideos(canal.id)}
                                  className="shrink-0 text-xs text-yt-blue hover:underline"
                                >
                                  Reintentar
                                </button>
                              </div>
                            ) : videos.length === 0 ? (
                              <p className="py-2 text-xs text-text-secondary">Este canal no tiene videos enlazados.</p>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => toggleAllChannelVideos(canal.id, !allVideosSelected)}
                                  className="mb-1 inline-flex items-center gap-2 rounded px-2 py-1 text-xs text-text-secondary hover:bg-surface-hover"
                                >
                                  {allVideosSelected ? <CheckSquare size={14} /> : <Square size={14} />}
                                  {allVideosSelected ? "Quitar selección de videos" : "Seleccionar todos los videos"}
                                </button>
                                {videos.map((video) => (
                                  <label
                                    key={video.id}
                                    className="flex cursor-pointer items-start gap-2 rounded px-2 py-1.5 hover:bg-surface-hover"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selectedVideoIds.has(video.id)}
                                      onChange={(event) => toggleVideo(video.id, event.target.checked)}
                                      className="mt-0.5 accent-red-500"
                                    />
                                    <span className="min-w-0 flex-1">
                                      <span className="block truncate text-xs">{video.titulo || video.slug}</span>
                                      <span className="text-[11px] text-text-secondary">
                                        ID: {video.id} · {Number(video.vistas || 0).toLocaleString()} vistas
                                      </span>
                                    </span>
                                  </label>
                                ))}
                              </>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )
            ) : null}
            <p className="text-xs text-text-secondary">
              Canales marcados: {selectedChannelIds.size} · Videos marcados para borrar: {selectedVideoIds.size}
            </p>
          </div>

          <p className="text-sm text-text-secondary">
            ¿Deseas continuar y eliminar <span className="font-medium text-foreground">"{plataforma.nombre}"</span>?
          </p>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="flex-1 bg-studio-input hover:bg-surface-hover text-foreground px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={handleDelete}
              disabled={
                deleting ||
                loadingImpacto ||
                !impacto ||
                Boolean(error) ||
                Object.keys(channelVideoErrors).length > 0 ||
                selectedChannelVideosPending
              }
              className="flex-1 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {deleting ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Eliminando...
                </>
              ) : (
                <>
                  <Trash2 size={16} />
                  Eliminar plataforma
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
