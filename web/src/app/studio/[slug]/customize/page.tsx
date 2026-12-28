"use client";

import { use, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Upload, Check, Trash2, Loader2, ArrowLeft, AlertCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canalService } from "@/lib/canal-service";
import { canalImageService, type CanalAsset } from "@/lib/canal-image-service";

export default function CustomizePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const router = useRouter();
  const { activeChannel, isLoggedIn, isLoading: authLoading } = useAuth();
  
  const [canalId, setCanalId] = useState<number | null>(null);
  const [canalNombre, setCanalNombre] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  
  const [avatars, setAvatars] = useState<CanalAsset[]>([]);
  const [banners, setBanners] = useState<CanalAsset[]>([]);
  
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);

  useEffect(() => {
    loadCanalData();
  }, [slug]);

  const loadCanalData = async () => {
    try {
      setLoading(true);
      
      const canalResponse = await canalService.getCanalBySlug(slug);
      if (canalResponse.success && canalResponse.canal) {
        setCanalId(canalResponse.canal.id);
        setCanalNombre(canalResponse.canal.nombre);
        
        await loadAssets(canalResponse.canal.id);
      }
    } catch (error) {
      console.error("Error cargando canal:", error);
    } finally {
      setLoading(false);
    }
  };

  const loadAssets = async (id: number) => {
    try {
      const response = await canalImageService.getCanalAssets(id);
      if (response.success && response.data) {
        const avatarAssets = response.data.filter(a => a.assetTypeCode === "AVATAR");
        const bannerAssets = response.data.filter(a => a.assetTypeCode === "BACKDROP");
        
        console.log("ðŸ“Š Assets cargados:", {
          total: response.data.length,
          avatares: avatarAssets.length,
          banners: bannerAssets.length,
          avatarsSelected: avatarAssets.filter(a => a.isSelected).length,
          bannersSelected: bannerAssets.filter(b => b.isSelected).length
        });
        
        setAvatars(avatarAssets);
        setBanners(bannerAssets);
      }
    } catch (error) {
      console.error("Error cargando assets:", error);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, type: 'AVATAR' | 'BACKDROP') => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Por favor selecciona una imagen valida');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('La imagen no debe superar 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      if (type === 'AVATAR') {
        setAvatarPreview(reader.result as string);
      } else {
        setBannerPreview(reader.result as string);
      }
    };
    reader.readAsDataURL(file);

    uploadImage(file, type);
  };

  const uploadImage = async (file: File, type: 'AVATAR' | 'BACKDROP') => {
    if (!canalId) return;

    try {
      setUploading(type);
      
      const response = await canalImageService.uploadImage(canalId, file, type, 'youtube');
      
      if (response.success) {
        await loadAssets(canalId);
        
        if (type === 'AVATAR') {
          setAvatarPreview(null);
        } else {
          setBannerPreview(null);
        }
      }
    } catch (error: any) {
      console.error("Error subiendo imagen:", error);
      alert(error.message || 'Error al subir imagen');
    } finally {
      setUploading(null);
    }
  };

  const handleActivateAsset = async (assetId: number) => {
    if (!canalId) return;

    try {
      await canalImageService.activateAsset(canalId, assetId);
      await loadAssets(canalId);
    } catch (error: any) {
      console.error("Error activando asset:", error);
      alert(error.message || 'Error al activar imagen');
    }
  };

  const handleDeleteAsset = async (assetId: number) => {
    if (!canalId) return;
    if (!confirm('Â¿Estas seguro de eliminar esta imagen?')) return;

    try {
      await canalImageService.deleteAsset(canalId, assetId);
      await loadAssets(canalId);
    } catch (error: any) {
      console.error("Error eliminando asset:", error);
      alert(error.message || 'Error al eliminar imagen');
    }
  };

  const handleSelectRandom = async (type: 'AVATAR' | 'BACKDROP') => {
    if (!canalId) return;

    const assets = type === 'AVATAR' ? avatars : banners;
    const selected = assets.filter(a => a.isSelected);

    if (selected.length <= 1) {
      alert('No hay multiples assets seleccionados para este tipo');
      return;
    }

    // Seleccionar uno al azar
    const randomAsset = selected[Math.floor(Math.random() * selected.length)];

    try {
      await canalImageService.activateAsset(canalId, randomAsset.id);
      await loadAssets(canalId);
      alert(`Se selecciono aleatoriamente: ${randomAsset.filename}`);
    } catch (error: any) {
      console.error("Error seleccionando al azar:", error);
      alert(error.message || 'Error al seleccionar');
    }
  };

  // Mostrar loading mientras valida auth o carga datos
  if (authLoading || loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-yt-blue" />
          <p className="text-sm text-text-secondary">Cargando...</p>
        </div>
      </div>
    );
  }

  // Solo mostrar acceso denegado despues de validar auth
  if (!isLoggedIn || activeChannel?.id !== slug) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold mb-2">Acceso denegado</h2>
          <p className="text-text-secondary">No tienes permiso para personalizar este canal</p>
        </div>
      </div>
    );
  }

  const activeAvatar = avatars.find(a => a.isActive);
  const activeBanner = banners.find(b => b.isActive);

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b border-border bg-surface">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4">
          <button
            onClick={() => router.push(`/channel/${slug}`)}
            className="flex items-center gap-2 text-text-secondary hover:text-foreground mb-4 transition-colors"
          >
            <ArrowLeft size={20} />
            Volver al canal
          </button>
          <h1 className="text-2xl font-bold">Personalizar canal: {canalNombre}</h1>
          <p className="text-text-secondary mt-1">Sube y administra las imagenes de tu canal</p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-3 sm:px-6 py-6 sm:py-8">
        <section className="mb-12">
          <h2 className="text-xl font-semibold mb-4">Foto de perfil (Avatar)</h2>
          <p className="text-text-secondary text-sm mb-6">
            Recomendado: 800x800px (1:1). Maximo 5MB. Formatos: JPG, PNG
          </p>

          <div className="mb-6">
            <label className="block">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileSelect(e, 'AVATAR')}
                className="hidden"
                disabled={uploading === 'AVATAR'}
              />
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-yt-blue transition-colors">
                {uploading === 'AVATAR' ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="w-8 h-8 animate-spin text-yt-blue" />
                    <p className="text-sm text-text-secondary">Subiendo avatar...</p>
                  </div>
                ) : avatarPreview ? (
                  <div className="flex flex-col items-center gap-2">
                    <Image src={avatarPreview} alt="Preview" width={100} height={100} className="rounded-full" />
                    <p className="text-sm text-text-secondary">Subiendo...</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="w-8 h-8 text-text-secondary" />
                    <p className="text-sm">Haz clic para subir un nuevo avatar</p>
                  </div>
                )}
              </div>
            </label>
          </div>

          {avatars.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-text-secondary">
                  Avatares subidos ({avatars.length})
                </h3>
                {avatars.filter(a => a.isSelected).length > 1 && (
                  <button
                    onClick={() => handleSelectRandom('AVATAR')}
                    className="flex items-center gap-2 px-3 py-1.5 bg-yellow-600 hover:bg-yellow-700 text-white rounded text-sm font-medium transition-colors"
                  >
                    <AlertCircle size={16} />
                    Seleccionar al azar ({avatars.filter(a => a.isSelected).length} seleccionados)
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {avatars.map((avatar) => (
                  <div
                    key={avatar.id}
                    className={`relative group rounded-lg overflow-hidden border-2 ${
                      avatar.isSelected ? 'border-yt-blue' : 'border-border'
                    }`}
                  >
                    <div className="aspect-square relative">
                      <Image
                        src={avatar.url}
                        alt={avatar.filename}
                        fill
                        className="object-cover"
                      />
                      {avatar.isSelected && (
                        <div className="absolute top-2 right-2 bg-yt-blue rounded-full p-1">
                          <Check size={16} className="text-black" />
                        </div>
                      )}
                    </div>
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      {!avatar.isSelected && (
                        <button
                          onClick={() => handleActivateAsset(avatar.id)}
                          className="bg-yt-blue text-black px-3 py-1.5 rounded text-sm font-medium hover:bg-blue-400 transition-colors"
                        >
                          Seleccionar
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteAsset(avatar.id)}
                        className="bg-red-600 text-white p-2 rounded hover:bg-red-700 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-4">Banner del canal</h2>
          <p className="text-text-secondary text-sm mb-6">
            Recomendado: 2560x1440px (16:9). Maximo 5MB. Formatos: JPG, PNG
          </p>

          <div className="mb-6">
            <label className="block">
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFileSelect(e, 'BACKDROP')}
                className="hidden"
                disabled={uploading === 'BACKDROP'}
              />
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-yt-blue transition-colors">
                {uploading === 'BACKDROP' ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="w-8 h-8 animate-spin text-yt-blue" />
                    <p className="text-sm text-text-secondary">Subiendo banner...</p>
                  </div>
                ) : bannerPreview ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-full max-w-md aspect-video relative rounded overflow-hidden">
                      <Image src={bannerPreview} alt="Preview" fill className="object-cover" />
                    </div>
                    <p className="text-sm text-text-secondary">Subiendo...</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Upload className="w-8 h-8 text-text-secondary" />
                    <p className="text-sm">Haz clic para subir un nuevo banner</p>
                  </div>
                )}
              </div>
            </label>
          </div>

          {banners.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-text-secondary">
                  Banners subidos ({banners.length})
                </h3>
                {banners.filter(b => b.isSelected).length > 1 && (
                  <button
                    onClick={() => handleSelectRandom('BACKDROP')}
                    className="flex items-center gap-2 px-3 py-1.5 bg-yellow-600 hover:bg-yellow-700 text-white rounded text-sm font-medium transition-colors"
                  >
                    <AlertCircle size={16} />
                    Seleccionar al azar ({banners.filter(b => b.isSelected).length} seleccionados)
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {banners.map((banner) => (
                  <div
                    key={banner.id}
                    className={`relative group rounded-lg overflow-hidden border-2 ${
                      banner.isSelected ? 'border-yt-blue' : 'border-border'
                    }`}
                  >
                    <div className="aspect-video relative">
                      <Image
                        src={banner.url}
                        alt={banner.filename}
                        fill
                        className="object-cover"
                      />
                      {banner.isSelected && (
                        <div className="absolute top-2 right-2 bg-yt-blue rounded-full p-1">
                          <Check size={16} className="text-black" />
                        </div>
                      )}
                    </div>
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      {!banner.isSelected && (
                        <button
                          onClick={() => handleActivateAsset(banner.id)}
                          className="bg-yt-blue text-black px-3 py-1.5 rounded text-sm font-medium hover:bg-blue-400 transition-colors"
                        >
                          Seleccionar
                        </button>
                      )}
                      <button
                        onClick={() => handleDeleteAsset(banner.id)}
                        className="bg-red-600 text-white p-2 rounded hover:bg-red-700 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

