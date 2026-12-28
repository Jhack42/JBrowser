"use client";

import { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  LogOut,
  User,
  Clock,
  Settings,
  Youtube,
  PlusCircle,
  Check,
  Clapperboard,
  Shield,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canalService } from "@/lib/canal-service";

export default function AccountMenu() {
  const { account, activeChannel, isLoggedIn, logout, switchChannel } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [showChannels, setShowChannels] = useState(false);
  const [channelAvatars, setChannelAvatars] = useState<Record<string, string>>({});
  const menuRef = useRef<HTMLDivElement>(null);
  const isYoutubeAdmin = account?.roles?.some((role) => role === "ROLE_YOUTUBE_ADMIN" || role === "Admin YouTube") ?? false;

  const getAvatarSrc = (channelId: string, avatar: string | null | undefined, name: string) =>
    channelAvatars[channelId]?.trim() ||
    avatar?.trim() ||
    `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=6366f1`;

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setShowChannels(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadChannelAvatars = async () => {
      if (!isLoggedIn || !account?.channels?.length) {
        if (!cancelled) setChannelAvatars({});
        return;
      }

      const entries = await Promise.all(
        account.channels.map(async (ch) => {
          try {
            const response = await canalService.getCanalBySlug(ch.id);
            const avatarUrl = response.success ? response.canal?.avatarUrl?.trim() || "" : "";
            return [ch.id, avatarUrl] as const;
          } catch {
            return [ch.id, ""] as const;
          }
        })
      );

      if (cancelled) return;

      const next: Record<string, string> = {};
      for (const [channelId, avatarUrl] of entries) {
        if (avatarUrl) next[channelId] = avatarUrl;
      }
      setChannelAvatars(next);
    };

    void loadChannelAvatars();

    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, account]);

  const handleLogout = () => {
    setOpen(false);
    logout();
    router.push("/login");
  };

  if (!isLoggedIn || !account || !activeChannel) {
    return (
      <Link
        href="/login"
        className="flex items-center gap-2 border border-yt-blue text-yt-blue px-2.5 sm:px-3 py-1.5 rounded-full text-xs sm:text-sm hover:bg-yt-blue/10 transition-colors"
      >
        <User size={16} />
        <span className="hidden sm:inline">Iniciar sesion</span>
      </Link>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <button onClick={() => { setOpen(!open); setShowChannels(false); }} className="w-8 h-8 rounded-full overflow-hidden shrink-0">
        <Image src={getAvatarSrc(activeChannel.id, activeChannel.avatar, activeChannel.name)} alt={activeChannel.name} width={32} height={32} className="rounded-full" />
      </button>

      {open && (
        <div className="absolute right-0 top-10 w-[min(92vw,320px)] sm:w-[300px] max-h-[80vh] overflow-y-auto bg-surface border border-border rounded-2xl shadow-2xl z-[100]">
          <div className="px-4 py-3 border-b border-border">
            <div className="flex items-center gap-3">
              <Image src={getAvatarSrc(activeChannel.id, activeChannel.avatar, activeChannel.name)} alt={activeChannel.name} width={40} height={40} className="rounded-full shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{account.name}</p>
                <p className="text-xs text-text-secondary truncate">{account.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 mt-3 pl-1">
              <Image src={getAvatarSrc(activeChannel.id, activeChannel.avatar, activeChannel.name)} alt={activeChannel.name} width={24} height={24} className="rounded-full" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium truncate">{activeChannel.name}</p>
                <p className="text-xs text-text-secondary truncate">{activeChannel.handle}</p>
              </div>
              <Check size={16} className="shrink-0 text-foreground" />
            </div>
          </div>

          <div className="py-1 border-b border-border">
            <Link href={`/channel/${activeChannel.id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <Youtube size={18} className="text-text-secondary" />
              Tu canal
            </Link>
            <Link href={`/studio/${activeChannel.id}`} onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <Clapperboard size={18} className="text-text-secondary" />
              YouTube Studio
            </Link>
            {isYoutubeAdmin && (
              <Link href="/studio/admin" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
                <Shield size={18} className="text-text-secondary" />
                Admin YouTube
              </Link>
            )}
            <Link href="/history" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <Clock size={18} className="text-text-secondary" />
              Historial
            </Link>
          </div>

          <div className="py-1 border-b border-border">
            <button onClick={() => setShowChannels(!showChannels)} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <User size={18} className="text-text-secondary" />
              <span className="flex-1 text-left">Cambiar de canal</span>
              <ChevronRight size={16} className={`text-text-secondary transition-transform ${showChannels ? "rotate-90" : ""}`} />
            </button>

            {showChannels && (
              <div className="bg-surface mx-2 mb-1 rounded-lg overflow-hidden">
                {account.channels.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={async () => {
                      await switchChannel(ch.id);
                      setOpen(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2 hover:bg-surface-hover transition-colors"
                  >
                    <Image src={getAvatarSrc(ch.id, ch.avatar, ch.name)} alt={ch.name} width={32} height={32} className="rounded-full shrink-0" />
                    <div className="flex-1 text-left min-w-0">
                      <p className="text-xs font-medium truncate">{ch.name}</p>
                      <p className="text-xs text-text-secondary truncate">
                        {ch.subscribersCount && ch.subscribersCount > 0 ? `${ch.subscribersCount} suscriptores` : "Sin suscriptores"}
                      </p>
                    </div>
                    {ch.id === activeChannel.id && <Check size={14} className="text-foreground shrink-0" />}
                  </button>
                ))}
                <Link href="/account/channels" onClick={() => setOpen(false)} className="flex items-center gap-3 px-3 py-2 hover:bg-surface-hover transition-colors text-xs text-yt-blue">
                  Ver todos los canales
                </Link>
              </div>
            )}

            <Link href="/account/channels" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <PlusCircle size={18} className="text-text-secondary" />
              Agregar canal
            </Link>
          </div>

          <div className="py-1">
            <Link href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <Settings size={18} className="text-text-secondary" />
              Configuracion
            </Link>
            <button onClick={handleLogout} className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-surface-hover transition-colors text-sm">
              <LogOut size={18} className="text-text-secondary" />
              Salir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

