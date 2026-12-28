"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const MAX_RECENT_WATCH_POSITIONS = 3;
const recentWatchPositions = new Map<string, number>();
const pagePositions = new Map<string, number>();

function isWatchView(url: string) {
	const [pathname, query = ""] = url.split("?");
	if (pathname === "/watch") return new URLSearchParams(query).has("v");
	return /^\/watch\/[^/]+$/.test(pathname);
}

function rememberPosition(url: string, scrollY: number) {
	const positions = isWatchView(url) ? recentWatchPositions : pagePositions;
	positions.delete(url);
	positions.set(url, scrollY);
	while (positions === recentWatchPositions && positions.size > MAX_RECENT_WATCH_POSITIONS) {
		const oldestUrl = positions.keys().next().value;
		if (oldestUrl === undefined) break;
		positions.delete(oldestUrl);
	}
}

function getSavedPosition(url: string) {
	const positions = isWatchView(url) ? recentWatchPositions : pagePositions;
	const scrollY = positions.get(url);
	if (scrollY === undefined) return undefined;
	rememberPosition(url, scrollY);
	return scrollY;
}

export default function ScrollRestoration() {
	const pathname = usePathname();
	const searchParams = useSearchParams();
	const sortedSearchParams = new URLSearchParams(searchParams.toString());
	sortedSearchParams.sort();
	const query = sortedSearchParams.toString();
	const currentUrl = `${pathname}${query ? `?${query}` : ""}`;
	const currentUrlRef = useRef(currentUrl);
	const previousUrlRef = useRef(currentUrl);
	const navigationPendingRef = useRef(false);
	const pendingTimerRef = useRef(0);
	currentUrlRef.current = currentUrl;

	useEffect(() => {
		const markNavigationPending = () => {
			navigationPendingRef.current = true;
			if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current);
			pendingTimerRef.current = window.setTimeout(() => {
				navigationPendingRef.current = false;
			}, 1500);
		};
		const saveBeforeLinkNavigation = (event: MouseEvent) => {
			if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
			const target = event.target;
			if (!(target instanceof Element)) return;
			const anchor = target.closest<HTMLAnchorElement>("a[href]");
			if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
			const destination = new URL(anchor.href, window.location.href);
			if (destination.origin !== window.location.origin) return;
			const destinationParams = new URLSearchParams(destination.searchParams);
			destinationParams.sort();
			const destinationUrl = `${destination.pathname}${destinationParams.size ? `?${destinationParams}` : ""}`;
			if (destinationUrl === currentUrlRef.current) return;
			rememberPosition(currentUrlRef.current, window.scrollY);
			markNavigationPending();
		};
		const saveCurrentPosition = () => {
			if (navigationPendingRef.current) return;
			rememberPosition(currentUrlRef.current, window.scrollY);
		};
		const handlePopState = () => markNavigationPending();

		window.addEventListener("scroll", saveCurrentPosition, { passive: true });
		document.addEventListener("click", saveBeforeLinkNavigation, true);
		window.addEventListener("popstate", handlePopState);
		const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
		const reloadFrame = navigation?.type === "reload"
			? requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }))
			: 0;
		return () => {
			window.removeEventListener("scroll", saveCurrentPosition);
			document.removeEventListener("click", saveBeforeLinkNavigation, true);
			window.removeEventListener("popstate", handlePopState);
			if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current);
			if (reloadFrame) cancelAnimationFrame(reloadFrame);
		};
	}, []);

	useEffect(() => {
		if (previousUrlRef.current === currentUrl) return;
		previousUrlRef.current = currentUrl;
		navigationPendingRef.current = true;
		if (pendingTimerRef.current) window.clearTimeout(pendingTimerRef.current);

		if (
			pathname === "/test/next-view-transitions/watch"
			|| pathname === "/test/view_transitions_api/watch"
		) {
			const scrollFrame = requestAnimationFrame(() => {
				window.scrollTo({ top: 0, left: 0, behavior: "instant" });
				navigationPendingRef.current = false;
			});
			return () => cancelAnimationFrame(scrollFrame);
		}

		const targetScrollY = getSavedPosition(currentUrl);
		if (targetScrollY === undefined) {
			let firstFrame = 0;
			let secondFrame = 0;
			firstFrame = requestAnimationFrame(() => {
				secondFrame = requestAnimationFrame(() => {
					navigationPendingRef.current = false;
				});
			});
			return () => {
				cancelAnimationFrame(firstFrame);
				cancelAnimationFrame(secondFrame);
			};
		}

		let disposed = false;
		let restoreFrame = 0;
		let timeoutId = 0;
		let observer: ResizeObserver | undefined;

		const cleanup = () => {
			disposed = true;
			if (restoreFrame) cancelAnimationFrame(restoreFrame);
			if (timeoutId) window.clearTimeout(timeoutId);
			observer?.disconnect();
			navigationPendingRef.current = false;
		};

		const restoreWhenReady = () => {
			if (disposed) return;
			const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
			if (maxScrollY < targetScrollY) return;
			window.scrollTo({ top: targetScrollY, left: 0, behavior: "auto" });
			cleanup();
		};

		if (typeof ResizeObserver !== "undefined") {
			observer = new ResizeObserver(restoreWhenReady);
			observer.observe(document.documentElement);
			if (document.body) observer.observe(document.body);
		}

		restoreFrame = requestAnimationFrame(restoreWhenReady);
		timeoutId = window.setTimeout(() => {
			if (disposed) return;
			const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
			window.scrollTo({ top: Math.min(targetScrollY, maxScrollY), left: 0, behavior: "auto" });
			cleanup();
		}, 5000);
		pendingTimerRef.current = timeoutId;

		return cleanup;
	}, [currentUrl, pathname]);

	return null;
}