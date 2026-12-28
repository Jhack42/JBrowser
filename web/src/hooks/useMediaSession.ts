"use client";

import { useEffect, useRef } from "react";

const MEDIA_ARTWORK_FALLBACK = "/img/logos/Youtube.png";
const mediaArtworkCache = new Map<string, Promise<MediaImage>>();
const MEDIA_EVENTS = [
	"play",
	"playing",
	"pause",
	"ended",
	"timeupdate",
	"durationchange",
	"loadedmetadata",
	"ratechange",
	"seeked",
] as const;

type MediaImage = {
	src: string;
	sizes: string;
	type: string;
};

type MediaSessionOptions = {
	enabled: boolean;
	id: string | number | undefined;
	title: string;
	artist: string;
	album: string;
	artworkUrl?: string | null;
	getMediaElement: () => HTMLMediaElement | null;
	onNext?: () => void;
	onPrevious?: () => void;
};

function getImageType(url: URL) {
	const pathname = url.pathname.toLowerCase();
	if (pathname.endsWith(".png")) return "image/png";
	if (pathname.endsWith(".webp")) return "image/webp";
	if (pathname.endsWith(".avif")) return "image/avif";
	if (pathname.endsWith(".gif")) return "image/gif";
	if (pathname.endsWith(".svg")) return "image/svg+xml";
	if (pathname.endsWith(".jpg") || pathname.endsWith(".jpeg")) return "image/jpeg";
	if (url.protocol === "data:") {
		const match = url.href.match(/^data:(image\/[^;,]+)/i);
		if (match) return match[1].toLowerCase();
	}
	return "image/jpeg";
}

function loadMediaArtwork(source: string): Promise<MediaImage> {
	const absoluteUrl = new URL(source, window.location.origin);
	if (!["http:", "https:", "data:"].includes(absoluteUrl.protocol)) {
		return Promise.reject(new Error("El artwork debe utilizar HTTP, HTTPS o un data URL."));
	}

	const src = absoluteUrl.toString();
	const cached = mediaArtworkCache.get(src);
	if (cached) return cached;

	const request = new Promise<MediaImage>((resolve, reject) => {
		const image = new window.Image();
		const timeoutId = window.setTimeout(() => reject(new Error("El artwork tardó demasiado en cargarse.")), 10_000);
		image.onload = () => {
			window.clearTimeout(timeoutId);
			if (!image.naturalWidth || !image.naturalHeight) {
				reject(new Error("El artwork no tiene dimensiones válidas."));
				return;
			}
			resolve({
				src,
				sizes: `${image.naturalWidth}x${image.naturalHeight}`,
				type: getImageType(absoluteUrl),
			});
		};
		image.onerror = () => {
			window.clearTimeout(timeoutId);
			reject(new Error("No se pudo cargar el artwork."));
		};
		image.src = src;
	});

	mediaArtworkCache.set(src, request);
	void request.catch(() => mediaArtworkCache.delete(src));
	return request;
}

