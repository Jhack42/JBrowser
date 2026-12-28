"use client";

import { useState, useEffect } from "react";
import { X, Loader2 } from "lucide-react";

interface EditarVideoProps {
  videoId: string;
  initialData: {
    title: string;
    description: string;
    visibility: string;
  };
  onClose: () => void;
  onSuccess: (message: string) => void;
  onError: (message: string) => void;
}

const VISIBILITY_OPTIONS = [
  { value: "PUBLIC", label: "Público", description: "Todos pueden ver este video" },
  { value: "PRIVATE", label: "Privado", description: "Solo tú puedes ver este video" },
  { value: "UNLISTED", label: "No listado", description: "Solo quienes tengan el enlace pueden verlo" },
  { value: "SCHEDULED", label: "Programado", description: "Programar para publicación futura" }
];

export default function EditarVideo({
  videoId,
  initialData,
  onClose,
  onSuccess,
  onError
}: EditarVideoProps) {
  const [title, setTitle] = useState(initialData.title);
  const [description, setDescription] = useState(initialData.description);
  const [visibility, setVisibility] = useState(initialData.visibility);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Prevenir scroll del body cuando el modal está abierto
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "unset";
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const apiUrl = "/api/backend";
      const response = await fetch(`${apiUrl}/videos/${videoId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include',
        body: JSON.stringify({
          title,
          description,
          visibility
        })
      });

      if (response.ok) {
        onSuccess("Video actualizado exitosamente");
        onClose();
      } else {
        const error = await response.json() as { message?: string };
        onError(error.message || "Error al actualizar el video");
      }
    } catch (error) {
      onError("Error de conexión al actualizar el video");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
      <div className="bg-studio-card rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-xl font-medium">Editar video</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-surface-hover rounded-full transition-colors"
            disabled={loading}
          >
            <X size={20} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {/* Título */}
          <div>
            <label htmlFor="title" className="block text-sm font-medium mb-2">
              Título <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-studio-input border border-border rounded-lg px-4 py-2.5 focus:outline-none focus:border-yt-blue transition-colors"
              placeholder="Agrega un título que describa tu video"
              required
              maxLength={100}
              disabled={loading}
            />
            <p className="text-xs text-text-secondary mt-1">
              {title.length}/100
            </p>
          </div>

          {/* Descripción */}
          <div>
            <label htmlFor="description" className="block text-sm font-medium mb-2">
              Descripción
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-[#121212] border border-border rounded-lg px-4 py-2.5 focus:outline-none focus:border-yt-blue transition-colors resize-none"
              placeholder="Cuéntales a los espectadores sobre tu video"
              rows={5}
              maxLength={5000}
              disabled={loading}
            />
            <p className="text-xs text-text-secondary mt-1">
              {description.length}/5000
            </p>
          </div>

          {/* Visibilidad */}
          <div>
            <label className="block text-sm font-medium mb-3">
              Visibilidad
            </label>
            <div className="space-y-2">
              {VISIBILITY_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={`flex items-start gap-3 p-4 rounded-lg border cursor-pointer transition-colors ${
                    visibility === option.value
                      ? "border-yt-blue bg-yt-blue/10"
                      : "border-border hover:bg-surface-hover"
                  }`}
                >
                  <input
                    type="radio"
                    name="visibility"
                    value={option.value}
                    checked={visibility === option.value}
                    onChange={(e) => setVisibility(e.target.value)}
                    className="mt-1"
                    disabled={loading}
                  />
                  <div className="flex-1">
                    <p className="font-medium">{option.label}</p>
                    <p className="text-sm text-text-secondary">{option.description}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Botones */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-yt-blue hover:bg-yt-blue/10 rounded-full transition-colors"
              disabled={loading}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-6 py-2 text-sm font-medium bg-yt-blue text-white rounded-full hover:bg-blue-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              disabled={loading}
            >
              {loading && <Loader2 size={16} className="animate-spin" />}
              {loading ? "Guardando..." : "Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
