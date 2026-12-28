"use client";

import { useState, useEffect, useRef } from "react";
import { 
  X, 
  RefreshCw, 
  CheckCircle2, 
  XCircle, 
  AlertCircle, 
  FileVideo,
  Image as ImageIcon,
  Database,
  HardDrive,
  Download,
  Loader2
} from "lucide-react";
import { sileo } from "@/lib/sileo";
import { getApiUrl } from "@/lib/config";

interface DiagnosticResult {
  success: boolean;
  videoId: number;
  videoSlug?: string;
  fileExists: boolean;
  hasThumbnail: boolean;
  thumbnailExistsInMinio?: boolean;
  thumbnailUrl?: string | null;
  thumbnailInTemp?: boolean;
  thumbnailInTempFilename?: string | null;
  thumbnailInTempSize?: number | null;
  hasMedia: boolean;
  hasDirectMedia: boolean;
  hasVideoMediaRelation: boolean;
  videoMediaId?: number | null;
  canSyncMediaId: boolean;
  localPath: string | null;
  currentStatus: string | null;
  missingData: string[];
  possiblePath: string | null;
  fileFoundInPossiblePath: boolean;
  needsMediaUpdate: boolean;
  canRedownload: boolean;
  canRegisterMedia: boolean;
  canUpdateMediaPath: boolean;
  message: string;
  platform?: string;
}

interface YouTubeDiacnosticoModalProps {
  isOpen: boolean;
  onClose: () => void;
  videoId: number;
  videoTitle: string;
  videoYoutubeId?: string;
  onRedownload?: () => void;
}

