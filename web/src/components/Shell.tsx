"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Header from "./Header";
import Sidebar from "./Sidebar";
import ChannelSelectorModal from "./ChannelSelectorModal";

export default function Shell({ children }: { children: React.ReactNode }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState(false);
  const pathname = usePathname();

  const isStudio = pathname?.startsWith("/studio");
  const isLogin = pathname === "/login";
  const isCreateChannel = pathname === "/create-channel";
  const isHome = pathname === "/";

  const usesCollapsibleDesktop = isDesktop && isHome;
  const isDrawerMode = !usesCollapsibleDesktop;

  useEffect(() => {
    const media = window.matchMedia("(min-width: 640px)");
    const apply = () => setIsDesktop(media.matches);

    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!isDesktop || !isHome) {
      setSidebarOpen(false);
    }
  }, [pathname, isDesktop, isHome]);

  useEffect(() => {
    const shouldLockBody = sidebarOpen && isDrawerMode;
    if (!shouldLockBody) return;

    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;

    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, [sidebarOpen, isDrawerMode]);

  if (isLogin || isCreateChannel) {
    return <>{children}</>;
  }

  if (isStudio) {
    return (
      <>
        <ChannelSelectorModal />
        {children}
      </>
    );
  }

  return (
    <>
      <ChannelSelectorModal />
      <Header onToggleSidebar={() => setSidebarOpen((prev) => !prev)} />

      <Sidebar isOpen={sidebarOpen} drawerMode={isDrawerMode} />

      {isDrawerMode && (
        <button
          type="button"
          className={`fixed inset-0 top-14 z-30 bg-black/55 transition-opacity duration-300 ease-out ${
            sidebarOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
          }`}
          onClick={() => setSidebarOpen(false)}
          aria-label="Cerrar sidebar"
        />
      )}

      <main
        className={`mt-14 transition-all duration-200 ${
          usesCollapsibleDesktop ? (sidebarOpen ? "sm:ml-60" : "sm:ml-[72px]") : ""
        }`}
      >
        {children}
      </main>
    </>
  );
}

