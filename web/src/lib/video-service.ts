import { config, getApiUrl } from './config';
const UPLOAD_API_URL = config.uploadApiUrl;

export interface VideoThumbnail {
  id: number;
  url: string;
  filename: string;
  isActive: boolean;
  orden: number;
  createdAt: string;
}

export interface UploadVideoResponse {
  success: boolean;
  message?: string;
  data?: {
    videoId: number;
    videoPublicId: string;
    mediaId: number;
    title: string;
    videoUrl: string;
    thumbnailUrl: string | null;
    thumbnailGenerated: boolean;
    status: string;
  };
}

export interface VideoThumbnailsResponse {
  success: boolean;
  data?: VideoThumbnail[];
  total?: number;
  message?: string;
}

export interface UploadThumbnailResponse {
  success: boolean;
  message?: string;
  data?: {
    url: string;
  };
}

export interface UploadMultipleThumbnailsResponse {
  success: boolean;
  message?: string;
  data?: {
    count: number;
    thumbnails: Array<{
      url: string;
      orden: number;
      isActive: boolean;
    }>;
  };
}

export const videoService = {
  /**
   * Subir video a un canal
   */
  async uploadVideo(
    canalId: number,
    file: File,
    title: string,
    description: string | null,
    generateThumbnail: boolean = true,
    thumbnail: File | null = null,
    appSlug: string = config.appSlug,
    onProgress?: (progress: number) => void
  ): Promise<UploadVideoResponse> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('canalId', canalId.toString());
    formData.append('title', title);
    if (description) formData.append('description', description);
    formData.append('generateThumbnail', generateThumbnail.toString());
    if (thumbnail) formData.append('thumbnail', thumbnail);
    formData.append('appSlug', appSlug);

    return new Promise((resolve, reject) => {
      console.log('🌐 Creando XMLHttpRequest para:', `${UPLOAD_API_URL}/videos/upload`);
      console.log('📦 Tamaño del archivo:', file.size, 'bytes');
      console.log('🔗 Usando URL de upload:', UPLOAD_API_URL);
      
      const xhr = new XMLHttpRequest();

      // Progreso de subida
      if (onProgress) {
        xhr.upload.addEventListener('progress', (e) => {
          if (e.lengthComputable) {
            const percentComplete = (e.loaded / e.total) * 100;
            onProgress(percentComplete);
          }
        });
      }
      
      xhr.upload.addEventListener('loadstart', () => {
        console.log('⬆️ Inicio de subida');
      });

      xhr.addEventListener('load', () => {
        console.log('✅ Respuesta recibida. Status:', xhr.status);
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } catch (e) {
            reject(new Error('Error parsing response'));
          }
        } else {
          try {
            const error = JSON.parse(xhr.responseText);
            reject(new Error(error.message || `HTTP ${xhr.status}`));
          } catch (e) {
            reject(new Error(`HTTP ${xhr.status}`));
          }
        }
      });

      xhr.addEventListener('error', () => {
        console.error('❌ Error de red');
        reject(new Error('Network error'));
      });
      
      xhr.addEventListener('timeout', () => {
        console.error('⏱️ Timeout de la petición');
        reject(new Error('Request timeout'));
      });

      console.log('📤 Abriendo conexión POST...');
      xhr.open('POST', `${UPLOAD_API_URL}/videos/upload`);
      xhr.withCredentials = true;
      
      console.log('🚀 Enviando FormData...');
      xhr.send(formData);
      console.log('✉️ FormData enviado, esperando respuesta...');
    });
  },

  /**
   * Obtener todas las miniaturas de un video
   */
  async getVideoThumbnails(videoId: number): Promise<VideoThumbnailsResponse> {
    const response = await fetch(`${getApiUrl()}/videos/${videoId}/thumbnails`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({ message: 'Error en la petición' }))) as { message?: string };
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  },

  /**
   * Subir una miniatura personalizada
   */
  async uploadThumbnail(
    videoId: number,
    thumbnail: File,
    appSlug: string = config.appSlug
  ): Promise<UploadThumbnailResponse> {
    const formData = new FormData();
    formData.append('thumbnail', thumbnail);
    formData.append('appSlug', appSlug);

    const response = await fetch(`${getApiUrl()}/videos/${videoId}/thumbnail`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({ message: 'Error en la petición' }))) as { message?: string };
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  },

  /**
   * Subir múltiples miniaturas
   */
  async uploadMultipleThumbnails(
    videoId: number,
    thumbnails: File[],
    appSlug: string = config.appSlug
  ): Promise<UploadMultipleThumbnailsResponse> {
    const formData = new FormData();
    thumbnails.forEach((thumb) => {
      formData.append('thumbnails', thumb);
    });
    formData.append('appSlug', appSlug);

    const response = await fetch(`${getApiUrl()}/videos/${videoId}/thumbnails`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({ message: 'Error en la petición' }))) as { message?: string };
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  },

  /**
   * Activar/seleccionar una miniatura
   */
  async activateThumbnail(videoId: number, assetId: number): Promise<{ success: boolean; message?: string }> {
    const response = await fetch(`${getApiUrl()}/videos/${videoId}/thumbnails/${assetId}/activate`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({ message: 'Error en la petición' }))) as { message?: string };
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  },

  /**
   * Eliminar una miniatura
   */
  async deleteThumbnail(videoId: number, assetId: number): Promise<{ success: boolean; message?: string }> {
    const response = await fetch(`${getApiUrl()}/videos/${videoId}/thumbnails/${assetId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({ message: 'Error en la petición' }))) as { message?: string };
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  },

  /**
   * Actualizar información de un video (título, descripción, visibilidad)
   */
  async updateVideo(
    videoId: string,
    data: {
      title?: string;
      description?: string;
      visibility?: 'PRIVATE' | 'UNLISTED' | 'PUBLIC';
    }
  ): Promise<{ success: boolean; message?: string }> {
    const response = await fetch(`${getApiUrl()}/videos/${videoId}`, {
      method: 'PUT',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      const error = (await response.json().catch(() => ({ message: 'Error en la petición' }))) as { message?: string };
      throw new Error(error.message || `HTTP ${response.status}`);
    }

    return response.json();
  },
};

