"use client";

import { useState } from "react";
import { X, Upload, Loader2, Globe } from "lucide-react";
import { toast } from "sonner";
import { getApiUrl } from "@/lib/config";

interface CrearPlataformaProps {
  onClose: () => void;
  onSuccess: () => void;
}

export default function CrearPlataforma({ onClose, onSuccess }: CrearPlataformaProps) {
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [formData, setFormData] = useState({
    nombre: "",
    urlPagina: "",
    descripcion: "",
    activo: true,
  });

  const processImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast.error("Por favor selecciona un archivo de imagen válido");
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
      toast.error("El nombre es requerido");
      return;
    }

    try {
      setSaving(true);
      const apiUrl = getApiUrl();
      
      const response = await fetch(`${apiUrl}/admin/plataformas`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nombre: formData.nombre.trim(),
          urlPagina: formData.urlPagina.trim() || null,
          urlImg: null,
          descripcion: formData.descripcion.trim() || null,
          activo: formData.activo,
        }),
      });
      
      if (response.ok) {
        const data = (await response.json()) as { success: boolean; message: string; plataforma?: { id: number } };
        if (data.success) {
          if (imageFile && data.plataforma?.id) {
            const imageFormData = new FormData();
            imageFormData.append("image", imageFile);
            
            const imageResponse = await fetch(`${apiUrl}/admin/plataformas/${data.plataforma.id}/upload-image`, {
              method: "POST",
              credentials: "include",
              body: imageFormData,
            });
            
            if (!imageResponse.ok) {
              toast.warning("Plataforma creada, pero hubo un error al subir la imagen");
            }
          }
          
          toast.success(data.message || "Plataforma creada exitosamente");
          onSuccess();
          onClose();
        }
      } else {
        const error = (await response.json()) as { message: string };
        toast.error(error.message || "Error al crear la plataforma");
      }
    } catch (error) {
      console.error("Error creando plataforma:", error);
      toast.error("Error al crear la plataforma");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-studio-card rounded-xl w-full max-w-lg border border-border">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-medium">Nueva plataforma</h2>
          <button
            onClick={onClose}
            className="p-1 hover:bg-surface-hover rounded transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
              className={`relative border-2 border-dashed rounded-lg p-6 transition-all ${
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
                  <p className="text-sm font-medium truncate">{imageFile?.name}</p>
                  <p className="text-xs text-text-secondary mt-1">
                    {imageFile?.size ? `${(imageFile.size / 1024).toFixed(2)} KB` : ""}
                  </p>
                  <span className="inline-block mt-1 text-xs text-green-400 bg-green-400/10 px-2 py-0.5 rounded-full">
                    ✓ Listo para subir
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setImageFile(null);
                    setImagePreview(null);
                  }}
                  className="p-2 hover:bg-red-500/10 text-red-400 rounded-lg transition-colors"
                  title="Eliminar imagen"
                >
                  <X size={18} />
                </button>
              </div>
            )}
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
                  Creando...
                </>
              ) : (
                "Crear plataforma"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
