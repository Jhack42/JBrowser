"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Menu, Search, Mic, Bell, Video, Download, X } from "lucide-react";
import AccountMenu from "./AccountMenu";
import { useAuth } from "@/context/AuthContext";
import VideoExtractModal from "./VideoExtractModal";

interface HeaderProps {
  onToggleSidebar: () => void;
}

export default function Header({ onToggleSidebar }: HeaderProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showExtractModal, setShowExtractModal] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { isLoggedIn, activeChannel } = useAuth();

  // Detectar si estamos en la página de reproducción de video
  const isWatchPage = pathname?.startsWith("/watch/") ?? false;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = searchQuery.trim();
    if (query) {
      router.push(`/results?search_query=${encodeURIComponent(query)}`);
      setShowMobileSearch(false);
    }
  };

  return (
    <header className={`fixed top-0 left-0 right-0 z-50 h-14 flex items-center gap-2 sm:gap-3 px-2 sm:px-4 relative transition-colors duration-300 ${
      isWatchPage 
        ? "bg-transparent border-b border-white/10" 
        : "bg-background border-b border-border/70"
    }`}>
      <div className={`${showMobileSearch ? "hidden sm:flex" : "flex"} items-center gap-1 sm:gap-4 min-w-0 sm:flex-1`}>
        <button
          onClick={onToggleSidebar}
          className="p-2 rounded-full hover:bg-surface-hover transition-colors"
          aria-label="Toggle sidebar"
        >
          <Menu size={20} />
        </button>
        <Link href="/" className="flex items-center gap-1 shrink-0">
          <div className="bg-yt-red rounded-lg p-1 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white">
              <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
            </svg>
          </div>
          <span className="text-lg font-semibold tracking-tight hidden md:inline">YouTube</span>
        </Link>
      </div>

      <form onSubmit={handleSearch} className="hidden sm:flex items-center absolute left-1/2 -translate-x-1/2 w-full max-w-[640px] px-2 z-10">
        <div className="flex flex-1 border border-border rounded-l-full overflow-hidden">
          <input
            type="text"
            placeholder="Buscar"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-surface px-4 py-2 text-sm outline-none placeholder-text-secondary"
          />
        </div>
        <button
          type="submit"
          className="bg-surface-hover px-4 md:px-6 py-2 border border-l-0 border-border rounded-r-full hover:brightness-90 transition-colors"
          aria-label="Buscar"
        >
          <Search size={18} />
        </button>
        <button
          type="button"
          className="ml-2 md:ml-3 p-2 rounded-full bg-surface-hover hover:brightness-90 transition-colors hidden md:flex"
          aria-label="Busqueda por voz"
        >
          <Mic size={18} />
        </button>
      </form>

      {showMobileSearch && (
        <form onSubmit={handleSearch} className="sm:hidden flex items-center flex-1 gap-2 min-w-0">
          <div className="flex items-center flex-1 border border-border rounded-full overflow-hidden bg-surface">
            <input
              type="text"
              placeholder="Buscar"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-transparent px-3 py-2 text-sm outline-none placeholder-text-secondary"
              autoFocus
            />
            <button type="submit" className="px-3 py-2" aria-label="Buscar">
              <Search size={18} />
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowMobileSearch(false)}
            className="p-2 rounded-full hover:bg-surface-hover transition-colors"
            aria-label="Cerrar busqueda"
          >
            <X size={20} />
          </button>
        </form>
      )}

      <div className={`${showMobileSearch ? "hidden sm:flex" : "flex"} items-center gap-0.5 sm:gap-1 ml-auto sm:ml-0 sm:flex-1 sm:justify-end`}>
        <button
          type="button"
          onClick={() => setShowMobileSearch(true)}
          className="p-2 rounded-full hover:bg-surface-hover transition-colors sm:hidden"
          aria-label="Abrir busqueda"
        >
          <Search size={20} />
        </button>

        {isLoggedIn && activeChannel && (
          <>
            <button
              onClick={() => setShowExtractModal(true)}
              className="p-2 rounded-full hover:bg-surface-hover transition-colors hidden md:flex"
              title="Extraer video de plataformas"
            >
              <Download size={20} />
            </button>
            <Link
              href={`/studio/${activeChannel.id}/upload`}
              className="p-2 rounded-full hover:bg-surface-hover transition-colors hidden md:flex"
              title="Crear video"
            >
              <Video size={20} />
            </Link>
            <button className="p-2 rounded-full hover:bg-surface-hover transition-colors relative hidden sm:flex">
              <Bell size={20} />
              <span className="absolute top-1 right-1 bg-yt-red text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                9+
              </span>
            </button>
          </>
        )}

        <div className="ml-1">
          <AccountMenu />
        </div>
      </div>

      {activeChannel && (
        <VideoExtractModal
          isOpen={showExtractModal}
          onClose={() => setShowExtractModal(false)}
          canalId={activeChannel.id}
        />
      )}
    </header>
  );
}

