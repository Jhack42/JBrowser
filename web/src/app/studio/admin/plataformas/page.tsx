"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Plus, Search, Edit2, Trash2, Eye, Loader2, Globe, CheckCircle, AlertCircle, ArrowLeft, RefreshCw, Download } from "lucide-react";
import { Client, type IMessage, type StompSubscription } from "@stomp/stompjs";
import SockJS from "sockjs-client";
import { sileo } from "@/lib/sileo";
import CrearPlataforma from "@/components/modulos/admin/plataformas/crear";
import EditarPlataforma from "@/components/modulos/admin/plataformas/editar";
import EliminarPlataforma from "@/components/modulos/admin/plataformas/eliminar";
import VerPlataforma from "@/components/modulos/admin/plataformas/ver";
import { getApiUrl, getNginxWebSocketUrl } from "@/lib/config";

interface Plataforma {
  id: number;
  nombre: string;
  urlPagina: string | null;
  urlImg: string | null;
  descripcion: string | null;
  activo: boolean;
  creadoEn?: string;
  actualizadoEn?: string;
}

interface DownloadAttempt {
  id: string;
  label: string;
  status: "success" | "failed" | "unavailable";
  detail?: string;
}

interface DownloadInfo {
  pageUrl: string;
  layerUsed?: { id: string; label: string };
  attempts: DownloadAttempt[];
}

interface ImageDownloadProgress {
  status?: string;
  stage?: string;
  progress?: number;
  message?: string;
  attempts?: DownloadAttempt[];
}

