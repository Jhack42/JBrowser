import { getApiUrl } from "./config";

export interface Channel {
  id: string;
  name: string;
  avatar: string;
  subscribers: string;
  banner?: string;
  description?: string;
  verified?: boolean;
}

export interface Video {
  id: string;
  title: string;
  thumbnail: string;
  channel: Channel;
  plataforma?: {
    id: number;
    nombre: string;
    urlImg?: string | null;
  } | null;
  views: string;
  uploadedAt: string;
  duration: string;
  description?: string;
  category: string;
}

export interface Comment {
  id: string;
  author: string;
  avatar: string;
  text: string;
  likes: string;
  time: string;
  replies?: Comment[];
}

export interface ApiErrorDetails {
  method: string;
  url: string;
  status?: number;
  statusText?: string;
  contentType?: string;
  responseBody?: string;
  error?: unknown;
}

export function formatApiErrorDetails(details: ApiErrorDetails): string {
  const errorText = details.error instanceof Error
    ? `${details.error.name}: ${details.error.message}${details.error.stack ? `\n${details.error.stack}` : ""}`
    : details.error === undefined ? "" : String(details.error);
  return [
    `${details.method} ${details.url}`,
    details.status === undefined ? null : `HTTP ${details.status} ${details.statusText || ""}`.trim(),
    details.contentType ? `Content-Type: ${details.contentType}` : null,
    details.responseBody ? `Respuesta:\n${details.responseBody.slice(0, 2000)}` : null,
    errorText || null,
  ].filter(Boolean).join("\n");
}

type ApiErrorReporter = (details: ApiErrorDetails) => void;

function getResponseErrorMessage(responseBody: string, fallback: string): string {
  try {
    const body = JSON.parse(responseBody) as { message?: unknown; error?: unknown };
    if (typeof body.message === "string" && body.message.trim()) return body.message;
    if (typeof body.error === "string" && body.error.trim()) return body.error;
  } catch {
    // Keep the existing fallback for non-JSON API errors.
  }
  return fallback;
}

export const categories = [
  "All",
  "Gaming",
  "Music",
  "Live",
  "News",
  "Sports",
  "Learning",
  "Fashion",
  "Podcasts",
  "Recently uploaded",
  "Watched",
  "New to you",
  "Comedy",
  "Cooking",
  "Science",
  "Technology",
];

// Array temporal vacío - los comentarios se cargarán desde el API
export const commentsData: Comment[] = [];

// Función temporal que retorna array vacío - será reemplazada por llamada al API
export function getRelatedVideos(videoId: string): Video[] {
  return [];
}