export default function YouTubeDiacnosticoModal({
  isOpen,
  onClose,
  videoId,
  videoTitle,
  videoYoutubeId,
  onRedownload,
}: YouTubeDiacnosticoModalProps) {
  const [loading, setLoading] = useState(false);
  const [diagnostic, setDiagnostic] = useState<DiagnosticResult | null>(null);
  const [error, setError] = useState("");
  const [updatingMedia, setUpdatingMedia] = useState(false);
  const [downloadingThumbnail, setDownloadingThumbnail] = useState(false);
  const [registeringMedia, setRegisteringMedia] = useState(false);
  const [thumbnailPreviewSrc, setThumbnailPreviewSrc] = useState("");
  const [thumbnailPreviewError, setThumbnailPreviewError] = useState(false);
  const [uploadingFromTemp, setUploadingFromTemp] = useState(false);
  const diagnosticRunning = useRef(false);

  useEffect(() => {
    if (isOpen && !diagnosticRunning.current) {
      runDiagnostic();
    }
  }, [isOpen, videoId]);

  useEffect(() => {
    setThumbnailPreviewError(false);

    if (diagnostic?.thumbnailUrl) {
      const separator = diagnostic.thumbnailUrl.includes("?") ? "&" : "?";
      setThumbnailPreviewSrc(`${diagnostic.thumbnailUrl}${separator}t=${Date.now()}`);
      return;
    }

    setThumbnailPreviewSrc("/img/error-404-not-found-text-design-vector.webp");
  }, [diagnostic?.thumbnailUrl]);

  const runDiagnostic = async () => {
    if (diagnosticRunning.current) {
      return; // Ya hay un diagnostico en curso
    }

    diagnosticRunning.current = true;
    setLoading(true);
    setError("");
    setDiagnostic(null);

    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/videos/${videoId}/diagnosticar`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Error al diagnosticar el video");
      }

      const data = await response.json() as DiagnosticResult;
      setDiagnostic(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error desconocido");
    } finally {
      setLoading(false);
      diagnosticRunning.current = false;
    }
  };

  const [redownloading, setRedownloading] = useState(false);

  const handleRedownload = async () => {
    setRedownloading(true);
    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/videos/${videoId}/redownload`, {
        method: "POST",
        credentials: "include",
      });
      
      if (response.ok) {
        const data = (await response.json()) as { message?: string };
        sileo.success({ title: "Descarga iniciada", description: data.message ?? "Proceso iniciado" });
        if (onRedownload) {
          onRedownload();
        }
        onClose();
      } else {
        const errorData = await response.json() as { message?: string };
        setError(errorData.message || "Error al re-descargar video");
      }
    } catch (err) {
      console.error("Error redownloading video:", err);
      setError(err instanceof Error ? err.message : "Error al re-descargar video");
    } finally {
      setRedownloading(false);
    }
  };

  const handleRegisterMedia = async () => {
    if (!diagnostic?.possiblePath) return;
    
    setRegisteringMedia(true);
    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/videos/${videoId}/register-media`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ localPath: diagnostic.possiblePath })
      });
      
      if (response.ok) {
        // Re-ejecutar diagnostico para actualizar el estado
        await runDiagnostic();
      } else {
        const errorData = await response.json() as { message?: string };
        setError(errorData.message || "Error al registrar media");
      }
    } catch (err) {
      console.error("Error registering media:", err);
      setError(err instanceof Error ? err.message : "Error al registrar media");
    } finally {
      setRegisteringMedia(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-studio-card rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <div className="flex-1 min-w-0 mr-4">
            <h2 className="text-xl font-semibold mb-1">Diagnostico del Video</h2>
            <p className="text-sm text-text-secondary truncate">{videoTitle}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-surface-hover rounded-full transition-colors shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 size={48} className="animate-spin text-yt-blue mb-4" />
              <p className="text-text-secondary">Diagnosticando video...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center py-12">
              <AlertCircle size={48} className="text-red-400 mb-4" />
              <p className="text-red-400 mb-2">Error al diagnosticar</p>
              <p className="text-sm text-text-secondary mb-4">{error}</p>
              <button
                onClick={runDiagnostic}
                className="flex items-center gap-2 px-4 py-2 bg-yt-blue hover:bg-blue-600 rounded-lg transition-colors"
              >
                <RefreshCw size={16} />
                Reintentar
              </button>
            </div>
          ) : diagnostic ? (
            <div className="space-y-6">
              {/* Status Overview */}
              <div className="bg-studio-input rounded-lg p-4">
                <div className="flex items-center gap-3 mb-3">
                  {diagnostic.fileExists && diagnostic.missingData.length === 0 ? (
                    <CheckCircle2 size={24} className="text-green-400" />
                  ) : diagnostic.fileFoundInPossiblePath ? (
                    <AlertCircle size={24} className="text-blue-400" />
                  ) : !diagnostic.fileExists ? (
                    <XCircle size={24} className="text-red-400" />
                  ) : (
                    <AlertCircle size={24} className="text-yellow-400" />
                  )}
                  <div>
                    <h3 className="font-medium">{diagnostic.message}</h3>
                    <p className="text-xs text-text-secondary mt-1">
                      Video ID: {diagnostic.videoId}
                    </p>
                  </div>
                </div>
              </div>

              {/* Verification Steps */}
              <div className="space-y-3">
                <h3 className="font-medium text-sm text-text-secondary uppercase tracking-wide">
                  Verificaciones
                </h3>

                {/* 1. Video-Media Relationship */}
                <div className="bg-studio-input rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <Database size={20} className={diagnostic.hasMedia ? "text-green-400" : "text-red-400"} />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium">Vinculación con Media</span>
                        {diagnostic.hasMedia ? (
                          <CheckCircle2 size={16} className="text-green-400" />
                        ) : (
                          <XCircle size={16} className="text-red-400" />
                        )}
                      </div>
                      
                      {/* Estado de relación directa */}
                      <div className="space-y-2 mt-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium">videos.media_id:</span>
                          {diagnostic.hasDirectMedia ? (
                            <span className="text-xs text-green-400">✓ Configurado</span>
                          ) : (
                            <span className="text-xs text-yellow-400">⚠ No configurado</span>
                          )}
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-medium">video_media (pivot):</span>
                          {diagnostic.hasVideoMediaRelation ? (
                            <span className="text-xs text-green-400">✓ Tiene relación (ID: {diagnostic.videoMediaId})</span>
                          ) : (
                            <span className="text-xs text-red-400">✗ Sin relación</span>
                          )}
                        </div>
                      </div>

                      {/* Botón de sincronización */}
                      {diagnostic.canSyncMediaId && (
                        <button
                          onClick={async () => {
                            try {
                              const apiUrl = getApiUrl();
                              const response = await fetch(`${apiUrl}/videos/${videoId}/sync-media-id`, {
                                method: "POST",
                                credentials: "include",
                              });
                              if (response.ok) {
                                await runDiagnostic();
                              } else {
                                const errorData = await response.json() as { message?: string };
                                setError(errorData.message || "Error al sincronizar");
                              }
                            } catch (err) {
                              console.error("Error syncing media_id:", err);
                              setError("Error al sincronizar media_id");
                            }
                          }}
                          className="mt-3 flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 rounded text-xs transition-colors"
                        >
                          <RefreshCw size={14} />
                          Sincronizar videos.media_id desde video_media
                        </button>
                      )}
                      
                      <p className="text-xs text-text-secondary mt-2">
                        {diagnostic.hasDirectMedia && diagnostic.hasVideoMediaRelation
                          ? "Ambas relaciones están configuradas correctamente"
                          : diagnostic.hasVideoMediaRelation && !diagnostic.hasDirectMedia
                          ? "Usa el botón para sincronizar la relación directa"
                          : !diagnostic.hasMedia
                          ? "No se encontró vinculación con media en ninguna tabla"
                          : "Relación parcial detectada"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 2. Media Record */}
                {diagnostic.hasMedia && (
                  <div className="bg-studio-input rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <FileVideo size={20} className={diagnostic.localPath ? "text-green-400" : "text-yellow-400"} />
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">Registro en media</span>
                          {diagnostic.localPath ? (
                            <CheckCircle2 size={16} className="text-green-400" />
                          ) : (
                            <AlertCircle size={16} className="text-yellow-400" />
                          )}
                        </div>
                        <p className="text-sm text-text-secondary mb-2">
                          {diagnostic.localPath
                            ? "El registro de media contiene una ruta local"
                            : "El registro de media existe pero no tiene ruta local"}
                        </p>
                        {diagnostic.needsMediaUpdate && diagnostic.possiblePath && (
                          <button
                            onClick={async () => {
                              setUpdatingMedia(true);
                              try {
                                const apiUrl = getApiUrl();
                                const response = await fetch(`${apiUrl}/videos/${videoId}/update-media-path`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  credentials: "include",
                                  body: JSON.stringify({ localPath: diagnostic.possiblePath })
                                });
                                if (response.ok) {
                                  runDiagnostic();
                                }
                              } catch (err) {
                                console.error("Error updating media:", err);
                              } finally {
                                setUpdatingMedia(false);
                              }
                            }}
                            disabled={updatingMedia}
                            className="mt-2 flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 rounded text-xs transition-colors"
                          >
                            <Database size={14} />
                            {updatingMedia ? "Actualizando..." : "Registrar ruta en media"}
                          </button>
                        )}
                        {diagnostic.localPath && (
                          <div className="bg-studio-bg rounded p-2 mt-2">
                            <p className="text-xs text-text-secondary mb-1">Ruta local:</p>
                            <p className="text-xs font-mono break-all">{diagnostic.localPath}</p>
                          </div>
                        )}
                        {diagnostic.currentStatus && (
                          <div className="mt-2 flex items-center gap-2">
                            <span className="text-xs text-text-secondary">Estado:</span>
                            <span className={`text-xs px-2 py-0.5 rounded ${
                              diagnostic.currentStatus === "READY"
                                ? "bg-green-400/20 text-green-400"
                                : diagnostic.currentStatus === "PENDING"
                                ? "bg-yellow-400/20 text-yellow-400"
                                : "bg-red-400/20 text-red-400"
                            }`}>
                              {diagnostic.currentStatus}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Physical File */}
                {(diagnostic.localPath || diagnostic.possiblePath) && (
                  <div className="bg-studio-input rounded-lg p-4">
                    <div className="flex items-start gap-3">
                      <HardDrive size={20} className={diagnostic.fileExists ? "text-green-400" : "text-red-400"} />
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium">Archivo fi­sico</span>
                          {diagnostic.fileExists ? (
                            <CheckCircle2 size={16} className="text-green-400" />
                          ) : (
                            <XCircle size={16} className="text-red-400" />
                          )}
                        </div>
                        <p className="text-sm text-text-secondary mb-2">
                          {diagnostic.fileExists
                            ? "El archivo de video existe en el disco"
                            : "El archivo de video NO existe en la ruta especificada"}
                        </p>
                        {diagnostic.fileFoundInPossiblePath && (
                          <div className="bg-blue-400/10 border border-blue-400/30 rounded p-2 mt-2">
                            <div className="flex items-start gap-2">
                              <CheckCircle2 size={16} className="text-blue-400 shrink-0 mt-0.5" />
                              <div className="flex-1">
                                <p className="text-xs font-medium text-blue-400 mb-1">
                                  âœ“ Archivo encontrado en ruta construida
                                </p>
                                <p className="text-xs text-text-secondary mb-1">Ruta detectada:</p>
                                <p className="text-xs font-mono break-all text-blue-300">{diagnostic.possiblePath}</p>
                                {diagnostic.canRegisterMedia && (
                                  <p className="text-xs text-yellow-400 mt-2">
                                    âš  Este archivo no esta registrado en la base de datos
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. Thumbnail */}
                <div className="bg-studio-input rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <ImageIcon size={20} className={
                      diagnostic.hasThumbnail && diagnostic.thumbnailExistsInMinio 
                        ? "text-green-400" 
                        : diagnostic.hasThumbnail 
                        ? "text-yellow-400" 
                        : "text-red-400"
                    } />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium">Miniatura</span>
                        {diagnostic.hasThumbnail && diagnostic.thumbnailExistsInMinio ? (
                          <CheckCircle2 size={16} className="text-green-400" />
                        ) : diagnostic.hasThumbnail ? (
                          <AlertCircle size={16} className="text-yellow-400" />
                        ) : (
                          <XCircle size={16} className="text-red-400" />
                        )}
                      </div>
                      
                      {/* Estado de la miniatura */}
                      {diagnostic.hasThumbnail && diagnostic.thumbnailExistsInMinio ? (
                        <p className="text-sm text-green-400 mb-2">
                          âœ“ Miniatura registrada en BD y existe en MinIO
                        </p>
                      ) : diagnostic.hasThumbnail && diagnostic.thumbnailExistsInMinio === false ? (
                        <div className="space-y-2">
                          <p className="text-sm text-yellow-400">
                            âš  Miniatura registrada en BD pero NO existe en MinIO
                          </p>
                          <p className="text-xs text-text-secondary">
                            El archivo fue eliminado de MinIO o nunca se subio correctamente
                          </p>
                        </div>
                      ) : !diagnostic.hasThumbnail ? (
                        <div>
                          <p className="text-sm text-text-secondary mb-2">
                            No se encontró miniatura - se puede extraer de {diagnostic.platform || 'la plataforma'}
                          </p>
                          {diagnostic.thumbnailInTemp && (
                            <div className="bg-green-500/10 border border-green-500/30 rounded p-2 mt-2">
                              <p className="text-xs text-green-400 mb-1">
                                ✓ Miniatura encontrada en carpeta temporal ({((diagnostic.thumbnailInTempSize || 0) / 1024).toFixed(1)} KB)
                              </p>
                              <p className="text-xs text-text-secondary">
                                Archivo: {diagnostic.thumbnailInTempFilename}
                              </p>
                            </div>
                          )}
                        </div>
                      ) : null}
                      
                      {/* URL de la miniatura */}
                      {diagnostic.thumbnailUrl && (
                        <div className="bg-studio-bg rounded p-2 mt-2">
                          <p className="text-xs text-text-secondary mb-1">URL:</p>
                          <a 
                            href={diagnostic.thumbnailUrl} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-xs font-mono break-all text-blue-400 hover:underline"
                          >
                            {diagnostic.thumbnailUrl}
                          </a>
                          <img
                            src={
                              diagnostic.thumbnailExistsInMinio === false || thumbnailPreviewError
                                ? "/img/error-404-not-found-text-design-vector.webp"
                                : thumbnailPreviewSrc
                            }
                            alt={
                              diagnostic.thumbnailExistsInMinio === false || thumbnailPreviewError
                                ? "Miniatura no encontrada"
                                : "Preview de miniatura"
                            }
                            className="mt-2 w-full max-w-[260px] rounded border border-border object-cover"
                            onError={() => setThumbnailPreviewError(true)}
                          />
                          {diagnostic.thumbnailExistsInMinio === false && (
                            <p className="text-xs text-yellow-400 mt-1">
                              âš  Archivo no encontrado en MinIO
                            </p>
                          )}
                        </div>
                      )}
                      
                      {/* Botones de miniatura */}
                      {(!diagnostic.hasThumbnail || diagnostic.thumbnailExistsInMinio === false) && (
                        <div className="flex gap-2 mt-2">
                          {/* Botón para subir desde temp si existe */}
                          {diagnostic.thumbnailInTemp && (
                            <button
                              onClick={async () => {
                                setUploadingFromTemp(true);
                                try {
                                  const apiUrl = getApiUrl();
                                  const response = await fetch(`${apiUrl}/videos/instagram/upload-thumbnail-from-temp`, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    credentials: "include",
                                    body: JSON.stringify({
                                      video_slug: diagnostic.videoSlug,
                                      db_video_id: videoId,
                                      canal_id: 1, // TODO: obtener canal_id del diagnóstico
                                      user_id: 1,
                                      instagram_video_id: diagnostic.videoSlug
                                    })
                                  });
                                  if (response.ok) {
                                    sileo.success({ title: "Miniatura subida exitosamente desde carpeta temporal" });
                                    runDiagnostic();
                                  } else {
                                    const error = await response.json() as { detail?: string };
                                    sileo.error({ title: "Error subiendo miniatura", description: error.detail || "No se pudo subir la miniatura" });
                                  }
                                } catch (err) {
                                  console.error("Error uploading from temp:", err);
                                  sileo.error({ title: "Error subiendo miniatura desde carpeta temporal" });
                                } finally {
                                  setUploadingFromTemp(false);
                                }
                              }}
                              disabled={uploadingFromTemp}
                              className="flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 rounded text-xs transition-colors"
                            >
                              <ImageIcon size={14} />
                              {uploadingFromTemp ? "Subiendo..." : "Subir desde carpeta temporal"}
                            </button>
                          )}
                          
                          {/* Botón para descargar nueva miniatura */}
                          <button
                            onClick={async () => {
                              setDownloadingThumbnail(true);
                              try {
                                const apiUrl = getApiUrl();
                                const response = await fetch(`${apiUrl}/videos/${videoId}/download-thumbnail`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  credentials: "include",
                                  body: JSON.stringify({ youtubeVideoId: videoYoutubeId || "" })
                                });
                                if (response.ok) {
                                  runDiagnostic();
                                }
                              } catch (err) {
                                console.error("Error downloading thumbnail:", err);
                              } finally {
                                setDownloadingThumbnail(false);
                              }
                            }}
                            disabled={downloadingThumbnail}
                            className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 rounded text-xs transition-colors"
                          >
                            <Download size={14} />
                            {downloadingThumbnail ? "Descargando..." : diagnostic.hasThumbnail ? "Re-descargar miniatura" : "Descargar miniatura"}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Missing Data */}
              {diagnostic.missingData.length > 0 && (
                <div className="bg-yellow-400/10 border border-yellow-400/30 rounded-lg p-4">
                  <div className="flex items-start gap-3">
                    <AlertCircle size={20} className="text-yellow-400 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="font-medium text-yellow-400 mb-2">Datos Faltantes</h4>
                      <div className="flex flex-wrap gap-2">
                        {diagnostic.missingData.map((item, index) => (
                          <span
                            key={index}
                            className="px-2 py-1 bg-yellow-400/20 text-yellow-400 rounded text-xs"
                          >
                            {item}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-3 pt-4">
                <button
                  onClick={runDiagnostic}
                  className="flex items-center gap-2 px-4 py-2 bg-studio-input hover:bg-surface-hover rounded-lg transition-colors border border-border"
                >
                  <RefreshCw size={16} />
                  Volver a diagnosticar
                </button>
                {diagnostic.canRegisterMedia && (
                  <button
                    onClick={handleRegisterMedia}
                    disabled={registeringMedia}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed rounded-lg transition-colors"
                  >
                    {registeringMedia ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Registrando...
                      </>
                    ) : (
                      <>
                        <Database size={16} />
                        Registrar en media
                      </>
                    )}
                  </button>
                )}
                {diagnostic.canRedownload && !diagnostic.fileFoundInPossiblePath && (
                  <button
                    onClick={handleRedownload}
                    className="flex items-center gap-2 px-4 py-2 bg-yt-blue hover:bg-blue-600 rounded-lg transition-colors"
                  >
                    <Download size={16} />
                    Re-descargar video
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}



