import { config, getApiUrl } from './config';

export interface CanalAsset {
  id: number;
  assetTypeId: number;
  assetTypeCode: string;
  assetTypeName: string;
  filename: string;
  url: string;
  minioPath: string;
  mimeType: string;
  fileSize: number;
  aspectRatio: string;
  isActive: boolean;
  isSelected: boolean;
  createdAt: string;
}

export interface UploadImageResponse {
  success: boolean;
  message?: string;
  data?: {
    assetId: number;
    type: string;
    url: string;
    minioPath: string;
    asset?: CanalAsset;
  };
}

export interface AdminAssetMutationResponse {
  success: boolean;
  message?: string;
  data?: {
    assetId: number;
    type: string;
    url: string;
    minioPath?: string;
    asset: CanalAsset;
  };
  selectedAssetId?: number | null;
}

export interface CanalAssetsResponse {
  success: boolean;
  data?: CanalAsset[];
  message?: string;
}

export const canalImageService = {
  /**
   * Subir imagen (avatar o banner) para un canal
   */
  async uploadImage(
    canalId: number,
    imageFile: File,
    type: 'AVATAR' | 'BACKDROP',
    appSlug: string = config.appSlug
  ): Promise<UploadImageResponse> {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('type', type);
    formData.append('appSlug', appSlug);

    const response = await fetch(`${getApiUrl()}/canales/${canalId}/upload-image`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });

    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al subir imagen');
    }

    return response.json();
  },

  /**
   * Obtener todos los assets de un canal (avatares y banners)
   */
  async getCanalAssets(canalId: number): Promise<CanalAssetsResponse> {
    const response = await fetch(`${getApiUrl()}/canales/${canalId}/assets`, {
      method: 'GET',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al obtener assets');
    }

    return response.json();
  },

  /**
   * Activar un asset específico (marcar como seleccionado)
   */
  async activateAsset(canalId: number, assetId: number): Promise<{ success: boolean; message?: string }> {
    const response = await fetch(`${getApiUrl()}/canales/${canalId}/assets/${assetId}/activate`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al activar asset');
    }

    return response.json();
  },

  /**
   * Eliminar un asset
   */
  async deleteAsset(canalId: number, assetId: number): Promise<{ success: boolean; message?: string }> {
    const response = await fetch(`${getApiUrl()}/canales/${canalId}/assets/${assetId}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al eliminar asset');
    }

    return response.json();
  },
};

export const adminCanalImageService = {
  async getCanalAssets(canalId: number): Promise<CanalAssetsResponse> {
    const response = await fetch(`${getApiUrl()}/admin/canales/${canalId}/assets`, { credentials: 'include' });
    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al obtener assets del canal');
    }
    return response.json();
  },

  async uploadAvatar(canalId: number, imageFile: File, appSlug = config.appSlug): Promise<UploadImageResponse> {
    const formData = new FormData();
    formData.append('image', imageFile);
    formData.append('type', 'AVATAR');
    formData.append('appSlug', appSlug);
    const response = await fetch(`${getApiUrl()}/admin/canales/${canalId}/upload-image`, {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });
    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al subir avatar');
    }
    return response.json();
  },

  async usePlatformImageAsAvatar(canalId: number): Promise<AdminAssetMutationResponse> {
    const response = await fetch(`${getApiUrl()}/admin/canales/${canalId}/usar-imagen-plataforma`, {
      method: 'POST',
      credentials: 'include',
    });
    const data = await response.json() as AdminAssetMutationResponse;
    if (!response.ok || !data.success) {
      throw new Error(data.message || 'Error al usar la imagen de la plataforma');
    }
    return data;
  },

  async activateAsset(canalId: number, assetId: number): Promise<AdminAssetMutationResponse> {
    const response = await fetch(`${getApiUrl()}/admin/canales/${canalId}/assets/${assetId}/activate`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al activar avatar');
    }
    return response.json();
  },

  async deleteAsset(canalId: number, assetId: number): Promise<AdminAssetMutationResponse> {
    const response = await fetch(`${getApiUrl()}/admin/canales/${canalId}/assets/${assetId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!response.ok) {
      const error = await response.json() as any;
      throw new Error(error.message || 'Error al eliminar avatar');
    }
    return response.json();
  },
};
