"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Search,
  Filter,
  Tv,
  Users,
  Video,
  ExternalLink,
  Globe,
  CheckCircle,
  XCircle,
  AlertCircle,
  Activity,
  Link as LinkIcon,
  Loader2,
  Pencil,
} from "lucide-react";
import EditarCanal from "@/components/modulos/admin/canales/editar";
import { getApiUrl } from "@/lib/config";

interface Plataforma {
  id: number;
  nombre: string;
  urlImg: string | null;
}

interface Channel {
  id: number;
  nombre: string;
  slug: string;
  urlCanonica: string | null;
  avatarUrl: string | null;
  suscriptores: number;
  videos: number;
  activo: boolean;
  verificado: boolean;
  creadoEn: string;
  plataforma: Plataforma | null;
}

interface DiagnosticoData {
  totalVideos: number;
  totalRelaciones: number;
  totalSinRelacion: number;
  porcentajeSinRelacion: number;
  videosSinRelacion: Array<{
    videoId: number;
    videoSlug: string;
    videoTitulo: string;
    canalId: number;
    canalNombre: string;
    canalSlug: string;
  }>;
}

type SortOption =
  | "none"
  | "name-asc"
  | "name-desc"
  | "platform-asc"
  | "platform-desc"
  | "subscribers-desc"
  | "subscribers-asc"
  | "videos-desc"
  | "videos-asc"
  | "status-active"
  | "status-inactive"
  | "date-desc"
  | "date-asc";