export function useMediaSession(options: MediaSessionOptions) {
	const optionsRef = useRef(options);
	optionsRef.current = options;
	const publishedSignatureRef = useRef<string | null>(null);

	useEffect(() => {
		if (
			!options.enabled ||
			options.id === undefined ||
			typeof navigator === "undefined" ||
			!("mediaSession" in navigator) ||
			typeof MediaMetadata === "undefined"
		) return;

		let cancelled = false;
		const loadArtwork = options.artworkUrl
			? loadMediaArtwork(options.artworkUrl).catch((error: unknown) => {
				console.warn("[MEDIA SESSION] No se pudo cargar la carátula; se usará el logo local.", error);
				return loadMediaArtwork(MEDIA_ARTWORK_FALLBACK);
			})
			: loadMediaArtwork(MEDIA_ARTWORK_FALLBACK);

		void loadArtwork.then((artwork) => {
			if (cancelled) return;
			const signature = JSON.stringify([
				options.id,
				options.title,
				options.artist,
				options.album,
				artwork.src,
			]);
			if (publishedSignatureRef.current === signature) return;

			navigator.mediaSession.metadata = new MediaMetadata({
				title: options.title,
				artist: options.artist,
				album: options.album,
				artwork: [artwork],
			});
			publishedSignatureRef.current = signature;
		}).catch((error: unknown) => {
			if (!cancelled) console.error("[MEDIA SESSION] No se pudo cargar el logo de respaldo.", error);
		});

		return () => {
			cancelled = true;
		};
	}, [options.enabled, options.id, options.title, options.artist, options.album, options.artworkUrl]);

	useEffect(() => {
		if (!options.enabled || typeof navigator === "undefined" || !("mediaSession" in navigator)) return;

		const mediaSession = navigator.mediaSession;
		const getMedia = () => optionsRef.current.getMediaElement();
		const actions: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
			play: () => {
				const media = getMedia();
				if (media) void media.play().catch((error: unknown) => console.error("[MEDIA SESSION] No se pudo reanudar el medio.", error));
			},
			pause: () => getMedia()?.pause(),
			stop: () => {
				const media = getMedia();
				if (!media) return;
				media.pause();
				media.currentTime = 0;
			},
			seekbackward: (details) => {
				const media = getMedia();
				if (media) media.currentTime = Math.max(0, media.currentTime - (details.seekOffset ?? 10));
			},
			seekforward: (details) => {
				const media = getMedia();
				if (!media) return;
				const duration = Number.isFinite(media.duration) ? media.duration : media.currentTime + (details.seekOffset ?? 10);
				media.currentTime = Math.min(duration, media.currentTime + (details.seekOffset ?? 10));
			},
			seekto: (details) => {
				const media = getMedia();
				if (!media || !Number.isFinite(details.seekTime)) return;
				const duration = Number.isFinite(media.duration) ? media.duration : details.seekTime!;
				media.currentTime = Math.max(0, Math.min(details.seekTime!, duration));
			},
		};
		const supportedActions: MediaSessionAction[] = [
			"play",
			"pause",
			"stop",
			"seekbackward",
			"seekforward",
			"seekto",
		];

		const setHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
			try {
				mediaSession.setActionHandler(action, handler);
			} catch {
				// The browser may not support every Media Session action.
			}
		};

		supportedActions.forEach((action) => setHandler(action, actions[action] ?? null));
		if (optionsRef.current.onNext) {
			supportedActions.push("nexttrack");
			setHandler("nexttrack", () => optionsRef.current.onNext?.());
		}
		if (optionsRef.current.onPrevious) {
			supportedActions.push("previoustrack");
			setHandler("previoustrack", () => optionsRef.current.onPrevious?.());
		}

		let observedMedia: HTMLMediaElement | null = null;
		const syncPosition = () => {
			const media = getMedia();
			if (!media) return;
			mediaSession.playbackState = media.ended ? "none" : media.paused ? "paused" : "playing";
			if (!Number.isFinite(media.duration) || media.duration <= 0 || !mediaSession.setPositionState) return;
			try {
				mediaSession.setPositionState({
					duration: media.duration,
					position: Math.min(media.currentTime, media.duration),
					playbackRate: media.playbackRate,
				});
			} catch (error) {
				console.warn("[MEDIA SESSION] No se pudo sincronizar la posición del medio.", error);
			}
		};
		const syncActiveMedia = () => {
			const activeMedia = getMedia();
			if (observedMedia !== activeMedia) {
				MEDIA_EVENTS.forEach((eventName) => observedMedia?.removeEventListener(eventName, syncPosition));
				observedMedia = activeMedia;
				MEDIA_EVENTS.forEach((eventName) => observedMedia?.addEventListener(eventName, syncPosition));
			}
			syncPosition();
		};
		const observer = new MutationObserver(syncActiveMedia);
		observer.observe(document.documentElement, { childList: true, subtree: true });
		syncActiveMedia();

		return () => {
			observer.disconnect();
			MEDIA_EVENTS.forEach((eventName) => observedMedia?.removeEventListener(eventName, syncPosition));
			supportedActions.forEach((action) => setHandler(action, null));
		};
	}, [options.enabled]);
}
