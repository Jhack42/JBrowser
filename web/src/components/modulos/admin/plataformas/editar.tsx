"use client";

import { useState, useEffect } from "react";
import { X, Upload, Loader2, Globe } from "lucide-react";
import { sileo } from "@/lib/sileo";
import { getApiUrl } from "@/lib/config";

interface Plataforma {
  id: number;
  nombre: string;
  urlPagina: string | null;
  urlImg: string | null;
  descripcion: string | null;
  activo: boolean;
}

interface PlataformaImagen {
  id: number;
  url: string;
  principal: boolean;
}

interface EditarPlataformaProps {
  plataforma: Plataforma;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditarPlataforma({ plataforma, onClose, onSuccess }: EditarPlataformaProps) {
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(plataforma.urlImg);
  const [isDragging, setIsDragging] = useState(false);
  const [platformImages, setPlatformImages] = useState<PlataformaImagen[]>([]);
  const [loadingImages, setLoadingImages] = useState(true);
  const [selectedImageId, setSelectedImageId] = useState<number | null>(null);
  const [makeUploadedImagePrincipal, setMakeUploadedImagePrincipal] = useState(false);
  const [formData, setFormData] = useState({
    nombre: plataforma.nombre,
    urlPagina: plataforma.urlPagina || "",
    descripcion: plataforma.descripcion || "",
    activo: plataforma.activo,
  });

  useEffect(() => {
    let cancelled = false;

    const loadImages = async () => {
      try {
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/admin/plataformas/${plataforma.id}/imagenes`, {
          credentials: "include",
        });
        const data = await response.json() as { success: boolean; images?: PlataformaImagen[]; message?: string };
        if (!response.ok || !data.success) {
          throw new Error(data.message || "No se pudieron cargar las imágenes");
        }
        if (!cancelled) {
          const images = data.images || [];
          setPlatformImages(images);
          setSelectedImageId(images.find((image) => image.principal)?.id ?? null);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Error cargando imágenes de plataforma:", error);
          sileo.error({ title: error instanceof Error ? error.message : "No se pudieron cargar las imágenes" });
        }
      } finally {
        if (!cancelled) setLoadingImages(false);
      }
    };

    loadImages();
    return () => {
      cancelled = true;
    };
  }, [plataforma.id]);

  const processImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      sileo.error({ title: "Por favor selecciona un archivo de imagen válido" });
      return;
    }
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      processImageFile(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.nombre.trim()) {
      sileo.error({ title: "El nombre es requerido" });
      return;
    }

    try {
      setSaving(true);
      const apiUrl = getApiUrl();
      
      const response = await fetch(`${apiUrl}/admin/plataformas/${plataforma.id}`, {
        method: "PUT",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nombre: formData.nombre.trim(),
          urlPagina: formData.urlPagina.trim() || null,
          urlImg: plataforma.urlImg,
          descripcion: formData.descripcion.trim() || null,
          activo: formData.activo,
        }),
      });
      
      if (response.ok) {
        const data = (await response.json()) as { success: boolean; message: string };
        if (data.success) {
          if (imageFile) {
            const imageFormData = new FormData();
            imageFormData.append("image", imageFile);
            
            const imageResponse = await fetch(`${apiUrl}/admin/plataformas/${plataforma.id}/upload-image?principal=${makeUploadedImagePrincipal}`, {
              method: "POST",
              credentials: "include",
              body: imageFormData,
            });
            
            if (!imageResponse.ok) {
              const error = await imageResponse.json() as { message?: string };
              throw new Error(error.message || "No se pudo guardar la imagen");
            }

            const imageData = await imageResponse.json() as {
              success: boolean;
              image?: PlataformaImagen;
              message?: string;
            };
            if (!imageData.success || !imageData.image) {
              throw new Error(imageData.message || "No se pudo guardar la imagen");
            }
            setPlatformImages((images) => [...images, imageData.image!]);
            if (makeUploadedImagePrincipal || imageData.image.principal) {
              setSelectedImageId(imageData.image.id);
            }
          }

          if (selectedImageId !== null && !(imageFile && makeUploadedImagePrincipal)) {
            const imageResponse = await fetch(
              `${apiUrl}/admin/plataformas/${plataforma.id}/imagenes/${selectedImageId}/principal`,
              { method: "PUT", credentials: "include" }
            );
            const imageData = await imageResponse.json() as { success: boolean; message?: string };
            if (!imageResponse.ok || !imageData.success) {
              throw new Error(imageData.message || "No se pudo cambiar la imagen principal");
            }
          }
          
          sileo.success({ title: data.message || "Plataforma actualizada exitosamente" });
          onSuccess();
          onClose();
        }
      } else {
        const error = (await response.json()) as { message: string };
        sileo.error({ title: error.message || "Error al actualizar la plataforma" });
      }
    } catch (error) {
      console.error("Error actualizando plataforma:", error);
      sileo.error({ title: "Error al actualizar la plataforma" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 sm:items-center sm:p-4">
      <div className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col rounded-xl border border-border bg-studio-card sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3 sm:px-6 sm:py-4">
          <h2 className="text-lg font-medium">Editar plataforma</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-surface-hover rounded transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 overflow-y-auto p-4 space-y-4 sm:p-6">
          <div>
            <label className="block text-sm font-medium mb-2">
              Nombre de la plataforma *
            </label>
            <input
              type="text"
              value={formData.nombre}
              onChange={(e) => setFormData({ ...formData, nombre: e.target.value })}
              placeholder="Ej: YouTube, Instagram, TikTok"
              className="w-full bg-studio-input border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              URL de la página
            </label>
            <div className="relative">
              <Globe size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
              <input
                type="url"
                value={formData.urlPagina}
                onChange={(e) => setFormData({ ...formData, urlPagina: e.target.value })}
                placeholder="https://www.youtube.com"
                className="w-full bg-studio-input border border-border rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Imagen / Logo de la plataforma
            </label>
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`relative border-2 border-dashed rounded-lg p-4 transition-all sm:p-6 ${
                isDragging
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-border bg-studio-input hover:border-blue-500/50"
              }`}
            >
              <div className="flex flex-col items-center justify-center gap-3">
                <Upload size={32} className="text-text-secondary" />
                <div className="text-center">
                  <p className="text-sm font-medium">
                    {isDragging ? "Suelta la imagen aquí" : "Arrastra y suelta una imagen"}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">o</p>
                </div>
                <label className="cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                  <span className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
                    <Upload size={16} />
                    Seleccionar archivo
                  </span>
                </label>
                <p className="text-xs text-text-secondary">PNG, JPG, WEBP, SVG (máx. 5MB)</p>
              </div>
            </div>
            {imagePreview && (
              <div className="mt-3 p-3 bg-studio-input border border-border rounded-lg flex items-center gap-3">
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="w-20 h-20 object-contain rounded"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">
                    {imageFile ? imageFile.name : "Imagen actual"}
                  </p>
                  {imageFile && (
                    <>
                      <p className="text-xs text-text-secondary mt-1">
                        {(imageFile.size / 1024).toFixed(2)} KB
                      </p>
                      <span className="inline-block mt-1 text-xs text-green-400 bg-green-400/10 px-2 py-0.5 rounded-full">
                        ✓ Nueva imagen lista
                      </span>
                    </>
                  )}
                  {!imageFile && plataforma.urlImg && (
                    <span className="inline-block mt-1 text-xs text-blue-400 bg-blue-400/10 px-2 py-0.5 rounded-full">
                      Imagen guardada
                    </span>
                  )}
                </div>
                {imageFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(plataforma.urlImg);
                    }}
                    className="p-2 hover:bg-red-500/10 text-red-400 rounded-lg transition-colors"
                    title="Cancelar cambio"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            )}
            {!imagePreview && (
              <p className="text-xs text-text-secondary mt-2 text-center">No hay imagen cargada</p>
            )}
            {imageFile && (
              <label className="mt-3 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={makeUploadedImagePrincipal}
                  onChange={(e) => setMakeUploadedImagePrincipal(e.target.checked)}
                  className="w-4 h-4 rounded border-border bg-studio-input text-blue-600 focus:ring-2 focus:ring-blue-500"
                />
                Usar la imagen nueva como principal
              </label>
            )}
            <div className="mt-4">
              <p className="text-sm font-medium mb-2">Imágenes guardadas</p>
              {loadingImages ? (
                <div className="flex items-center gap-2 text-xs text-text-secondary">
                  <Loader2 size={14} className="animate-spin" />
                  Cargando imágenes...
                </div>
              ) : platformImages.length === 0 ? (
                <p className="text-xs text-text-secondary">Todavía no hay imágenes en el historial.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {platformImages.map((image) => (
                    <label
                      key={image.id}
                      className={`cursor-pointer border rounded-lg p-2 transition-colors ${
                        selectedImageId === image.id
                          ? "border-blue-500 bg-blue-500/10"
                          : "border-border hover:border-blue-500/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`plataforma-${plataforma.id}-imagen-principal`}
                        checked={selectedImageId === image.id}
                        onChange={() => setSelectedImageId(image.id)}
                        className="sr-only"
                      />
                      <img src={image.url} alt="Imagen de plataforma" className="w-full aspect-square object-contain" />
                      <span className="block text-xs text-center mt-1 truncate">
                        {image.principal ? "Principal" : "Seleccionar"}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              Descripción
            </label>
            <textarea
              value={formData.descripcion}
              onChange={(e) => setFormData({ ...formData, descripcion: e.target.value })}
              placeholder="Descripción de la plataforma..."
              rows={3}
              className="w-full bg-[#1a1a1a] border border-border rounded-lg px-4 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors resize-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="activo"
              checked={formData.activo}
              onChange={(e) => setFormData({ ...formData, activo: e.target.checked })}
              className="w-4 h-4 rounded border-border bg-studio-input text-blue-600 focus:ring-2 focus:ring-blue-500"
            />
            <label htmlFor="activo" className="text-sm font-medium cursor-pointer">
              Plataforma activa
            </label>
          </div>

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 bg-studio-input hover:bg-surface-hover text-foreground px-4 py-2 rounded-lg text-sm font-medium transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {saving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Guardando...
                </>
              ) : (
                "Guardar cambios"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