export default function PlataformasAdminPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [plataformas, setPlataformas] = useState<Plataforma[]>([]);
  const [loading, setLoading] = useState(true);
  const [diagnosticando, setDiagnosticando] = useState(false);
  const [descargandoImagenId, setDescargandoImagenId] = useState<number | null>(null);
  const [showCrear, setShowCrear] = useState(false);
  const [showEditar, setShowEditar] = useState(false);
  const [showEliminar, setShowEliminar] = useState(false);
  const [showVer, setShowVer] = useState(false);
  const [selectedPlataforma, setSelectedPlataforma] = useState<Plataforma | null>(null);

  useEffect(() => {
    loadPlataformas();
  }, []);

  const loadPlataformas = async () => {
    try {
      setLoading(true);
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/plataformas`, {
        credentials: "include",
      });
      
      if (response.ok) {
        const data = (await response.json()) as { success: boolean; plataformas: Plataforma[] };
        if (data.success) {
          setPlataformas(data.plataformas);
        }
      }
    } catch (error) {
      console.error("Error cargando plataformas:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSuccess = () => {
    loadPlataformas();
  };

  const diagnosticarImagenes = async () => {
    try {
      setDiagnosticando(true);
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/plataformas/diagnosticar-imagenes`, {
        method: "POST",
        credentials: "include",
      });

      if (response.ok) {
        const data = await response.json() as { 
          success: boolean; 
          message: string; 
          sincronizados: number;
          resultados: Array<{ id: number; nombre: string; accion: string; url: string }>;
        };
        
        if (data.success) {
          sileo.success({ title: data.message });
          if (data.sincronizados > 0) {
            loadPlataformas();
          }
          
          const noEncontradas = data.resultados.filter(r => r.accion === "no_encontrada");
          if (noEncontradas.length > 0) {
            sileo.info({ title: `${noEncontradas.length} plataforma(s) sin imagen en MinIO` });
          }
        }
      } else {
        const error = await response.json() as { message: string };
        sileo.error({ title: error.message || "Error al diagnosticar imágenes" });
      }
    } catch (error) {
      console.error("Error diagnosticando imágenes:", error);
      sileo.error({ title: "Error al diagnosticar imágenes" });
    } finally {
      setDiagnosticando(false);
    }
  };

  const descargarImagenPlataforma = async (plataforma: Plataforma) => {
    let progressClient: Client | null = null;
    const progressSubscription = { current: null as StompSubscription | null };
    let progressToastId: string | null = null;

    try {
      setDescargandoImagenId(plataforma.id);
      progressClient = new Client({
        webSocketFactory: () => new SockJS(getNginxWebSocketUrl() ?? ""),
        reconnectDelay: 0,
        heartbeatIncoming: 10000,
        heartbeatOutgoing: 10000,
      });

      const connected = await new Promise<boolean>((resolve) => {
        let settled = false;
        const finish = (isConnected: boolean) => {
          if (settled) {
            if (isConnected) void progressClient?.deactivate();
            return;
          }
          settled = true;
          window.clearTimeout(connectTimeout);
          if (!isConnected) void progressClient?.deactivate();
          resolve(isConnected);
        };
        const connectTimeout = window.setTimeout(() => finish(false), 3000);
        progressClient!.onConnect = () => {
          progressSubscription.current = progressClient!.subscribe(
            `/topic/admin/plataformas/imagenes/${plataforma.id}`,
            (message: IMessage) => {
              try {
                const event = JSON.parse(message.body) as ImageDownloadProgress;
                if (progressToastId) sileo.dismiss(progressToastId);
                progressToastId = sileo.info({
                  title: `Descargando imagen de ${plataforma.nombre}`,
                  description: event.message || `Capa ${event.stage || "en curso"}`,
                  duration: null,
                });
              } catch (error) {
                console.error("Evento de progreso de imagen inválido:", error);
              }
            }
          );
          finish(true);
        };
        progressClient!.onStompError = () => finish(false);
        progressClient!.onWebSocketError = () => finish(false);
        progressClient!.activate();
      });

      if (!connected) {
        sileo.warning({
          title: "Progreso en vivo no disponible",
          description: "La descarga continuará y mostrará el resultado final.",
        });
      }

      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/plataformas/${plataforma.id}/descargar-imagen`, {
        method: "POST",
        credentials: "include",
      });
      const data = await response.json() as {
        success: boolean;
        message?: string;
        imageUrl?: string;
        downloadInfo?: DownloadInfo;
      };

      if (!response.ok || !data.success || !data.imageUrl) {
        if (progressToastId) sileo.dismiss(progressToastId);
        const attempts = data.downloadInfo?.attempts
          .map((attempt) => `${attempt.label}: ${attempt.status === "unavailable" ? "no disponible" : "falló"}`)
          .join(" → ");
        sileo.error({
          title: "No se pudo descargar el favicon",
          description: [data.message || "No se pudo descargar la imagen de la plataforma", data.downloadInfo?.pageUrl, attempts]
            .filter(Boolean)
            .join(" · "),
          duration: null,
        });
        return;
      }

      setPlataformas((actuales) => actuales.map((item) =>
        item.id === plataforma.id ? { ...item, urlImg: data.imageUrl! } : item
      ));
      if (progressToastId) sileo.dismiss(progressToastId);
      const attempts = data.downloadInfo?.attempts
        .map((attempt) => `${attempt.label}: ${attempt.status === "success" ? "correcta" : attempt.status === "unavailable" ? "no disponible" : "falló"}`)
        .join(" → ");
      sileo.success({
        title: `Imagen añadida al historial de ${plataforma.nombre}`,
        description: [
          data.downloadInfo?.layerUsed?.label ? `Capa usada: ${data.downloadInfo.layerUsed.label}` : "",
          data.downloadInfo?.pageUrl ? `Página: ${data.downloadInfo.pageUrl}` : "",
          attempts,
        ].filter(Boolean).join(" · "),
      });
    } catch (error) {
      console.error("Error descargando imagen de plataforma:", error);
      if (progressToastId) sileo.dismiss(progressToastId);
      sileo.error({ title: error instanceof Error ? error.message : "Error al descargar la imagen" });
    } finally {
      progressSubscription.current?.unsubscribe();
      if (progressClient) await progressClient.deactivate();
      setDescargandoImagenId(null);
    }
  };

  const openVer = (plataforma: Plataforma) => {
    setSelectedPlataforma(plataforma);
    setShowVer(true);
  };

  const openEditar = (plataforma: Plataforma) => {
    setSelectedPlataforma(plataforma);
    setShowEditar(true);
  };

  const openEliminar = (plataforma: Plataforma) => {
    setSelectedPlataforma(plataforma);
    setShowEliminar(true);
  };

  const filteredPlataformas = plataformas.filter((plataforma) =>
    plataforma.nombre.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const stats = [
    {
      label: "Total de plataformas",
      value: plataformas.length.toString(),
      icon: Globe,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Plataformas activas",
      value: plataformas.filter((p) => p.activo).length.toString(),
      icon: CheckCircle,
      color: "text-green-400",
      bg: "bg-green-400/10",
    },
    {
      label: "Plataformas inactivas",
      value: plataformas.filter((p) => !p.activo).length.toString(),
      icon: AlertCircle,
      color: "text-red-400",
      bg: "bg-red-400/10",
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <Loader2 className="animate-spin text-text-secondary" size={32} />
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-6 max-w-[1400px]">
      <div className="mb-6">
          <Link
            href="/studio/admin"
            className="inline-flex items-center gap-2 text-sm text-text-secondary hover:text-foreground transition-colors mb-4"
          >
            <ArrowLeft size={16} />
            Volver al panel administrativo
          </Link>
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-medium">Gestión de plataformas</h1>
              <p className="text-sm text-text-secondary mt-1">
                Crea, edita y elimina plataformas de contenido
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={diagnosticarImagenes}
                disabled={diagnosticando}
                className="flex items-center gap-2 bg-purple-600 hover:bg-purple-700 disabled:bg-purple-600/50 text-white px-4 py-2 rounded-full text-sm font-medium transition-colors"
                title="Sincronizar imágenes de MinIO con la base de datos"
              >
                <RefreshCw size={16} className={diagnosticando ? "animate-spin" : ""} />
                {diagnosticando ? "Diagnosticando..." : "Diagnosticar imágenes"}
              </button>
              <button
                onClick={() => setShowCrear(true)}
                className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-full text-sm font-medium transition-colors"
              >
                <Plus size={16} />
                Nueva plataforma
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className="bg-studio-card rounded-xl p-4 flex items-center gap-4"
            >
              <div className={`${stat.bg} p-3 rounded-full`}>
                <stat.icon size={20} className={stat.color} />
              </div>
              <div>
                <p className="text-2xl font-bold">{stat.value}</p>
                <p className="text-xs text-text-secondary">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

      <div className="bg-studio-card rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border">
          <div className="relative">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
            />
            <input
              type="text"
              placeholder="Buscar plataformas por nombre..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-border rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-[#1a1a1a] border-b border-border">
              <tr>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  Logo
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  Nombre
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  URL de imagen
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  Estado
                </th>
                <th className="text-right text-xs font-medium text-text-secondary px-4 py-3">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredPlataformas.map((plataforma) => (
                <tr
                  key={plataforma.id}
                  className="hover:bg-surface-hover transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="relative w-10 h-10">
                      {plataforma.urlImg ? (
                        <img
                          src={plataforma.urlImg}
                          alt={plataforma.nombre}
                          className="w-10 h-10 object-contain"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded bg-[#1a1a1a] flex items-center justify-center">
                          <Globe size={20} className="text-text-secondary" />
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => descargarImagenPlataforma(plataforma)}
                        disabled={descargandoImagenId !== null}
                        className="absolute -right-2 -bottom-2 w-6 h-6 rounded-full border border-border bg-studio-card text-text-secondary hover:text-foreground hover:bg-surface-hover disabled:opacity-60 flex items-center justify-center shadow-sm"
                        title={`Forzar descarga de imagen de ${plataforma.nombre}`}
                        aria-label={`Forzar descarga de imagen de ${plataforma.nombre}`}
                      >
                        {descargandoImagenId === plataforma.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Download size={13} />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-sm font-medium">{plataforma.nombre}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs text-text-secondary truncate max-w-xs">
                      {plataforma.urlImg || "Sin imagen"}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {plataforma.activo ? (
                      <span className="flex items-center gap-1 text-xs text-green-400 bg-green-400/10 px-2 py-1 rounded-full w-fit">
                        <CheckCircle size={12} />
                        Activo
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-xs text-red-400 bg-red-400/10 px-2 py-1 rounded-full w-fit">
                        <AlertCircle size={12} />
                        Inactivo
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => openVer(plataforma)}
                        className="p-2 hover:bg-purple-500/10 text-purple-400 rounded-lg transition-colors"
                        title="Ver detalles"
                      >
                        <Eye size={16} />
                      </button>
                      <button
                        onClick={() => openEditar(plataforma)}
                        className="p-2 hover:bg-blue-500/10 text-blue-400 rounded-lg transition-colors"
                        title="Editar"
                      >
                        <Edit2 size={16} />
                      </button>
                      <button
                        onClick={() => openEliminar(plataforma)}
                        className="p-2 hover:bg-red-500/10 text-red-400 rounded-lg transition-colors"
                        title="Eliminar"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredPlataformas.length === 0 && (
          <div className="py-12 text-center">
            <Globe size={48} className="mx-auto text-text-secondary mb-3" />
            <p className="text-sm text-text-secondary">
              {searchQuery
                ? "No se encontraron plataformas con los filtros aplicados"
                : "No hay plataformas registradas. Crea una nueva para comenzar."}
            </p>
          </div>
        )}
      </div>

      {showCrear && (
        <CrearPlataforma
          onClose={() => setShowCrear(false)}
          onSuccess={handleSuccess}
        />
      )}

      {showEditar && selectedPlataforma && (
        <EditarPlataforma
          plataforma={selectedPlataforma}
          onClose={() => setShowEditar(false)}
          onSuccess={handleSuccess}
        />
      )}

      {showEliminar && selectedPlataforma && (
        <EliminarPlataforma
          plataforma={selectedPlataforma}
          onClose={() => setShowEliminar(false)}
          onSuccess={handleSuccess}
        />
      )}

      {showVer && selectedPlataforma && (
        <VerPlataforma
          plataforma={selectedPlataforma}
          onClose={() => setShowVer(false)}
          onEdit={() => {
            setShowVer(false);
            setShowEditar(true);
          }}
        />
      )}
    </div>
  );
}
