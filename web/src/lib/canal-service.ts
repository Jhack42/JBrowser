import { getApiUrl } from './config';

export class CanalServiceRequestError extends Error {
  constructor(message: string, readonly details: string) {
    super(message);
    this.name = 'CanalServiceRequestError';
  }
}

export interface Plataforma {
  id: number;
  nombre: string;
  urlPagina?: string | null;
  urlImg?: string | null;
}

export interface Canal {
  id: number;
  nombre: string;
  descripcion?: string | null;
  slug: string;
  verificado: boolean;
  suscriptoresCount?: number | null;
  videoCount?: number | null;
  totalViews?: number | null;
  creadoEn: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  plataforma?: Plataforma | null;
  seleccionado: boolean;
}

export interface CreateCanalRequest {
  nombre: string;
  descripcion?: string;
}

export interface VideoFromCanal {
  id: number;
  videoId: string; // Este es el slug del video (v.slug en la BD)
  title: string;
  description: string;
  views: number;
  likes: number;
  dislikes: number;
  visibility: string;
  createdAt: string;
  duration: number;
  thumbnailUrl: string;
  plataforma?: Plataforma | null;
}

class CanalService {
  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${getApiUrl()}${endpoint}`;
    
    const response = await fetch(url, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
    });

    const responseText = await response.text();
    let responseData: unknown;
    let parsed = false;
    try {
      responseData = JSON.parse(responseText);
      parsed = true;
    } catch {
      parsed = false;
    }

    if (!response.ok || !parsed) {
      const message = typeof responseData === 'object'
        && responseData !== null
        && 'message' in responseData
        && typeof responseData.message === 'string'
        ? responseData.message
        : response.ok
          ? `La API devolvió una respuesta no JSON (HTTP ${response.status})`
          : `HTTP ${response.status} ${response.statusText}`;
      const responsePreview = responseText.trim().replace(/\s+/g, ' ').slice(0, 1000);
      const details = [
        `${options.method || 'GET'} ${url}`,
        `HTTP ${response.status} ${response.statusText}`,
        `Content-Type: ${response.headers.get('content-type') || 'desconocido'}`,
        responsePreview ? `Respuesta: ${responsePreview}` : 'Respuesta vacía',
      ].join('\n');
      throw new CanalServiceRequestError(message, details);
    }

    return responseData as T;
  }

  /**
   * Obtener canal por slug (público - no requiere autenticación)
   */
  async getCanalBySlug(slug: string): Promise<{ success: boolean; canal?: Canal; message?: string }> {
    return this.request<{ success: boolean; canal?: Canal; message?: string }>(
      `/public/canales/slug/${slug}`,
      { method: 'GET' }
    );
  }

  /**
   * Obtener solo videos de un canal por slug (público - no requiere autenticación)
   */
  async getVideosBySlug(slug: string): Promise<{ success: boolean; videos?: VideoFromCanal[]; total?: number; message?: string }> {
    return this.request<{ success: boolean; videos?: VideoFromCanal[]; total?: number; message?: string }>(
      `/public/canal/${slug}/videos`,
      { method: 'GET' }
    );
  }

  /**
   * Obtener todos los canales del usuario autenticado
   */
  async getMisCanales(): Promise<{ success: boolean; canales: Canal[] }> {
    return this.request<{ success: boolean; canales: Canal[] }>(
      '/canales/mis-canales',
      { method: 'GET' }
    );
  }

  /**
   * Obtener el canal seleccionado del usuario
   */
  async getCanalSeleccionado(): Promise<{ success: boolean; canal: Canal | null; message?: string }> {
    return this.request<{ success: boolean; canal: Canal | null; message?: string }>(
      '/canales/seleccionado',
      { method: 'GET' }
    );
  }

  /**
   * Crear un nuevo canal
   */
  async createCanal(request: CreateCanalRequest): Promise<{ success: boolean; canal?: Canal; message: string }> {
    return this.request<{ success: boolean; canal?: Canal; message: string }>(
      '/canales',
      {
        method: 'POST',
        body: JSON.stringify(request),
      }
    );
  }

  /**
   * Seleccionar un canal como activo
   */
  async seleccionarCanal(canalId: number): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/canales/${canalId}/seleccionar`,
      { method: 'POST' }
    );
  }

  /**
   * Actualizar un canal
   */
  async updateCanal(canalId: number, request: CreateCanalRequest): Promise<{ success: boolean; canal?: Canal; message: string }> {
    return this.request<{ success: boolean; canal?: Canal; message: string }>(
      `/canales/${canalId}`,
      {
        method: 'PUT',
        body: JSON.stringify(request),
      }
    );
  }

  /**
   * Eliminar un canal y todas sus relaciones en cascada
   */
  async deleteCanal(canalId: number): Promise<{ success: boolean; message: string }> {
    return this.request<{ success: boolean; message: string }>(
      `/canales/${canalId}`,
      { method: 'DELETE' }
    );
  }
}

export const canalService = new CanalService();
