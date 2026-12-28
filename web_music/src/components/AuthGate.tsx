"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { PlayerProvider } from "@/context/PlayerContext";
import Sidebar from "@/components/Sidebar";
import Player from "@/components/Player";
import Header from "@/components/Header";
import NowPlaying from "@/components/NowPlaying";
import LoginModal from "@/components/LoginModal";

let loginModalOpen = false;
let pendingLoginAction: (() => void | Promise<void>) | null = null;
const loginModalListeners = new Set<() => void>();

function subscribeToLoginModal(listener: () => void) {
	loginModalListeners.add(listener);
	return () => loginModalListeners.delete(listener);
}

function getLoginModalSnapshot() {
	return loginModalOpen;
}

function setLoginModalOpen(open: boolean) {
	loginModalOpen = open;
	loginModalListeners.forEach((listener) => listener());
}

export function requestLoginModal(afterLogin?: () => void | Promise<void>) {
	pendingLoginAction = afterLogin ?? null;
	setLoginModalOpen(true);
}

export default function AuthGate({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const router = useRouter();
	const { isLoggedIn, isLoading } = useAuth();
	const isLoginPage = pathname === "/login";
	const isPublicPage = pathname === "/" || pathname === "/watch";
	const isLoginModalOpen = useSyncExternalStore(subscribeToLoginModal, getLoginModalSnapshot, () => false);
	const pendingRedirectRef = useRef("/");
	const openLoginModal = useCallback(() => requestLoginModal(), []);
	const closeLoginModal = useCallback(() => {
		pendingLoginAction = null;
		setLoginModalOpen(false);
	}, []);
	const completeLogin = useCallback(() => {
		const afterLogin = pendingLoginAction;
		pendingLoginAction = null;
		setLoginModalOpen(false);
		router.replace(pendingRedirectRef.current);
		pendingRedirectRef.current = "/";
		if (afterLogin) {
			void Promise.resolve(afterLogin()).catch((error: unknown) => {
				console.error("No se pudo completar la acción después del inicio de sesión:", error);
			});
		}
	}, [router]);

	useEffect(() => {
		if (isLoading || isLoggedIn) return;
		if (isLoginPage) {
			const redirect = new URLSearchParams(window.location.search).get("redirect");
			pendingRedirectRef.current = redirect?.startsWith("/") ? redirect : "/";
			openLoginModal();
			router.replace("/");
			return;
		}
		if (!isPublicPage) {
			pendingRedirectRef.current = pathname;
			openLoginModal();
			router.replace("/");
		}
	}, [isLoading, isLoggedIn, isLoginPage, isPublicPage, openLoginModal, pathname, router]);

	useEffect(() => {
		if (pathname !== "/watch") return;

		const viewport = window.visualViewport;
		const updateViewportHeight = () => {
			const height = viewport?.height ?? window.innerHeight;
			document.documentElement.style.setProperty("--app-viewport-height", `${height}px`);
		};

		updateViewportHeight();
		viewport?.addEventListener("resize", updateViewportHeight);
		viewport?.addEventListener("scroll", updateViewportHeight);
		window.addEventListener("resize", updateViewportHeight);
		window.addEventListener("orientationchange", updateViewportHeight);
		return () => {
			viewport?.removeEventListener("resize", updateViewportHeight);
			viewport?.removeEventListener("scroll", updateViewportHeight);
			window.removeEventListener("resize", updateViewportHeight);
			window.removeEventListener("orientationchange", updateViewportHeight);
			document.documentElement.style.removeProperty("--app-viewport-height");
		};
	}, [pathname]);

	if (isLoginPage) {
		return <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] text-white">Abriendo inicio de sesión...</div>;
	}
	if ((!isPublicPage && isLoading) || (!isLoggedIn && !isPublicPage)) {
		return <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] text-white">Cargando...</div>;
	}

	return (
		<PlayerProvider>
			<div className={`app-shell relative isolate flex h-[var(--app-viewport-height,100dvh)] min-h-0 flex-col overflow-hidden ${pathname === "/playlist" ? "playlist-canvas-active" : ""}`}>
				{pathname === "/playlist" && <div aria-hidden="true" className="playlist-canvas pointer-events-none absolute inset-[-10%] z-0" />}
				<div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
					<Sidebar />
					<div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
						<div className={pathname === "/watch" ? "hidden shrink-0 sm:block" : "shrink-0"}>
							<Header onOpenLogin={openLoginModal} />
						</div>
						<main id="app-main-scroll-container" className={`relative min-h-0 flex-1 ${pathname === "/watch" ? "overflow-hidden sm:overflow-y-auto" : "overflow-y-auto"}`}>
							{children}
							<NowPlaying />
						</main>
					</div>
				</div>
				<Player />
				{isLoginModalOpen && (
					<LoginModal onClose={closeLoginModal} onSuccess={completeLogin} />
				)}
			</div>
		</PlayerProvider>
	);
}