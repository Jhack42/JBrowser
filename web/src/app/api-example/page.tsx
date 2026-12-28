"use client";

import { useState } from "react";
import { useApi } from "@/lib/hooks/useApi";
import { api } from "@/lib/api";
import VideoCard from "@/components/VideoCard";
import type { Video } from "@/lib/data";

export default function ApiExamplePage() {
  const [searchQuery, setSearchQuery] = useState("");

  const {
    data: videos,
    loading,
    error,
    refetch,
  } = useApi<Video[]>(() => api.getVideos({ limit: 20 }), {
    immediate: true,
    onSuccess: (data) => {
      console.log("Videos cargados desde el backend:", data);
    },
    onError: (error) => {
      console.error("Error al cargar videos:", error);
    },
  });

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    try {
      const results = await api.searchVideos(searchQuery);
      console.log("Resultados de búsqueda:", results);
    } catch (err) {
      console.error("Error en búsqueda:", err);
    }
  };

  return (
    <div className="px-4 py-8 max-w-7xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-4">Ejemplo de Integración con API</h1>
        <p className="text-text-secondary mb-4">
          Esta página demuestra cómo usar el cliente API para conectarse al backend.
        </p>

        <div className="bg-surface-hover p-4 rounded-lg mb-4">
          <h2 className="text-lg font-semibold mb-2">Estado de la Conexión</h2>
          <div className="space-y-2 text-sm">
            <p>
              <strong>API URL:</strong>{" "}
              <code className="bg-surface px-2 py-1 rounded">
                {process.env.NGINX_API_URL || "No configurada"}
              </code>
            </p>
            <p>
              <strong>Estado:</strong>{" "}
              {loading ? (
                <span className="text-yellow-500">Cargando...</span>
              ) : error ? (
                <span className="text-red-500">Error: {error.message}</span>
              ) : (
                <span className="text-green-500">
                  ✓ Conectado ({videos?.length || 0} videos)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex gap-2 mb-6">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar videos..."
            className="flex-1 bg-surface px-4 py-2 rounded-lg outline-none border border-border focus:border-yt-blue"
          />
          <button
            onClick={handleSearch}
            className="px-6 py-2 bg-yt-blue text-black rounded-lg font-medium hover:bg-yt-blue/90"
          >
            Buscar
          </button>
          <button
            onClick={() => refetch()}
            className="px-6 py-2 bg-surface-hover rounded-lg font-medium hover:bg-[#353535]"
          >
            Recargar
          </button>
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="text-lg text-text-secondary">Cargando videos...</div>
        </div>
      )}

      {error && (
        <div className="bg-red-500/10 border border-red-500 rounded-lg p-6 mb-6">
          <h3 className="text-lg font-semibold text-red-500 mb-2">
            Error al conectar con el backend
          </h3>
          <p className="text-sm text-text-secondary mb-4">{error.message}</p>
          <div className="bg-surface p-4 rounded text-xs">
            <p className="mb-2">
              <strong>Posibles soluciones:</strong>
            </p>
            <ul className="list-disc list-inside space-y-1 text-text-secondary">
              <li>Verifica que el backend esté corriendo</li>
              <li>Revisa la URL en el archivo .env.local</li>
              <li>
                Asegúrate de que el backend esté en{" "}
                <code className="bg-surface-hover px-1 rounded">
                  {process.env.NGINX_API_URL}
                </code>
              </li>
              <li>Verifica que no haya problemas de CORS</li>
            </ul>
          </div>
        </div>
      )}

      {videos && videos.length > 0 && (
        <div>
          <h2 className="text-xl font-semibold mb-4">
            Videos desde el Backend ({videos.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-4 gap-y-8">
            {videos.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
        </div>
      )}

      {videos && videos.length === 0 && !loading && !error && (
        <div className="flex flex-col items-center justify-center py-20 text-text-secondary">
          <p className="text-lg">No hay videos disponibles</p>
        </div>
      )}

      <div className="mt-12 bg-surface-hover p-6 rounded-lg">
        <h2 className="text-lg font-semibold mb-4">Código de Ejemplo</h2>
        <pre className="bg-surface p-4 rounded-lg overflow-x-auto text-xs">
          <code>{`// Usar el hook useApi
const { data, loading, error, refetch } = useApi(
  () => api.getVideos({ limit: 20 }),
  {
    onSuccess: (data) => console.log('Videos:', data),
    onError: (error) => console.error('Error:', error),
  }
);

// O usar directamente el cliente API
const videos = await api.getVideos({ category: 'Gaming' });
const video = await api.getVideoById('v1');
const results = await api.searchVideos('tutorial');`}</code>
        </pre>
      </div>
    </div>
  );
}