export default function CanalesAdminPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [sortOption, setSortOption] = useState<SortOption>("none");
  const [canales, setCanales] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [diagnostico, setDiagnostico] = useState<DiagnosticoData | null>(null);
  const [showDiagnostico, setShowDiagnostico] = useState(false);
  const [enlazando, setEnlazando] = useState(false);
  const [diagnosticando, setDiagnosticando] = useState(false);
  const [asignandoPlataformas, setAsignandoPlataformas] = useState(false);
  const [canalEditando, setCanalEditando] = useState<Channel | null>(null);

  useEffect(() => {
    loadCanales();
  }, []);

  const loadCanales = async () => {
    try {
      setLoading(true);
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/canales`, {
        credentials: "include",
      });
      
      if (response.ok) {
        const data = await response.json() as { success: boolean; canales: Channel[] };
        if (data.success) {
          setCanales(data.canales);
        }
      }
    } catch (error) {
      console.error("Error cargando canales:", error);
    } finally {
      setLoading(false);
    }
  };

  const updateCanalAvatar = (canalId: number, avatarUrl: string | null) => {
    setCanales((current) => current.map((channel) =>
      channel.id === canalId ? { ...channel, avatarUrl } : channel
    ));
    setCanalEditando((current) => current?.id === canalId ? { ...current, avatarUrl } : current);
  };

  const ejecutarDiagnostico = async () => {
    try {
      setDiagnosticando(true);
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/canales/diagnostico`, {
        credentials: "include",
      });
      
      if (response.ok) {
        const data = await response.json() as { success: boolean; diagnostico: DiagnosticoData };
        if (data.success) {
          setDiagnostico(data.diagnostico);
          setShowDiagnostico(true);
        }
      }
    } catch (error) {
      console.error("Error ejecutando diagnóstico:", error);
    } finally {
      setDiagnosticando(false);
    }
  };

  const enlazarVideos = async () => {
    if (!confirm("¿Estás seguro de enlazar automáticamente todos los videos con sus canales?")) {
      return;
    }
    
    try {
      setEnlazando(true);
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/canales/enlazar-videos`, {
        method: "POST",
        credentials: "include",
      });
      
      if (response.ok) {
        const data = await response.json() as { success: boolean; relacionesCreadas: number; message: string };
        if (data.success) {
          alert(`✓ ${data.relacionesCreadas} videos enlazados exitosamente`);
          await ejecutarDiagnostico();
          await loadCanales();
        }
      }
    } catch (error) {
      console.error("Error enlazando videos:", error);
      alert("Error al enlazar videos");
    } finally {
      setEnlazando(false);
    }
  };

  const asignarPlataformas = async () => {
    if (!confirm("¿Asignar automáticamente plataformas a los canales basándose en sus videos?")) {
      return;
    }
    
    try {
      setAsignandoPlataformas(true);
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/admin/canales/asignar-plataformas`, {
        method: "POST",
        credentials: "include",
      });
      
      if (response.ok) {
        const data = await response.json() as { success: boolean; canalesActualizados: number; message: string };
        if (data.success) {
          alert(`✓ ${data.canalesActualizados} canales actualizados con su plataforma`);
          await loadCanales();
        }
      }
    } catch (error) {
      console.error("Error asignando plataformas:", error);
      alert("Error al asignar plataformas");
    } finally {
      setAsignandoPlataformas(false);
    }
  };

  const filteredChannels = canales.filter((channel) => {
    const matchesSearch =
      channel.nombre.toLowerCase().includes(searchQuery.toLowerCase()) ||
      channel.slug.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filterStatus === "all" || 
      (filterStatus === "active" && channel.activo) ||
      (filterStatus === "suspended" && !channel.activo);
    return matchesSearch && matchesFilter;
  });

  const sortedChannels = [...filteredChannels].sort((firstChannel, secondChannel) => {
    const firstPlatform = firstChannel.plataforma?.nombre || "";
    const secondPlatform = secondChannel.plataforma?.nombre || "";
    const firstDate = new Date(firstChannel.creadoEn).getTime();
    const secondDate = new Date(secondChannel.creadoEn).getTime();

    switch (sortOption) {
      case "name-asc":
        return firstChannel.nombre.localeCompare(secondChannel.nombre, "es");
      case "name-desc":
        return secondChannel.nombre.localeCompare(firstChannel.nombre, "es");
      case "platform-asc":
        return firstPlatform.localeCompare(secondPlatform, "es");
      case "platform-desc":
        return secondPlatform.localeCompare(firstPlatform, "es");
      case "subscribers-desc":
        return secondChannel.suscriptores - firstChannel.suscriptores;
      case "subscribers-asc":
        return firstChannel.suscriptores - secondChannel.suscriptores;
      case "videos-desc":
        return secondChannel.videos - firstChannel.videos;
      case "videos-asc":
        return firstChannel.videos - secondChannel.videos;
      case "status-active":
        return Number(secondChannel.activo) - Number(firstChannel.activo);
      case "status-inactive":
        return Number(firstChannel.activo) - Number(secondChannel.activo);
      case "date-desc":
        return secondDate - firstDate;
      case "date-asc":
        return firstDate - secondDate;
      default:
        return 0;
    }
  });

  const formatNumber = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
    return num.toString();
  };

  const getStatusBadge = (activo: boolean) => {
    if (activo) {
      return (
        <span className="flex items-center gap-1 text-xs text-green-400 bg-green-400/10 px-2 py-1 rounded-full">
          <CheckCircle size={12} />
          Activo
        </span>
      );
    }
    return (
      <span className="flex items-center gap-1 text-xs text-red-400 bg-red-400/10 px-2 py-1 rounded-full">
        <XCircle size={12} />
        Inactivo
      </span>
    );
  };

  const getExternalChannelUrl = (channel: Channel) => {
    if (channel.urlCanonica) return channel.urlCanonica;

    const slug = channel.slug.startsWith("@") ? channel.slug : `@${channel.slug}`;
    const platformName = channel.plataforma?.nombre.toLowerCase() || "";

    return platformName.includes("youtube") ? `https://www.youtube.com/${slug}` : null;
  };

  const stats = [
    {
      label: "Total de canales",
      value: canales.length.toString(),
      icon: Tv,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Canales activos",
      value: canales.filter((c) => c.activo).length.toString(),
      icon: CheckCircle,
      color: "text-green-400",
      bg: "bg-green-400/10",
    },
    {
      label: "Canales verificados",
      value: canales.filter((c) => c.verificado).length.toString(),
      icon: CheckCircle,
      color: "text-purple-400",
      bg: "bg-purple-400/10",
    },
    {
      label: "Total videos",
      value: canales.reduce((sum, c) => sum + c.videos, 0).toString(),
      icon: Video,
      color: "text-yellow-400",
      bg: "bg-yellow-400/10",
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
            <h1 className="text-2xl font-medium">Gestión de canales</h1>
            <p className="text-sm text-text-secondary mt-1">
              Administra y supervisa todos los canales de la plataforma
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={ejecutarDiagnostico}
              disabled={diagnosticando}
              className="flex items-center gap-2 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20 px-4 py-2 rounded-full text-sm font-medium transition-colors disabled:opacity-50"
            >
              {diagnosticando ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Activity size={16} />
              )}
              Diagnóstico
            </button>
            <button
              onClick={enlazarVideos}
              disabled={enlazando}
              className="flex items-center gap-2 bg-green-500/10 text-green-300 hover:bg-green-500/20 px-4 py-2 rounded-full text-sm font-medium transition-colors disabled:opacity-50"
            >
              {enlazando ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <LinkIcon size={16} />
              )}
              Enlazar videos
            </button>
            <button
              onClick={asignarPlataformas}
              disabled={asignandoPlataformas}
              className="flex items-center gap-2 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 px-4 py-2 rounded-full text-sm font-medium transition-colors disabled:opacity-50"
            >
              {asignandoPlataformas ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Tv size={16} />
              )}
              Asignar plataformas
            </button>
            <div className="flex items-center gap-2 bg-blue-500/10 text-blue-300 px-4 py-2 rounded-full text-sm font-medium">
              <Tv size={16} />
              {filteredChannels.length} canales
            </div>
          </div>
        </div>
      </div>

      {showDiagnostico && diagnostico && (
        <div className="bg-studio-card rounded-xl p-4 mb-6 border-2 border-purple-500/30">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <Activity size={20} className="text-purple-400" />
              Diagnóstico de relaciones canales-videos
            </h2>
            <button
              onClick={() => setShowDiagnostico(false)}
              className="text-text-secondary hover:text-foreground"
            >
              ✕
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div className="bg-studio-input rounded-lg p-3">
              <p className="text-xs text-text-secondary">Total videos</p>
              <p className="text-2xl font-bold text-blue-400">{diagnostico.totalVideos}</p>
            </div>
            <div className="bg-studio-input rounded-lg p-3">
              <p className="text-xs text-text-secondary">Relaciones existentes</p>
              <p className="text-2xl font-bold text-green-400">{diagnostico.totalRelaciones}</p>
            </div>
            <div className="bg-studio-input rounded-lg p-3">
              <p className="text-xs text-text-secondary">Sin relación</p>
              <p className="text-2xl font-bold text-red-400">{diagnostico.totalSinRelacion}</p>
            </div>
            <div className="bg-studio-input rounded-lg p-3">
              <p className="text-xs text-text-secondary">Porcentaje sin relación</p>
              <p className="text-2xl font-bold text-yellow-400">{diagnostico.porcentajeSinRelacion.toFixed(1)}%</p>
            </div>
          </div>
          {diagnostico.videosSinRelacion.length > 0 && (
            <div>
              <p className="text-sm font-medium mb-2">Videos sin relación (mostrando primeros 100):</p>
              <div className="max-h-60 overflow-y-auto bg-studio-input rounded-lg p-3">
                {diagnostico.videosSinRelacion.map((video) => (
                  <div key={video.videoId} className="text-xs py-1 border-b border-border last:border-0">
                    <span className="text-text-secondary">Video:</span> {video.videoTitulo}
                    <span className="text-text-secondary ml-3">→ Canal:</span> {video.canalNombre}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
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
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 relative">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
              />
              <input
                type="text"
                placeholder="Buscar canales por nombre o handle..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-studio-input border border-border rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter size={18} className="text-text-secondary" />
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-studio-input border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="all">Todos los estados</option>
                <option value="active">Activos</option>
                <option value="suspended">Inactivos</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-studio-input border-b border-border">
              <tr>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  <label className="flex flex-col gap-1">
                    <span>Canal</span>
                    <select
                      value={sortOption.startsWith("name-") ? sortOption : "none"}
                      onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="bg-studio-input text-text-secondary text-[11px] font-normal focus:outline-none"
                      aria-label="Ordenar canales por nombre"
                    >
                      <option className="bg-studio-input text-foreground" value="none">Sin ordenar</option>
                      <option className="bg-studio-input text-foreground" value="name-asc">A a Z</option>
                      <option className="bg-studio-input text-foreground" value="name-desc">Z a A</option>
                    </select>
                  </label>
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  <label className="flex flex-col gap-1">
                    <span>Plataforma</span>
                    <select
                      value={sortOption.startsWith("platform-") ? sortOption : "none"}
                      onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="bg-studio-input text-text-secondary text-[11px] font-normal focus:outline-none"
                      aria-label="Ordenar canales por plataforma"
                    >
                      <option className="bg-studio-input text-foreground" value="none">Sin ordenar</option>
                      <option className="bg-studio-input text-foreground" value="platform-asc">A a Z</option>
                      <option className="bg-studio-input text-foreground" value="platform-desc">Z a A</option>
                    </select>
                  </label>
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  <label className="flex flex-col gap-1">
                    <span>Suscriptores</span>
                    <select
                      value={sortOption.startsWith("subscribers-") ? sortOption : "none"}
                      onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="bg-studio-input text-text-secondary text-[11px] font-normal focus:outline-none"
                      aria-label="Ordenar canales por suscriptores"
                    >
                      <option className="bg-studio-input text-foreground" value="none">Sin ordenar</option>
                      <option className="bg-studio-input text-foreground" value="subscribers-desc">Mayor a menor</option>
                      <option className="bg-studio-input text-foreground" value="subscribers-asc">Menor a mayor</option>
                    </select>
                  </label>
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  <label className="flex flex-col gap-1">
                    <span>Videos</span>
                    <select
                      value={sortOption.startsWith("videos-") ? sortOption : "none"}
                      onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="bg-studio-input text-text-secondary text-[11px] font-normal focus:outline-none"
                      aria-label="Ordenar canales por vídeos"
                    >
                      <option className="bg-studio-input text-foreground" value="none">Sin ordenar</option>
                      <option className="bg-studio-input text-foreground" value="videos-desc">Mayor a menor</option>
                      <option className="bg-studio-input text-foreground" value="videos-asc">Menor a mayor</option>
                    </select>
                  </label>
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  <label className="flex flex-col gap-1">
                    <span>Estado</span>
                    <select
                      value={sortOption.startsWith("status-") ? sortOption : "none"}
                      onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="bg-studio-input text-text-secondary text-[11px] font-normal focus:outline-none"
                      aria-label="Ordenar canales por estado"
                    >
                      <option className="bg-studio-input text-foreground" value="none">Sin ordenar</option>
                      <option className="bg-studio-input text-foreground" value="status-active">Activos primero</option>
                      <option className="bg-studio-input text-foreground" value="status-inactive">Inactivos primero</option>
                    </select>
                  </label>
                </th>
                <th className="text-left text-xs font-medium text-text-secondary px-4 py-3">
                  <label className="flex flex-col gap-1">
                    <span>Fecha de creación</span>
                    <select
                      value={sortOption.startsWith("date-") ? sortOption : "none"}
                      onChange={(event) => setSortOption(event.target.value as SortOption)}
                      className="bg-studio-input text-text-secondary text-[11px] font-normal focus:outline-none"
                      aria-label="Ordenar canales por fecha de creación"
                    >
                      <option className="bg-studio-input text-foreground" value="none">Sin ordenar</option>
                      <option className="bg-studio-input text-foreground" value="date-desc">Más recientes</option>
                      <option className="bg-studio-input text-foreground" value="date-asc">Más antiguas</option>
                    </select>
                  </label>
                </th>
                <th className="text-right text-xs font-medium text-text-secondary px-4 py-3">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedChannels.map((channel) => (
                <tr
                  key={channel.id}
                  className="hover:bg-surface-hover transition-colors"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {channel.avatarUrl ? (
                        <img
                          src={channel.avatarUrl}
                          alt={channel.nombre}
                          className="w-10 h-10 rounded-full bg-studio-input"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white text-sm font-bold">
                          {channel.nombre.charAt(0).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium">{channel.nombre}</p>
                          {channel.verificado && (
                            <CheckCircle
                              size={14}
                              className="text-blue-400 fill-blue-400"
                            />
                          )}
                        </div>
                        <p className="text-xs text-text-secondary">
                          {channel.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {channel.plataforma ? (
                      <div className="flex items-center gap-2">
                        {channel.plataforma.urlImg && (
                          <img
                            src={channel.plataforma.urlImg}
                            alt={channel.plataforma.nombre}
                            className="w-5 h-5 object-contain"
                          />
                        )}
                        <span className="text-sm text-text-secondary">
                          {channel.plataforma.nombre}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-text-secondary">N/A</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Users size={14} className="text-text-secondary" />
                      <span className="text-sm">
                        {formatNumber(channel.suscriptores)}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Video size={14} className="text-text-secondary" />
                      <span className="text-sm">{channel.videos}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">{getStatusBadge(channel.activo)}</td>
                  <td className="px-4 py-3">
                    <span className="text-sm text-text-secondary">
                      {new Date(channel.creadoEn).toLocaleDateString("es-ES", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end items-center gap-1">
                      {getExternalChannelUrl(channel) && (
                        <a
                          href={getExternalChannelUrl(channel) || undefined}
                          target="_blank"
                          rel="noreferrer"
                          title="Abrir canal en su plataforma"
                          aria-label={`Abrir ${channel.nombre} en su plataforma`}
                          className="p-2 hover:bg-studio-input rounded-lg transition-colors"
                        >
                          <ExternalLink size={16} className="text-text-secondary" />
                        </a>
                      )}
                      <Link
                        href={`/channel/${encodeURIComponent(channel.slug)}`}
                        title="Abrir canal en esta plataforma"
                        aria-label={`Abrir ${channel.nombre} en esta plataforma`}
                        className="p-2 hover:bg-studio-input rounded-lg transition-colors"
                      >
                        <Globe size={16} className="text-text-secondary" />
                      </Link>
                      <button
                        type="button"
                        title="Editar canal e imagen"
                        aria-label={`Editar ${channel.nombre}`}
                        onClick={() => setCanalEditando(channel)}
                        className="p-2 hover:bg-studio-input rounded-lg transition-colors"
                      >
                        <Pencil size={16} className="text-text-secondary" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredChannels.length === 0 && (
          <div className="py-12 text-center">
            <Tv size={48} className="mx-auto text-text-secondary mb-3" />
            <p className="text-sm text-text-secondary">
              No se encontraron canales con los filtros aplicados
            </p>
          </div>
        )}
      </div>
      {canalEditando && (
        <EditarCanal
          channel={canalEditando}
          onClose={() => setCanalEditando(null)}
          onUpdated={(avatarUrl) => updateCanalAvatar(canalEditando.id, avatarUrl)}
        />
      )}
    </div>
  );
}
