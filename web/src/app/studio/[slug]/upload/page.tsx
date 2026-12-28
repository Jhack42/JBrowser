"use client";

import { use, useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  Upload,
  X,
  CheckCircle2,
  Film,
  Loader2,
  Check,
  Trash2,
  ImagePlus,
  ChevronRight,
  AlertTriangle,
  Lock,
  EyeOff,
  Globe,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canalService } from "@/lib/canal-service";
import { videoService, type VideoThumbnail } from "@/lib/video-service";
import { config } from "@/lib/config";

type Visibility = "public" | "private" | "unlisted";
type Step = "upload" | "details" | "visibility" | "done";

const STEPS: { id: Step; label: string }[] = [
  { id: "upload", label: "Subir" },
  { id: "details", label: "Detalles" },
  { id: "visibility", label: "Visibilidad" },
  { id: "done", label: "Listo" },
];

export default function StudioUploadPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { account } = useAuth();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [dragging, setDragging] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadSpeed, setUploadSpeed] = useState(0);
  const [uploadedBytes, setUploadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [uploadStage, setUploadStage] = useState<'preparing' | 'uploading' | 'extracting' | 'processing'>('preparing');
  const [isCompressed, setIsCompressed] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [notForKids, setNotForKids] = useState(true);
  const [generateThumbnail, setGenerateThumbnail] = useState(true);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<number | null>(null);
  const [videoPublicId, setVideoPublicId] = useState<string | null>(null);
  const [canalId, setCanalId] = useState<number | null>(null);
  const [publishing, setPublishing] = useState(false);
  const thumbnailInputRef = useRef<HTMLInputElement>(null);

  // Cargar canal ID
  useEffect(() => {
    const loadCanal = async () => {
      try {
        const response = await canalService.getCanalBySlug(slug);
        if (response.success && response.canal) {
          setCanalId(response.canal.id);
        }
      } catch (error) {
        console.error("Error cargando canal:", error);
      }
    };
    loadCanal();
  }, [slug]);

  const channel = account?.channels.find((c) => c.id === slug);

  const handleFileSelect = useCallback(async (f: File) => {
    // Detectar si es archivo comprimido
    const fileName = f.name.toLowerCase();
    const compressedExtensions = ['.rar', '.zip', '.7z', '.tar', '.gz'];
    const isCompressedFile = compressedExtensions.some(ext => fileName.endsWith(ext));
    
    setIsCompressed(isCompressedFile);
    
    if (!isCompressedFile && !f.type.startsWith("video/")) {
      setUploadError("Por favor selecciona un archivo de video o comprimido (.rar, .zip, .7z)");
      return;
    }
    
    if (!canalId) {
      setUploadError("Error: No se pudo cargar el canal");
      return;
    }

    setFile(f);
    setTitle(f.name.replace(/\.[^/.]+$/, ""));
    setUploading(true);
    setProgress(0);
    setUploadError(null);
    setTotalBytes(f.size);
    setUploadedBytes(0);
    setUploadSpeed(0);
    setTimeRemaining(0);
    setUploadStage('preparing');

    try {
      console.log('🚀 Iniciando subida de archivo:', f.name, 'Tamaño:', f.size, 'bytes');
      console.log('📦 Es comprimido:', isCompressedFile);
      
      let response;
      
      if (isCompressedFile) {
        console.log('📦 Usando endpoint de archivos comprimidos');
        // Subir archivo comprimido
        response = await uploadCompressedVideo(
          canalId,
          f,
          f.name.replace(/\.[^/.]+$/, ""),
          null,
          generateThumbnail,
          thumbnailFile,
          "youtube"
        );
      } else {
        console.log('🎬 Usando endpoint de video normal');
        console.log('📡 Llamando a videoService.uploadVideo...');
        // Subir video normal
        response = await videoService.uploadVideo(
          canalId,
          f,
          f.name.replace(/\.[^/.]+$/, ""),
          null,
          generateThumbnail,
          thumbnailFile,
          "youtube",
          (progress) => {
            console.log('📊 Progreso:', progress.toFixed(2) + '%');
            setUploadStage('uploading');
            setProgress(progress);
            setUploadedBytes(Math.round((f.size * progress) / 100));
          }
        );
        console.log('✅ Respuesta recibida:', response);
      }

      if (response.success && response.data) {
        setVideoId(response.data.videoId);
        setVideoPublicId(response.data.videoPublicId);
        
        // Si se genero una miniatura automaticamente, mostrarla
        if (response.data.thumbnailUrl && response.data.thumbnailGenerated) {
          setThumbnail(response.data.thumbnailUrl);
        }
        
        setUploading(false);
        setStep("details");
      } else {
        throw new Error(response.message || "Error al subir video");
      }
    } catch (error) {
      setUploading(false);
      setUploadError(error instanceof Error ? error.message : "Error al subir video");
      setFile(null);
    }
  }, [canalId, generateThumbnail, thumbnailFile]);

  // Función para subir archivos comprimidos con progreso
  const uploadCompressedVideo = async (
    canalId: number,
    file: File,
    title: string,
    description: string | null,
    generateThumbnail: boolean,
    thumbnail: File | null,
    appSlug: string
  ) => {
    return new Promise<any>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const formData = new FormData();
      
      formData.append('file', file);
      formData.append('canalId', canalId.toString());
      formData.append('title', title);
      if (description) formData.append('description', description);
      formData.append('generateThumbnail', generateThumbnail.toString());
      if (thumbnail) formData.append('thumbnail', thumbnail);
      formData.append('appSlug', appSlug);

      const startTime = Date.now();
      let lastLoaded = 0;
      let lastTime = startTime;

      xhr.upload.addEventListener('progress', (e) => {
        if (e.lengthComputable) {
          // Cambiar a 'uploading' cuando empiece a subir
          setUploadStage('uploading');
          
          const currentTime = Date.now();
          const timeDiff = (currentTime - lastTime) / 1000; // segundos
          const bytesDiff = e.loaded - lastLoaded;
          
          if (timeDiff > 0) {
            const speed = bytesDiff / timeDiff; // bytes por segundo
            const remaining = e.total - e.loaded;
            const timeLeft = remaining / speed; // segundos
            
            setUploadSpeed(speed);
            setTimeRemaining(timeLeft);
            lastLoaded = e.loaded;
            lastTime = currentTime;
          }
          
          const progressPercent = (e.loaded / e.total) * 100;
          setProgress(progressPercent);
          setUploadedBytes(e.loaded);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status === 200) {
          setUploadStage('extracting');
          setTimeout(() => {
            setUploadStage('processing');
            setTimeout(() => {
              try {
                const response = JSON.parse(xhr.responseText);
                resolve(response);
              } catch (e) {
                reject(new Error('Error al procesar respuesta'));
              }
            }, 2000);
          }, 3000);
        } else {
          reject(new Error(`Error HTTP: ${xhr.status}`));
        }
      });

      xhr.addEventListener('error', () => {
        reject(new Error('Error de red al subir archivo'));
      });

      const uploadApiUrl = config.uploadApiUrl;
      console.log('🔗 Usando URL de upload para comprimidos:', uploadApiUrl);
      xhr.open('POST', `${uploadApiUrl}/videos/compressed/upload`);
      xhr.withCredentials = true;
      xhr.send(formData);
    });
  };

  // Formatear bytes a tamaño legible
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
  };

  // Formatear tiempo restante
  const formatTime = (seconds: number): string => {
    if (!isFinite(seconds) || seconds < 0) return 'Calculando...';
    if (seconds < 60) return `${Math.round(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `${mins}m ${secs}s`;
  };

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFileSelect(f);
    },
    [handleFileSelect]
  );

  const handleThumbnailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setThumbnailFile(f);
    const url = URL.createObjectURL(f);
    setThumbnail(url);
  };

  const currentStepIndex = STEPS.findIndex((s) => s.id === step);

  const handlePublish = async () => {
    if (!videoPublicId) {
      setUploadError("Error: No se encontro el ID del video");
      return;
    }

    setPublishing(true);
    setUploadError(null);

    try {
      // Convertir visibilidad a formato del backend
      const visibilityMap: Record<Visibility, 'PRIVATE' | 'UNLISTED' | 'PUBLIC'> = {
        private: 'PRIVATE',
        unlisted: 'UNLISTED',
        public: 'PUBLIC',
      };

      await videoService.updateVideo(videoPublicId, {
        title,
        description: description || undefined,
        visibility: visibilityMap[visibility],
      });

      setPublishing(false);
      setStep("done");
    } catch (error) {
      setPublishing(false);
      setUploadError(error instanceof Error ? error.message : "Error al publicar video");
    }
  };

  return (
    <div className="min-h-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-7 flex items-start justify-between gap-4 border-b border-border pb-5">
          <div className="min-w-0">
            <p className="mb-1 text-xs font-medium text-text-secondary">
              {channel?.name || "YouTube Studio"} <span aria-hidden="true">/</span> Subida
            </p>
            <h1 className="text-xl font-semibold sm:text-2xl">Subir video</h1>
            {file && <p className="mt-1 max-w-2xl break-all text-sm text-text-secondary">{file.name}</p>}
          </div>
          <button
            type="button"
            onClick={() => router.push(`/studio/${slug}/content`)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border text-text-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yt-blue"
            aria-label="Cerrar y volver al contenido"
            title="Volver al contenido"
          >
            <X size={18} />
          </button>
        </header>

        {uploadError && (
          <div role="alert" className="mb-6 flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <p className="min-w-0 flex-1">{uploadError}</p>
            <button
              type="button"
              onClick={() => setUploadError(null)}
              className="shrink-0 rounded p-1 hover:bg-red-500/10"
              aria-label="Cerrar mensaje de error"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <nav aria-label="Progreso de subida" className="mb-8 overflow-x-auto">
          <ol className="flex min-w-max items-center gap-2 sm:gap-4">
            {STEPS.map((s, i) => {
              const isDone = STEPS.findIndex((item) => item.id === step) > i;
              const isActive = s.id === step;
              return (
                <li key={s.id} aria-current={isActive ? "step" : undefined} className="flex items-center gap-2">
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                      isDone
                        ? "bg-green-500 text-white"
                        : isActive
                        ? "bg-yt-blue text-black"
                        : "bg-surface-hover text-text-secondary"
                    }`}
                  >
                    {isDone ? <CheckCircle2 size={15} /> : i + 1}
                  </span>
                  <span className={`text-sm ${isActive ? "font-medium text-foreground" : "text-text-secondary"}`}>
                    {s.label}
                  </span>
                  {i < STEPS.length - 1 && <ChevronRight size={15} className="text-text-secondary/60" />}
                </li>
              );
            })}
          </ol>
        </nav>

      {/* STEP: Upload */}
      {step === "upload" && (
        <div className="mx-auto max-w-4xl">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={handleDrop}
            className={`flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed px-5 py-10 text-center transition-colors sm:min-h-[320px] ${
              dragging
                ? "border-yt-blue bg-yt-blue/5"
                : "border-border bg-surface/40 hover:border-text-secondary"
            }`}
          >
            <div className={`mb-5 flex h-14 w-14 items-center justify-center rounded-xl transition-colors ${dragging ? "bg-yt-blue/15 text-yt-blue" : "bg-surface-hover text-text-secondary"}`}>
              <Upload size={25} strokeWidth={1.8} />
            </div>
            <h2 className="text-lg font-semibold sm:text-xl">
              {dragging ? "Suelta el archivo para empezar" : "Arrastra un video aquí"}
            </h2>
            <p className="mt-2 text-sm text-text-secondary">
              o selecciona un archivo desde tu dispositivo
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-yt-blue px-5 py-2.5 text-sm font-medium text-black transition-colors hover:bg-yt-blue/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yt-blue focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Film size={16} />
              Seleccionar video
            </button>
            <p className="mt-5 text-xs text-text-secondary">
              Video o archivo comprimido · ZIP, RAR, 7Z, TAR, GZ
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/*,.rar,.zip,.7z,.tar,.gz"
              className="hidden"
              aria-label="Seleccionar archivo de video"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileSelect(f);
                e.currentTarget.value = "";
              }}
            />
          </div>

          {/* Opciones de miniatura */}
          <section className="mt-6 rounded-lg border border-border bg-surface-hover/60 p-4 sm:p-5">
            <h3 className="mb-4 text-sm font-semibold">Miniatura</h3>
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="generateThumbnail"
                  checked={generateThumbnail}
                  onChange={(e) => setGenerateThumbnail(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <label htmlFor="generateThumbnail" className="cursor-pointer flex-1">
                  <p className="text-sm font-medium">Generar miniatura automáticamente</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    Se generara una miniatura del video usando FFmpeg en el segundo 5
                  </p>
                </label>
              </div>

              {!generateThumbnail && (
                <div>
                  <label className="text-sm font-medium mb-2 block">
                    O sube una miniatura personalizada
                  </label>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      thumbnailInputRef.current?.click();
                    }}
                    className="inline-flex min-h-10 max-w-full items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 transition-colors hover:border-text-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yt-blue"
                  >
                    <ImagePlus size={16} />
                    <span className="truncate text-sm">
                      {thumbnailFile ? thumbnailFile.name : "Seleccionar miniatura"}
                    </span>
                  </button>
                  {thumbnail && (
                    <div className="mt-3">
                      <Image
                        src={thumbnail}
                        alt="Miniatura"
                        width={168}
                        height={94}
                        className="object-cover rounded-lg"
                      />
                    </div>
                  )}
                  <input
                    ref={thumbnailInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleThumbnailChange}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* STEP: Uploading progress */}
      {uploading && file && (
        <section aria-live="polite" aria-busy="true" className="mx-auto max-w-2xl overflow-hidden rounded-xl border border-border bg-studio-card">
          <div className="flex items-start gap-4 border-b border-border p-5 sm:p-6">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-yt-blue/10 text-yt-blue">
              {uploadStage === "processing" ? <Loader2 size={20} className="animate-spin" /> : <Film size={20} />}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold">
                {uploadStage === "preparing" && "Preparando tu archivo"}
                {uploadStage === "uploading" && "Subiendo tu archivo"}
                {uploadStage === "extracting" && "Extrayendo el contenido"}
                {uploadStage === "processing" && "Procesando tu video"}
              </h2>
              <p className="mt-1 break-all text-sm text-text-secondary">{file.name}</p>
            </div>
            <span className="shrink-0 text-sm font-medium tabular-nums">{Math.min(Math.round(progress), 100)}%</span>
          </div>

          <div className="p-5 sm:p-6">
            <div
              role="progressbar"
              aria-label="Progreso de subida"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(Math.round(progress), 100)}
              className="h-2 overflow-hidden rounded-full bg-border"
            >
              <div
                className="h-full rounded-full bg-yt-blue transition-[width] duration-300"
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-text-secondary">
              <span>
                {uploadStage === "preparing" && `Preparando ${formatBytes(totalBytes)}…`}
                {uploadStage === "uploading" && `${formatBytes(uploadedBytes)} de ${formatBytes(totalBytes)}`}
                {uploadStage === "extracting" && "Descomprimiendo el archivo…"}
                {uploadStage === "processing" && "Generando la miniatura y preparando el video…"}
              </span>
              {uploadStage === "uploading" && uploadSpeed > 0 && (
                <span>{formatBytes(uploadSpeed)}/s · {formatTime(timeRemaining)} restantes</span>
              )}
            </div>

            {isCompressed && (
              <p className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-xs text-text-secondary">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-yellow-400" />
                El archivo comprimido se extraerá automáticamente al terminar la subida.
              </p>
            )}
          </div>
        </section>
      )}

      {/* STEP: Details */}
      {step === "details" && !uploading && (
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <div className="flex-1 min-w-0 space-y-5">
            {/* Title */}
            <div>
              <label htmlFor="video-title" className="mb-1.5 block text-sm font-medium">
                Título <span className="text-red-400">*</span>
              </label>
              <input
                id="video-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
                aria-describedby="video-title-count"
                className="w-full bg-surface-hover border border-border rounded-lg px-4 py-3 text-sm outline-none focus:border-yt-blue transition-colors"
              />
              <p id="video-title-count" className="mt-1 text-right text-xs text-text-secondary">
                {title.length}/100
              </p>
            </div>

            {/* Description */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                Descripcion
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={5000}
                rows={5}
                placeholder="Habla sobre tu video..."
                className="w-full bg-surface-hover border border-border rounded-lg px-4 py-3 text-sm outline-none focus:border-yt-blue resize-none placeholder-text-secondary transition-colors"
              />
              <p className="text-xs text-text-secondary text-right mt-1">
                {description.length}/5000
              </p>
            </div>


            {/* Audience */}
            <div>
              <label className="text-sm font-medium mb-1.5 block">
                Audiencia
              </label>
              <div className="bg-surface-hover border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    id="notForKids"
                    name="audience"
                    checked={notForKids}
                    onChange={() => setNotForKids(true)}
                    className="mt-0.5"
                  />
                  <label htmlFor="notForKids" className="cursor-pointer">
                    <p className="text-sm font-medium">
                      No, no esta pensado para niños
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Selecciona esta opcion si tu video no esta destinado a niños.
                    </p>
                  </label>
                </div>
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    id="forKids"
                    name="audience"
                    checked={!notForKids}
                    onChange={() => setNotForKids(false)}
                    className="mt-0.5"
                  />
                  <label htmlFor="forKids" className="cursor-pointer">
                    <p className="text-sm font-medium">
                      Sí, está pensado para niños
                    </p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Selecciona esta opción si tu video está destinado a niños.
                    </p>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Preview */}
          <div className="w-full lg:w-[280px] shrink-0">
            <div className="lg:sticky lg:top-4">
              <div className="bg-[#272727] rounded-xl p-4">
                <p className="text-sm font-medium mb-3">Vista previa</p>
                <div className="aspect-video bg-surface rounded-lg overflow-hidden mb-3 flex items-center justify-center">
                  {thumbnail ? (
                    <Image
                      src={thumbnail}
                      alt="Miniatura"
                      width={280}
                      height={157}
                      className="object-cover w-full h-full"
                    />
                  ) : (
                    <Film size={40} className="text-text-secondary" />
                  )}
                </div>
                <p className="text-sm font-medium line-clamp-2">{title || "Sin título"}</p>
                {channel && (
                  <div className="flex items-center gap-2 mt-2">
                    <Image
                      src={channel.avatar}
                      alt={channel.name}
                      width={20}
                      height={20}
                      className="rounded-full"
                    />
                    <span className="text-xs text-text-secondary">{channel.name}</span>
                  </div>
                )}
              </div>

              <div className="bg-[#272727] rounded-xl p-4 mt-3">
                <div className="flex items-center gap-2 text-yellow-400 mb-2">
                  <AlertTriangle size={14} />
                  <span className="text-xs font-medium">Procesamiento pendiente</span>
                </div>
                <p className="text-xs text-text-secondary">
                  El procesamiento continuará después de guardar el video.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STEP: Visibility */}
      {step === "visibility" && (
        <div className="max-w-[600px] w-full">
          <h2 className="text-base font-medium mb-6">
            ¿Quién puede ver este video?
          </h2>
          <div className="space-y-3">
            {(
              [
                { value: "private", icon: Lock, label: "Privado", desc: "Solo tú puedes ver el video" },
                { value: "unlisted", icon: EyeOff, label: "No listado", desc: "Cualquiera con el enlace puede verlo" },
                { value: "public", icon: Globe, label: "Público", desc: "Cualquier persona puede encontrarlo y verlo" },
              ] as { value: Visibility; icon: typeof Lock; label: string; desc: string }[]
            ).map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-4 p-4 rounded-xl border-2 cursor-pointer transition-colors ${
                  visibility === opt.value
                    ? "border-yt-blue bg-yt-blue/5"
                    : "border-border hover:border-text-secondary"
                }`}
              >
                  <input
                  type="radio"
                  name="visibility"
                  value={opt.value}
                  checked={visibility === opt.value}
                  onChange={() => setVisibility(opt.value)}
                    className="sr-only peer"
                />
                <div
                  className={`p-2 rounded-full peer-focus-visible:ring-2 peer-focus-visible:ring-yt-blue ${
                    visibility === opt.value
                      ? "bg-yt-blue/20 text-yt-blue"
                      : "bg-surface-hover text-text-secondary"
                  }`}
                >
                  <opt.icon size={20} />
                </div>
                <div>
                  <p className="text-sm font-medium">{opt.label}</p>
                  <p className="text-xs text-text-secondary">{opt.desc}</p>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* STEP: Done */}
      {step === "done" && (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <div className="w-20 h-20 rounded-full bg-green-500/20 flex items-center justify-center mb-6">
            <CheckCircle2 size={48} className="text-green-400" />
          </div>
          <h2 className="text-2xl font-medium mb-2">Video listo</h2>
          <p className="text-sm text-text-secondary mb-8">
            {visibility === "private"
              ? "Se guardó como privado. Solo tú puedes verlo."
              : visibility === "unlisted"
              ? "Tu video es accesible con el enlace."
              : "Tu video ya está disponible para todos."}
          </p>
          <div className="flex gap-3 flex-wrap justify-center">
            <button
              onClick={() => {
                setStep("upload");
                setFile(null);
                setTitle("");
                setDescription("");
                setThumbnail(null);
                setProgress(0);
              }}
              className="px-6 py-2.5 bg-surface-hover rounded-full text-sm font-medium hover:bg-[#353535] transition-colors"
            >
              Subir otro video
            </button>
            <button
              onClick={() => router.push(`/studio/${slug}/content`)}
              className="px-6 py-2.5 bg-yt-blue text-black rounded-full text-sm font-medium hover:bg-yt-blue/90 transition-colors"
            >
              Ver contenido
            </button>
          </div>
        </div>
      )}

      {/* Navigation buttons */}
      {!uploading && file && step !== "done" && step !== "upload" && (
        <div className="flex justify-between mt-8 pt-6 border-t border-border gap-3 flex-wrap">
          <button
            onClick={() => {
              const idx = STEPS.findIndex((s) => s.id === step);
              if (idx > 0) setStep(STEPS[idx - 1].id);
            }}
            disabled={publishing}
            className="px-4 sm:px-6 py-2.5 text-sm rounded-full hover:bg-surface-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Atras
          </button>
          <button
            onClick={() => {
              if (step === "visibility") {
                handlePublish();
              } else {
                const idx = STEPS.findIndex((s) => s.id === step);
                setStep(STEPS[idx + 1].id);
              }
            }}
            disabled={publishing || (step === "details" && !title.trim())}
            className="px-4 sm:px-6 py-2.5 bg-yt-blue text-black text-sm font-medium rounded-full hover:bg-yt-blue/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {publishing && <Loader2 size={16} className="animate-spin" />}
            {step === "visibility" ? (publishing ? "Guardando..." : "Guardar video") : "Siguiente"}
          </button>
        </div>
      )}
      </div>
    </div>
  );
}

