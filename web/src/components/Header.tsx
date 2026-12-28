"use client";

import { useState } from "react";
import Link from "next/link";
import { Link as TransitionLink } from "next-view-transitions";
import { useRouter, usePathname } from "next/navigation";
import {
  Menu,
  Search,
  Mic,
  Bell,
  Video,
  Download,
  ArrowDownToLine,
  X,
} from "lucide-react";

import AccountMenu from "./AccountMenu";
import { useAuth } from "@/context/AuthContext";
import VideoExtractModal from "./VideoExtractModal";
import VideoExtractModal2 from "./VideoExtractModal_2";
import DropdownMenuPlataformas from "./modulos/header/ dropdown_menu_plataformas";

interface HeaderProps {
  onToggleSidebar: () => void;
}

export default function Header({ onToggleSidebar }: HeaderProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showExtractModal, setShowExtractModal] = useState(false);
  const [showExtractModal2, setShowExtractModal2] = useState(false);
  const [showMobileSearch, setShowMobileSearch] = useState(false);

  const router = useRouter();
  const pathname = usePathname();

  const { isLoggedIn, activeChannel } = useAuth();

  const isWatchPage = pathname === "/watch" || pathname?.startsWith("/watch/") === true;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();

    const query = searchQuery.trim();

    if (!query) return;

    router.push(`/results?search_query=${encodeURIComponent(query)}`);

    setShowMobileSearch(false);
  };

  return (
    <>
      <header
        style={
          isWatchPage
            ? { background: "var(--cinematic-header-background, transparent)" }
            : undefined
        }
        className={`
        fixed
        top-0
        left-0
        right-0
        z-50
        h-14
        flex
        items-center
        gap-2
        px-2
        sm:px-3
        md:px-4
        lg:px-6
        transition-colors
        duration-300
        ${
          isWatchPage
            ? "bg-transparent border-b border-white/10"
            : "bg-background border-b border-border/70"
        }
      `}
      >
        {/* ========================= */}
        {/* IZQUIERDA */}
        {/* ========================= */}

        {!showMobileSearch && (
          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">

            <button
              onClick={onToggleSidebar}
              className="
              p-2
              rounded-full
              hover:bg-surface-hover
              active:scale-95
              transition-all
            "
              aria-label="Abrir menú"
            >
              <Menu className="w-5 h-5" />
            </button>

            <TransitionLink
              href="/"
              className="flex items-center gap-2 shrink-0"
            >
              <div className="bg-yt-red rounded-lg p-1">
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 fill-white"
                >
                  <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
                </svg>
              </div>

              <span className="hidden lg:block text-lg font-semibold tracking-tight">
                YouTube
              </span>
            </TransitionLink>

          </div>
        )}

        {/* ========================= */}
        {/* BUSCADOR DESKTOP */}
        {/* ========================= */}

        {!showMobileSearch && (

          <form
            onSubmit={handleSearch}
            className="
            hidden
            sm:flex
            flex-1
            justify-center
            px-2
          "
          >
            <div
              className="
              flex
              w-full
              max-w-xs
              md:max-w-xl
              lg:max-w-3xl
            "
            >
              <div
                className="
                  flex
                  flex-1

                  rounded-l-full
                  overflow-hidden

                  border
                  border-white/15

                  bg-black/25
                  backdrop-blur-xl

                  shadow-lg
                "
              >
                <input
                  type="text"
                  placeholder="Buscar"
                  value={searchQuery}
                  onChange={(e) =>
                    setSearchQuery(e.target.value)
                  }
                  className="
                  w-full
                  bg-transparent
                  px-4
                  py-2
                  text-sm
                  outline-none
                  placeholder-text-secondary
                "
                />
              </div>

              <button
                type="submit"
                className="
                  px-5

                  rounded-r-full

                  border
                  border-l-0
                  border-white/15

                  bg-black/20
                  backdrop-blur-xl

                  hover:bg-black/35

                  transition-colors
                "
              >
                <Search className="w-5 h-5 text-white" />
              </button>

              <button
                type="button"
                className="
                  hidden
                  lg:flex

                  ml-3
                  p-2.5

                  rounded-full

                  border
                  border-white/15

                  bg-black/20
                  backdrop-blur-xl

                  shadow-lg

                  hover:bg-black/35
                  hover:border-white/25

                  active:scale-95

                  transition-all
                  duration-200
                "
                aria-label="Búsqueda por voz"
              >
                <Mic className="w-5 h-5 text-white" />
              </button>

            </div>

          </form>

        )}

        {/* ========================= */}
        {/* BUSCADOR MOVIL */}
        {/* ========================= */}

        {showMobileSearch && (
          <form
            onSubmit={handleSearch}
            className="
              flex
              sm:hidden
              flex-1
              items-center
              gap-2
            "
          >
            <div
              className="
                flex
                flex-1
                items-center
                rounded-full
                overflow-hidden

                border
                border-white/15

                bg-black/25
                backdrop-blur-xl

                shadow-lg
              "
            >
              <input
                autoFocus
                type="text"
                placeholder="Buscar"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="
                  flex-1
                  bg-transparent

                  px-4
                  py-2.5

                  text-sm
                  text-white

                  placeholder:text-white/60

                  outline-none
                "
              />

              <button
                type="submit"
                className="
                  px-4
                  py-2.5

                  bg-black/20
                  hover:bg-black/35

                  transition-colors
                "
              >
                <Search className="w-5 h-5 text-white" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowMobileSearch(false)}
              className="
                p-2

                rounded-full

                bg-black/20
                backdrop-blur-xl

                hover:bg-black/35

                transition-colors
              "
            >
              <X className="w-5 h-5 text-white" />
            </button>
          </form>
        )}

        {/* ========================= */}
        {/* DERECHA */}
        {/* ========================= */}

        {!showMobileSearch && (
          <div
            className="
            flex
            items-center
            gap-1
            sm:gap-2
            ml-auto
            flex-shrink-0
          "
          >
            <DropdownMenuPlataformas />

            {/* Buscar en móvil */}
            <button
              type="button"
              onClick={() => setShowMobileSearch(true)}
              className="
              sm:hidden
              p-2
              rounded-full
              hover:bg-surface-hover
              active:scale-95
              transition-all
            "
              aria-label="Buscar"
            >
              <Search className="w-5 h-5" />
            </button>

            {isLoggedIn && activeChannel && (
              <>
                {/* ========================= */}
                {/* Descargar Video */}
                {/* ========================= */}

                <Link
                  href="/download/video"
                  className="
                  hidden
                  sm:flex
                  p-2
                  rounded-full
                  hover:bg-surface-hover
                  active:scale-95
                  transition-all
                "
                  title="Descargar video"
                >
                  <ArrowDownToLine className="w-5 h-5" />
                </Link>

                {/* ========================= */}
                {/* Extraer Video */}
                {/* ========================= */}

                <button
                  onClick={() => setShowExtractModal(true)}
                  className="
                  hidden
                  lg:flex
                  p-2
                  rounded-full
                  hover:bg-surface-hover
                  active:scale-95
                  transition-all
                "
                  title="Extraer video de plataformas"
                >
                  <Download className="w-5 h-5" />
                </button>

                <button
                  onClick={() => setShowExtractModal2(true)}
                  className="
                  hidden
                  lg:flex
                  p-2
                  rounded-full
                  hover:bg-surface-hover
                  active:scale-95
                  transition-all
                "
                  title="Extraer video con el nuevo servicio"
                  aria-label="Extraer video con el nuevo servicio"
                >
                  <Download className="w-5 h-5 text-blue-400" />
                </button>

                {/* ========================= */}
                {/* Subir Video */}
                {/* ========================= */}

                <Link
                  href={`/studio/${activeChannel.id}/upload`}
                  className="
                  hidden
                  md:flex
                  p-2
                  rounded-full
                  hover:bg-surface-hover
                  active:scale-95
                  transition-all
                "
                  title="Subir video"
                >
                  <Video className="w-5 h-5" />
                </Link>

                {/* ========================= */}
                {/* Notificaciones */}
                {/* ========================= */}

                <button
                  className="
                  hidden
                  md:flex
                  relative
                  p-2
                  rounded-full
                  hover:bg-surface-hover
                  active:scale-95
                  transition-all
                "
                  title="Notificaciones"
                >
                  <Bell className="w-5 h-5" />

                  <span
                    className="
                    absolute
                    top-1
                    right-1
                    flex
                    items-center
                    justify-center
                    min-w-[16px]
                    h-4
                    px-1
                    rounded-full
                    bg-yt-red
                    text-white
                    text-[10px]
                    font-bold
                    leading-none
                  "
                  >
                    9+
                  </span>
                </button>
              </>
            )}

            {/* ========================= */}
            {/* Cuenta */}
            {/* ========================= */}

            <div className="ml-1">
              <AccountMenu />
            </div>
          </div>
        )}

        {/* ========================= */}
        {/* Modal */}
        {/* ========================= */}

        {activeChannel && (
          <VideoExtractModal
            isOpen={showExtractModal}
            onClose={() => setShowExtractModal(false)}
            canalId={activeChannel.id}
          />
        )}

        {activeChannel && (
          <VideoExtractModal2
            isOpen={showExtractModal2}
            onClose={() => setShowExtractModal2(false)}
            canalId={String(activeChannel.canalId ?? activeChannel.id)}
          />
        )}
      </header>
    </>
  );
}