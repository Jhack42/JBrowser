"use client";

import { useState } from "react";
import { X, Download, Loader2, CheckCircle2, AlertCircle, Youtube, User, Eye, ThumbsUp, MessageCircle, Clock } from "lucide-react";

interface VideoMetadata {
  video_id: string;
  title: string;
  slug?: string;
  description?: string;
  duration_seconds: number;
  channel: {
    id?: string;
    name?: string;
    url?: string;
    handle?: string;
  };
  stats: {
    views?: number;
    likes?: number;
    comments?: number;
  };
  upload_date?: string;
  published_at?: string;
  categories?: string[];
  tags?: string[];
  technical?: {
    format?: string;
    width?: number;
    height?: number;
    fps?: number;
  };
  urls?: {
    original?: string;
    webpage?: string;
    thumbnail?: string;
  };
}

interface ChannelMetadata {
  channel_id?: string;
  name?: string;
  handle?: string;
  description?: string;
  subscribers_text?: string;
  videos_count_text?: string;
  total_views_text?: string;
  avatar_url?: string;
  banner_url?: string;
  country?: string;
  joined_date?: string;
}

interface YouTubeExtractModalProps {
  isOpen: boolean;
  onClose: () => void;
  canalId: string;
}

interface DuplicateVideoData {
  videoId: number;
  video_id: string;
  existing: any;
  new: any;
  differences: string[];
  missing_in_existing: string[];
  has_media_record: boolean;
}

interface VideoMetadataResponse {
  success: boolean;
  message?: string;
  data: VideoMetadata;
}

interface ChannelMetadataResponse {
  success: boolean;
  message?: string;
  data: ChannelMetadata;
}

interface UploadResponse {
  success: boolean;
  message?: string;
  videoId?: number;
  video_id?: string;
  existing?: any;
  new?: any;
  differences?: string[];
  missing_in_existing?: string[];
  has_media_record?: boolean;
}

interface UpdateResponse {
  success: boolean;
  message?: string;
}

