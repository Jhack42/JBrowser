"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Compass,
  PlaySquare,
  Clock,
  ThumbsUp,
  Flame,
  ShoppingBag,
  Music2,
  Film,
  Radio,
  Gamepad2,
  Newspaper,
  Trophy,
  Lightbulb,
  Shirt,
  Settings,
  Flag,
  HelpCircle,
  MessageSquare,
  Clapperboard,
  Youtube,
  Shield,
  ListVideo,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

interface SidebarProps {
  isOpen: boolean;
  drawerMode?: boolean;
}

const mainLinks = [
  { icon: Home, label: "Inicio", href: "/" },
  { icon: Compass, label: "Explorar", href: "/" },
  { icon: PlaySquare, label: "Shorts", href: "/" },
  { icon: PlaySquare, label: "Suscripciones", href: "/" },
];

const exploreLinks = [
  { icon: Flame, label: "Tendencias", href: "/" },
  { icon: ShoppingBag, label: "Compras", href: "/" },
  { icon: Music2, label: "Musica", href: "/" },
  { icon: Film, label: "Peliculas", href: "/peliculas" },
  { icon: Clapperboard, label: "Series", href: "/series" },
  { icon: Radio, label: "En vivo", href: "/" },
  { icon: Gamepad2, label: "Gaming", href: "/" },
  { icon: Newspaper, label: "Noticias", href: "/" },
  { icon: Trophy, label: "Deportes", href: "/" },
  { icon: Lightbulb, label: "Aprendizaje", href: "/" },
  { icon: Shirt, label: "Moda y belleza", href: "/" },
];

const settingsLinks = [
  { icon: Settings, label: "Configuracion", href: "/settings" },
  { icon: Flag, label: "Historial de reportes", href: "/" },
  { icon: HelpCircle, label: "Ayuda", href: "/" },
  { icon: MessageSquare, label: "Enviar comentarios", href: "/" },
];

function SidebarSection({
  title,
  links,
  isOpen,
  currentPath,
  compact,
}: {
  title?: string;
  links: { icon: React.ElementType; label: string; href: string }[];
  isOpen: boolean;
  currentPath: string;
  compact: boolean;
}) {
  return (
    <div className="py-2 sm:py-3 border-b border-border">
      {title && isOpen && <h3 className="px-4 sm:px-6 mb-1 text-sm font-medium text-text-secondary">{title}</h3>}
      {links.map((link) => {
        const active = currentPath === link.href && link.href !== "/";
        return (
          <Link
            key={link.label}
            href={link.href}
            className={`flex items-center gap-4 sm:gap-6 px-4 sm:px-6 py-2 rounded-lg transition-colors ${
              active ? "bg-surface-hover font-medium" : "hover:bg-surface-hover"
            } ${compact ? "sm:justify-center sm:px-0" : ""}`}
            title={compact ? link.label : undefined}
          >
            <link.icon size={20} className="shrink-0" />
            {isOpen && <span className="text-sm">{link.label}</span>}
          </Link>
        );
      })}
    </div>
  );
}

export default function Sidebar({ isOpen, drawerMode = false }: SidebarProps) {
  const { isLoggedIn, activeChannel, account } = useAuth();
  const pathname = usePathname();
  const isYoutubeAdmin = account?.roles?.some((role) => role === "ROLE_YOUTUBE_ADMIN" || role === "Admin YouTube") ?? false;

  const libraryLinks = [
    ...(isLoggedIn && activeChannel
      ? [
          { icon: Youtube, label: "Tu canal", href: `/channel/${activeChannel.id}` },
          { icon: Clapperboard, label: "YouTube Studio", href: `/studio/${activeChannel.id}` },
        ]
      : []),
    ...(isLoggedIn && isYoutubeAdmin ? [{ icon: Shield, label: "Admin YouTube", href: "/studio/admin" }] : []),
    { icon: Clock, label: "Historial", href: "/history" },
    {
      icon: PlaySquare,
      label: "Tus videos",
      href: isLoggedIn && activeChannel ? `/studio/${activeChannel.id}/content` : "/",
    },
    {
      icon: ListVideo,
      label: "Playlists",
      href: "/feed/playlists",
    },
    ...(isLoggedIn && activeChannel
      ? [{ icon: ThumbsUp, label: "Videos que me gustan", href: "/playlist?list=LL" }]
      : []),
  ];

  const compact = !drawerMode && !isOpen;

  return (
    <aside
      className={`fixed top-14 left-0 h-[calc(100vh-56px)] bg-background overflow-y-auto z-40 border-r border-border ${
        drawerMode
          ? `w-64 transition-transform duration-300 ease-out ${
              isOpen ? "translate-x-0" : "-translate-x-full pointer-events-none"
            }`
          : `transition-all duration-200 ${isOpen ? "translate-x-0 w-64 sm:w-60" : "-translate-x-full sm:translate-x-0 w-64 sm:w-[72px]"}`
      }`}
    >
      <SidebarSection links={mainLinks} isOpen={isOpen} currentPath={pathname} compact={compact} />
      {isOpen ? (
        <>
          <SidebarSection title="Tu" links={libraryLinks} isOpen={isOpen} currentPath={pathname} compact={compact} />
          <SidebarSection title="Explorar" links={exploreLinks} isOpen={isOpen} currentPath={pathname} compact={compact} />
          <SidebarSection title="Mas de YouTube" links={settingsLinks} isOpen={isOpen} currentPath={pathname} compact={compact} />
          <div className="py-4 px-4 sm:px-6 text-xs text-text-secondary">
            <p>(c) 2026 YouTube Clone</p>
          </div>
        </>
      ) : (
        <SidebarSection links={libraryLinks} isOpen={isOpen} currentPath={pathname} compact={compact} />
      )}
    </aside>
  );
}

