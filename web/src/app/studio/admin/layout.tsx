"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Shield,
  LayoutDashboard,
  Users,
  Video,
  Flag,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  Tv,
  Globe,
  Moon,
  Sun,
} from "lucide-react";
import { ThemeToaster } from "@/components/ThemeToaster";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "next-themes";

const navItems = [
  { icon: Home, label: "Página principal", path: "/", external: true },
  { icon: LayoutDashboard, label: "Panel admin", path: "/studio/admin" },
  { icon: Users, label: "Usuarios y roles", path: "/studio/admin/users" },
  { icon: Tv, label: "Canales", path: "/studio/admin/canales" },
  { icon: Globe, label: "Plataformas", path: "/studio/admin/plataformas" },
  { icon: Video, label: "Contenido global", path: "/studio/admin/content" },
  { icon: Flag, label: "Moderacion", path: "/studio/admin/moderation" },
  { icon: Settings, label: "Configuracion", path: "/studio/admin/settings" },
  { icon: Video, label: "Cola", path: "/studio/admin/cola" },
  { icon: Search, label: "Web scraping", path: "/studio/admin/webscraping" },
];

export default function StudioAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { account, isLoggedIn, isLoading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarPinned, setSidebarPinned] = useState(true);
  const [isDesktop, setIsDesktop] = useState(true);
  const { theme, setTheme } = useTheme();

  const isYoutubeAdmin = account?.roles?.some((role) => role === "ROLE_YOUTUBE_ADMIN" || role === "Admin YouTube") ?? false;

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  useEffect(() => {
    if (isLoading) return;

    if (!isLoggedIn || !account) {
      router.push("/login");
      return;
    }

    if (!isYoutubeAdmin) {
      router.push("/");
    }
  }, [account, isLoading, isLoggedIn, isYoutubeAdmin, router]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");
    const apply = () => {
      const desktop = media.matches;
      setIsDesktop(desktop);
      setSidebarOpen(desktop);
      if (!desktop) setSidebarPinned(false);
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

  const sidebarVisible = isDesktop ? sidebarPinned || sidebarOpen : sidebarOpen;
  const sidebarWidth = sidebarOpen ? "sm:w-[256px]" : "sm:w-[76px]";
  const contentOffset = isDesktop && sidebarPinned
    ? sidebarOpen ? "sm:ml-[256px]" : "sm:ml-[76px]"
    : "sm:ml-0";

  const toggleSidebar = () => {
    if (isDesktop && sidebarPinned) {
      setSidebarOpen((previous) => !previous);
      return;
    }
    setSidebarOpen((previous) => !previous);
  };

  const pinSidebar = () => {
    setSidebarPinned((previous) => {
      const next = !previous;
      if (next) setSidebarOpen(true);
      return next;
    });
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-text-secondary">Cargando panel admin...</p>
        </div>
      </div>
    );
  }

  if (!isLoggedIn || !account || !isYoutubeAdmin) return null;

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        className={`fixed top-0 left-0 h-full max-w-[86vw] bg-studio-bg z-50 flex flex-col transition-all duration-200 border-r border-border ${
          sidebarVisible
            ? `translate-x-0 w-[288px] ${sidebarWidth}`
            : "-translate-x-full w-[288px] sm:w-[76px]"
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-border px-4">
          <button onClick={toggleSidebar} className="rounded-lg p-2 transition-colors hover:bg-surface-hover shrink-0" aria-label={sidebarOpen ? "Colapsar barra lateral" : "Expandir barra lateral"}>
            {sidebarOpen ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
          </button>
          {sidebarOpen && (
            <Link href="/studio/admin" className="flex min-w-0 items-center gap-2">
              <Shield size={16} className="text-red-400 shrink-0" />
              <span className="truncate text-sm font-semibold leading-none">Admin YouTube</span>
            </Link>
          )}
          {sidebarOpen && (
            <button onClick={pinSidebar} className="ml-auto rounded-lg p-2 text-text-secondary transition-colors hover:bg-surface-hover hover:text-foreground" aria-label={sidebarPinned ? "Convertir en barra flotante" : "Fijar barra lateral"} title={sidebarPinned ? "Liberar barra lateral" : "Fijar barra lateral"}>
              {sidebarPinned ? <Pin size={16} /> : <PinOff size={16} />}
            </button>
          )}
        </div>

        {sidebarOpen && sidebarVisible && (
          <div className="flex flex-col py-4 sm:py-5 border-b border-border px-4">
            <p className="text-xs uppercase tracking-[0.24em] text-text-secondary">Acceso</p>
            <p className="text-sm font-medium mt-2">Administrador completo</p>
            <p className="text-xs text-text-secondary mt-1 break-all">{account.email}</p>
          </div>
        )}

        <nav className="flex-1 py-2 overflow-y-auto">
          {navItems.map((item) => {
            const active = pathname === item.path || pathname.startsWith(`${item.path}/`);

            return (
              <Link
                key={item.label}
                href={item.path}
                onClick={() => !isDesktop && setSidebarOpen(false)}
                className={`flex items-center gap-4 px-5 py-2.5 text-sm transition-colors ${
                  active ? "bg-surface-hover text-foreground" : "text-text-secondary hover:bg-surface-hover hover:text-foreground"
                } ${!sidebarOpen ? "sm:justify-center sm:px-0" : ""}`}
                title={!sidebarOpen ? item.label : undefined}
              >
                <item.icon size={18} className="shrink-0" />
                {sidebarOpen && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      {sidebarOpen && (!isDesktop || !sidebarPinned) && (
        <button
          type="button"
          className="fixed inset-0 bg-black/55 z-40"
          onClick={() => setSidebarOpen(false)}
          aria-label="Cerrar sidebar"
        />
      )}

      <div className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ml-0 ${contentOffset}`}>
        <header className="sticky top-0 z-40 h-14 bg-studio-bg flex items-center justify-between px-3 sm:px-6 border-b border-border">
          <div className="flex items-center gap-2 flex-1 min-w-0 max-w-[500px]">
            <button
              onClick={toggleSidebar}
              className="p-2 rounded hover:bg-surface-hover transition-colors"
              aria-label="Abrir menu"
            >
              <Menu size={18} />
            </button>
            <div className="relative w-full">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
              <input
                type="text"
                placeholder="Buscar en administracion"
                className="w-full bg-background border border-border rounded-full pl-8 pr-4 py-1.5 text-sm outline-none focus:border-text-secondary placeholder-text-secondary"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="p-2 rounded-full hover:bg-surface-hover transition-colors"
              title={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            >
              {theme === "dark" ? (
                <Sun size={20} className="text-text-secondary" />
              ) : (
                <Moon size={20} className="text-text-secondary" />
              )}
            </button>
            <button className="p-2 rounded-full hover:bg-surface-hover transition-colors">
              <Bell size={20} className="text-text-secondary" />
            </button>
            <div className="h-8 min-w-8 px-2 rounded-full bg-red-500/15 text-red-300 text-xs font-medium flex items-center justify-center">
              ADMIN
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-auto">{children}</main>
      </div>
      <ThemeToaster />
    </div>
  );
}

