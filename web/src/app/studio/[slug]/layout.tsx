"use client";

import { use, useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  PlaySquare,
  BarChart2,
  Users,
  Subtitles,
  ShieldAlert,
  DollarSign,
  Palette,
  Music,
  Settings,
  MessageSquare,
  Search,
  Bell,
  HelpCircle,
  Menu,
  X,
  Video,
  Download,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { canalService, type Canal } from "@/lib/canal-service";

const navItems = [
  { icon: LayoutDashboard, label: "Panel", path: "" },
  { icon: PlaySquare, label: "Contenido", path: "/content" },
  { icon: Download, label: "Videos Extraidos", path: "/extraidos" },
  { icon: BarChart2, label: "Analiticas", path: "/analytics" },
  { icon: Users, label: "Comunidad", path: "/community" },
  { icon: Subtitles, label: "Subtitulos", path: "/subtitles" },
  { icon: ShieldAlert, label: "Deteccion de contenido", path: "/copyright" },
  { icon: DollarSign, label: "Ingresos", path: "/revenue" },
  { icon: Palette, label: "Personalizacion", path: "/customize" },
  { icon: Music, label: "Biblioteca de audio", path: "/audio" },
];

const bottomItems = [
  { icon: Settings, label: "Configuracion", path: "/settings" },
  { icon: MessageSquare, label: "Enviar comentarios", path: "/feedback" },
];

export default function StudioLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const { account, activeChannel, isLoggedIn, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isDesktop, setIsDesktop] = useState(true);
  const [channelAvatarUrl, setChannelAvatarUrl] = useState("");
  const [routeChannel, setRouteChannel] = useState<Canal | null>(null);
  const isYoutubeAdmin = account?.roles?.some((role) => role === "ROLE_YOUTUBE_ADMIN" || role === "Admin YouTube") ?? false;
  const isOwnChannel = account?.channels.some((channel) => channel.id === slug) ?? false;

  const getAvatarSrc = (channelId: string, avatar: string | null | undefined, name: string) =>
    (channelId === slug ? channelAvatarUrl.trim() : "") ||
    avatar?.trim() ||
    `https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(name)}&backgroundColor=6366f1`;

  useEffect(() => {
    let cancelled = false;

    const loadChannelAvatar = async () => {
      setRouteChannel(null);
      setChannelAvatarUrl("");
      try {
        const response = await canalService.getCanalBySlug(slug);
        if (!cancelled) {
          const canal = response.success ? response.canal ?? null : null;
          setRouteChannel(canal);
          setChannelAvatarUrl(canal?.avatarUrl?.trim() || "");
        }
      } catch {
        if (!cancelled) {
          setRouteChannel(null);
          setChannelAvatarUrl("");
        }
      }
    };

    void loadChannelAvatar();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (isLoading) return;
    if (!isLoggedIn || !account) {
      router.push("/");
    } else if (!isOwnChannel && !isYoutubeAdmin) {
      router.replace("/account/channels");
    }
  }, [isLoading, isLoggedIn, account, isOwnChannel, isYoutubeAdmin, router]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");
    const apply = () => {
      const desktop = media.matches;
      setIsDesktop(desktop);
      setSidebarOpen(desktop);
    };

    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!isDesktop) {
      setSidebarOpen(false);
    }
  }, [pathname, isDesktop]);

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

  if (!isLoggedIn || !account || (!isOwnChannel && !isYoutubeAdmin)) return null;

  const channel = account.channels.find((c) => c.id === slug) ?? (routeChannel ? {
    id: routeChannel.slug,
    name: routeChannel.nombre,
    handle: routeChannel.slug,
    avatar: routeChannel.avatarUrl,
  } : activeChannel?.id === slug ? activeChannel : null);
  const base = `/studio/${slug}`;

  const isActive = (path: string) => {
    const full = `${base}${path}`;
    if (path === "") return pathname === base || pathname === `${base}/`;
    return pathname.startsWith(full);
  };

  return (
    <div className="flex min-h-screen bg-studio-bg text-foreground">
      <aside
        className={`fixed top-0 left-0 h-full bg-studio-bg border-r border-border transition-all duration-300 z-50 ${
          sidebarOpen ? "w-64" : "w-[72px]"
        } ${isDesktop ? "" : sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-border">
          <button onClick={() => setSidebarOpen((prev) => !prev)} className="p-1 rounded hover:bg-surface-hover transition-colors shrink-0">
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          {sidebarOpen && (
            <Link href="/" className="flex items-center gap-1.5 min-w-0">
              <div className="bg-yt-red rounded p-0.5">
                <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white">
                  <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
                </svg>
              </div>
              <span className="text-sm font-semibold leading-none">Studio</span>
            </Link>
          )}
        </div>

        {sidebarOpen && channel && (
          <div className="px-4 py-4 border-b border-border bg-studio-bg">
            <div className="flex flex-col items-center">
              <Image src={getAvatarSrc(channel.id, channel.avatar, channel.name)} alt={channel.name} width={72} height={72} className="rounded-full mb-3" />
              <p className="text-sm font-medium text-center">{isOwnChannel ? "Tu canal" : "Canal administrado"}</p>
              <p className="text-xs text-text-secondary text-center line-clamp-1 mb-3">{channel.name}</p>
              <Link href={`/channel/${channel.id}`} className="px-4 py-1.5 border border-border rounded-full text-xs hover:bg-surface-hover transition-colors">
                Ver canal
              </Link>
            </div>
          </div>
        )}

        {!sidebarOpen && channel && (
          <div className="hidden sm:flex justify-center py-4 border-b border-border">
            <Image src={getAvatarSrc(channel.id, channel.avatar, channel.name)} alt={channel.name} width={36} height={36} className="rounded-full" />
          </div>
        )}

        <nav className="flex-1 py-2 overflow-y-auto">
          {navItems.map((item) => (
            <Link
              key={item.label}
              href={`${base}${item.path}`}
              className={`flex items-center gap-4 px-5 py-2.5 text-sm transition-colors ${
                isActive(item.path) ? "bg-surface-hover text-foreground" : "text-text-secondary hover:bg-surface-hover hover:text-foreground"
              } ${!sidebarOpen ? "sm:justify-center sm:px-0" : ""}`}
              title={!sidebarOpen ? item.label : undefined}
            >
              <item.icon size={18} className="shrink-0" />
              {sidebarOpen && <span>{item.label}</span>}
            </Link>
          ))}
        </nav>

        <div className="py-2 border-t border-border">
          {bottomItems.map((item) => (
            <Link
              key={item.label}
              href={`${base}${item.path}`}
              className={`flex items-center gap-4 px-5 py-2.5 text-sm text-text-secondary hover:bg-surface-hover hover:text-foreground transition-colors ${
                !sidebarOpen ? "sm:justify-center sm:px-0" : ""
              }`}
              title={!sidebarOpen ? item.label : undefined}
            >
              <item.icon size={18} className="shrink-0" />
              {sidebarOpen && <span>{item.label}</span>}
            </Link>
          ))}
        </div>
      </aside>

      {sidebarOpen && !isDesktop && (
        <button
          type="button"
          className="fixed inset-0 bg-black/55 z-40"
          onClick={() => setSidebarOpen(false)}
          aria-label="Cerrar sidebar"
        />
      )}

      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ml-0 ${sidebarOpen ? "sm:ml-[224px]" : "sm:ml-[72px]"}`}>
        <header className="h-14 bg-studio-bg border-b border-border flex items-center justify-between px-4 sticky top-0 z-40">
          <div className="flex items-center gap-2 flex-1 min-w-0 max-w-[500px]">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded hover:bg-surface-hover transition-colors"
              aria-label="Abrir menu"
            >
              <Menu size={18} />
            </button>
            <div className="relative w-full">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
              <input
                type="text"
                placeholder="Buscar en tu canal"
                className="w-full bg-background border border-border rounded-full pl-8 pr-4 py-1.5 text-sm outline-none focus:border-text-secondary placeholder-text-secondary"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 ml-2 sm:ml-4">
            <Link
              href={`/studio/${slug}/upload`}
              className="flex items-center gap-2 bg-surface-hover border border-border px-2.5 sm:px-3 py-1.5 rounded-full text-sm hover:brightness-90 transition-colors"
            >
              <Video size={16} />
              <span className="hidden sm:inline">Crear</span>
            </Link>
            <button className="p-2 rounded-full hover:bg-surface-hover transition-colors hidden sm:flex">
              <HelpCircle size={20} className="text-text-secondary" />
            </button>
            <button className="p-2 rounded-full hover:bg-surface-hover transition-colors">
              <Bell size={20} className="text-text-secondary" />
            </button>
            {channel && <Image src={getAvatarSrc(channel.id, channel.avatar, channel.name)} alt={channel.name} width={32} height={32} className="rounded-full" />}
          </div>
        </header>

        <main className="flex-1 overflow-auto bg-studio-bg">{children}</main>
      </div>
    </div>
  );
}