export async function getVideoFastFromAPI(videoId: string, canalId?: string, onError?: ApiErrorReporter) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let requestUrl = "";
  try {
    const apiUrl = getApiUrl();
    const timeoutMs = 8000;
    const controller = new AbortController();
    timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    
    const params = new URLSearchParams();
    if (canalId) params.set("canalId", canalId);
    const query = params.toString();
    requestUrl = `${apiUrl}/public/videos/${encodeURIComponent(videoId)}/fast${query ? `?${query}` : ""}`;

    const response = await fetch(requestUrl, {
      cache: 'no-store',
      credentials: 'include',
      signal: controller.signal,
    });

    if (!response.ok) {
      const responseBody = await response.text();
      onError?.({
        method: "GET",
        url: requestUrl,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type") || undefined,
        responseBody,
      });
      if (response.status === 403) {
        return {
          error: {
            status: 403,
            message: getResponseErrorMessage(responseBody, "Este video no está disponible públicamente"),
          },
        };
      }

      return null;
    }

    const result = (await response.json()) as {
      success: boolean;
      data?: {
        video?: any;
        progreso?: any;
        userCanalId?: number;
      };
      message?: string;
    };

    if (!result.success || !result.data?.video) {
      onError?.({
        method: "GET",
        url: requestUrl,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type") || undefined,
        responseBody: JSON.stringify(result),
      });
      return null;
    }

    const video = result.data.video;

    const formatDuration = (seconds: number): string => {
      const s = Number(seconds || 0);
      const hours = Math.floor(s / 3600);
      const minutes = Math.floor((s % 3600) / 60);
      const secs = s % 60;
      if (hours > 0) return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    };

    return {
      video: {
        id: video.videoId,
        videoIdNumeric: video.id,
        title: video.title,
        duration: formatDuration(video.duration),
        videoWidth: video.videoWidth ?? null,
        videoHeight: video.videoHeight ?? null,
        aspectRatio: video.aspectRatio ?? null,
        uploadedAt: video.createdAt,
        thumbnailUrl: video.thumbnailUrl,
        sourceUrl: video.sourceUrl,
        plataforma: video.plataforma,
        isCommentsEnabled: video.isCommentsEnabled,
        isAgeRestricted: video.isAgeRestricted,
        streamUrl: video.streamUrl,
      },
      channel: null,
      media: null,
      progreso: result.data.progreso || null,
      userCanalId: result.data.userCanalId || null,
    };
  } catch (error) {
    onError?.({ method: "GET", url: requestUrl, error });
    return null;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function registerVideoStats(
  videoId: string,
  payload: { watchTimeSegundos?: number; completa?: boolean },
  onError?: ApiErrorReporter,
) {
  const requestUrl = `/api/backend/public/videos/${encodeURIComponent(videoId)}/estadisticas`;
  try {
    const response = await fetch(requestUrl, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      onError?.({
        method: "POST",
        url: requestUrl,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type") || undefined,
        responseBody: await response.text(),
      });
    }
  } catch (error) {
    onError?.({ method: "POST", url: requestUrl, error });
  }
}

// Función para obtener video desde la API real
// Función para buscar videos y canales desde la API
export async function searchVideos(
  query: string,
  page: number = 0,
  limit: number = 20,
  type: string = 'all',
  plataformaIds: number[] = [],
) {
  try {
    const apiUrl = "/api/backend";
    const requestUrl = `${apiUrl}/public/videos/search`;

    const response = await fetch(requestUrl, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ query, page, limit, type, plataformaIds }),
    });

    if (!response.ok) {
      console.error('Error searching videos:', response.status);
      return {
        success: false,
        videos: [],
        channels: [],
        videoCount: 0,
        channelCount: 0,
        total: 0,
        page: 0,
        limit: 20,
        totalPages: 0,
      };
    }

    const result = await response.json() as {
      success: boolean;
      videos: any[];
      channels: any[];
      videoCount: number;
      channelCount: number;
      total: number;
      page: number;
      limit: number;
      totalPages: number;
      query?: string;
      type?: string;
    };

    return result;
  } catch (error) {
    console.error('Error fetching search results:', error);
    return {
      success: false,
      videos: [],
      channels: [],
      videoCount: 0,
      channelCount: 0,
      total: 0,
      page: 0,
      limit: 20,
      totalPages: 0,
    };
  }
}

