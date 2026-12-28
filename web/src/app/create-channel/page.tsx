"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { canalService } from "@/lib/canal-service";
import { Youtube } from "lucide-react";

export default function CreateChannelPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    nombre: "",
    descripcion: "",
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!form.nombre.trim()) {
      setError("El nombre del canal es requerido");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await canalService.createCanal({
        nombre: form.nombre.trim(),
        descripcion: form.descripcion.trim() || undefined,
      });

      if (response.success && response.canal) {
        // Redirigir al canal recién creado
        router.push(`/channel/${response.canal.slug}`);
      } else {
        setError(response.message || "Error al crear el canal");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al crear el canal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <div className="w-16 h-16 bg-red-600 rounded-full flex items-center justify-center">
              <Youtube size={32} className="text-white" />
            </div>
          </div>
          <h1 className="text-3xl font-bold mb-2">Crea tu canal</h1>
          <p className="text-text-secondary">
            Comparte tus videos con el mundo
          </p>
        </div>

        <div className="bg-surface rounded-lg p-6 border border-border">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="nombre" className="block text-sm font-medium mb-2">
                Nombre del canal *
              </label>
              <input
                id="nombre"
                type="text"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                placeholder="Mi Canal Increíble"
                maxLength={100}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg focus:outline-none focus:border-blue-500"
                disabled={loading}
              />
              <p className="text-xs text-text-secondary mt-1">
                {form.nombre.length}/100 caracteres
              </p>
            </div>

            <div>
              <label htmlFor="descripcion" className="block text-sm font-medium mb-2">
                Descripción (opcional)
              </label>
              <textarea
                id="descripcion"
                value={form.descripcion}
                onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
                placeholder="Cuéntale a tu audiencia sobre tu canal..."
                rows={4}
                maxLength={500}
                className="w-full px-4 py-2 bg-background border border-border rounded-lg focus:outline-none focus:border-blue-500 resize-none"
                disabled={loading}
              />
              <p className="text-xs text-text-secondary mt-1">
                {form.descripcion.length}/500 caracteres
              </p>
            </div>

            {error && (
              <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-3">
                <p className="text-sm text-red-500">{error}</p>
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => router.back()}
                className="flex-1 px-4 py-2 bg-surface-hover rounded-lg hover:bg-[#353535] transition-colors"
                disabled={loading}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                disabled={loading}
              >
                {loading ? "Creando..." : "Crear canal"}
              </button>
            </div>
          </form>
        </div>

        <div className="mt-6 text-center text-sm text-text-secondary">
          <p>
            Al crear un canal, aceptas los{" "}
            <a href="#" className="text-blue-500 hover:underline">
              Términos de servicio
            </a>
          </p>
        </div>
      </div>
    </div>
  );
}