export default function YouTubeExtractModal({ isOpen, onClose, canalId }: YouTubeExtractModalProps) {
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState("1080p");
  const [loading, setLoading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [videoMetadata, setVideoMetadata] = useState<VideoMetadata | null>(null);
  const [channelMetadata, setChannelMetadata] = useState<ChannelMetadata | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [duplicateData, setDuplicateData] = useState<DuplicateVideoData | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [redownloadVideo, setRedownloadVideo] = useState(false);

  if (!isOpen) return null;

  const handleExtractMetadata = async () => {
    if (!url.trim()) {
      setError("Por favor ingresa una URL de YouTube");
      return;
    }

    setLoading(true);
    setError("");
    setVideoMetadata(null);
    setChannelMetadata(null);

    try {
      const apiUrl = "/api/backend";
      
      // Extraer metadata del video
      const videoResponse = await fetch(`${apiUrl}/videos/youtube/extract-metadata`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ url }),
      });

      const videoData = (await videoResponse.json()) as VideoMetadataResponse;

      if (!videoData.success) {
        throw new Error(videoData.message || "Error extrayendo metadata del video");
      }

      setVideoMetadata(videoData.data);

      // Extraer metadata del canal
      const channelUrl = videoData.data.channel.url || `https://www.youtube.com/channel/${videoData.data.channel.id}`;
      
      try {
        const channelResponse = await fetch(`${apiUrl}/videos/youtube/extract-channel`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ url: channelUrl }),
        });

        const channelData = (await channelResponse.json()) as ChannelMetadataResponse;
        if (channelData.success) {
          setChannelMetadata(channelData.data);
        }
      } catch (err) {
        console.warn("No se pudo extraer metadata del canal:", err);
      }

    } catch (err: any) {
      setError(err.message || "Error extrayendo metadata");
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmExtraction = async () => {
    setExtracting(true);
    setError("");

    try {
      const apiUrl = "/api/backend";
      
      const response = await fetch(`${apiUrl}/videos/youtube/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          url,
          canalId,
          quality,
        }),
      });

      const data = (await response.json()) as UploadResponse;

      // Check for duplicate video (HTTP 409)
      if (response.status === 409) {
        setDuplicateData({
          videoId: data.videoId!,
          video_id: data.video_id!,
          existing: data.existing,
          new: data.new,
          differences: data.differences || [],
          missing_in_existing: data.missing_in_existing || [],
          has_media_record: data.has_media_record ?? false,
        });
        setShowComparison(true);
        setExtracting(false);
        return;
      }

      if (!data.success) {
        throw new Error(data.message || "Error iniciando extracción");
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
        setUrl("");
        setVideoMetadata(null);
        setChannelMetadata(null);
        setSuccess(false);
      }, 2000);

    } catch (err: any) {
      setError(err.message || "Error iniciando extracción");
    } finally {
      setExtracting(false);
    }
  };

  const handleUpdateExisting = async (updateFields: string[]) => {
    setUpdating(true);
    setError("");

    try {
      const apiUrl = "/api/backend";
      
      const response = await fetch(`${apiUrl}/videos/youtube/update-existing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          videoId: duplicateData?.videoId,
          url,
          updateFields,
          redownloadVideo,
        }),
      });

      const data = (await response.json()) as UpdateResponse;

      if (!data.success) {
        throw new Error(data.message || "Error actualizando video");
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
        setUrl("");
        setVideoMetadata(null);
        setChannelMetadata(null);
        setDuplicateData(null);
        setShowComparison(false);
        setSuccess(false);
      }, 2000);

    } catch (err: any) {
      setError(err.message || "Error actualizando video");
    } finally {
      setUpdating(false);
    }
  };

  const handleCreateSeparate = () => {
    setShowComparison(false);
    setDuplicateData(null);
    setError("No se puede crear un video duplicado. El video ya existe en la base de datos.");
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatNumber = (num?: number) => {
    if (!num) return "0";
    return num.toLocaleString();
  };

  // Comparison Modal
  if (showComparison && duplicateData) {
    const existingVideo = duplicateData.existing ?? {};
    const newVideo = duplicateData.new ?? {};

    return (
      <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
        <div className="bg-surface-elevated rounded-xl max-w-5xl w-full max-h-[90vh] overflow-y-auto">
          {/* Header */}
          <div className="sticky top-0 bg-surface-elevated border-b border-border p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertCircle className="text-yellow-500" size={28} />
              <h2 className="text-2xl font-bold">Video Duplicado Detectado</h2>
            </div>
            <button
              onClick={() => {
                setShowComparison(false);
                setDuplicateData(null);
              }}
              className="p-2 hover:bg-surface-hover rounded-lg transition"
            >
              <X size={24} />
            </button>
          </div>

          <div className="p-6 space-y-6">
            {/* Warning Message */}
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-4">
              <p className="text-yellow-500 font-medium">
                Este video ya existe en la base de datos (ID: {duplicateData.videoId})
              </p>
              <p className="text-sm text-text-secondary mt-1">
                Puedes actualizar los datos faltantes o incompletos del video existente.
              </p>
            </div>

            {/* Missing Fields */}
            {duplicateData.missing_in_existing.length > 0 && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
                <h3 className="font-semibold text-red-500 mb-2">Datos Faltantes en el Video Existente:</h3>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  {duplicateData.missing_in_existing.map((field, idx) => (
                    <li key={idx} className="text-red-400">{field}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Differences */}
            {duplicateData.differences.length > 0 && (
              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-4">
                <h3 className="font-semibold text-blue-500 mb-2">Diferencias Detectadas:</h3>
                <ul className="list-disc list-inside space-y-1 text-sm">
                  {duplicateData.differences.map((diff, idx) => (
                    <li key={idx} className="text-blue-400">{diff}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Comparison Table */}
            <div className="grid md:grid-cols-2 gap-4">
              {/* Existing Data */}
              <div className="bg-surface-hover rounded-lg p-4">
                <h3 className="font-semibold mb-3 text-red-400">Datos Actuales (BD)</h3>
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-text-secondary">Título:</span>
                    <p className="font-medium">{existingVideo.titulo || "(vacío)"}</p>
                  </div>
                  <div>
                    <span className="text-text-secondary">Canal:</span>
                    <p className="font-medium">{existingVideo.canal_nombre || "(sin asignar)"}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-text-secondary">Vistas:</span>
                      <p className="font-medium">{formatNumber(existingVideo.vistas_count)}</p>
                    </div>
                    <div>
                      <span className="text-text-secondary">Likes:</span>
                      <p className="font-medium">{formatNumber(existingVideo.like_count)}</p>
                    </div>
                  </div>
                  <div>
                    <span className="text-text-secondary">Duración:</span>
                    <p className="font-medium">{existingVideo.duration_seconds ? formatDuration(existingVideo.duration_seconds) : "(vacío)"}</p>
                  </div>
                  <div>
                    <span className="text-text-secondary">Assets:</span>
                    <p className="font-medium">{existingVideo.assets_count || 0} imágenes</p>
                  </div>
                </div>
              </div>

              {/* New Data */}
              <div className="bg-surface-hover rounded-lg p-4">
                <h3 className="font-semibold mb-3 text-green-400">Datos de YouTube</h3>
                <div className="space-y-2 text-sm">
                  <div>
                    <span className="text-text-secondary">Título:</span>
                    <p className="font-medium">{newVideo.titulo || "(vacío)"}</p>
                  </div>
                  <div>
                    <span className="text-text-secondary">Canal ID:</span>
                    <p className="font-medium">{newVideo.canales_id || "(sin asignar)"}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-text-secondary">Vistas:</span>
                      <p className="font-medium">{formatNumber(newVideo.vistas_count)}</p>
                    </div>
                    <div>
                      <span className="text-text-secondary">Likes:</span>
                      <p className="font-medium">{formatNumber(newVideo.like_count)}</p>
                    </div>
                  </div>
                  <div>
                    <span className="text-text-secondary">Duración:</span>
                    <p className="font-medium">{newVideo.duration_seconds ? formatDuration(newVideo.duration_seconds) : "(vacío)"}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
                <AlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={20} />
                <p className="text-red-500 text-sm">{error}</p>
              </div>
            )}

            {/* Success Message */}
            {success && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 flex items-start gap-3">
                <CheckCircle2 className="text-green-500 flex-shrink-0 mt-0.5" size={20} />
                <div className="text-green-500 text-sm">
                  <p className="font-semibold">¡Video y canal actualizados exitosamente!</p>
                  <p className="text-xs mt-1 text-green-400">Se sincronizaron todos los datos con YouTube (título, descripción, estadísticas, canal, avatar, banner)</p>
                </div>
              </div>
            )}

            <div className="space-y-6">
              {/* Media Record Status */}
              <div className={`rounded-lg p-4 ${
                duplicateData?.has_media_record 
                  ? 'bg-green-500/10 border border-green-500/30' 
                  : 'bg-yellow-500/10 border border-yellow-500/30'
              }`}>
                <div className="flex items-start gap-3">
                  {duplicateData?.has_media_record ? (
                    <CheckCircle2 className="text-green-500 flex-shrink-0 mt-0.5" size={20} />
                  ) : (
                    <AlertCircle className="text-yellow-500 flex-shrink-0 mt-0.5" size={20} />
                  )}
                  <div className="flex-1">
                    <p className="font-medium text-sm">
                      {duplicateData?.has_media_record 
                        ? 'Registros de Media Encontrados' 
                        : 'Registros de Media Creados Automáticamente'
                      }
                    </p>
                    <p className="text-xs text-text-secondary mt-1">
                      {duplicateData?.has_media_record 
                        ? 'El video ya tiene registros en las tablas media y video_media.' 
                        : 'El video no tenía registros en media/video_media. Se han creado automáticamente y están listos para la descarga.'
                      }
                    </p>
                  </div>
                </div>
              </div>

              {/* Re-download Video Option */}
              <div className="bg-surface-hover rounded-lg p-4">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={redownloadVideo}
                    onChange={(e) => setRedownloadVideo(e.target.checked)}
                    className="w-5 h-5 rounded border-border bg-surface-elevated text-primary focus:ring-2 focus:ring-primary cursor-pointer"
                    disabled={updating}
                  />
                  <div className="flex-1">
                    <p className="font-medium text-sm">Volver a descargar el archivo de video</p>
                    <p className="text-xs text-text-secondary mt-1">
                      Si está marcado, se descargará nuevamente el video desde YouTube. Por defecto, solo se actualizan los metadatos si el video ya existe localmente.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              <button
                onClick={() => {
                  setShowComparison(false);
                  setDuplicateData(null);
                }}
                className="flex-1 px-6 py-3 bg-surface-hover hover:bg-surface-hover/80 rounded-lg font-medium transition"
                disabled={updating}
              >
                Cancelar
              </button>
              <button
                onClick={() => handleUpdateExisting(["all"])}
                disabled={updating}
                className="flex-1 px-6 py-3 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium transition flex items-center justify-center gap-2"
              >
                {updating ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Sincronizando...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={20} />
                    Sincronizar Todo con YouTube
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-surface-elevated rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="sticky top-0 bg-surface-elevated border-b border-border p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Youtube className="text-red-500" size={28} />
            <h2 className="text-2xl font-bold">Extraer Video de YouTube</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-surface-hover rounded-lg transition"
          >
            <X size={24} />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* URL Input */}
          <div className="space-y-2">
            <label className="text-sm font-medium">URL del Video de YouTube</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                className="flex-1 bg-surface-hover border border-border rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={loading || extracting}
              />
              <button
                onClick={handleExtractMetadata}
                disabled={loading || extracting || !url.trim()}
                className="px-6 py-3 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium transition flex items-center gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={20} />
                    Extrayendo...
                  </>
                ) : (
                  <>
                    <Download size={20} />
                    Extraer Metadata
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quality Selection */}
          {videoMetadata && (
            <div className="space-y-2">
              <label className="text-sm font-medium">Calidad de Descarga</label>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="w-full bg-surface-hover border border-border rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-primary"
                disabled={extracting}
              >
                <option value="best">Mejor Calidad Disponible</option>
                <option value="2160p">2160p (4K)</option>
                <option value="1440p">1440p (2K)</option>
                <option value="1080p">1080p (Full HD)</option>
                <option value="720p">720p (HD)</option>
                <option value="480p">480p (SD)</option>
                <option value="360p">360p (Low)</option>
              </select>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 flex items-start gap-3">
              <AlertCircle className="text-red-500 flex-shrink-0 mt-0.5" size={20} />
              <p className="text-red-500 text-sm">{error}</p>
            </div>
          )}

          {/* Success Message */}
          {success && (
            <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4 flex items-start gap-3">
              <CheckCircle2 className="text-green-500 flex-shrink-0 mt-0.5" size={20} />
              <p className="text-green-500 text-sm">¡Video en proceso de extracción! Se registrará automáticamente en tu canal.</p>
            </div>
          )}

          {/* Video Metadata Preview */}
          {videoMetadata && (
            <div className="space-y-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Youtube size={20} className="text-red-500" />
                Información del Video
              </h3>

              {/* Thumbnail */}
              {videoMetadata.urls?.thumbnail && (
                <div className="relative aspect-video rounded-lg overflow-hidden bg-surface-hover">
                  <img
                    src={videoMetadata.urls.thumbnail}
                    alt={videoMetadata.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {/* Video Details */}
              <div className="bg-surface-hover rounded-lg p-4 space-y-3">
                <h4 className="font-semibold text-lg">{videoMetadata.title}</h4>
                
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div className="flex items-center gap-2">
                    <Eye size={16} className="text-blue-400" />
                    <span className="text-text-secondary">{formatNumber(videoMetadata.stats.views)} vistas</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <ThumbsUp size={16} className="text-green-400" />
                    <span className="text-text-secondary">{formatNumber(videoMetadata.stats.likes)} likes</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MessageCircle size={16} className="text-purple-400" />
                    <span className="text-text-secondary">{formatNumber(videoMetadata.stats.comments)} comentarios</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock size={16} className="text-orange-400" />
                    <span className="text-text-secondary">{formatDuration(videoMetadata.duration_seconds)}</span>
                  </div>
                </div>

                {videoMetadata.description && (
                  <div className="pt-3 border-t border-border">
                    <p className="text-sm text-text-secondary line-clamp-3">
                      {videoMetadata.description}
                    </p>
                  </div>
                )}

                {videoMetadata.technical && (
                  <div className="pt-3 border-t border-border">
                    <p className="text-xs text-text-secondary">
                      Resolución: {videoMetadata.technical.width}x{videoMetadata.technical.height} • 
                      FPS: {videoMetadata.technical.fps} • 
                      Formato: {videoMetadata.technical.format?.toUpperCase()}
                    </p>
                  </div>
                )}
              </div>

              {/* Channel Metadata */}
              {channelMetadata && (
                <div className="bg-surface-hover rounded-lg p-4 space-y-3">
                  <h4 className="font-semibold flex items-center gap-2">
                    <User size={18} />
                    Información del Canal
                  </h4>
                  
                  <div className="flex items-center gap-3">
                    {channelMetadata.avatar_url && (
                      <img
                        src={channelMetadata.avatar_url}
                        alt={channelMetadata.name || "Canal"}
                        className="w-12 h-12 rounded-full"
                      />
                    )}
                    <div>
                      <p className="font-medium">{channelMetadata.name}</p>
                      <p className="text-sm text-text-secondary">{channelMetadata.handle}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-sm pt-2">
                    <div>
                      <p className="text-text-secondary text-xs">Suscriptores</p>
                      <p className="font-medium">{channelMetadata.subscribers_text || "N/A"}</p>
                    </div>
                    <div>
                      <p className="text-text-secondary text-xs">Videos</p>
                      <p className="font-medium">{channelMetadata.videos_count_text || "N/A"}</p>
                    </div>
                    <div>
                      <p className="text-text-secondary text-xs">Vistas Totales</p>
                      <p className="font-medium">{channelMetadata.total_views_text || "N/A"}</p>
                    </div>
                  </div>

                  {channelMetadata.country && (
                    <p className="text-xs text-text-secondary pt-2 border-t border-border">
                      País: {channelMetadata.country} • {channelMetadata.joined_date}
                    </p>
                  )}
                </div>
              )}

              {/* Confirm Button */}
              <div className="flex gap-3 pt-4">
                <button
                  onClick={onClose}
                  className="flex-1 px-6 py-3 bg-surface-hover hover:bg-surface-hover/80 rounded-lg font-medium transition"
                  disabled={extracting}
                >
                  Cancelar
                </button>
                <button
                  onClick={handleConfirmExtraction}
                  disabled={extracting}
                  className="flex-1 px-6 py-3 bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-lg font-medium transition flex items-center justify-center gap-2"
                >
                  {extracting ? (
                    <>
                      <Loader2 className="animate-spin" size={20} />
                      Extrayendo...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={20} />
                      Confirmar y Extraer
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