export async function getVideoFromAPI(videoId: string, canalId?: string, onError?: ApiErrorReporter) {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let requestUrl = "";
  try {
    const apiUrl = "/api/backend";
    const timeoutMs = 12000;
    const controller = new AbortController();
    timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    
    // Agregar canalId como query parameter si está disponible
    const queryParams = canalId ? `?canalId=${encodeURIComponent(canalId)}` : '';
    requestUrl = `${apiUrl}/public/videos/${encodeURIComponent(videoId)}${queryParams}`;

    console.log('[watch:getVideoFromAPI] Iniciando request', { videoId, canalId, requestUrl, timeoutMs });

    const response = await fetch(requestUrl, {
      cache: 'no-store',
      credentials: 'include',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
      },
    });
    console.log('[watch:getVideoFromAPI] Respuesta recibida', {
      videoId,
      status: response.status,
      ok: response.ok,
      contentType: response.headers.get('content-type'),
    });

    if (!response.ok) {
      const responseBody = await response.text();
      onError?.({
        method: "GET",
        url: requestUrl,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type") || undefined,
        responseBody,
      });
      if (response.status === 403) {
        return {
          error: {
            status: 403,
            message: getResponseErrorMessage(responseBody, "Este video no está disponible públicamente"),
          },
        };
      }

      console.error('Error fetching video:', response.status);
      return null;
    }

    const result = await response.json() as {
      success: boolean;
      data?: {
        video: any;
        canal: any;
        media: any;
        progreso?: any;
        userCanalId?: number;
      };
    };
    
    if (!result.success || !result.data) {
      console.error('Invalid response format');
      onError?.({
        method: "GET",
        url: requestUrl,
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get("content-type") || undefined,
        responseBody: JSON.stringify(result),
      });
      return null;
    }

    const { video, canal, media, progreso, userCanalId } = result.data;

    // Formatear duración de segundos a formato MM:SS o HH:MM:SS
    const formatDuration = (seconds: number): string => {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      const secs = seconds % 60;
      
      if (hours > 0) {
        return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
      }
      return `${minutes}:${secs.toString().padStart(2, '0')}`;
    };

    // Formatear número de vistas
    const formatViews = (views: number): string => {
      if (views >= 1000000) {
        return `${(views / 1000000).toFixed(1)}M views`;
      } else if (views >= 1000) {
        return `${(views / 1000).toFixed(1)}K views`;
      }
      return `${views} views`;
    };

    // Formatear fecha
    const formatDate = (dateString: string): string => {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      
      if (diffDays === 0) return 'Today';
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays} days ago`;
      if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
      if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
      return `${Math.floor(diffDays / 365)} years ago`;
    };

    // Formatear suscriptores
    const formatSubscribers = (subs: number): string => {
      if (subs >= 1000000) {
        return `${(subs / 1000000).toFixed(1)}M`;
      } else if (subs >= 1000) {
        return `${(subs / 1000).toFixed(1)}K`;
      }
      return `${subs}`;
    };

    return {
      video: {
        id: video.videoId,
        videoIdNumeric: video.id, // ID numérico para APIs
        title: video.title,
        description: video.description || '',
        views: formatViews(video.views),
        likes: video.likes,
        dislikes: video.dislikes,
        comments: video.comments,
        shares: video.shares,
        duration: formatDuration(video.duration),
        videoWidth: video.videoWidth ?? null,
        videoHeight: video.videoHeight ?? null,
        aspectRatio: video.aspectRatio ?? null,
        uploadedAt: formatDate(video.createdAt),
        thumbnailUrl: video.thumbnailUrl,
        sourceUrl: video.sourceUrl,
        plataforma: video.plataforma,
        isCommentsEnabled: video.isCommentsEnabled,
        isAgeRestricted: video.isAgeRestricted,
        streamUrl: video.streamUrl,
      },
      channel: {
        id: canal.slug,
        name: canal.nombre,
        slug: canal.slug,
        verified: canal.verificado,
        subscribers: formatSubscribers(canal.suscriptores),
        avatarUrl: canal.avatarUrl,
      },
      media: media ? {
        localPath: media.localPath,
        minioPath: media.minioPath,
        storedInLocal: media.storedInLocal,
        storedInMinio: media.storedInMinio,
        format: media.format,
      } : null,
      progreso: progreso || null,
      userCanalId: userCanalId || null,
    };
  } catch (error) {
    onError?.({ method: "GET", url: requestUrl, error });
    if (error instanceof Error && error.name === 'AbortError') {
      console.warn('[watch:getVideoFromAPI] Timeout al cargar datos complementarios; se conserva la respuesta rápida', { videoId });
      return null;
    }
    console.error('Error fetching video from API:', error);
    return null;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}
