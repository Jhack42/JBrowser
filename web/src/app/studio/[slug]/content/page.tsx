"use client";

import { use, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Filter,
  Globe,
  Lock,
  Eye,
  MessageSquare,
  ThumbsUp,
  Pencil,
  Scissors,
  BarChart2,
  MoreVertical,
  Trash2,
  CheckSquare,
  Square,
  X,
} from "lucide-react";
import { MOCK_STUDIO_VIDEOS, type StudioVideo } from "@/lib/auth-types";
import EditarVideo from "@/components/modulos/studio/content/editar";
import EliminarVideo from "@/components/modulos/studio/content/eliminar";
import { getApiUrl } from "@/lib/config";

const TABS = ["Videos", "Shorts", "En vivo", "Publicaciones", "Playlists", "Podcasts", "Promociones", "Colaboraciones"];

const VISIBILITY_OPTS = ["Todos", "Publicos", "Privados", "No listados"];
const DATE_OPTS = ["Cualquier fecha", "ultimos 7 di­as", "ultimos 30 di­as", "ultimo año"];
const THUMBNAIL_FALLBACK = "/img/error-404-not-found-text-design-vector.webp";

interface CanalResponse {
  id: number;
  nombre: string;
  slug: string;
}

interface VideoResponse {
  id: number;
  videoId: string;
  title: string;
  description: string;
  views: number;
  likes: number;
  dislikes: number;
  visibility: string;
  active: boolean;
  createdAt: string;
  duration: number;
  thumbnailUrl: string;
}

interface VideosApiResponse {
  success: boolean;
  videos: VideoResponse[];
  total: number;
}

