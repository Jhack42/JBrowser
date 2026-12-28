"use client";

import { memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { AudioLines, BookmarkPlus, ChevronDown, CircleAlert, Clock3, Flag, ListEnd, ListPlus, ListX, LockKeyhole, LogIn, MessageCircle, MoreVertical, Pause, Pin, Play, Radio, Repeat, Share2, Shuffle, SkipBack, SkipForward, Subtitles, ThumbsUp, Trash2, X } from "lucide-react";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { ApiResponseError, readApiResponse } from "@/lib/api-response";
import { usePlayer } from "@/context/PlayerContext";
import { useAuth } from "@/context/AuthContext";
import { requestLoginModal } from "@/components/AuthGate";
import { getLocalStreamUrl, getVideoManifestUrl } from "@/lib/video-service";
import { getPlaylistBySlug, type MusicPlaylistVideo } from "@/lib/playlist-service";
import type { PlayerVideo } from "@/context/PlayerContext";

interface MusicVideo {
	id: number;
	slug: string;
	title: string;
	artist: string;
	cover: string | null;
	durationSeconds: number;
	musicable: boolean;
	videoType?: string;
	manifestUrl?: string;
}

interface PlatformsResponse {
	success: boolean;
	plataformas?: Array<{ id: number; nombre: string }>;
	message?: string;
}

interface RecommendationsResponse {
	success: boolean;
	videos?: Array<{
		id: number;
		slug: string;
		titulo: string;
		durationSeconds: number;
		musicable: boolean;
		vistas: number;
		videoTipo?: string;
		manifestUrl?: string | null;
		hlsManifestUrl?: string | null;
		dashManifestUrl?: string | null;
		hlsUrl?: string | null;
		dashUrl?: string | null;
		plataforma?: { id: number; nombre: string } | null;
		thumbnailUrl: string | null;
		canal?: { nombre?: string } | null;
	}>;
	message?: string;
}

interface BackendVideo {
	videoId: string;
	numericVideoId?: number;
	title: string;
	thumbnailUrl: string | null;
	streamUrl: string;
	manifestUrl?: string;
	artist: string;
	musicable: boolean;
}

interface BackendVideoResponse {
	success: boolean;
	data?: {
		video?: {
			id?: number;
			videoId?: string;
			title?: string;
			thumbnailUrl?: string | null;
			duration?: number;
			musicable?: boolean;
			manifestUrl?: string | null;
			hlsManifestUrl?: string | null;
			dashManifestUrl?: string | null;
			hlsUrl?: string | null;
			dashUrl?: string | null;
		};
		canal?: {
			nombre?: string;
		} | null;
	};
	message?: string;
}

function formatDuration(seconds: number) {
	const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
	return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function PlaylistLoadError({ error }: { error: Error }) {
	const status = error instanceof ApiResponseError ? error.status : null;
	const requiresLogin = status === 401;
	const isPrivate = status === 403;
	const message = requiresLogin
		? "Inicia sesión para acceder a esta playlist."
		: isPrivate
			? "Esta playlist es privada y no se puede acceder."
			: error.message;

	return (
		<div role="alert" className="mx-3 my-5 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-6 text-center">
			{requiresLogin ? (
				<LogIn size={22} className="mx-auto text-white/60" />
			) : isPrivate ? (
				<LockKeyhole size={22} className="mx-auto text-white/60" />
			) : (
				<CircleAlert size={22} className="mx-auto text-white/60" />
			)}
			<p className="mt-3 text-sm font-medium text-white">{message}</p>
			{requiresLogin && (
				<button
					type="button"
					onClick={() => requestLoginModal()}
					className="mt-4 rounded-full bg-white px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-white/85"
				>
					Iniciar sesión
				</button>
			)}
		</div>
	);
}

const PlaylistVideoRow = memo(function PlaylistVideoRow({
	item,
	index,
	isActive,
	variant,
	onSelect,
}: {
	item: MusicPlaylistVideo;
	index: number;
	isActive: boolean;
	variant: "mobile" | "desktop";
	onSelect: (item: MusicPlaylistVideo, index: number) => void;
}) {
	if (variant === "mobile") {
		return (
			<button
				type="button"
				onClick={() => onSelect(item, index)}
				aria-current={isActive ? "true" : undefined}
				className={`flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left transition-colors ${
					isActive ? "bg-white/10" : "hover:bg-white/[0.06]"
				}`}
			>
				<div className="relative aspect-video w-[clamp(3.25rem,16vw,5rem)] shrink-0 overflow-hidden bg-white/10">
					{item.thumbnailUrl && (
						<Image
							src={normalizeMinioUrl(item.thumbnailUrl) ?? item.thumbnailUrl}
							alt=""
							fill
							sizes="68px"
							unoptimized
							className="object-cover"
						/>
					)}
				</div>
				<span className="min-w-0 flex-1">
					<span className="block truncate text-xs font-semibold text-white">{item.titulo}</span>
					<span className="mt-1 block truncate text-xs text-white/55">{item.canalNombre}</span>
				</span>
				{isActive ? (
					<AudioLines size={17} className="shrink-0 text-white" aria-label="Reproduciéndose" />
				) : (
					<span className="shrink-0 text-xs tabular-nums text-white/55">
						{formatDuration(item.duracionSegundos)}
					</span>
				)}
			</button>
		);
	}

	return (
		<button
			type="button"
			onClick={() => onSelect(item, index)}
			aria-current={isActive ? "true" : undefined}
			className={`group flex w-full items-center gap-3 border-b border-white/5 px-2 py-2 text-left transition-colors hover:bg-white/5 ${isActive ? "bg-white/10" : ""}`}
		>
			<span className="w-5 shrink-0 text-center text-xs text-[var(--text-tertiary)]">{index + 1}</span>
			<div className="relative aspect-video w-28 shrink-0 overflow-hidden bg-[#181818] sm:w-32">
				{item.thumbnailUrl && (
					<Image
						src={normalizeMinioUrl(item.thumbnailUrl) ?? item.thumbnailUrl}
						alt=""
						fill
						sizes="128px"
						unoptimized
						className="object-cover"
					/>
				)}
				{isActive && <Play size={18} fill="white" className="absolute left-2 top-2 text-white" />}
				{item.duracionSegundos > 0 && (
					<span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px]">
						{formatDuration(item.duracionSegundos)}
					</span>
				)}
			</div>
			<span className="min-w-0 flex-1">
				<span className="block line-clamp-2 text-sm font-medium text-white">{item.titulo}</span>
				<span className="mt-1 block truncate text-xs text-[var(--text-secondary)]">{item.canalNombre}</span>
			</span>
		</button>
	);
});

function WatchContent({ transitionFromHome }: { transitionFromHome: boolean }) {
	const router = useRouter();
	const searchParams = useSearchParams();
	const { isLoggedIn } = useAuth();
	const {
		currentVideo,
		isPlaying,
		isVideoMiniPlayer,
		setVideoMiniPlayer,
		setVideoMiniProgress,
		setVideoMiniDragging,
		likedVideos,
		playbackError,
		setCurrentVideo,
		setVideoQueue,
		videoElementRef,
		togglePlay,
		toggleShuffle,
		cycleRepeat,
		nextVideo,
		prevVideo,
		videoQueue,
		videoQueuePlaylistSlug,
		shuffle,
		repeat,
		toggleLikedVideo,
		addVideoToQueue,
		removeVideoFromQueue,
		clearVideoQueue,
	} = usePlayer();
	const [backendVideo, setBackendVideo] = useState<BackendVideo | null>(null);
	const [backendError, setBackendError] = useState<string | null>(null);
	const [relatedVideos, setRelatedVideos] = useState<MusicVideo[]>([]);
	const [relatedLoading, setRelatedLoading] = useState(true);
	const [relatedError, setRelatedError] = useState<string | null>(null);
	const [playlistTitle, setPlaylistTitle] = useState("");
	const [playlistVideos, setPlaylistVideos] = useState<MusicPlaylistVideo[]>([]);
	const [loadedPlaylistSlug, setLoadedPlaylistSlug] = useState<string | null>(null);
	const [playlistError, setPlaylistError] = useState<Error | null>(null);
	const [mobileTab, setMobileTab] = useState<"queue" | "lyrics" | "comments" | "similar">("queue");
	const [isActionsMenuOpen, setIsActionsMenuOpen] = useState(false);
	const [menuMessage, setMenuMessage] = useState<string | null>(null);
	const [queueFilter, setQueueFilter] = useState<"all" | "known" | "discover">("all");
	const [mobileProgress, setMobileProgress] = useState(0);
	const [mobileDuration, setMobileDuration] = useState(0);
	const sheetDragStartY = useRef<number | null>(null);
	const autoplayRequestedVideoIdRef = useRef<string | null>(null);
	const historyTraversalUrlRef = useRef<string | null>(null);
	const [sheetDragOffset, setSheetDragOffset] = useState(0);
	const [isSheetDragging, setIsSheetDragging] = useState(false);
	const requestedVideoId = searchParams.get("v");
	const listSlug = searchParams.get("list");
	const shouldAutoplay = searchParams.get("autoplay") === "1";
	const videoId = requestedVideoId || "";
	const displayedPlaylistTitle = listSlug === "liked" ? "Música que te gustó" : playlistTitle;

	useEffect(() => () => window.browserCinematicLighting?.setState(null), []);

	useEffect(() => {
		const markHistoryTraversal = () => {
			historyTraversalUrlRef.current = `${window.location.pathname}${window.location.search}`;
		};
		window.addEventListener("popstate", markHistoryTraversal);
		return () => window.removeEventListener("popstate", markHistoryTraversal);
	}, []);
	const handleLikeCurrentVideo = useCallback(() => {
		if (!currentVideo) return;
		if (isLoggedIn) {
			void toggleLikedVideo(currentVideo);
			return;
		}
		const videoToLike = currentVideo;
		requestLoginModal(() => toggleLikedVideo(videoToLike));
	}, [currentVideo, isLoggedIn, toggleLikedVideo]);
	const displayedPlaylistVideos: MusicPlaylistVideo[] = useMemo(() => listSlug === "liked"
		? likedVideos.map((item, index) => ({
			videoSlug: item.id,
			titulo: item.title,
			duracionSegundos: item.durationSeconds ?? 0,
			nOrden: index + 1,
			canalNombre: item.artist,
			canalSlug: "",
			thumbnailUrl: item.cover || null,
			manifestUrl: item.manifestUrl,
		}))
		: playlistVideos, [likedVideos, listSlug, playlistVideos]);
	const currentBackendVideo = useMemo(() => {
		if (backendVideo?.videoId === videoId) return backendVideo;
		if (currentVideo?.id !== videoId) return null;
		return {
			videoId: currentVideo.id,
			numericVideoId: currentVideo.numericVideoId,
			title: currentVideo.title,
			thumbnailUrl: currentVideo.cover || null,
			streamUrl: currentVideo.streamUrl,
			manifestUrl: currentVideo.manifestUrl,
			artist: currentVideo.artist,
			musicable: currentVideo.musicable === true,
		};
	}, [backendVideo, currentVideo, videoId]);
	const video = {
		videoId,
		title: currentBackendVideo?.title ?? "Video musical",
		artist: currentBackendVideo?.artist ?? (videoId ? "Cargando desde tu biblioteca" : "Selecciona un video musical"),
		cover: currentBackendVideo?.thumbnailUrl ?? "",
	};

	useEffect(() => {
		document.title = videoId ? video.title : "Reproductor de música";
	}, [video.title, videoId]);

	const mobileQueueVideos = useMemo(() => listSlug
		? displayedPlaylistVideos
		: videoQueue.map((item, index) => ({
				videoSlug: item.id,
				titulo: item.title,
				duracionSegundos: item.durationSeconds ?? 0,
				nOrden: index + 1,
				canalNombre: item.artist,
				canalSlug: "",
				thumbnailUrl: item.cover || null,
				manifestUrl: item.manifestUrl,
			})), [displayedPlaylistVideos, listSlug, videoQueue]);
	const filteredQueueVideos = useMemo(() => mobileQueueVideos.filter((item) => {
		if (queueFilter === "all") return true;
		const isKnown = likedVideos.some((likedVideo) => likedVideo.id === item.videoSlug);
		return queueFilter === "known" ? isKnown : !isKnown;
	}), [likedVideos, mobileQueueVideos, queueFilter]);

	function openQueueSheet(tab: typeof mobileTab) {
		setMobileTab(tab);
		setVideoMiniPlayer(true);
	}

	const closeQueueSheet = useCallback(() => {
		setSheetDragOffset(0);
		setVideoMiniPlayer(false);
	}, [setVideoMiniPlayer]);

	useEffect(() => () => setVideoMiniPlayer(false), [setVideoMiniPlayer]);

	useEffect(() => {
		if (!isVideoMiniPlayer) return;
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				closeQueueSheet();
			}
		};
		window.addEventListener("keydown", closeOnEscape);
		return () => window.removeEventListener("keydown", closeOnEscape);
	}, [closeQueueSheet, isVideoMiniPlayer]);

	useEffect(() => {
		if (!isActionsMenuOpen) return;
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsActionsMenuOpen(false);
		};
		window.addEventListener("keydown", closeOnEscape);
		return () => window.removeEventListener("keydown", closeOnEscape);
	}, [isActionsMenuOpen]);

	useEffect(() => {
		const media = videoElementRef.current;
		if (!media) return;

		const updateTime = () => setMobileProgress(media.currentTime || 0);
		const updateDuration = () => setMobileDuration(Number.isFinite(media.duration) ? media.duration : 0);
		updateTime();
		updateDuration();
		media.addEventListener("timeupdate", updateTime);
		media.addEventListener("durationchange", updateDuration);
		media.addEventListener("loadedmetadata", updateDuration);
		return () => {
			media.removeEventListener("timeupdate", updateTime);
			media.removeEventListener("durationchange", updateDuration);
			media.removeEventListener("loadedmetadata", updateDuration);
		};
	}, [videoElementRef, videoId]);

	useEffect(() => {
		const currentUrl = `${window.location.pathname}${window.location.search}`;
		const isHistoryTraversal = historyTraversalUrlRef.current === currentUrl;
		if (historyTraversalUrlRef.current && !isHistoryTraversal) {
			historyTraversalUrlRef.current = null;
		}
		const shouldStartPlayback = isHistoryTraversal ? isPlaying : shouldAutoplay;

		if (!videoId) {
			autoplayRequestedVideoIdRef.current = null;
			setCurrentVideo(null);
			return;
		}
		if (currentVideo?.id === videoId && currentVideo.musicable === true) {
			const autoplayRequestKey = `${videoId}:autoplay`;
			if (
				shouldStartPlayback
				&& !isPlaying
				&& autoplayRequestedVideoIdRef.current !== autoplayRequestKey
			) {
				autoplayRequestedVideoIdRef.current = autoplayRequestKey;
				setCurrentVideo(currentVideo, true);
			}
			return;
		}
		const controller = new AbortController();
		async function loadVideo() {
			try {
				const response = await fetch(`${getApiUrl()}/music/public/app/videos/${encodeURIComponent(videoId)}`, {
					credentials: "include",
					cache: "no-store",
					signal: controller.signal,
				});
				const result = await readApiResponse<BackendVideoResponse>(response);
				if (!response.ok || !result.success || !result.data?.video || result.data.video.musicable !== true) {
					throw new Error(result.message || "No se pudo cargar este video.");
				}

				const videoData = result.data.video;
				const nextVideo = {
					videoId,
					numericVideoId: videoData.id,
					title: videoData.title || "Video musical",
					thumbnailUrl: normalizeMinioUrl(videoData.thumbnailUrl) ?? null,
					streamUrl: getLocalStreamUrl(videoId),
					manifestUrl: getVideoManifestUrl(videoData),
					artist: result.data.canal?.nombre || "Biblioteca musical",
					musicable: true,
				};
				setBackendVideo(nextVideo);
				const playerVideo = {
					id: nextVideo.videoId,
					numericVideoId: nextVideo.numericVideoId,
					title: nextVideo.title,
					artist: nextVideo.artist,
					cover: nextVideo.thumbnailUrl ?? "",
					streamUrl: nextVideo.streamUrl,
					manifestUrl: nextVideo.manifestUrl,
					musicable: true,
				};
				if (
					currentVideo?.id !== playerVideo.id
					|| currentVideo.numericVideoId !== playerVideo.numericVideoId
				) {
					if (shouldStartPlayback) {
						autoplayRequestedVideoIdRef.current = `${videoId}:autoplay`;
					}
					setCurrentVideo(playerVideo, shouldStartPlayback);
				}
				setBackendError(null);
			} catch (error) {
				if (controller.signal.aborted) return;
				console.error("Error cargando video musical:", error);
				setBackendError(error instanceof Error ? error.message : "No se pudo cargar este video.");
			}
		}

		void loadVideo();
		return () => {
			controller.abort();
		};
	}, [currentVideo, isPlaying, setCurrentVideo, shouldAutoplay, videoId]);

	useEffect(() => {
		if (!listSlug) {
			return;
		}

		if (listSlug === "liked") {
			setVideoQueue(likedVideos, listSlug);
			return;
		}

		const controller = new AbortController();
		getPlaylistBySlug(listSlug)
			.then(({ playlist, videos }) => {
				if (controller.signal.aborted) return;
				setPlaylistTitle(playlist.nombre);
				setPlaylistVideos(videos);
				setPlaylistError(null);
				setLoadedPlaylistSlug(listSlug);
				const queue: PlayerVideo[] = videos.map((item) => ({
					id: item.videoSlug,
					title: item.titulo,
					artist: item.canalNombre || "Canal",
					cover: normalizeMinioUrl(item.thumbnailUrl) ?? item.thumbnailUrl ?? "",
					streamUrl: getLocalStreamUrl(item.videoSlug),
					manifestUrl: getVideoManifestUrl(item),
					musicable: true,
				}));
				setVideoQueue(queue, listSlug);
			})
			.catch((error: unknown) => {
				if (controller.signal.aborted) return;
				console.error("Error cargando videos de la playlist:", error);
				setPlaylistError(error instanceof Error ? error : new Error("No se pudo cargar la playlist."));
				setPlaylistVideos([]);
				setLoadedPlaylistSlug(listSlug);
			});

		return () => controller.abort();
	}, [likedVideos, listSlug, setVideoQueue]);

	useEffect(() => {
		const controller = new AbortController();

		async function loadRecommendations() {
			try {
				setRelatedLoading(true);
				setRelatedError(null);
				const apiUrl = getApiUrl();
				const platformsResponse = await fetch(`${apiUrl}/music/public/recomendaciones/plataformas`, {
					credentials: "include",
					cache: "no-store",
					signal: controller.signal,
				});
				const platformsData = await readApiResponse<PlatformsResponse>(platformsResponse);
				if (!platformsResponse.ok || !platformsData.success) {
					throw new Error(platformsData.message || "No se pudieron cargar las plataformas.");
				}

				const youtubePlatform = platformsData.plataformas?.find(
					(platform) => platform.nombre.trim().toLowerCase() === "youtube",
				);
				if (!youtubePlatform) {
					setRelatedVideos([]);
					return;
				}

				const params = new URLSearchParams({ limitVideos: "20", limitShorts: "0" });
				params.append("plataformaIds", String(youtubePlatform.id));
				const response = await fetch(`${apiUrl}/music/public/recomendaciones?${params.toString()}`, {
					credentials: "include",
					cache: "no-store",
					signal: controller.signal,
				});
				const data = await readApiResponse<RecommendationsResponse>(response);
				if (!response.ok || !data.success) {
					throw new Error(data.message || "No se pudieron cargar las recomendaciones.");
				}

				const recommendations = (data.videos ?? [])
					.filter((item) => !item.videoTipo?.toLowerCase().includes("short"))
					.filter((item) => item.plataforma?.id === youtubePlatform.id
						|| item.plataforma?.nombre.trim().toLowerCase() === "youtube")
					.map((item) => ({
						id: item.id,
						slug: item.slug,
						title: item.titulo,
						artist: item.canal?.nombre || "Canal",
						cover: normalizeMinioUrl(item.thumbnailUrl) ?? item.thumbnailUrl,
						durationSeconds: item.durationSeconds,
						musicable: item.musicable,
						videoType: item.videoTipo,
						manifestUrl: getVideoManifestUrl(item),
					}));
				setRelatedVideos(recommendations);
			} catch (error) {
				if (controller.signal.aborted) return;
				console.error("Error cargando videos recomendados:", error);
				setRelatedError(error instanceof Error ? error.message : "No se pudieron cargar las recomendaciones.");
			} finally {
				if (!controller.signal.aborted) setRelatedLoading(false);
			}
		}

		void loadRecommendations();
		return () => controller.abort();
	}, []);

	useEffect(() => {
		if (listSlug || relatedLoading || !videoId) return;
		if (videoQueue.some((item) => item.id === videoId)) return;
		const current = currentVideo?.id === videoId
			? currentVideo
			: {
				id: videoId,
				title: currentBackendVideo?.title ?? "Video musical",
				artist: currentBackendVideo?.artist ?? "Canal",
				cover: currentBackendVideo?.thumbnailUrl ?? "",
				streamUrl: getLocalStreamUrl(videoId),
				manifestUrl: currentBackendVideo?.manifestUrl,
			};
		const recommendations = relatedVideos
			.filter((item) => item.slug !== videoId)
			.map((item) => ({
				id: item.slug,
				title: item.title,
				artist: item.artist,
				cover: item.cover ?? "",
				streamUrl: getLocalStreamUrl(item.slug),
				manifestUrl: item.manifestUrl,
				musicable: true,
			}));
		setVideoQueue([current, ...recommendations]);
	}, [currentBackendVideo, currentVideo, listSlug, relatedLoading, relatedVideos, setVideoQueue, videoId, videoQueue]);

	const updateWatchUrl = useCallback((nextVideoId: string, queueSlug: string | null, index?: number) => {
		const params = new URLSearchParams({
			v: nextVideoId,
			source: "library",
			autoplay: "1",
		});
		if (queueSlug) {
			params.set("list", queueSlug);
			if (index !== undefined) params.set("index", String(index + 1));
		}
		window.history.pushState(null, "", `/watch?${params.toString()}`);
	}, []);

	const selectVideo = useCallback((nextVideo: MusicVideo) => {
		setCurrentVideo({
			id: nextVideo.slug,
			numericVideoId: nextVideo.id,
			title: nextVideo.title,
			artist: nextVideo.artist,
			cover: nextVideo.cover ?? "",
			streamUrl: getLocalStreamUrl(nextVideo.slug),
			manifestUrl: nextVideo.manifestUrl,
			musicable: true,
			durationSeconds: nextVideo.durationSeconds,
		}, true);
		updateWatchUrl(nextVideo.slug, null);
	}, [setCurrentVideo, updateWatchUrl]);

	const selectPlaylistVideo = useCallback((item: MusicPlaylistVideo, index: number) => {
		if (!listSlug) return;
		setCurrentVideo({
			id: item.videoSlug,
			title: item.titulo,
			artist: item.canalNombre || "Canal",
			cover: normalizeMinioUrl(item.thumbnailUrl) ?? item.thumbnailUrl ?? "",
			streamUrl: getLocalStreamUrl(item.videoSlug),
			manifestUrl: getVideoManifestUrl(item),
			musicable: true,
			durationSeconds: item.duracionSegundos,
		}, true);
		updateWatchUrl(item.videoSlug, listSlug, index);
	}, [listSlug, setCurrentVideo, updateWatchUrl]);

	const handleMobileQueueSelect = useCallback((item: MusicPlaylistVideo, index: number) => {
		if (listSlug) {
			selectPlaylistVideo(item, index);
			return;
		}
		const related = relatedVideos.find((candidate) => candidate.slug === item.videoSlug);
		if (related) selectVideo(related);
	}, [listSlug, relatedVideos, selectPlaylistVideo, selectVideo]);

	const navigateQueueItem = useCallback((result: { video: PlayerVideo; index: number } | null) => {
		if (!result) return;
		const queueSlug = videoQueuePlaylistSlug ?? listSlug;
		updateWatchUrl(result.video.id, queueSlug, result.index);
	}, [listSlug, updateWatchUrl, videoQueuePlaylistSlug]);

	async function shareCurrentVideo() {
		if (!currentVideo) return;
		const shareData = {
			title: currentVideo.title,
			text: currentVideo.artist,
			url: `${window.location.origin}/watch?v=${encodeURIComponent(currentVideo.id)}&source=library`,
		};
		try {
			if (navigator.share) {
				await navigator.share(shareData);
			} else {
				await navigator.clipboard.writeText(shareData.url);
				setMenuMessage("Enlace copiado.");
			}
		} catch (error) {
			if (error instanceof Error && error.name === "AbortError") return;
			console.error("No se pudo compartir el video:", error);
			setMenuMessage("No se pudo compartir el video.");
		}
	}

	function closeActionsMenu(message?: string) {
		setIsActionsMenuOpen(false);
		setMenuMessage(message ?? null);
	}

	function returnHomeWithTransition() {
		const transitionDocument = document as Document & {
			startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> };
		};
		const videoSlot = document.getElementById("watch-video-slot");
		const isMobile = window.matchMedia("(max-width: 639px)").matches;
		if (!transitionDocument.startViewTransition || !videoSlot || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			router.push("/");
			return;
		}

		if (isMobile) document.documentElement.dataset.viewTransitionDirection = "to-home";
		videoSlot.style.viewTransitionName = "watch-video";
		const transition = transitionDocument.startViewTransition(async () => {
			router.push("/");
			await new Promise<void>((resolve) => {
				if (document.querySelector("[data-home-transition-target]")) {
					resolve();
					return;
				}

				const observer = new MutationObserver(() => {
					if (document.querySelector("[data-home-transition-target]")) {
						observer.disconnect();
						window.clearTimeout(timeoutId);
						resolve();
					}
				});
				observer.observe(document.body, { childList: true, subtree: true });
				const timeoutId = window.setTimeout(() => {
					observer.disconnect();
					resolve();
				}, 2000);
			});
		});
		void transition.finished.then(
			() => {
				delete document.documentElement.dataset.viewTransitionDirection;
				videoSlot.style.viewTransitionName = "";
			},
			(error: unknown) => {
				delete document.documentElement.dataset.viewTransitionDirection;
				videoSlot.style.viewTransitionName = "";
				console.error("No se pudo completar la transición al inicio:", error);
			},
		);
	}

	return (
		<div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#030303] px-0 py-0 sm:h-auto sm:min-h-full sm:overflow-visible sm:px-6 sm:py-5 lg:px-8">
			<header className="watch-player-header flex shrink-0 items-center justify-between text-white sm:hidden">
				<button
					type="button"
					onClick={returnHomeWithTransition}
					aria-label="Minimizar reproductor"
					className="watch-player-header-button flex items-center justify-start"
				>
					<ChevronDown className="watch-player-header-icon" />
				</button>
				<span className="text-xs font-medium text-white/70">Reproduciendo</span>
				<button
					type="button"
					onClick={() => setIsActionsMenuOpen((isOpen) => !isOpen)}
					aria-label="Más opciones"
					aria-expanded={isActionsMenuOpen}
					aria-haspopup="menu"
					className="watch-player-header-button flex items-center justify-end text-white/80"
				>
					<MoreVertical className="watch-player-header-icon" />
				</button>
				{isActionsMenuOpen && (
					<>
						<button
							type="button"
							aria-label="Cerrar menú de opciones"
							onClick={() => setIsActionsMenuOpen(false)}
							className="fixed inset-0 z-40 bg-black/40"
						/>
						<div
							role="menu"
							aria-label="Opciones del video"
							className="fixed right-3 top-[calc(env(safe-area-inset-top)+3.5rem)] z-50 max-h-[calc(100dvh-env(safe-area-inset-top)-1rem)] w-[min(18rem,calc(100vw-1.5rem))] overflow-y-auto rounded-lg border border-white/10 bg-[#242424] py-2 shadow-2xl"
						>
							<button
								type="button"
								role="menuitem"
								disabled={!currentVideo}
								onClick={() => {
									if (!currentVideo) return;
									handleLikeCurrentVideo();
									closeActionsMenu();
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<ThumbsUp
									size={19}
									fill={currentVideo && likedVideos.some((item) => item.id === currentVideo.id) ? "currentColor" : "none"}
								/>
								<span>
									{currentVideo && likedVideos.some((item) => item.id === currentVideo.id)
										? "Quitar de Música que te gustó"
										: "Me gusta"}
								</span>
							</button>
							<div className="my-1 border-t border-white/10" />
							<button
								type="button"
								role="menuitem"
								disabled={!currentVideo}
								onClick={() => {
										toggleShuffle();
										if (!isPlaying) togglePlay();
										closeActionsMenu(shuffle ? "Mezcla desactivada." : "Mezcla iniciada.");
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<Radio size={19} />
								<span>{shuffle ? "Desactivar mix" : "Comenzar mix"}</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled={!currentVideo}
								onClick={() => {
										if (!currentVideo) return;
										addVideoToQueue(currentVideo, true);
										closeActionsMenu("Agregado para reproducirse a continuación.");
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<ListEnd size={19} />
								<span>Reproducir a continuación</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled={!currentVideo}
								onClick={() => {
										if (!currentVideo) return;
										addVideoToQueue(currentVideo);
										closeActionsMenu("Agregado a la fila.");
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<ListPlus size={19} />
								<span>Agregar a la fila</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled
								title="La app todavía no cuenta con una operación para agregar videos a una playlist."
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10"
							>
								<BookmarkPlus size={19} />
								<span>Guardar en una playlist (no disponible)</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled={!currentVideo || !videoQueue.some((item) => item.id === currentVideo.id)}
								onClick={() => {
										if (!currentVideo) return;
										removeVideoFromQueue(currentVideo.id);
										closeActionsMenu("Video quitado de la fila.");
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<ListX size={19} />
								<span>Quitar de la fila</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled={!currentVideo}
								onClick={() => {
										void shareCurrentVideo();
										setIsActionsMenuOpen(false);
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<Share2 size={19} />
								<span>Compartir</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled
								title="La denuncia de videos no está disponible todavía."
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white/45"
							>
								<Flag size={19} />
								<span>Denunciar (no disponible)</span>
							</button>
							<button
								type="button"
								role="menuitem"
								disabled
								title="La función Volver a escuchar no está disponible todavía."
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white/45"
							>
								<Pin size={19} />
								<span>Fijar en Volver a escuchar (no disponible)</span>
							</button>
							<div className="my-1 border-t border-white/10" />
							<button
								type="button"
								role="menuitem"
								disabled={videoQueue.length === 0}
								onClick={() => {
										clearVideoQueue();
										closeActionsMenu("Fila descartada.");
								}}
								className="flex w-full items-center gap-4 px-4 py-3 text-left text-sm text-white transition-colors hover:bg-white/10 disabled:opacity-50"
							>
								<Trash2 size={19} />
								<span>Descartar fila</span>
							</button>
						</div>
					</>
				)}
			</header>
			{menuMessage && (
				<p role="status" className="fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-[#303030] px-4 py-2 text-sm text-white shadow-xl sm:hidden">
					{menuMessage}
				</p>
			)}
			<div className="watch-player-layout mx-auto flex min-h-0 w-full max-w-[1700px] flex-1 flex-col items-stretch gap-0 sm:grid sm:flex-none sm:items-start sm:gap-6 xl:grid-cols-[minmax(0,1.65fr)_minmax(340px,0.95fr)]">
				<section className="watch-player-media flex min-h-0 min-w-0 flex-1 items-center justify-center self-stretch xl:sticky xl:top-0 xl:min-h-[calc(100dvh-136px)] xl:items-center sm:min-h-0 sm:flex-initial sm:items-start sm:self-start">
					<div className="mx-auto flex max-h-full w-full items-center justify-center sm:block">
						<div
							id="watch-video-slot"
							data-watch-transition-target={transitionFromHome ? "" : undefined}
							style={{ viewTransitionName: transitionFromHome ? "watch-video" : "none", aspectRatio: "16 / 9" }}
							className={`watch-player-frame relative mx-auto overflow-hidden bg-black${transitionFromHome ? " watch-route-enter" : ""}`}
						>
							{playbackError && (
								<div role="alert" className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 px-6 text-center text-sm text-red-300">
									{playbackError}
								</div>
							)}
							{!currentBackendVideo && videoId ? (
								<div role={backendError ? "alert" : "status"} className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-[var(--text-secondary)]">
									{backendError ?? "Cargando video de tu biblioteca..."}
								</div>
							) : null}
						</div>
					</div>
				</section>

				<section aria-label="Controles del reproductor" className="watch-player-controls shrink-0 sm:hidden">
					<h1 className="watch-player-title line-clamp-2 font-bold leading-tight text-white">{video.title}</h1>
					<p className="watch-player-artist truncate text-white/65">{video.artist}</p>
					<div className="watch-player-progress">
						<input
							type="range"
							min={0}
							max={mobileDuration || 1}
							step={1}
							value={Math.min(mobileProgress, mobileDuration || 1)}
							onChange={(event) => {
								const nextTime = Number(event.target.value);
								setMobileProgress(nextTime);
								if (videoElementRef.current) videoElementRef.current.currentTime = nextTime;
							}}
							aria-label="Posición de reproducción"
							className="w-full cursor-pointer accent-white"
							style={{
								background: `linear-gradient(to right, white ${mobileDuration > 0 ? (mobileProgress / mobileDuration) * 100 : 0}%, #555 ${mobileDuration > 0 ? (mobileProgress / mobileDuration) * 100 : 0}%)`,
							}}
						/>
						<div className="watch-player-times flex justify-between tabular-nums text-white/55">
							<span>{formatDuration(mobileProgress)}</span>
							<span>{formatDuration(mobileDuration)}</span>
						</div>
					</div>
					<div className="watch-player-transport flex items-center justify-between text-white">
						<button
							type="button"
							onClick={toggleShuffle}
							aria-label="Alternar reproducción aleatoria"
							aria-pressed={shuffle}
							className={`watch-player-transport-button ${shuffle ? "text-[var(--accent)]" : "text-white/80"}`}
						>
							<Shuffle className="watch-player-transport-icon" />
						</button>
						<button
							type="button"
							onClick={() => navigateQueueItem(prevVideo())}
							disabled={!currentVideo || videoQueue.length === 0}
							aria-label="Video anterior"
							className="watch-player-transport-button disabled:opacity-30"
						>
							<SkipBack className="watch-player-skip-icon" fill="currentColor" />
						</button>
						<button
							type="button"
							onClick={togglePlay}
							disabled={!currentVideo}
							aria-label={isPlaying ? "Pausar" : "Reproducir"}
							className="watch-player-play-button flex items-center justify-center rounded-full bg-white text-black disabled:opacity-50"
						>
							{isPlaying
								? <Pause className="watch-player-play-icon" fill="currentColor" />
								: <Play className="watch-player-play-icon ml-1" fill="currentColor" />}
						</button>
						<button
							type="button"
							onClick={() => navigateQueueItem(nextVideo())}
							disabled={videoQueue.length === 0}
							aria-label="Siguiente video"
							className="watch-player-transport-button disabled:opacity-30"
						>
							<SkipForward className="watch-player-skip-icon" fill="currentColor" />
						</button>
						<button
							type="button"
							onClick={cycleRepeat}
							aria-label={`Repetición: ${repeat}`}
							aria-pressed={repeat !== "off"}
							className={`watch-player-transport-button ${repeat !== "off" ? "text-[var(--accent)]" : "text-white/80"}`}
						>
							<Repeat className="watch-player-transport-icon" />
						</button>
					</div>
				</section>

				<nav
					aria-label="Navegación del reproductor"
					className="watch-player-bottom-nav relative z-30 grid grid-cols-4 shrink-0 border-t border-white/10 bg-[#090909] pb-[env(safe-area-inset-bottom)] sm:hidden"
				>
					{([
						["queue", "A continuación"],
						["lyrics", "Letra"],
						["comments", "Comentarios"],
						["similar", "Similares"],
					] as const).map(([tab, label]) => (
						<button
							key={tab}
							type="button"
							aria-haspopup="dialog"
							aria-expanded={isVideoMiniPlayer && mobileTab === tab}
							onClick={() => openQueueSheet(tab)}
							className={`watch-player-bottom-tab flex min-w-0 items-center justify-center border-t-2 text-xs font-semibold text-center transition-colors ${
								isVideoMiniPlayer && mobileTab === tab
									? "border-white text-white"
									: "border-transparent text-white/55 hover:text-white"
							}`}
						>
							{label}
						</button>
					))}
				</nav>

				{isVideoMiniPlayer && (
					<button
						type="button"
						aria-label="Cerrar panel"
						onClick={closeQueueSheet}
						className="fixed inset-0 z-40 bg-black/45 sm:hidden"
					/>
				)}

				{isVideoMiniPlayer && (
					<header className="watch-mini-player-header fixed inset-x-0 top-0 z-50 flex items-center gap-3 bg-[#090909] px-3 sm:hidden">
						<div
							id="watch-sheet-video-slot"
							className="relative aspect-video w-[clamp(3.5rem,16vw,5rem)] shrink-0 overflow-hidden rounded bg-black"
							aria-label="Video actual en reproducción"
						/>
						<div className="min-w-0 flex-1">
							<p className="truncate text-sm font-semibold text-white">{video.title}</p>
							<p className="truncate text-xs text-white/55">{video.artist}</p>
						</div>
						<button
							type="button"
							onClick={togglePlay}
							aria-label={isPlaying ? "Pausar video" : "Reproducir video"}
							className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10"
						>
							{isPlaying
								? <Pause size={21} fill="currentColor" />
								: <Play size={21} fill="currentColor" />}
						</button>
						<button
							type="button"
							onClick={() => navigateQueueItem(nextVideo())}
							disabled={videoQueue.length === 0}
							aria-label="Siguiente video"
							className="flex h-10 w-10 shrink-0 items-center justify-center text-white disabled:opacity-30"
						>
							<SkipForward size={21} fill="currentColor" />
						</button>
					</header>
				)}

				<section
					role="dialog"
					aria-modal="true"
					aria-label={mobileTab === "queue" ? "A continuación" : mobileTab === "similar" ? "Videos similares" : mobileTab === "lyrics" ? "Letra" : "Comentarios"}
					aria-hidden={!isVideoMiniPlayer}
					inert={!isVideoMiniPlayer}
					className={`fixed inset-x-0 z-50 flex flex-col overflow-hidden rounded-t-2xl bg-[#202020] pb-[env(safe-area-inset-bottom)] shadow-2xl sm:hidden ${
						isVideoMiniPlayer ? "" : "translate-y-full pointer-events-none"
					}`}
					style={{
						bottom: 0,
						height: "calc(var(--app-viewport-height, 100dvh) - env(safe-area-inset-top) - var(--watch-mini-player-height))",
						maxHeight: "calc(var(--app-viewport-height, 100dvh) - env(safe-area-inset-top) - var(--watch-mini-player-height))",
						transform: isVideoMiniPlayer ? `translateY(${sheetDragOffset}px)` : undefined,
						transition: isSheetDragging ? "none" : "transform 300ms ease-out",
					}}
				>
					<div
						className="flex shrink-0 touch-none items-center justify-center py-2"
						onPointerDown={(event) => {
							sheetDragStartY.current = event.clientY;
							setSheetDragOffset(0);
							setIsSheetDragging(true);
							setVideoMiniDragging(true);
							event.currentTarget.setPointerCapture(event.pointerId);
						}}
						onPointerMove={(event) => {
							if (sheetDragStartY.current === null) return;
							const deltaY = Math.max(0, event.clientY - sheetDragStartY.current);
							setSheetDragOffset(deltaY);
							setVideoMiniProgress(1 - Math.min(deltaY / 220, 1));
						}}
						onPointerUp={(event) => {
							const startY = sheetDragStartY.current;
							sheetDragStartY.current = null;
							setIsSheetDragging(false);
							setVideoMiniDragging(false);
							if (startY === null) return;
							const deltaY = event.clientY - startY;
							if (deltaY > 110) {
								closeQueueSheet();
							} else {
								setSheetDragOffset(0);
								setVideoMiniProgress(1);
							}
						}}
						onPointerCancel={() => {
							sheetDragStartY.current = null;
							setIsSheetDragging(false);
							setVideoMiniDragging(false);
							setSheetDragOffset(0);
							setVideoMiniProgress(1);
						}}
					>
						<span className="h-1 w-9 rounded-full bg-white/35" />
					</div>
					<div className="flex shrink-0 items-center border-b border-white/10">
						<div role="tablist" aria-label="Panel del reproductor" className="scrollbar-hide flex min-w-0 flex-1 overflow-x-auto">
							{([
								["queue", "A continuación"],
								["lyrics", "Letra"],
								["comments", "Comentarios"],
								["similar", "Similares"],
							] as const).map(([tab, label]) => (
								<button
									key={tab}
									type="button"
									role="tab"
									aria-selected={mobileTab === tab}
									onClick={() => setMobileTab(tab)}
									className={`shrink-0 border-b-2 px-4 py-3 text-xs font-semibold transition-colors ${
										mobileTab === tab ? "border-white text-white" : "border-transparent text-white/50 hover:text-white"
									}`}
								>
									{label}
								</button>
							))}
						</div>
						<button
							type="button"
							onClick={closeQueueSheet}
							aria-label="Minimizar panel"
							className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/65 hover:bg-white/10 hover:text-white"
						>
							<X size={18} />
						</button>
					</div>

					{mobileTab === "queue" && (
						<div className="flex min-h-0 flex-1 flex-col">
							<div className="flex shrink-0 items-center justify-between gap-3 px-4 py-4">
								<div className="min-w-0">
									<p className="text-[11px] text-white/50">Reproduciendo desde</p>
									<p className="mt-1 truncate text-sm font-semibold text-white">
										{displayedPlaylistTitle || "Videos recomendados"}
									</p>
								</div>
								{listSlug && listSlug !== "liked" && (
									<span className="shrink-0 rounded-full border border-white/15 px-3 py-1.5 text-xs font-medium text-white/75">
										Guardada
									</span>
								)}
							</div>
							<div className="scrollbar-hide flex shrink-0 gap-2 overflow-x-auto px-4 pb-4">
								{([
									["all", "Todo"],
									["known", "Canciones conocidas"],
									["discover", "Canciones por descubrir"],
								] as const).map(([filter, label]) => (
									<button
										key={filter}
										type="button"
										aria-pressed={queueFilter === filter}
										onClick={() => setQueueFilter(filter)}
										className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-medium transition-colors ${
											queueFilter === filter ? "bg-white text-black" : "bg-white/10 text-white hover:bg-white/15"
										}`}
									>
										{label}
									</button>
								))}
							</div>
							{listSlug !== "liked" && listSlug && loadedPlaylistSlug !== listSlug ? (
								<p className="min-h-0 flex-1 overflow-y-auto px-4 py-8 text-center text-sm text-white/55">
									Cargando canciones de la playlist...
								</p>
							) : listSlug !== "liked" && playlistError ? (
								<div className="min-h-0 flex-1 overflow-y-auto"><PlaylistLoadError error={playlistError} /></div>
							) : filteredQueueVideos.length === 0 ? (
								<p className="min-h-0 flex-1 overflow-y-auto px-4 py-8 text-center text-sm text-white/55">
									{relatedLoading ? "Cargando canciones..." : "No hay canciones en este filtro."}
								</p>
							) : (
								<div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 pb-3">
									{filteredQueueVideos.map((item, index) => (
										<PlaylistVideoRow
											key={`${item.videoSlug}-${index}`}
											item={item}
											index={mobileQueueVideos.findIndex((entry) => entry.videoSlug === item.videoSlug)}
											isActive={item.videoSlug === videoId}
											variant="mobile"
											onSelect={handleMobileQueueSelect}
										/>
									))}
								</div>
							)}
						</div>
					)}
					{mobileTab === "lyrics" && (
						<div role="tabpanel" className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 text-center">
							<Subtitles size={24} className="text-white/45" />
							<p className="mt-3 text-sm font-semibold text-white/80">Letra no disponible</p>
							<p className="mt-1 text-xs text-white/50">No encontramos la letra de este video.</p>
						</div>
					)}
					{mobileTab === "comments" && (
						<div role="tabpanel" className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 text-center">
							<MessageCircle size={24} className="text-white/45" />
							<p className="mt-3 text-sm font-semibold text-white/80">Comentarios no disponibles</p>
							<p className="mt-1 text-xs text-white/50">Los comentarios todavía no están habilitados.</p>
						</div>
					)}
					{mobileTab === "similar" && (
						<div role="tabpanel" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain px-2 py-3">
							{relatedLoading ? (
								<p className="px-3 py-6 text-sm text-white/55">Cargando videos similares...</p>
							) : relatedError ? (
								<p role="alert" className="px-3 py-6 text-sm text-red-300">{relatedError}</p>
							) : relatedVideos.filter((item) => item.slug !== videoId).map((item) => (
								<button
									key={item.slug}
									type="button"
									onClick={() => selectVideo(item)}
									className="flex w-full items-center gap-3 rounded-sm px-3 py-2.5 text-left transition-colors hover:bg-white/[0.06]"
								>
									<div className="relative aspect-video w-[clamp(3.25rem,16vw,5rem)] shrink-0 overflow-hidden bg-white/10">
										{item.cover && <Image src={item.cover} alt="" fill sizes="68px" unoptimized className="object-cover" />}
									</div>
									<span className="min-w-0 flex-1">
										<span className="block truncate text-xs font-semibold text-white">{item.title}</span>
										<span className="mt-1 block truncate text-xs text-white/55">{item.artist}</span>
									</span>
									<Clock3 size={14} className="shrink-0 text-white/45" />
								</button>
							))}
						</div>
					)}
				</section>

				<aside className="hidden min-w-0 self-stretch px-3 pb-5 sm:block sm:px-0 sm:pb-0 xl:max-h-[calc(100dvh-180px)] xl:overflow-y-auto">
					{listSlug && (
						<>
							<h2 className="sticky top-0 z-10 border-b border-white/10 bg-[#030303] py-3 text-xs font-bold uppercase tracking-wide">
								{displayedPlaylistTitle || "Playlist"}
							</h2>
							<div className="py-2">
									{listSlug !== "liked" && loadedPlaylistSlug !== listSlug ? (
									<p className="px-2 py-6 text-sm text-[var(--text-secondary)]">Cargando videos de la playlist...</p>
								) : listSlug !== "liked" && playlistError ? (
									<PlaylistLoadError error={playlistError} />
									) : displayedPlaylistVideos.length === 0 ? (
									<p className="px-2 py-6 text-sm text-[var(--text-secondary)]">Esta playlist no tiene videos.</p>
									) : displayedPlaylistVideos.map((item, index) => (
										<PlaylistVideoRow
											key={`${item.videoSlug}-${index}`}
											item={item}
											index={index}
											isActive={item.videoSlug === videoId}
											variant="desktop"
											onSelect={selectPlaylistVideo}
										/>
									))}
							</div>
							<h2 className="border-b border-white/10 py-3 text-xs font-bold uppercase tracking-wide">
								Videos recomendados
							</h2>
						</>
					)}
					{!listSlug && (
						<h2 className="sticky top-0 z-10 border-b border-white/10 bg-[#030303] py-3 text-xs font-bold uppercase tracking-wide">
							A continuación
						</h2>
					)}
					<div className="py-2">
						{relatedLoading ? (
							<p className="px-2 py-6 text-sm text-[var(--text-secondary)]">Cargando recomendaciones...</p>
						) : relatedError ? (
							<p role="alert" className="px-2 py-6 text-sm text-red-300">{relatedError}</p>
						) : relatedVideos.filter((item) => item.slug !== video.videoId).length === 0 ? (
							<p className="px-2 py-6 text-sm text-[var(--text-secondary)]">No hay más videos recomendados.</p>
						) : relatedVideos.filter((item) => item.slug !== video.videoId).map((item) => {
							const isActive = item.slug === video.videoId;
							return (
								<button
									key={item.slug}
									onClick={() => selectVideo(item)}
									aria-current={isActive ? "true" : undefined}
									className={`group flex w-full items-center gap-3 border-b border-white/5 px-2 py-2 text-left transition-colors hover:bg-white/5 ${isActive ? "bg-white/5" : ""}`}
								>
									<div className="relative aspect-video w-28 shrink-0 overflow-hidden bg-[#181818] sm:w-36">
										{item.cover && <Image src={item.cover} alt="" fill sizes="144px" unoptimized className="object-cover" />}
										<div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/25">
											<Play size={20} fill="white" className="text-white opacity-0 transition-opacity group-hover:opacity-100" />
										</div>
										<span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px]">
											{Math.floor(item.durationSeconds / 60)}:{String(item.durationSeconds % 60).padStart(2, "0")}
										</span>
									</div>
									<span className="min-w-0 flex-1">
										<span className="block line-clamp-2 text-sm font-medium text-white">{item.title}</span>
										<span className="mt-1 block truncate text-xs text-[var(--text-secondary)]">{item.artist}</span>
									</span>
								</button>
							);
						})}
					</div>
				</aside>
			</div>
		</div>
	);
}

export default function WatchClient({ transitionFromHome }: { transitionFromHome: boolean }) {
	return (
		<Suspense fallback={<div className="p-8 text-sm text-[var(--text-secondary)]">Cargando reproductor...</div>}>
			<WatchContent transitionFromHome={transitionFromHome} />
		</Suspense>
	);
}