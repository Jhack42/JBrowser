"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Check, Clapperboard, X, Trash2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canalService } from "@/lib/canal-service";
import { getApiUrl } from "@/lib/config";

interface AdminChannel {
  id: number;
  nombre: string;
  slug: string;
  avatarUrl: string | null;
  suscriptores: number;
  videos: number;
}

interface AdminChannelsResponse {
  success: boolean;
  canales?: AdminChannel[];
  message?: string;
}

export default function AllChannelsPage() {
  const { account, activeChannel, isLoggedIn, isLoading, switchChannel, createChannel } = useAuth();
  const isYoutubeAdmin = account?.roles?.some((role) => role === "ROLE_YOUTUBE_ADMIN" || role === "Admin YouTube") ?? false;
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newHandle, setNewHandle] = useState("");
  const [error, setError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; channelId: string | null; channelName: string; canalId?: number }>({ show: false, channelId: null, channelName: "" });
  const [confirmText, setConfirmText] = useState("");
  const [adminChannels, setAdminChannels] = useState<AdminChannel[]>([]);
  const [adminChannelsLoading, setAdminChannelsLoading] = useState(true);
  const [adminChannelsError, setAdminChannelsError] = useState("");

  useEffect(() => {
    if (!isYoutubeAdmin) {
      setAdminChannels([]);
      setAdminChannelsLoading(false);
      return;
    }

    let cancelled = false;
    const loadAdminChannels = async () => {
      setAdminChannelsLoading(true);
      setAdminChannelsError("");
      try {
        const response = await fetch(`${getApiUrl()}/admin/canales`, { credentials: "include" });
        const data = await response.json() as AdminChannelsResponse;
        if (!response.ok || !data.success) {
          throw new Error(data.message || "No se pudieron cargar los canales");
        }
        if (!cancelled) setAdminChannels(data.canales || []);
      } catch (error) {
        if (!cancelled) {
          setAdminChannelsError(error instanceof Error ? error.message : "No se pudieron cargar los canales");
        }
      } finally {
        if (!cancelled) setAdminChannelsLoading(false);
      }
    };

    void loadAdminChannels();
    return () => {
      cancelled = true;
    };
  }, [isYoutubeAdmin]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-secondary">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!isLoggedIn || !account) {
    router.push("/");
    return null;
  }

  const handleCreate = async () => {
    if (!newName.trim()) {
      setError("El nombre es obligatorio");
      return;
    }
    if (!newHandle.trim()) {
      setError("El handle es obligatorio");
      return;
    }
    try {
      const ch = await createChannel(newName.trim(), newHandle.trim());
      await switchChannel(ch.id);
      setShowCreate(false);
      setNewName("");
      setNewHandle("");
      setError("");
    } catch (err: any) {
      setError(err.message || "Error al crear canal");
    }
  };

  const handleDeleteClick = (channel: typeof account.channels[0]) => {
    setDeleteConfirm({
      show: true,
      channelId: channel.id,
      channelName: channel.name,
      canalId: channel.canalId
    });
    setConfirmText("");
  };

  const closeDeleteModal = () => {
    setDeleteConfirm({ show: false, channelId: null, channelName: "" });
    setConfirmText("");
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm.canalId) {
      setError("No se puede eliminar: ID de canal no válido");
      closeDeleteModal();
      return;
    }

    // Verificar que el texto de confirmación sea correcto
    if (confirmText.trim() !== deleteConfirm.channelName.trim()) {
      return;
    }

    try {
      const response = await canalService.deleteCanal(deleteConfirm.canalId);
      if (response.success) {
        // Recargar la página para actualizar la lista de canales
        window.location.reload();
      } else {
        setError(response.message || "Error al eliminar canal");
        closeDeleteModal();
      }
    } catch (err: any) {
      setError(err.message || "Error al eliminar canal");
      closeDeleteModal();
    }
  };

  return (
    <div className="max-w-[900px] mx-auto px-3 sm:px-6 py-6 sm:py-8">
      <h1 className="text-xl sm:text-2xl font-medium mb-6 sm:mb-8">Todos los canales</h1>

      <div className="flex flex-wrap gap-4 sm:gap-6 items-start">
        <button
          onClick={() => setShowCreate(true)}
          className="flex flex-col items-center justify-center gap-3 w-full sm:w-[200px] h-[110px] sm:h-[120px] border-2 border-dashed border-border rounded-xl hover:border-foreground hover:bg-surface-hover transition-colors"
        >
          <Plus size={28} className="text-text-secondary" />
          <span className="text-sm font-medium">Crear un canal</span>
        </button>

        {account.channels.map((channel) => (
          <div
            key={channel.id}
            className="flex items-center gap-3 sm:gap-4 border border-border rounded-xl px-3 sm:px-5 py-3 sm:py-4 w-full sm:w-[380px] bg-surface hover:bg-surface-hover transition-colors"
          >
            <Image src={channel.avatar} alt={channel.name} width={56} height={56} className="rounded-full shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium line-clamp-1">{channel.name}</p>
              <p className="text-xs text-text-secondary line-clamp-1">{channel.handle}</p>
              <p className="text-xs text-text-secondary line-clamp-1">
                {channel.subscribersCount && channel.subscribersCount > 0 ? `${channel.subscribersCount} suscriptores` : "Sin suscriptores"}
              </p>
            </div>
            <div className="flex flex-col gap-2 items-end shrink-0">
              {channel.id === activeChannel?.id && <Check size={18} className="text-foreground" />}
              <button onClick={async () => await switchChannel(channel.id)} className="text-xs text-yt-blue hover:underline">
                {channel.id === activeChannel?.id ? "Activo" : "Cambiar"}
              </button>
              <Link
                href={`/studio/${channel.id}`}
                className="flex items-center gap-1 text-xs text-text-secondary hover:text-foreground transition-colors"
              >
                <Clapperboard size={12} />
                Studio
              </Link>
              <button
                onClick={() => handleDeleteClick(channel)}
                disabled={channel.id === activeChannel?.id}
                className={`flex items-center gap-1 text-xs transition-colors ${
                  channel.id === activeChannel?.id
                    ? "text-text-secondary/50 cursor-not-allowed"
                    : "text-red-400 hover:text-red-300"
                }`}
                title={channel.id === activeChannel?.id ? "No puedes eliminar el canal activo" : "Eliminar canal"}
              >
                <Trash2 size={12} />
                Eliminar
              </button>
            </div>
          </div>
        ))}
      </div>

      {isYoutubeAdmin && (
        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium">Canales de la plataforma</h2>
              <p className="mt-1 text-sm text-text-secondary">Acceso administrativo a Studio</p>
            </div>
            {!adminChannelsLoading && !adminChannelsError && (
              <span className="text-sm text-text-secondary">{adminChannels.length} canales</span>
            )}
          </div>

          {adminChannelsLoading ? (
            <p className="py-6 text-sm text-text-secondary">Cargando canales...</p>
          ) : adminChannelsError ? (
            <p className="py-6 text-sm text-red-400">{adminChannelsError}</p>
          ) : adminChannels.length === 0 ? (
            <p className="py-6 text-sm text-text-secondary">No hay canales disponibles.</p>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {adminChannels.map((channel) => (
                <div key={channel.id} className="flex items-center gap-3 bg-surface px-3 py-3 sm:px-4">
                  <Image
                    src={channel.avatarUrl?.trim() || `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(channel.nombre)}&backgroundColor=6366f1`}
                    alt={channel.nombre}
                    width={40}
                    height={40}
                    className="shrink-0 rounded-full"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{channel.nombre}</p>
                    <p className="truncate text-xs text-text-secondary">/{channel.slug} · {channel.videos} videos · {channel.suscriptores} suscriptores</p>
                  </div>
                  <Link
                    href={`/studio/${channel.slug}`}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-text-secondary transition-colors hover:bg-surface-hover hover:text-foreground"
                  >
                    <Clapperboard size={14} />
                    Studio
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Modal de confirmación de eliminación */}
      {deleteConfirm.show && (
        <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/80 backdrop-blur-sm px-3">
          <div className="bg-[#1a1a1a] border border-red-500/30 rounded-2xl w-[480px] max-w-[95vw] p-6 sm:p-8 shadow-2xl">
            {/* Header con icono de advertencia */}
            <div className="flex flex-col items-center text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-red-500/10 border-2 border-red-500/30 flex items-center justify-center mb-4">
                <Trash2 size={32} className="text-red-500" />
              </div>
              <h2 className="text-xl font-semibold text-white mb-1">¿Eliminar canal permanentemente?</h2>
              <p className="text-sm text-text-secondary">Esta acción no se puede deshacer</p>
            </div>

            {/* Info del canal a eliminar */}
            <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4 mb-6">
              <p className="text-xs text-red-400 uppercase tracking-wider font-medium mb-2">Canal a eliminar</p>
              <p className="text-lg font-medium text-white">{deleteConfirm.channelName}</p>
            </div>

            {/* Lista de consecuencias */}
            <div className="space-y-2 mb-6">
              <p className="text-xs text-text-secondary uppercase tracking-wider font-medium">Se eliminarán permanentemente:</p>
              <ul className="text-sm text-text-secondary space-y-1.5 ml-1">
                <li className="flex items-start gap-2">
                  <span className="text-red-400 mt-0.5">•</span>
                  <span>Todos los videos y Shorts de este canal</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-400 mt-0.5">•</span>
                  <span>Todos los suscriptores y comentarios</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-400 mt-0.5">•</span>
                  <span>El historial de reproducciones del canal</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-red-400 mt-0.5">•</span>
                  <span>Playlists y configuraciones</span>
                </li>
              </ul>
            </div>

            {/* Campo de confirmación */}
            <div className="mb-6">
              <label className="text-sm text-white mb-2 block">
                Escribe <strong className="text-red-400">"{deleteConfirm.channelName}"</strong> para confirmar:
              </label>
              <input
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={`Escribe "${deleteConfirm.channelName}" aquí`}
                className="w-full bg-black/30 border border-red-500/30 rounded-lg px-4 py-3 text-sm outline-none focus:border-red-500 text-white placeholder-text-secondary/50"
                autoFocus
              />
            </div>

            {/* Botones */}
            <div className="flex flex-col-reverse sm:flex-row gap-3">
              <button
                onClick={closeDeleteModal}
                className="flex-1 px-5 py-3 text-sm rounded-full hover:bg-surface-hover transition-colors border border-border"
              >
                Cancelar, mantener canal
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={confirmText.trim() !== deleteConfirm.channelName.trim()}
                className={`flex-1 px-5 py-3 text-sm rounded-full font-medium transition-colors ${
                  confirmText.trim() === deleteConfirm.channelName.trim()
                    ? "bg-red-500 text-white hover:bg-red-600"
                    : "bg-red-500/30 text-red-300 cursor-not-allowed"
                }`}
              >
                Sí, eliminar canal
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm px-3">
          <div className="bg-[#212121] rounded-2xl w-[440px] max-w-[95vw] p-4 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-medium">Crear un canal</h2>
              <button onClick={() => setShowCreate(false)} className="text-text-secondary hover:text-foreground">
                <X size={20} />
              </button>
            </div>

            <div className="flex flex-col items-center gap-4 mb-6">
              <div className="w-20 h-20 rounded-full bg-surface-hover flex items-center justify-center text-3xl font-bold text-text-secondary">
                {newName ? newName[0].toUpperCase() : "?"}
              </div>
            </div>

            <div className="space-y-4">
              {error && <p className="text-sm text-red-400">{error}</p>}
              <div>
                <label className="text-sm font-medium mb-1 block">Nombre del canal</label>
                <input
                  type="text"
                  placeholder="Mi canal"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-surface border border-border rounded-lg px-3 py-2.5 text-sm outline-none focus:border-yt-blue placeholder-text-secondary"
                />
              </div>
              <div>
                <label className="text-sm font-medium mb-1 block">Handle</label>
                <div className="flex items-center border border-border rounded-lg overflow-hidden focus-within:border-yt-blue">
                  <span className="pl-3 text-sm text-text-secondary">@</span>
                  <input
                    type="text"
                    placeholder="micanal"
                    value={newHandle.replace(/^@/, "")}
                    onChange={(e) => setNewHandle(e.target.value.replace(/^@/, ""))}
                    className="flex-1 bg-surface px-2 py-2.5 text-sm outline-none placeholder-text-secondary"
                  />
                </div>
              </div>
              <p className="text-xs text-text-secondary">Al crear un canal, aceptas los Terminos del Servicio de YouTube.</p>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowCreate(false)} className="px-5 py-2 text-sm rounded-full hover:bg-surface-hover transition-colors">
                Cancelar
              </button>
              <button onClick={handleCreate} className="px-5 py-2 text-sm bg-yt-blue text-black rounded-full font-medium hover:bg-yt-blue/90 transition-colors">
                Crear canal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