export default function StudioContentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [activeTab, setActiveTab] = useState("Videos");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [visibility, setVisibility] = useState("Todos");
  const [showActions, setShowActions] = useState<string | null>(null);
  const [videos, setVideos] = useState<StudioVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [canalId, setCanalId] = useState<number | null>(null);
  const [editingVideo, setEditingVideo] = useState<StudioVideo | null>(null);
  const [deletingVideo, setDeletingVideo] = useState<StudioVideo | null>(null);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [failedThumbnails, setFailedThumbnails] = useState<Set<string>>(new Set());
  const [readyThumbnails, setReadyThumbnails] = useState<Set<string>>(new Set());

  // Obtener canalId desde el slug
  useEffect(() => {
    const fetchCanalId = async () => {
      try {
        const apiUrl = getApiUrl();
        const response = await fetch(`${apiUrl}/canales/slug/${slug}`, {
          credentials: 'include'
        });
        if (response.ok) {
          const data = await response.json() as { success: boolean; canal: CanalResponse };
          setCanalId(data.canal.id);
        }
      } catch (error) {
        console.error('Error obteniendo canal:', error);
      }
    };
    fetchCanalId();
  }, [slug]);

  // Funcion auxiliar para formatear duracion
  const formatDuration = (seconds: number): string => {
    if (seconds === 0) return '0:00';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Obtener videos del canal
  useEffect(() => {
    fetchVideos();
  }, [canalId]);

  const filtered = videos.filter((v) => {
    if (visibility === "Publicos") return v.visibility === "public";
    if (visibility === "Privados") return v.visibility === "private";
    if (visibility === "No listados") return v.visibility === "unlisted";
    return true;
  });

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((v) => v.id)));
    }
  };

  const showNotification = (type: 'success' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => setNotification(null), 5000);
  };

  const handleEditSuccess = (message: string) => {
    showNotification('success', message);
    // Recargar videos
    fetchVideos();
  };

  const handleEditError = (message: string) => {
    showNotification('error', message);
  };

  const fetchVideos = async () => {
    if (!canalId) return;

    setLoading(true);
    try {
      const apiUrl = getApiUrl();
      const response = await fetch(`${apiUrl}/videos/canal/${canalId}`, {
        credentials: 'include'
      });
      
      if (response.ok) {
        const data = await response.json() as VideosApiResponse;
        const mappedVideos: StudioVideo[] = data.videos.map((v) => ({
          id: v.videoId || v.id.toString(),
          channelId: slug,
          title: v.title,
          thumbnail: v.thumbnailUrl || '/placeholder-thumbnail.svg',
          duration: formatDuration(v.duration || 0),
          visibility: v.visibility.toLowerCase() as 'public' | 'private' | 'unlisted',
          restriction: 'none' as const,
          publishedAt: v.createdAt,
          status: v.visibility === 'PUBLIC' ? 'published' : 'draft' as const,
          views: v.views || 0,
          comments: 0,
          likes: v.likes || 0
        }));
        
        setVideos(mappedVideos);
        setFailedThumbnails(new Set());
        setReadyThumbnails(new Set());
      }
    } catch (error) {
      console.error('Error obteniendo videos:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-3 sm:p-6">
      <h1 className="text-2xl font-medium mb-4">Contenido del canal</h1>

      {/* Tabs */}
      <div className="flex gap-0 border-b border-border overflow-x-auto hide-scrollbar mb-4">
        {TABS.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tab
                ? "border-foreground text-foreground"
                : "border-transparent text-text-secondary hover:text-foreground"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <button className="flex items-center gap-2 text-sm text-text-secondary hover:text-foreground border border-border px-3 py-1.5 rounded-full transition-colors">
          <Filter size={14} />
          Filtrar
        </button>
        {VISIBILITY_OPTS.map((opt) => (
          <button
            key={opt}
            onClick={() => setVisibility(opt)}
            className={`text-sm px-3 py-1.5 rounded-full transition-colors ${
              visibility === opt
                ? "bg-foreground text-background"
                : "text-text-secondary hover:text-foreground border border-border"
            }`}
          >
            {opt}
          </button>
        ))}
      </div>

      {/* Bulk action bar */}
      {selected.size > 0 && (
        <div className="flex items-center gap-4 bg-yt-blue/10 border border-yt-blue/30 rounded-lg px-4 py-2 mb-4">
          <span className="text-sm font-medium">{selected.size} seleccionado(s)</span>
          <button className="text-sm text-red-400 hover:text-red-300 flex items-center gap-1 transition-colors">
            <Trash2 size={14} /> Eliminar
          </button>
          <button className="text-sm text-text-secondary hover:text-foreground flex items-center gap-1 transition-colors">
            <Globe size={14} /> Cambiar visibilidad
          </button>
        </div>
      )}

      {/* Table */}
      {activeTab === "Videos" && (
        <div className="bg-[#272727] rounded-xl overflow-hidden">
          {/* Table header */}
          <div className="grid grid-cols-[40px_2fr_120px_120px_80px_80px_80px_48px] gap-2 px-4 py-3 border-b border-border text-xs text-text-secondary font-medium">
            <button onClick={toggleAll} className="flex items-center justify-center">
              {selected.size === filtered.length && filtered.length > 0 ? (
                <CheckSquare size={16} className="text-yt-blue" />
              ) : (
                <Square size={16} />
              )}
            </button>
            <span>Video</span>
            <span>Visibilidad</span>
            <span>Restricciones</span>
            <span className="flex items-center gap-1 cursor-pointer hover:text-foreground">
              Fecha â†“
            </span>
            <span className="flex items-center gap-1">
              <Eye size={12} /> Vistas
            </span>
            <span className="flex items-center gap-1">
              <MessageSquare size={12} /> Com.
            </span>
            <span></span>
          </div>

          {/* Rows */}
          {loading ? (
            <div className="flex items-center justify-center py-16 text-text-secondary">
              <p className="text-base">Cargando videos...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-text-secondary">
              <p className="text-base mb-2">No hay videos</p>
              <Link
                href={`/studio/${slug}/upload`}
                className="text-sm text-yt-blue hover:underline"
              >
                Sube tu primer video
              </Link>
            </div>
          ) : (
            filtered.map((video) => (
              <div
                key={video.id}
                className="grid grid-cols-[40px_2fr_120px_120px_80px_80px_80px_48px] gap-2 px-4 py-3 border-b border-border hover:bg-[#2f2f2f] transition-colors group items-center"
              >
                {/* Checkbox */}
                <button
                  onClick={() => toggleSelect(video.id)}
                  className="flex items-center justify-center"
                >
                  {selected.has(video.id) ? (
                    <CheckSquare size={16} className="text-yt-blue" />
                  ) : (
                    <Square size={16} className="text-text-secondary" />
                  )}
                </button>

                {/* Video */}
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-[100px] h-[56px] rounded-lg overflow-hidden bg-surface shrink-0">
                    {!readyThumbnails.has(video.id) && (
                      <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/35">
                        <div className="h-5 w-5 rounded-full border-2 border-white/25 border-t-white animate-spin" />
                      </div>
                    )}
                    <Image
                      src={failedThumbnails.has(video.id) ? THUMBNAIL_FALLBACK : video.thumbnail}
                      alt={video.title}
                      fill
                      className={`object-cover transition-opacity duration-200 ${readyThumbnails.has(video.id) ? "opacity-100" : "opacity-0"}`}
                      sizes="100px"
                      onLoad={() => {
                        if (readyThumbnails.has(video.id)) return;
                        setReadyThumbnails((prev) => {
                          const next = new Set(prev);
                          next.add(video.id);
                          return next;
                        });
                      }}
                      onError={() => {
                        setReadyThumbnails((prev) => {
                          if (!prev.has(video.id)) return prev;
                          const next = new Set(prev);
                          next.delete(video.id);
                          return next;
                        });
                        if (!failedThumbnails.has(video.id)) {
                          setFailedThumbnails((prev) => {
                            const next = new Set(prev);
                            next.add(video.id);
                            return next;
                          });
                        }
                      }}
                    />
                    <span className="absolute bottom-1 right-1 bg-black/80 text-white text-[10px] px-0.5 rounded">
                      {video.duration}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{video.title}</p>
                    <p className="text-xs text-text-secondary mt-0.5">
                      Agrega una descripcion
                    </p>
                    {/* Action icons (show on hover) */}
                    <div className="flex items-center gap-2 mt-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button 
                        onClick={() => setEditingVideo(video)}
                        className="text-text-secondary hover:text-foreground" 
                        title="Editar"
                      >
                        <Pencil size={14} />
                      </button>
                      <button className="text-text-secondary hover:text-foreground" title="Clip">
                        <Scissors size={14} />
                      </button>
                      <button className="text-text-secondary hover:text-foreground" title="Anali­ticas">
                        <BarChart2 size={14} />
                      </button>
                      <button className="text-text-secondary hover:text-foreground" title="Comentarios">
                        <MessageSquare size={14} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Visibility */}
                <div className="flex items-center gap-1.5">
                  {video.visibility === "public" ? (
                    <Globe size={14} className="text-text-secondary shrink-0" />
                  ) : (
                    <Lock size={14} className="text-text-secondary shrink-0" />
                  )}
                  <span className="text-sm text-text-secondary">
                    {video.visibility === "public"
                      ? "Publico"
                      : video.visibility === "private"
                      ? "Privado"
                      : "No listado"}
                  </span>
                </div>

                {/* Restrictions */}
                <span className="text-sm text-text-secondary">
                  {video.restriction === "none"
                    ? "Ninguna"
                    : video.restriction === "copyright"
                    ? "Derechos de autor"
                    : "Edad"}
                </span>

                {/* Date */}
                <div className="text-xs text-text-secondary">
                  <p>
                    {new Date(video.publishedAt).toLocaleDateString("es-ES", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                  <p className="mt-0.5 capitalize">{video.status === "published" ? "Publicado" : "Subido"}</p>
                </div>

                {/* Views */}
                <span className="text-sm text-text-secondary">{video.views}</span>

                {/* Comments */}
                <div className="flex items-center gap-1">
                  <span className="text-sm text-text-secondary">{video.comments}</span>
                  {video.likes > 0 && (
                    <span className="ml-2 flex items-center gap-0.5 text-xs text-yt-blue">
                      <ThumbsUp size={10} /> 100.0%
                    </span>
                  )}
                </div>

                {/* More */}
                <div className="relative">
                  <button
                    onClick={() => setShowActions(showActions === video.id ? null : video.id)}
                    className="p-1 rounded-full hover:bg-surface-hover text-text-secondary hover:text-foreground transition-colors"
                  >
                    <MoreVertical size={16} />
                  </button>
                  {showActions === video.id && (
                    <div className="absolute right-0 bottom-8 bg-[#333] rounded-lg shadow-xl z-10 overflow-hidden w-44">
                      <button 
                        onClick={() => {
                          setEditingVideo(video);
                          setShowActions(null);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-hover transition-colors"
                      >
                        <Pencil size={14} /> Editar
                      </button>
                      <button className="w-full flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-surface-hover transition-colors">
                        <BarChart2 size={14} /> Anali­ticas
                      </button>
                      <button 
                        onClick={() => {
                          setDeletingVideo(video);
                          setShowActions(null);
                        }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-400 hover:bg-surface-hover transition-colors"
                      >
                        <Trash2 size={14} /> Eliminar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab !== "Videos" && (
        <div className="flex flex-col items-center justify-center py-24 text-text-secondary">
          <p className="text-lg">No tienes {activeTab.toLowerCase()} aun</p>
        </div>
      )}

      {/* Modal de Edicion */}
      {editingVideo && (
        <EditarVideo
          videoId={editingVideo.id}
          initialData={{
            title: editingVideo.title,
            description: "",
            visibility: editingVideo.visibility.toUpperCase()
          }}
          onClose={() => setEditingVideo(null)}
          onSuccess={handleEditSuccess}
          onError={handleEditError}
        />
      )}

      {/* Modal de Eliminacion */}
      {deletingVideo && (
        <EliminarVideo
          videoId={deletingVideo.id}
          videoTitle={deletingVideo.title}
          onClose={() => setDeletingVideo(null)}
          onSuccess={handleEditSuccess}
          onError={handleEditError}
        />
      )}

      {/* Notificaciones Toast */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5">
          <div className={`px-4 sm:px-6 py-3 rounded-lg shadow-lg flex items-center gap-3 ${
            notification.type === 'success' 
              ? 'bg-green-600 text-white' 
              : 'bg-red-600 text-white'
          }`}>
            <span className="text-sm font-medium">{notification.message}</span>
            <button 
              onClick={() => setNotification(null)}
              className="hover:bg-white/20 rounded-full p-1 transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

