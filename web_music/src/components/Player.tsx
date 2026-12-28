"use client";

import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type CSSProperties,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
	Play,
	Pause,
	SkipBack,
	SkipForward,
	Volume2,
	VolumeX,
	ThumbsUp,
	ThumbsDown,
	MoreHorizontal,
	ChevronUp,
	ChevronDown,
	Shuffle,
	Repeat,
	PictureInPicture2,
	Eye,
	Sparkles,
	RotateCcw,
	RotateCw,
	X,
} from "lucide-react";
import Image from "next/image";
import { usePlayer, type PlayerVideo } from "@/context/PlayerContext";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { getSelectedChannelId } from "@/lib/playlist-service";
import {
	clearCinematicLighting,
	createCinematicLightingGeometry,
	syncCinematicLighting,
} from "@/lib/cinematic-lighting";

function formatTime(seconds: number) {
	const m = Math.floor(seconds / 60);
	const s = Math.floor(seconds % 60);
	return `${m}:${s.toString().padStart(2, "0")}`;
}

interface MusicVideoMetadataResponse {
	success: boolean;
	data?: {
		video?: {
			id?: number;
		};
	};
	message?: string;
}

interface HistoryPlaybackSession {
	videoId: string;
	track: PlayerVideo;
	started: boolean;
	lastRegisteredSecond: number;
	lastRequestKey: string | null;
	pendingRequests: Set<string>;
	contextPromise: Promise<{ channelId: number; numericVideoId: number } | null> | null;
}

interface MediaSessionCommands {
	play: () => void;
	pause: () => void;
	stop: () => void;
	nexttrack: () => void;
	previoustrack: () => void;
	seekbackward: (seekOffset?: number) => void;
	seekforward: (seekOffset?: number) => void;
	seekto: (seekTime?: number) => void;
}

type CinematicMode = "segmentado" | "anillo" | "pegado";

interface CinematicColors {
	left: string;
	right: string;
	top: string;
	bottom: string;
	topLeft: string;
	topRight: string;
	bottomLeft: string;
	bottomRight: string;
}

type CinematicSide = "top" | "right" | "bottom" | "left";
type CinematicSamplePoint = { side: CinematicSide; x: number; y: number };

const CINEMATIC_SAMPLE_INTERVAL_MS = 90;
const CINEMATIC_SAMPLE_POINT_DISTANCE_PX = 110;
const CINEMATIC_SAMPLE_EDGE_INSET_PX = 20;
const CINEMATIC_SAMPLE_WINDOW_PX = 18;

const INITIAL_CINEMATIC_COLORS: CinematicColors = {
	left: "rgb(36, 36, 36)",
	right: "rgb(44, 44, 44)",
	top: "rgb(42, 42, 42)",
	bottom: "rgb(38, 38, 38)",
	topLeft: "rgb(39, 39, 39)",
	topRight: "rgb(41, 41, 41)",
	bottomLeft: "rgb(37, 37, 37)",
	bottomRight: "rgb(39, 39, 39)",
};

const CINEMATIC_MODES: Array<{ id: CinematicMode; label: string }> = [
	{ id: "segmentado", label: "Difuminado" },
	{ id: "anillo", label: "Anillo" },
	{ id: "pegado", label: "Pegado al marco" },
];

function colorToRgba(color: string, alpha: number) {
	const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
	if (!match) return `rgba(36, 36, 36, ${alpha})`;
	return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})`;
}

function getEvenPositions(length: number, inset: number, distance: number) {
	const safeLength = Math.max(1, length);
	const safeInset = Math.max(0, Math.min(inset, Math.floor(safeLength / 2) - 1));
	const start = safeInset;
	const end = safeLength - safeInset;
	const usable = Math.max(0, end - start);
	if (usable <= 1) return [safeLength / 2];

	const count = Math.max(2, Math.floor(usable / Math.max(8, distance)) + 1);
	const step = usable / (count - 1);
	return Array.from({ length: count }, (_, index) => start + index * step);
}

function buildCinematicSamplePoints(videoWidth: number, videoHeight: number): CinematicSamplePoint[] {
	const xs = getEvenPositions(videoWidth, CINEMATIC_SAMPLE_EDGE_INSET_PX, CINEMATIC_SAMPLE_POINT_DISTANCE_PX);
	const ys = getEvenPositions(videoHeight, CINEMATIC_SAMPLE_EDGE_INSET_PX, CINEMATIC_SAMPLE_POINT_DISTANCE_PX);
	const points: CinematicSamplePoint[] = [];

	xs.forEach((x) => points.push({ side: "top", x, y: ys[0] }));
	for (let index = 1; index < ys.length - 1; index += 1) {
		points.push({ side: "right", x: xs[xs.length - 1], y: ys[index] });
	}
	xs.slice().reverse().forEach((x) => points.push({ side: "bottom", x, y: ys[ys.length - 1] }));
	for (let index = ys.length - 2; index > 0; index -= 1) {
		points.push({ side: "left", x: xs[0], y: ys[index] });
	}
	return points;
}

function colorToRgb(color: string) {
	const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
	if (!match) return { red: 40, green: 40, blue: 40 };
	return { red: Number(match[1]), green: Number(match[2]), blue: Number(match[3]) };
}

function rgbToString(red: number, green: number, blue: number) {
	return `rgb(${Math.round(red)}, ${Math.round(green)}, ${Math.round(blue)})`;
}

function mixColors(first: string, second: string) {
	const a = colorToRgb(first);
	const b = colorToRgb(second);
	return rgbToString((a.red + b.red) / 2, (a.green + b.green) / 2, (a.blue + b.blue) / 2);
}

const MEDIA_ARTWORK_FALLBACK = "/f4ce6b8ff808408fb9909f6fb8f61cd9.png";
const mediaArtworkCache = new Map<string, Promise<MediaImage>>();

function getMediaImageType(url: URL) {
	const extension = url.pathname.split(".").pop()?.toLowerCase();
	switch (extension) {
		case "avif": return "image/avif";
		case "gif": return "image/gif";
		case "jpeg":
		case "jpg": return "image/jpeg";
		case "png": return "image/png";
		case "svg": return "image/svg+xml";
		case "webp": return "image/webp";
		default: return undefined;
	}
}

function loadMediaArtwork(source: string): Promise<MediaImage> {
	let absoluteUrl: URL;
	try {
		absoluteUrl = new URL(source, window.location.origin);
		if (absoluteUrl.protocol !== "http:" && absoluteUrl.protocol !== "https:") {
			return Promise.reject(new Error("La carátula debe utilizar HTTP o HTTPS."));
		}
	} catch (error) {
		return Promise.reject(error);
	}

	const src = absoluteUrl.toString();
	const cachedArtwork = mediaArtworkCache.get(src);
	if (cachedArtwork) return cachedArtwork;

	const artworkPromise = new Promise<MediaImage>((resolve, reject) => {
		const image = new window.Image();
		const timeoutId = window.setTimeout(
			() => reject(new Error("La carátula tardó demasiado en cargarse.")),
			10_000,
		);
		image.onload = () => {
			window.clearTimeout(timeoutId);
			if (!image.naturalWidth || !image.naturalHeight) {
				reject(new Error("La carátula no contiene dimensiones válidas."));
				return;
			}
			resolve({
				src,
				sizes: `${image.naturalWidth}x${image.naturalHeight}`,
				type: getMediaImageType(absoluteUrl),
			});
		};
		image.onerror = () => {
			window.clearTimeout(timeoutId);
			reject(new Error("No se pudo cargar la carátula multimedia."));
		};
		image.src = src;
	});

	mediaArtworkCache.set(src, artworkPromise);
	void artworkPromise.catch(() => mediaArtworkCache.delete(src));
	return artworkPromise;
}

export default function Player() {
	const pathname = usePathname();
	const router = useRouter();
	const {
		currentSong,
		currentVideo,
		audioElement,
		likedVideos,
		isPlaying,
		volume,
		progress,
		duration,
		togglePlay,
		setVolume,
		seekTo,
		nextSong,
		prevSong,
		toggleExpanded,
		toggleLikedVideo,
		toggleShuffle,
		cycleRepeat,
		shuffle,
		repeat,
		setCurrentVideo,
		videoQueue,
		videoQueueIndex,
		videoQueuePlaylistSlug,
		nextVideo,
		prevVideo,
		videoElementRef,
		videoFrameReady,
		isVideoMiniPlayer,
		videoMiniProgress,
		isVideoMiniDragging,
	} = usePlayer();

	const activeTrack = currentVideo ?? currentSong;
	const mediaTrack = currentVideo ?? (currentSong?.audioUrl ? currentSong : null);
	const historyTrackRef = useRef<PlayerVideo | null>(currentVideo);
	const [videoProgress, setVideoProgress] = useState(0);
	const [videoDuration, setVideoDuration] = useState(0);
	const [videoIsPlaying, setVideoIsPlaying] = useState(false);
	const [videoRotationState, setVideoRotationState] = useState<{ videoId: string; degrees: number } | null>(null);
	const [videoSize, setVideoSize] = useState({ width: 0, height: 0 });
	const [isPictureInPicture, setIsPictureInPicture] = useState(false);
	const [autoPictureInPicture, setAutoPictureInPicture] = useState(false);
	const [pictureInPictureMessage, setPictureInPictureMessage] = useState<string | null>(null);
	const autoPictureInPictureOpenedRef = useRef(false);
	const pictureInPictureTransitionRef = useRef(false);
	const [isWideScreen, setIsWideScreen] = useState(false);
	const [cinematicEnabled, setCinematicEnabled] = useState(false);
	const [cinematicMode, setCinematicMode] = useState<CinematicMode>("anillo");
	const [cinematicColors, setCinematicColors] = useState(INITIAL_CINEMATIC_COLORS);
	const [isCinematicMenuOpen, setIsCinematicMenuOpen] = useState(false);
	const [cinematicError, setCinematicError] = useState<string | null>(null);
	const [isVolumeControlsOpen, setIsVolumeControlsOpen] = useState(false);
	const playerBarRef = useRef<HTMLDivElement | null>(null);
	const cinematicCanvasRef = useRef<HTMLCanvasElement | null>(null);
	const cinematicSamplePointsRef = useRef<CinematicSamplePoint[]>([]);
	const cinematicSourceSizeRef = useRef({ width: 0, height: 0 });
	const cinematicErrorLoggedRef = useRef(false);
	const historyPlaybackSessionRef = useRef<HistoryPlaybackSession | null>(null);
	const mediaSessionTrackRef = useRef(activeTrack);
	const mediaSessionVideoRef = useRef(currentVideo);
	const mediaMetadataRequestRef = useRef(0);
	const mediaMetadataSignatureRef = useRef<string | null>(null);
	const mediaSessionCommandsRef = useRef<MediaSessionCommands | null>(null);
	const [fullVideoBounds, setFullVideoBounds] = useState<DOMRectReadOnly | null>(null);
	const [sheetVideoBounds, setSheetVideoBounds] = useState<DOMRectReadOnly | null>(null);
	const [miniVideoBounds, setMiniVideoBounds] = useState<DOMRectReadOnly | null>(null);
	const [isMobileScreen, setIsMobileScreen] = useState(false);
	const [thumbnailDimensions, setThumbnailDimensions] = useState<{ cover: string; ratio: number } | null>(null);
	const isFullPlayer = pathname === "/watch" && !!currentVideo;
	const miniTransitionProgress = isVideoMiniPlayer ? videoMiniProgress : 0;

	useEffect(() => {
		if (!isVolumeControlsOpen) return;

		const closeOnPointerDown = (event: PointerEvent) => {
			if (event.target instanceof Node && !playerBarRef.current?.contains(event.target)) {
				setIsVolumeControlsOpen(false);
			}
		};
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape") setIsVolumeControlsOpen(false);
		};

		document.addEventListener("pointerdown", closeOnPointerDown);
		window.addEventListener("keydown", closeOnEscape);
		return () => {
			document.removeEventListener("pointerdown", closeOnPointerDown);
			window.removeEventListener("keydown", closeOnEscape);
		};
	}, [isVolumeControlsOpen]);
	useLayoutEffect(() => {
		historyTrackRef.current = currentVideo;
	}, [currentVideo]);
	const videoRotation = videoRotationState && currentVideo && videoRotationState.videoId === currentVideo.id
		? videoRotationState.degrees
		: 0;
	const videoRotationScale = videoRotation % 180 === 0 || !videoSize.width || !videoSize.height
		? 1
		: Math.min(videoSize.width / videoSize.height, videoSize.height / videoSize.width);

	useEffect(() => {
		const video = videoElementRef.current;
		if (!video) return;

		const updateVideoSize = () => {
			setVideoSize({ width: video.offsetWidth, height: video.offsetHeight });
		};
		updateVideoSize();
		const observer = new ResizeObserver(updateVideoSize);
		observer.observe(video);
		window.addEventListener("resize", updateVideoSize);
		return () => {
			observer.disconnect();
			window.removeEventListener("resize", updateVideoSize);
		};
	}, [currentVideo, isFullPlayer, videoElementRef]);

	useEffect(() => {
		const mobileQuery = window.matchMedia("(max-width: 639px)");
		const updateViewport = () => setIsMobileScreen(mobileQuery.matches);
		const frame = requestAnimationFrame(updateViewport);
		mobileQuery.addEventListener("change", updateViewport);
		return () => {
			cancelAnimationFrame(frame);
			mobileQuery.removeEventListener("change", updateViewport);
		};
	}, []);

	useEffect(() => {
		const wideScreenQuery = window.matchMedia("(min-width: 1024px)");
		const updateWideScreen = () => setIsWideScreen(wideScreenQuery.matches);
		updateWideScreen();
		wideScreenQuery.addEventListener("change", updateWideScreen);
		return () => wideScreenQuery.removeEventListener("change", updateWideScreen);
	}, []);

	useEffect(() => {
		const isCinematicLightVisible = cinematicEnabled && isFullPlayer && isWideScreen;
		document.documentElement.classList.toggle("cinematic-light-active", isCinematicLightVisible);
		return () => document.documentElement.classList.remove("cinematic-light-active");
	}, [cinematicEnabled, isFullPlayer, isWideScreen]);

	useEffect(() => {
		if (!cinematicEnabled || !isFullPlayer || !currentVideo || !isWideScreen) {
			cinematicErrorLoggedRef.current = false;
			return;
		}

		const video = videoElementRef.current;
		if (!video) return;
		const canvas = cinematicCanvasRef.current ?? document.createElement("canvas");
		cinematicCanvasRef.current = canvas;
		const context = canvas.getContext("2d", { willReadFrequently: true });
		if (!context) {
			setCinematicError("No se pudo iniciar el muestreo de color del video.");
			return;
		}

		const sampleFrame = () => {
			if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth || !video.videoHeight) return;
			try {
				if (
					cinematicSourceSizeRef.current.width !== video.videoWidth
					|| cinematicSourceSizeRef.current.height !== video.videoHeight
				) {
					cinematicSourceSizeRef.current = { width: video.videoWidth, height: video.videoHeight };
					cinematicSamplePointsRef.current = buildCinematicSamplePoints(video.videoWidth, video.videoHeight);
				}

				canvas.width = 128;
				canvas.height = Math.max(24, Math.round((video.videoHeight / video.videoWidth) * canvas.width));
				context.drawImage(video, 0, 0, canvas.width, canvas.height);
				const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
				const scaleX = (width - 1) / Math.max(1, video.videoWidth - 1);
				const scaleY = (height - 1) / Math.max(1, video.videoHeight - 1);
				const radius = Math.max(1, Math.round((CINEMATIC_SAMPLE_WINDOW_PX / video.videoWidth) * width));
				const pointsWithColors = cinematicSamplePointsRef.current.map((point) => {
					const centerX = Math.max(0, Math.min(width - 1, Math.round(point.x * scaleX)));
					const centerY = Math.max(0, Math.min(height - 1, Math.round(point.y * scaleY)));
					const xStart = Math.max(0, centerX - radius);
					const xEnd = Math.min(width - 1, centerX + radius);
					const yStart = Math.max(0, centerY - radius);
					const yEnd = Math.min(height - 1, centerY + radius);
					let red = 0;
					let green = 0;
					let blue = 0;
					let count = 0;

					for (let y = yStart; y <= yEnd; y += 1) {
						for (let x = xStart; x <= xEnd; x += 1) {
							const index = (y * width + x) * 4;
							red += data[index];
							green += data[index + 1];
							blue += data[index + 2];
							count += 1;
						}
					}

					return {
						...point,
						color: count > 0 ? rgbToString(red / count, green / count, blue / count) : "rgb(40, 40, 40)",
					};
				});
				const averageSide = (side: CinematicSide) => {
					const colors = pointsWithColors
						.filter((point) => point.side === side)
						.map((point) => colorToRgb(point.color));
					if (colors.length === 0) return "rgb(40, 40, 40)";
					return rgbToString(
						colors.reduce((sum, color) => sum + color.red, 0) / colors.length,
						colors.reduce((sum, color) => sum + color.green, 0) / colors.length,
						colors.reduce((sum, color) => sum + color.blue, 0) / colors.length,
					);
				};
				const sideColors = {
					left: averageSide("left"),
					right: averageSide("right"),
					top: averageSide("top"),
					bottom: averageSide("bottom"),
				};
				setCinematicColors({
					...sideColors,
					topLeft: mixColors(sideColors.top, sideColors.left),
					topRight: mixColors(sideColors.top, sideColors.right),
					bottomLeft: mixColors(sideColors.bottom, sideColors.left),
					bottomRight: mixColors(sideColors.bottom, sideColors.right),
				});
				setCinematicError(null);
			} catch (error) {
				if (!cinematicErrorLoggedRef.current) {
					console.warn("No se pudo muestrear el color del video para la iluminación cinematográfica:", error);
					cinematicErrorLoggedRef.current = true;
				}
				setCinematicError("El origen del video no permite analizar sus colores.");
			}
		};

		sampleFrame();
		const intervalId = window.setInterval(sampleFrame, CINEMATIC_SAMPLE_INTERVAL_MS);
		return () => window.clearInterval(intervalId);
	}, [cinematicEnabled, currentVideo, isFullPlayer, isWideScreen, videoElementRef]);

	useEffect(() => {
		if (pathname === "/playlist") return;
		if (!cinematicEnabled || !isFullPlayer || !currentVideo || !isWideScreen) {
			clearCinematicLighting();
			return;
		}

		syncCinematicLighting({
			enabled: true,
			mode: cinematicMode,
			centerColor: mixColors(cinematicColors.left, cinematicColors.right),
			leftColor: cinematicColors.left,
			rightColor: cinematicColors.right,
			topColor: cinematicColors.top,
			bottomColor: cinematicColors.bottom,
			topLeftColor: cinematicColors.topLeft,
			topRightColor: cinematicColors.topRight,
			bottomLeftColor: cinematicColors.bottomLeft,
			bottomRightColor: cinematicColors.bottomRight,
			geometry: fullVideoBounds
				? createCinematicLightingGeometry(
					fullVideoBounds,
					Math.round(Math.min(fullVideoBounds.width, fullVideoBounds.height) * 0.1),
					Math.max(
						24,
						Math.round(Math.min(fullVideoBounds.width, fullVideoBounds.height) * 0.34),
					),
				)
				: undefined,
		});
	}, [
		cinematicColors,
		cinematicEnabled,
		cinematicMode,
		currentVideo,
		fullVideoBounds,
		isFullPlayer,
		isWideScreen,
		pathname,
	]);

	useEffect(() => clearCinematicLighting, []);

	useEffect(() => {
		const video = videoElementRef.current;
		if (!currentVideo || !video) {
			return;
		}

		const fullSlot = document.getElementById("watch-video-slot");

		const updateVideoFrameSize = () => {
			if (!isFullPlayer || !fullSlot) return;
			const aspectRatio = video.videoWidth > 0 && video.videoHeight > 0
				? video.videoWidth / video.videoHeight
				: 16 / 9;
			const isNearlySquare = aspectRatio >= 0.9 && aspectRatio <= 1.1;
			const slotParent = fullSlot.parentElement;
			const parentBounds = slotParent?.getBoundingClientRect();
			const parentWidth = parentBounds?.width || window.innerWidth;
			const reservedViewportHeight = window.innerWidth < 640
				? 250
				: window.innerWidth < 1280
					? 190
					: isNearlySquare
						? 120
						: 136;
			const viewportMaxHeight = Math.max(
				1,
				window.innerHeight - reservedViewportHeight,
			);
			const maxHeight = parentBounds?.height && parentBounds.height > 0
				? Math.min(viewportMaxHeight, parentBounds.height)
				: viewportMaxHeight;
			const width = Math.min(parentWidth, maxHeight * aspectRatio);
			const height = width / aspectRatio;
			fullSlot.style.width = `${width}px`;
			fullSlot.style.height = `${height}px`;
			fullSlot.style.maxWidth = "100%";
			fullSlot.style.maxHeight = `${maxHeight}px`;
			fullSlot.style.aspectRatio = String(aspectRatio);
			fullSlot.style.marginInline = "auto";
		};

		const updateTime = () => setVideoProgress(video.currentTime);
		const updateDuration = () => setVideoDuration(video.duration || 0);
		const updatePlayState = () => setVideoIsPlaying(!video.paused);

		video.addEventListener("loadedmetadata", updateVideoFrameSize);
		video.addEventListener("resize", updateVideoFrameSize);
		window.addEventListener("resize", updateVideoFrameSize);
		const frameParentObserver = fullSlot?.parentElement
			? new ResizeObserver(updateVideoFrameSize)
			: null;
		if (fullSlot?.parentElement) frameParentObserver?.observe(fullSlot.parentElement);
		updateVideoFrameSize();
		video.addEventListener("timeupdate", updateTime);
		video.addEventListener("loadedmetadata", updateDuration);
		video.addEventListener("durationchange", updateDuration);
		video.addEventListener("play", updatePlayState);
		video.addEventListener("pause", updatePlayState);
		video.addEventListener("ended", updatePlayState);
		const frame = requestAnimationFrame(() => {
			updateTime();
			updateDuration();
			updatePlayState();
		});

		return () => {
			cancelAnimationFrame(frame);
			video.removeEventListener("loadedmetadata", updateVideoFrameSize);
			video.removeEventListener("resize", updateVideoFrameSize);
			window.removeEventListener("resize", updateVideoFrameSize);
			frameParentObserver?.disconnect();
			video.removeEventListener("timeupdate", updateTime);
			video.removeEventListener("loadedmetadata", updateDuration);
			video.removeEventListener("durationchange", updateDuration);
			video.removeEventListener("play", updatePlayState);
			video.removeEventListener("pause", updatePlayState);
			video.removeEventListener("ended", updatePlayState);
		};
	}, [currentVideo, isFullPlayer, videoElementRef]);

	useEffect(() => {
		const video = videoElementRef.current;
		if (!video) return;

		const updatePictureInPictureState = () => {
			setIsPictureInPicture(document.pictureInPictureElement === video);
		};
		video.addEventListener("enterpictureinpicture", updatePictureInPictureState);
		video.addEventListener("leavepictureinpicture", updatePictureInPictureState);
		updatePictureInPictureState();

		return () => {
			video.removeEventListener("enterpictureinpicture", updatePictureInPictureState);
			video.removeEventListener("leavepictureinpicture", updatePictureInPictureState);
		};
	}, [currentVideo, videoElementRef]);

	useEffect(() => {
		if (!autoPictureInPicture || !currentVideo) return;
		const video = videoElementRef.current;
		if (!video) return;

		const synchronizeAutomaticPictureInPicture = () => {
			if (document.visibilityState === "hidden") {
				if (
					video.paused
					|| document.pictureInPictureElement === video
					|| pictureInPictureTransitionRef.current
				) return;
				if (!document.pictureInPictureEnabled || typeof video.requestPictureInPicture !== "function") {
					setPictureInPictureMessage("Este navegador no permite PiP automático.");
					return;
				}

				pictureInPictureTransitionRef.current = true;
				autoPictureInPictureOpenedRef.current = true;
				void video.requestPictureInPicture()
					.then(() => {
						setPictureInPictureMessage(null);
					})
					.catch((error: unknown) => {
						autoPictureInPictureOpenedRef.current = false;
						console.warn("El navegador no permitió activar PiP automáticamente:", error);
						setPictureInPictureMessage("El navegador bloqueó PiP automático al cambiar de pestaña.");
					})
					.finally(() => {
						pictureInPictureTransitionRef.current = false;
						if (document.visibilityState === "visible") {
							synchronizeAutomaticPictureInPicture();
						}
					});
				return;
			}

			if (
				autoPictureInPictureOpenedRef.current
				&& document.pictureInPictureElement === video
				&& !pictureInPictureTransitionRef.current
			) {
				pictureInPictureTransitionRef.current = true;
				void document.exitPictureInPicture()
					.then(() => {
						autoPictureInPictureOpenedRef.current = false;
					})
					.catch((error: unknown) => {
						console.error("No se pudo cerrar PiP al volver a la pestaña:", error);
					})
					.finally(() => {
						pictureInPictureTransitionRef.current = false;
						if (document.visibilityState === "hidden") {
							synchronizeAutomaticPictureInPicture();
						}
					});
			}
		};
		let focusFrame = 0;
		const synchronizeAfterReturn = () => {
			synchronizeAutomaticPictureInPicture();
			cancelAnimationFrame(focusFrame);
			focusFrame = requestAnimationFrame(synchronizeAutomaticPictureInPicture);
		};

		document.addEventListener("visibilitychange", synchronizeAutomaticPictureInPicture);
		video.addEventListener("play", synchronizeAutomaticPictureInPicture);
		video.addEventListener("enterpictureinpicture", synchronizeAutomaticPictureInPicture);
		video.addEventListener("leavepictureinpicture", synchronizeAutomaticPictureInPicture);
		window.addEventListener("focus", synchronizeAfterReturn);
		window.addEventListener("pageshow", synchronizeAfterReturn);
		synchronizeAutomaticPictureInPicture();

		return () => {
			cancelAnimationFrame(focusFrame);
			document.removeEventListener("visibilitychange", synchronizeAutomaticPictureInPicture);
			video.removeEventListener("play", synchronizeAutomaticPictureInPicture);
			video.removeEventListener("enterpictureinpicture", synchronizeAutomaticPictureInPicture);
			video.removeEventListener("leavepictureinpicture", synchronizeAutomaticPictureInPicture);
			window.removeEventListener("focus", synchronizeAfterReturn);
			window.removeEventListener("pageshow", synchronizeAfterReturn);
		};
	}, [autoPictureInPicture, currentVideo, videoElementRef]);

	async function togglePictureInPicture() {
		const video = videoElementRef.current;
		if (!video) return;
		if (document.pictureInPictureElement === video) {
			try {
				await document.exitPictureInPicture();
				setPictureInPictureMessage(null);
			} catch (error) {
				console.error("No se pudo salir de Picture-in-Picture:", error);
				setPictureInPictureMessage("No se pudo cerrar Picture-in-Picture.");
			}
			return;
		}
		if (!document.pictureInPictureEnabled || typeof video.requestPictureInPicture !== "function") {
			setPictureInPictureMessage("Este navegador no admite Picture-in-Picture.");
			return;
		}
		try {
			await video.requestPictureInPicture();
			setPictureInPictureMessage(null);
		} catch (error) {
			console.error("No se pudo activar Picture-in-Picture:", error);
			setPictureInPictureMessage("No se pudo activar Picture-in-Picture.");
		}
	}

	useEffect(() => {
		const video = videoElementRef.current;
		if (!video) return;
		const activeVideo = video;

		function getSession(track: PlayerVideo): HistoryPlaybackSession {
			const currentSession = historyPlaybackSessionRef.current;
			let session: HistoryPlaybackSession;
			if (currentSession?.videoId === track.id) {
				session = currentSession;
			} else {
				session = {
					videoId: track.id,
					track,
					started: false,
					lastRegisteredSecond: -5,
					lastRequestKey: null,
					pendingRequests: new Set<string>(),
					contextPromise: null,
				};
			}
			session.track = track;
			historyPlaybackSessionRef.current = session;
			return session;
		}

		async function getHistoryContext(session: HistoryPlaybackSession) {
			if (session.contextPromise) return session.contextPromise;
			session.contextPromise = (async () => {
				try {
					const channelId = await getSelectedChannelId();
					if (!channelId) return null;

					let numericVideoId = session.track.numericVideoId;
					if (!numericVideoId) {
						const response = await fetch(
							`${getApiUrl()}/music/public/app/videos/${encodeURIComponent(session.track.id)}`,
							{ credentials: "include", cache: "no-store" },
						);
						const result = await response.json() as MusicVideoMetadataResponse;
						if (!response.ok || !result.success || !result.data?.video?.id) {
							throw new Error(result.message || "No se pudo identificar el video para guardarlo en el historial.");
						}
						numericVideoId = result.data.video.id;
					}

					return { channelId, numericVideoId };
				} catch (error) {
					console.error("No se pudo preparar el registro del historial musical:", error);
					session.contextPromise = null;
					return null;
				}
			})();
			return session.contextPromise;
		}

		async function registerHistory(
			session: HistoryPlaybackSession,
			positionSeconds: number,
			force = false,
			completed = false,
		) {
			if (!session.started || !Number.isFinite(positionSeconds)) return;
			const safePosition = Math.max(0, Math.floor(positionSeconds));
			if (!force && safePosition - session.lastRegisteredSecond < 5) return;
			const durationSeconds = Number.isFinite(activeVideo.duration) ? Math.floor(activeVideo.duration) : 0;
			if (durationSeconds <= 0) return;
			const requestKey = `${safePosition}:${completed}`;
			if (session.lastRequestKey === requestKey || session.pendingRequests.has(requestKey)) return;
			session.lastRegisteredSecond = safePosition;
			session.lastRequestKey = requestKey;
			session.pendingRequests.add(requestKey);

			try {
				const context = await getHistoryContext(session);
				if (!context) {
					if (session.lastRequestKey === requestKey) session.lastRequestKey = null;
					return;
				}

				const response = await fetch(
					`${getApiUrl()}/music/canales/${context.channelId}/historial/registrar`,
					{
						method: "POST",
						credentials: "include",
						headers: { "Content-Type": "application/json" },
						keepalive: true,
						body: JSON.stringify({
							videoId: context.numericVideoId,
							ultimoSegundoVisto: safePosition,
							segundosVistos: safePosition,
							completado: completed,
						}),
					},
				);
				const result = await response.json() as { success?: boolean; message?: string };
				if (!response.ok || !result.success) {
					throw new Error(result.message || `Error registrando historial (${response.status}).`);
				}
			} catch (error) {
				console.error("No se pudo registrar el historial musical:", error);
				if (session.lastRequestKey === requestKey) session.lastRequestKey = null;
			} finally {
				session.pendingRequests.delete(requestKey);
			}
		}

		const handlePlaying = () => {
			const track = historyTrackRef.current;
			if (!track || track.musicable !== true) return;
			const session = getSession(track);
			if (!session.started) {
				session.started = true;
				void registerHistory(session, activeVideo.currentTime, true);
			}
		};
		const handleTimeUpdate = () => {
			if (activeVideo.paused || activeVideo.ended) return;
			handlePlaying();
			const session = historyPlaybackSessionRef.current;
			if (session) void registerHistory(session, activeVideo.currentTime);
		};
		const handlePause = () => {
			const session = historyPlaybackSessionRef.current;
			if (session?.started && !activeVideo.ended) {
				void registerHistory(session, activeVideo.currentTime, true);
			}
		};
		const handleEnded = () => {
			const track = historyTrackRef.current;
			if (track?.musicable === true) {
				const session = getSession(track);
				session.started = true;
				void registerHistory(session, activeVideo.currentTime, true, true);
			}
		};

		activeVideo.addEventListener("playing", handlePlaying);
		activeVideo.addEventListener("timeupdate", handleTimeUpdate);
		activeVideo.addEventListener("pause", handlePause);
		activeVideo.addEventListener("ended", handleEnded);
		if (!activeVideo.paused) handlePlaying();

		return () => {
			const session = historyPlaybackSessionRef.current;
			if (session?.started && !activeVideo.ended) {
				void registerHistory(session, activeVideo.currentTime, true);
			}
			activeVideo.removeEventListener("playing", handlePlaying);
			activeVideo.removeEventListener("timeupdate", handleTimeUpdate);
			activeVideo.removeEventListener("pause", handlePause);
			activeVideo.removeEventListener("ended", handleEnded);
		};
	}, [videoElementRef]);

	useEffect(() => {
		const video = videoElementRef.current;
		if (!currentVideo || currentVideo.musicable !== true || !video) return;
		const activeVideo = video;

		let channelId: number | null = null;
		let starting = false;
		let started = false;
		let initializationAttempted = false;
		let lastSavedPositionMs = 0;

		async function postProgress(action: "iniciar" | "actualizar" | "detener") {
			if (!channelId || !currentVideo) return;
			const durationMs = Math.round(activeVideo.duration * 1000);
			const positionMs = Math.round(activeVideo.currentTime * 1000);
			if (!durationMs || durationMs <= 0) return;
			try {
				const body = action === "iniciar"
					? { videoSlug: currentVideo.id, duracionMs: durationMs }
					: { videoSlug: currentVideo.id, posicionMs: positionMs, duracionMs: durationMs };
				const response = await fetch(`${getApiUrl()}/music/canales/${channelId}/progreso/${action}`, {
					method: "POST",
					credentials: "include",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body),
				});
				const result = await response.json() as { success?: boolean; message?: string };
				if (!response.ok || !result.success) {
					throw new Error(result.message || `Error de progreso (${response.status})`);
				}
				if (action === "iniciar") {
					started = true;
				} else {
					lastSavedPositionMs = positionMs;
				}
			} catch (error) {
				console.error(`No se pudo ${action} el progreso musical:`, error);
				if (action === "iniciar") starting = false;
			}
		}

		async function initializeProgress() {
			if (starting || started || initializationAttempted || !Number.isFinite(activeVideo.duration) || activeVideo.duration <= 0) return;
			starting = true;
			initializationAttempted = true;
			try {
				channelId = await getSelectedChannelId();
				if (!channelId) return;
				await postProgress("iniciar");
			} catch (error) {
				console.error("No se pudo obtener el canal para guardar el progreso:", error);
			} finally {
				starting = false;
			}
		}

		const handleTimeUpdate = () => {
			if (!started) {
				void initializeProgress();
				return;
			}
			const positionMs = Math.round(activeVideo.currentTime * 1000);
			if (positionMs - lastSavedPositionMs >= 10_000) {
				void postProgress("actualizar");
			}
		};
		const handlePause = () => {
			if (started && !activeVideo.ended) void postProgress("detener");
		};
		const handleEnded = () => {
			if (started) void postProgress("detener");
		};

		activeVideo.addEventListener("timeupdate", handleTimeUpdate);
		activeVideo.addEventListener("pause", handlePause);
		activeVideo.addEventListener("ended", handleEnded);
		if (activeVideo.currentTime > 0 || !activeVideo.paused) void initializeProgress();

		return () => {
			activeVideo.removeEventListener("timeupdate", handleTimeUpdate);
			activeVideo.removeEventListener("pause", handlePause);
			activeVideo.removeEventListener("ended", handleEnded);
			if (started) void postProgress("detener");
		};
	}, [currentVideo, videoElementRef]);

	useLayoutEffect(() => {
		if (!isFullPlayer) {
			return;
		}

		let frame = 0;
		const slots = [
			document.getElementById("watch-video-slot"),
			document.getElementById("watch-sheet-video-slot"),
		].filter((slot): slot is HTMLElement => slot !== null);
		if (slots.length === 0) return;

		const updateBounds = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const fullSlot = document.getElementById("watch-video-slot");
				const sheetSlot = document.getElementById("watch-sheet-video-slot");
				if (fullSlot) {
					const rect = fullSlot.getBoundingClientRect();
					setFullVideoBounds(new DOMRectReadOnly(rect.x, rect.y, rect.width, rect.height));
				}
				if (sheetSlot) {
					const rect = sheetSlot.getBoundingClientRect();
					setSheetVideoBounds(new DOMRectReadOnly(rect.x, rect.y, rect.width, rect.height));
				}
			});
		};

		updateBounds();
		const observer = new ResizeObserver(updateBounds);
		slots.forEach((slot) => observer.observe(slot));
		const slotParents = slots
			.map((slot) => slot.parentElement)
			.filter((parent): parent is HTMLElement => parent !== null);
		slotParents.forEach((parent) => observer.observe(parent));
		window.addEventListener("resize", updateBounds);
		window.addEventListener("scroll", updateBounds, true);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			window.removeEventListener("resize", updateBounds);
			window.removeEventListener("scroll", updateBounds, true);
		};
	}, [isFullPlayer, isVideoMiniPlayer]);

	const videoBounds = fullVideoBounds && sheetVideoBounds
		? new DOMRectReadOnly(
			fullVideoBounds.x + (sheetVideoBounds.x - fullVideoBounds.x) * miniTransitionProgress,
			fullVideoBounds.y + (sheetVideoBounds.y - fullVideoBounds.y) * miniTransitionProgress,
			fullVideoBounds.width + (sheetVideoBounds.width - fullVideoBounds.width) * miniTransitionProgress,
			fullVideoBounds.height + (sheetVideoBounds.height - fullVideoBounds.height) * miniTransitionProgress,
		)
		: isVideoMiniPlayer && sheetVideoBounds
			? sheetVideoBounds
			: fullVideoBounds;

	useLayoutEffect(() => {
		if (isFullPlayer || !currentVideo || !isMobileScreen) return;

		let frame = 0;
		const slot = document.getElementById("player-video-slot");
		if (!slot) return;

		const updateBounds = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				const rect = slot.getBoundingClientRect();
				setMiniVideoBounds(new DOMRectReadOnly(rect.x, rect.y, rect.width, rect.height));
			});
		};

		updateBounds();
		const observer = new ResizeObserver(updateBounds);
		observer.observe(slot);
		window.addEventListener("resize", updateBounds);
		window.addEventListener("scroll", updateBounds, true);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
			window.removeEventListener("resize", updateBounds);
			window.removeEventListener("scroll", updateBounds, true);
		};
	}, [currentVideo, isFullPlayer, isMobileScreen]);

	const navigateToVideo = useCallback((result: { video: (typeof videoQueue)[number]; index: number } | null) => {
		if (!result) return;
		const listParams = videoQueuePlaylistSlug
			? `&list=${encodeURIComponent(videoQueuePlaylistSlug)}&index=${result.index + 1}`
			: "";
		const watchUrl = `/watch?v=${encodeURIComponent(result.video.id)}&source=library${listParams}&autoplay=1`;
		if (window.location.pathname === "/watch") {
			window.history.pushState(null, "", watchUrl);
			return;
		}
		router.push(watchUrl);
	}, [router, videoQueuePlaylistSlug]);

	useLayoutEffect(() => {
		mediaSessionTrackRef.current = mediaTrack;
		mediaSessionVideoRef.current = currentVideo;
	}, [currentVideo, mediaTrack]);

	useLayoutEffect(() => {
		const getActiveMedia = () => mediaSessionVideoRef.current
			? videoElementRef.current
			: mediaSessionTrackRef.current
				? audioElement
				: null;

		mediaSessionCommandsRef.current = {
			play: () => {
				const media = getActiveMedia();
				if (!media?.paused) return;
				if (mediaSessionVideoRef.current) {
					togglePlay();
				} else {
					void media.play().catch((error: unknown) => {
						console.error("No se pudo reanudar el audio desde Media Session:", error);
					});
				}
			},
			pause: () => {
				const media = getActiveMedia();
				if (!media || media.paused) return;
				if (mediaSessionVideoRef.current) {
					togglePlay();
				} else {
					media.pause();
				}
			},
			stop: () => {
				const media = getActiveMedia();
				if (!media) return;
				if (!media.paused) {
					if (mediaSessionVideoRef.current) togglePlay();
					else media.pause();
				}
				seekTo(0);
			},
			nexttrack: () => {
				if (!mediaSessionTrackRef.current) return;
				if (mediaSessionVideoRef.current) navigateToVideo(nextVideo());
				else nextSong();
			},
			previoustrack: () => {
				if (!mediaSessionTrackRef.current) return;
				if (mediaSessionVideoRef.current) navigateToVideo(prevVideo());
				else prevSong();
			},
			seekbackward: (seekOffset = 10) => {
				const media = getActiveMedia();
				if (media) media.currentTime = Math.max(0, media.currentTime - seekOffset);
			},
			seekforward: (seekOffset = 10) => {
				const media = getActiveMedia();
				if (!media) return;
				const end = Number.isFinite(media.duration) ? media.duration : media.currentTime + seekOffset;
				media.currentTime = Math.min(end, media.currentTime + seekOffset);
			},
			seekto: (seekTime) => {
				const media = getActiveMedia();
				if (media && seekTime !== undefined && Number.isFinite(seekTime)) {
					const end = Number.isFinite(media.duration) ? media.duration : seekTime;
					media.currentTime = Math.max(0, Math.min(end, seekTime));
				}
			},
		};
	}, [
		activeTrack,
		audioElement,
		currentVideo,
		navigateToVideo,
		nextSong,
		nextVideo,
		prevSong,
		prevVideo,
		seekTo,
		togglePlay,
		videoElementRef,
	]);

	useEffect(() => {
		if (!("mediaSession" in navigator)) return;
		const mediaSession = navigator.mediaSession;
		const actions: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
			["play", () => mediaSessionCommandsRef.current?.play()],
			["pause", () => mediaSessionCommandsRef.current?.pause()],
			["stop", () => mediaSessionCommandsRef.current?.stop()],
			["nexttrack", () => mediaSessionCommandsRef.current?.nexttrack()],
			["previoustrack", () => mediaSessionCommandsRef.current?.previoustrack()],
			["seekbackward", (details) => mediaSessionCommandsRef.current?.seekbackward(details.seekOffset)],
			["seekforward", (details) => mediaSessionCommandsRef.current?.seekforward(details.seekOffset)],
			["seekto", (details) => mediaSessionCommandsRef.current?.seekto(details.seekTime)],
		];

		for (const [action, handler] of actions) {
			try {
				mediaSession.setActionHandler(action, handler);
			} catch (error) {
				console.warn(`La acción Media Session "${action}" no está disponible:`, error);
			}
		}

		return () => {
			for (const [action] of actions) {
				try {
					mediaSession.setActionHandler(action, null);
				} catch (error) {
					console.warn(`No se pudo limpiar la acción Media Session "${action}":`, error);
				}
			}
		};
	}, []);

	useEffect(() => {
		if (!("mediaSession" in navigator) || typeof MediaMetadata === "undefined" || !mediaTrack) return;

		const artworkUrl = normalizeMinioUrl(mediaTrack.cover) ?? mediaTrack.cover;
		const album = currentSong?.audioUrl ? currentSong.album : currentVideo?.album;
		const mediaAlbum = album || "YouTube Music";
		const signature = JSON.stringify([
			currentVideo ? "video" : "audio",
			mediaTrack.id,
			mediaTrack.title,
			mediaTrack.artist,
			mediaAlbum,
			artworkUrl,
		]);
		if (mediaMetadataSignatureRef.current === signature) return;
		const track = mediaTrack;

		const requestId = ++mediaMetadataRequestRef.current;
		let cancelled = false;
		async function publishMetadata() {
			let artwork: MediaImage;
			try {
				try {
					artwork = artworkUrl
						? await loadMediaArtwork(artworkUrl)
						: await loadMediaArtwork(MEDIA_ARTWORK_FALLBACK);
				} catch (error) {
					console.warn("No se pudo validar la carátula; se usará la imagen local de la aplicación:", error);
					artwork = await loadMediaArtwork(MEDIA_ARTWORK_FALLBACK);
				}

				if (cancelled || requestId !== mediaMetadataRequestRef.current) return;
				navigator.mediaSession.metadata = new MediaMetadata({
					title: track.title,
					artist: track.artist || "Artista desconocido",
					album: mediaAlbum,
					artwork: [artwork],
				});
				mediaMetadataSignatureRef.current = signature;
			} catch (error) {
				console.error("No se pudieron publicar los metadatos de Media Session:", error);
			}
		}

		void publishMetadata();
		return () => {
			cancelled = true;
		};
	}, [
		mediaTrack,
		currentSong?.album,
		currentSong?.audioUrl,
		currentVideo,
	]);

	useEffect(() => {
		if (!("mediaSession" in navigator)) return;
		const mediaSession = navigator.mediaSession;
		const video = videoElementRef.current;
		if (!video) return;

		const getActiveMedia = () => mediaSessionVideoRef.current
			? video
			: mediaSessionTrackRef.current
				? audioElement
				: null;
		const updatePlaybackState = () => {
			const media = getActiveMedia();
			mediaSession.playbackState = !media ? "none" : media.paused ? "paused" : "playing";
			updatePositionState();
		};
		const updatePositionState = () => {
			const media = getActiveMedia();
			if (!media || !("setPositionState" in mediaSession)) return;
			if (!Number.isFinite(media.duration) || media.duration <= 0) return;
			try {
				mediaSession.setPositionState({
					duration: media.duration,
					position: Math.max(0, Math.min(media.currentTime, media.duration)),
					playbackRate: media.playbackRate,
				});
			} catch (error) {
				console.warn("No se pudo actualizar la posición de Media Session:", error);
			}
		};
		const mediaEvents: Array<keyof HTMLMediaElementEventMap> = [
			"play",
			"pause",
			"ended",
			"timeupdate",
			"loadedmetadata",
			"durationchange",
			"seeked",
			"ratechange",
		];
		for (const eventName of mediaEvents) {
			video.addEventListener(eventName, updatePlaybackState);
			audioElement?.addEventListener(eventName, updatePlaybackState);
		}
		updatePlaybackState();

		return () => {
			for (const eventName of mediaEvents) {
				video.removeEventListener(eventName, updatePlaybackState);
				audioElement?.removeEventListener(eventName, updatePlaybackState);
			}
		};
	}, [audioElement, videoElementRef]);

	useEffect(() => {
		if (!("mediaSession" in navigator)) return;
		const media = mediaSessionVideoRef.current
			? videoElementRef.current
			: mediaSessionTrackRef.current
				? audioElement
				: null;
		if (!media) {
			navigator.mediaSession.playbackState = "none";
			return;
		}
		navigator.mediaSession.playbackState = media.paused ? "paused" : "playing";
		if (
			!("setPositionState" in navigator.mediaSession)
			|| !Number.isFinite(media.duration)
			|| media.duration <= 0
		) return;
		try {
			navigator.mediaSession.setPositionState({
				duration: media.duration,
				position: Math.max(0, Math.min(media.currentTime, media.duration)),
				playbackRate: media.playbackRate,
			});
		} catch (error) {
			console.warn("No se pudo sincronizar la posición de Media Session:", error);
		}
	}, [activeTrack, audioElement, isPlaying, videoElementRef]);

	const persistentVideoStyle: CSSProperties = !currentVideo
		? { display: "none" }
		: isFullPlayer
			? videoBounds
				? {
					position: "fixed",
					left: videoBounds.left,
					top: videoBounds.top,
					width: videoBounds.width,
					height: videoBounds.height,
					zIndex: isVideoMiniPlayer ? 55 : 35,
					objectFit: "contain",
					background: "black",
					borderRadius: isVideoMiniPlayer ? 4 : 0,
					transition: isVideoMiniDragging
						? "none"
						: "left 300ms ease, top 300ms ease, width 300ms ease, height 300ms ease",
				}
				: { position: "fixed", left: 0, top: 0, width: 0, height: 0, visibility: "hidden" }
			: isMobileScreen
				? miniVideoBounds
					? {
						position: "fixed",
						left: miniVideoBounds.left,
						top: miniVideoBounds.top,
						width: miniVideoBounds.width,
						height: miniVideoBounds.height,
						zIndex: 45,
						objectFit: "cover",
						background: "black",
						pointerEvents: "none",
					}
					: { position: "fixed", left: 0, top: 0, width: 0, height: 0, visibility: "hidden" }
				: {
				position: "fixed",
				right: 16,
				bottom: "calc(var(--player-height) + 16px)",
				width: "min(360px, calc(100vw - 32px))",
				aspectRatio: "16 / 9",
				zIndex: 45,
				objectFit: "contain",
				background: "black",
				pointerEvents: "none",
			};

	const persistentVideo = (
		<video
			ref={videoElementRef}
			poster={currentVideo?.cover || undefined}
			crossOrigin="anonymous"
			playsInline
			preload="auto"
			onEnded={() => currentVideo && navigateToVideo(nextVideo())}
			onClick={() => {
				if (isFullPlayer) togglePlay();
			}}
			onKeyDown={(event) => {
				if (!isFullPlayer || (event.key !== " " && event.key !== "Enter")) return;
				event.preventDefault();
				togglePlay();
			}}
			role={isFullPlayer ? "button" : undefined}
			tabIndex={isFullPlayer ? 0 : -1}
			style={{
				...persistentVideoStyle,
				opacity: videoFrameReady ? 1 : 0,
				transform: `rotate(${videoRotation}deg) scale(${videoRotationScale})`,
				transition: "transform 300ms ease",
				cursor: isFullPlayer ? "pointer" : undefined,
			}}
			className="bg-black"
			aria-label={currentVideo
				? `${isPlaying ? "Pausar" : "Reproducir"} ${currentVideo.title}`
				: undefined}
		/>
	);
	if (!activeTrack) {
		return persistentVideo;
	}

	const activeProgress = currentVideo ? videoProgress : progress;
	const activeDuration = currentVideo ? videoDuration : duration;
	const activeIsPlaying = currentVideo ? videoIsPlaying : isPlaying;
	const progressPercent = activeDuration > 0 ? (activeProgress / activeDuration) * 100 : 0;
	const thumbnailRatio = thumbnailDimensions?.cover === activeTrack.cover
		? thumbnailDimensions.ratio
		: 16 / 9;
	const cinematicGlowOffset = fullVideoBounds
		? Math.round(Math.min(fullVideoBounds.width, fullVideoBounds.height) * 0.1)
		: 0;
	const cinematicGlowThickness = Math.max(24, Math.round(cinematicGlowOffset * 3.4));

	return (
		<div ref={playerBarRef} className={`${isFullPlayer && isMobileScreen ? "h-0 overflow-visible border-0" : "h-[var(--player-height)] border-t"} relative flex shrink-0 flex-col border-[var(--border-color)] bg-[#212121]`}>
			{cinematicEnabled && isFullPlayer && isWideScreen && fullVideoBounds && (
				<div
					aria-hidden="true"
					className="pointer-events-none fixed z-[34]"
					style={{
						left: 0,
						top: fullVideoBounds.y,
						width: fullVideoBounds.x + fullVideoBounds.width,
						height: fullVideoBounds.height,
					}}
				>
					<div
						className="absolute overflow-visible"
						style={{
							left: fullVideoBounds.x,
							top: 0,
							width: fullVideoBounds.width,
							height: fullVideoBounds.height,
						}}
					>
						{cinematicMode === "segmentado" ? (
							<>
								<div className="absolute top-[6%] h-[88%] blur-[110px] mix-blend-screen transition-[background] duration-120" style={{ left: -cinematicGlowOffset, width: cinematicGlowThickness, background: `radial-gradient(ellipse at left center, ${colorToRgba(cinematicColors.left, 1)} 0%, ${colorToRgba(cinematicColors.left, 1)} 42%, transparent 76%)` }} />
								<div className="absolute top-[6%] h-[88%] blur-[110px] mix-blend-screen transition-[background] duration-120" style={{ right: -cinematicGlowOffset, width: cinematicGlowThickness, background: `radial-gradient(ellipse at right center, ${colorToRgba(cinematicColors.right, 1)} 0%, ${colorToRgba(cinematicColors.right, 1)} 42%, transparent 76%)` }} />
							</>
						) : cinematicMode === "anillo" ? (
							<>
								<div className="absolute left-[4%] blur-[108px] mix-blend-screen transition-[background] duration-120" style={{ top: -cinematicGlowOffset, width: "92%", height: cinematicGlowThickness, background: `linear-gradient(to right, ${colorToRgba(cinematicColors.topLeft, 1)} 0%, ${colorToRgba(cinematicColors.top, 1)} 50%, ${colorToRgba(cinematicColors.topRight, 1)} 100%)` }} />
								<div className="absolute left-[4%] blur-[108px] mix-blend-screen transition-[background] duration-120" style={{ bottom: -cinematicGlowOffset, width: "92%", height: cinematicGlowThickness, background: `linear-gradient(to right, ${colorToRgba(cinematicColors.bottomLeft, 1)} 0%, ${colorToRgba(cinematicColors.bottom, 1)} 50%, ${colorToRgba(cinematicColors.bottomRight, 1)} 100%)` }} />
								<div className="absolute top-[4%] blur-[112px] mix-blend-screen transition-[background] duration-120" style={{ left: -cinematicGlowOffset, width: cinematicGlowThickness, height: "92%", background: `linear-gradient(to bottom, ${colorToRgba(cinematicColors.topLeft, 1)} 0%, ${colorToRgba(cinematicColors.left, 1)} 50%, ${colorToRgba(cinematicColors.bottomLeft, 1)} 100%)` }} />
								<div className="absolute top-[4%] blur-[112px] mix-blend-screen transition-[background] duration-120" style={{ right: -cinematicGlowOffset, width: cinematicGlowThickness, height: "92%", background: `linear-gradient(to bottom, ${colorToRgba(cinematicColors.topRight, 1)} 0%, ${colorToRgba(cinematicColors.right, 1)} 50%, ${colorToRgba(cinematicColors.bottomRight, 1)} 100%)` }} />
								<div className="absolute rounded-full blur-[104px] mix-blend-screen transition-[background] duration-120" style={{ left: -cinematicGlowOffset, top: -cinematicGlowOffset, width: cinematicGlowThickness, height: cinematicGlowThickness, background: `radial-gradient(circle, ${colorToRgba(cinematicColors.topLeft, 1)} 0%, transparent 72%)` }} />
								<div className="absolute rounded-full blur-[104px] mix-blend-screen transition-[background] duration-120" style={{ right: -cinematicGlowOffset, top: -cinematicGlowOffset, width: cinematicGlowThickness, height: cinematicGlowThickness, background: `radial-gradient(circle, ${colorToRgba(cinematicColors.topRight, 1)} 0%, transparent 72%)` }} />
								<div className="absolute rounded-full blur-[104px] mix-blend-screen transition-[background] duration-120" style={{ left: -cinematicGlowOffset, bottom: -cinematicGlowOffset, width: cinematicGlowThickness, height: cinematicGlowThickness, background: `radial-gradient(circle, ${colorToRgba(cinematicColors.bottomLeft, 1)} 0%, transparent 72%)` }} />
								<div className="absolute rounded-full blur-[104px] mix-blend-screen transition-[background] duration-120" style={{ right: -cinematicGlowOffset, bottom: -cinematicGlowOffset, width: cinematicGlowThickness, height: cinematicGlowThickness, background: `radial-gradient(circle, ${colorToRgba(cinematicColors.bottomRight, 1)} 0%, transparent 72%)` }} />
							</>
						) : (
							<>
								<div className="absolute left-[6%] blur-[84px] mix-blend-screen transition-[background] duration-120" style={{ top: -cinematicGlowOffset, width: "88%", height: Math.max(18, cinematicGlowOffset * 1.25), background: `linear-gradient(to right, ${colorToRgba(cinematicColors.topLeft, 1)} 0%, ${colorToRgba(cinematicColors.top, 1)} 50%, ${colorToRgba(cinematicColors.topRight, 1)} 100%)` }} />
								<div className="absolute left-[6%] blur-[84px] mix-blend-screen transition-[background] duration-120" style={{ bottom: -cinematicGlowOffset, width: "88%", height: Math.max(18, cinematicGlowOffset * 1.25), background: `linear-gradient(to right, ${colorToRgba(cinematicColors.bottomLeft, 1)} 0%, ${colorToRgba(cinematicColors.bottom, 1)} 50%, ${colorToRgba(cinematicColors.bottomRight, 1)} 100%)` }} />
								<div className="absolute top-[6%] blur-[88px] mix-blend-screen transition-[background] duration-120" style={{ left: -cinematicGlowOffset, width: Math.max(18, cinematicGlowOffset * 1.25), height: "88%", background: `linear-gradient(to bottom, ${colorToRgba(cinematicColors.topLeft, 1)} 0%, ${colorToRgba(cinematicColors.left, 1)} 50%, ${colorToRgba(cinematicColors.bottomLeft, 1)} 100%)` }} />
								<div className="absolute top-[6%] blur-[88px] mix-blend-screen transition-[background] duration-120" style={{ right: -cinematicGlowOffset, width: Math.max(18, cinematicGlowOffset * 1.25), height: "88%", background: `linear-gradient(to bottom, ${colorToRgba(cinematicColors.topRight, 1)} 0%, ${colorToRgba(cinematicColors.right, 1)} 50%, ${colorToRgba(cinematicColors.bottomRight, 1)} 100%)` }} />
							</>
						)}
					</div>
				</div>
			)}
			{persistentVideo}
			{currentVideo && !isFullPlayer && (
				<div
					className="group fixed hidden overflow-hidden rounded-xl bg-transparent shadow-2xl shadow-black/50 ring-1 ring-white/15 sm:block"
					aria-label={`Mini reproductor: ${currentVideo.title}`}
					style={{
						right: 16,
						bottom: "calc(var(--player-height) + 16px)",
						width: "min(360px, calc(100vw - 32px))",
						aspectRatio: "16 / 9",
						zIndex: 60,
					}}
				>
					<div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-black/75 via-transparent to-black/35 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" />
					<div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 truncate px-3 pb-2 text-xs font-medium text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
						{currentVideo.title}
					</div>
					<div className="absolute inset-0 z-30 flex items-center justify-center opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
						<button
							type="button"
							onClick={togglePlay}
							aria-label={activeIsPlaying ? "Pausar video" : "Reanudar video"}
							className="flex h-12 w-12 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition hover:scale-105 hover:bg-black/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
						>
							{activeIsPlaying ? <Pause size={23} fill="currentColor" /> : <Play size={23} fill="currentColor" className="ml-0.5" />}
						</button>
					</div>
					<div className="absolute right-2 top-2 z-40 flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
						<button
							type="button"
							onClick={() => navigateToVideo({ video: currentVideo, index: Math.max(0, videoQueueIndex) })}
							aria-label="Volver al reproductor principal"
							title="Volver al video"
							className="flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
						>
							<ChevronUp size={19} />
						</button>
						<button
							type="button"
							onClick={() => setCurrentVideo(null)}
							aria-label="Cerrar mini reproductor"
							title="Cerrar"
							className="flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition hover:bg-black/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
						>
							<X size={17} />
						</button>
					</div>
				</div>
			)}
			{/* Progress bar on top */}
			<div
				className={`group absolute left-0 right-0 top-0 z-10 h-3 cursor-pointer bg-transparent transition-[height] hover:h-1 sm:h-2 lg:h-[2px] ${isFullPlayer && isMobileScreen ? "hidden" : ""}`}
				onClick={(e) => {
					const rect = e.currentTarget.getBoundingClientRect();
					const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
					seekTo(pct * activeDuration);
				}}
			>
				<div className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-white/15">
					<div
						className="h-full bg-[var(--accent)] transition-[width] duration-200"
						style={{ width: `${progressPercent}%` }}
					/>
				</div>
			</div>

			{/* Player content */}
			<div className={`flex flex-1 items-center justify-between gap-2 px-2 sm:gap-3 sm:px-3 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] 2xl:gap-6 2xl:px-4 ${isFullPlayer && isMobileScreen ? "hidden" : ""}`}>
				{/* Left: Current media info */}
				<div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 2xl:w-full">
					<div
						id="player-video-slot"
						className="relative h-10 w-[68px] shrink-0 overflow-hidden rounded bg-[var(--bg-tertiary)] sm:h-12 sm:w-auto lg:w-[84px]"
						style={{
							aspectRatio: String(thumbnailRatio),
							minWidth: 48,
							maxWidth: 96,
						}}
					>
						{activeTrack.cover && !(currentVideo && !isFullPlayer && isMobileScreen) && (
							<Image
								src={activeTrack.cover}
								alt={activeTrack.title}
								fill
								className="object-cover"
								unoptimized
								onLoad={(event) => {
									const { naturalWidth, naturalHeight } = event.currentTarget;
									if (naturalWidth > 0 && naturalHeight > 0) {
										setThumbnailDimensions({
											cover: activeTrack.cover,
											ratio: naturalWidth / naturalHeight,
										});
									}
								}}
							/>
						)}
					</div>
					<div className="min-w-0 flex-1">
						{currentVideo ? (
							<Link
								href={`/watch?v=${encodeURIComponent(currentVideo.id)}&source=library${videoQueuePlaylistSlug ? `&list=${encodeURIComponent(videoQueuePlaylistSlug)}&index=${videoQueueIndex + 1}` : ""}&autoplay=1`}
								className="block truncate text-xs font-medium hover:underline sm:text-sm"
							>
								{activeTrack.title}
							</Link>
						) : (
							<p className="truncate text-xs font-medium sm:text-sm">{activeTrack.title}</p>
						)}
						<p className="truncate text-[10px] text-[var(--text-secondary)] sm:text-xs">
							{activeTrack.artist} {currentSong?.album && `· ${currentSong.album}`}
						</p>
					</div>
				</div>

				{/* Center: Controls */}
				<div className="flex shrink-0 items-center gap-1 sm:gap-2 2xl:justify-self-center 2xl:gap-4">
					<button
						onClick={toggleShuffle}
						aria-label="Alternar reproducción aleatoria"
						aria-pressed={shuffle}
						title="Reproducción aleatoria"
						className={`hidden rounded-full p-2 transition-colors hover:bg-white/10 hover:text-white lg:block ${shuffle ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"}`}
					>
						<Shuffle size={18} />
					</button>
					{/* Desktop: prev */}
					{(!currentVideo || videoQueue.length > 0) && (
						<button onClick={() => currentVideo ? navigateToVideo(prevVideo()) : prevSong()} aria-label="Anterior" title="Anterior" className="hidden rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white sm:block">
							<SkipBack size={20} fill="currentColor" />
						</button>
					)}
					{/* Play/Pause */}
					<button
						onClick={togglePlay}
						aria-label={activeIsPlaying ? "Pausar" : "Reproducir"}
						className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow-sm transition-transform hover:scale-105 sm:h-10 sm:w-10 2xl:h-11 2xl:w-11"
					>
						{activeIsPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" className="ml-0.5" />}
					</button>
					{/* Next */}
					{(!currentVideo || videoQueue.length > 0) && (
						<button onClick={() => currentVideo ? navigateToVideo(nextVideo()) : nextSong()} aria-label="Siguiente" title="Siguiente" className="rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white">
							<SkipForward size={20} fill="currentColor" />
						</button>
					)}
					<button
						onClick={cycleRepeat}
						aria-label={`Repetición: ${repeat}`}
						title={`Repetición: ${repeat}`}
						className={`hidden rounded-full p-2 transition-colors hover:bg-white/10 hover:text-white 2xl:block ${repeat !== "off" ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"}`}
					>
						<Repeat size={18} />
					</button>
					<button
						type="button"
						onClick={() => setIsVolumeControlsOpen((open) => !open)}
						aria-label="Abrir controles de volumen"
						aria-expanded={isVolumeControlsOpen}
						aria-controls="player-volume-controls"
						className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white sm:hidden"
					>
						{volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
					</button>
				</div>

				{/* Right: Actions */}
				<div className="hidden min-w-0 flex-1 items-center justify-end gap-0.5 sm:flex sm:gap-1 2xl:w-full 2xl:flex-initial 2xl:gap-1.5 2xl:justify-self-end">
					<span className="hidden whitespace-nowrap pr-1 text-xs font-medium tabular-nums text-[var(--text-secondary)] lg:inline">
						{formatTime(activeProgress)} <span className="text-white/35">/</span> {formatTime(activeDuration)}
					</span>
					{currentVideo && (
						<div className="hidden items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.04] px-1 2xl:flex">
							<button
								type="button"
								onClick={() => setVideoRotationState({
									videoId: currentVideo.id,
									degrees: (videoRotation + 270) % 360,
								})}
								aria-label="Rotar video 90 grados a la izquierda"
								title="Rotar 90° a la izquierda"
								className="rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white"
							>
								<RotateCcw size={18} />
							</button>
							<button
								type="button"
								onClick={() => setVideoRotationState({
									videoId: currentVideo.id,
									degrees: (videoRotation + 90) % 360,
								})}
								aria-label="Rotar video 90 grados a la derecha"
								title="Rotar 90° a la derecha"
								className="rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white"
							>
								<RotateCw size={18} />
							</button>
							<button
								type="button"
								onClick={() => void togglePictureInPicture()}
								aria-label={isPictureInPicture ? "Salir de Picture-in-Picture" : "Activar Picture-in-Picture"}
								aria-pressed={isPictureInPicture}
								title={isPictureInPicture ? "Salir de Picture-in-Picture" : "Activar Picture-in-Picture"}
								className={`rounded-full p-2 transition-colors hover:bg-white/10 hover:text-white ${
									isPictureInPicture ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
								}`}
							>
								<PictureInPicture2 size={18} />
							</button>
							<button
								type="button"
								onClick={() => {
									setAutoPictureInPicture((enabled) => !enabled);
									setPictureInPictureMessage(null);
								}}
								aria-label={autoPictureInPicture ? "Desactivar Picture-in-Picture automático" : "Activar Picture-in-Picture automático al cambiar de pestaña"}
								aria-pressed={autoPictureInPicture}
								title={autoPictureInPicture
									? "Desactivar PiP automático al cambiar de pestaña"
									: "Activar PiP automático al cambiar de pestaña"}
								className={`rounded-full p-2 transition-colors hover:bg-white/10 hover:text-white ${
									autoPictureInPicture ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
								}`}
							>
								<Eye size={18} />
							</button>
							<div className="relative flex items-center">
								<button
									type="button"
									onClick={() => {
										if (!cinematicEnabled) setIsCinematicMenuOpen(true);
										setCinematicEnabled((enabled) => !enabled);
										setCinematicError(null);
									}}
									aria-label={cinematicEnabled ? "Desactivar iluminación cinematográfica" : "Activar iluminación cinematográfica"}
									aria-pressed={cinematicEnabled}
									title={cinematicEnabled ? "Desactivar iluminación cinematográfica" : "Activar iluminación cinematográfica"}
									className={`rounded-full p-2 transition-colors hover:bg-white/10 hover:text-white ${
										cinematicEnabled ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
									}`}
								>
									<Sparkles size={18} />
								</button>
								<button
									type="button"
									onClick={() => setIsCinematicMenuOpen((open) => !open)}
									aria-label="Elegir modo de iluminación cinematográfica"
									aria-expanded={isCinematicMenuOpen}
									title="Elegir modo de iluminación"
									className="rounded-full p-1 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white"
								>
									<ChevronDown size={14} />
								</button>
								{isCinematicMenuOpen && (
									<div
										role="menu"
										aria-label="Modos de iluminación cinematográfica"
										className="absolute bottom-full right-0 z-[70] mb-2 w-52 rounded-xl border border-white/10 bg-[#202020] p-1.5 shadow-2xl"
									>
										<p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-white/45">
											Iluminación cinematográfica
										</p>
										{CINEMATIC_MODES.map((mode) => (
											<button
												key={mode.id}
												type="button"
												role="menuitemradio"
												aria-checked={cinematicMode === mode.id}
												onClick={() => {
													setCinematicMode(mode.id);
													setCinematicEnabled(true);
													setIsCinematicMenuOpen(false);
												}}
												className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors hover:bg-white/10 ${
													cinematicMode === mode.id ? "text-white" : "text-white/65"
												}`}
											>
												{mode.label}
												{cinematicMode === mode.id && <span className="text-[var(--accent)]">✓</span>}
											</button>
										))}
									</div>
								)}
							</div>
						</div>
					)}
					<span className="sr-only" role="status" aria-live="polite">
						{pictureInPictureMessage ?? cinematicError ?? ""}
					</span>
					{/* Like/Dislike */}
					<button aria-label="No me gusta" className="hidden rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white sm:block">
						<ThumbsDown size={18} />
					</button>
					{currentVideo && (
						<button
							onClick={() => void toggleLikedVideo(currentVideo)}
							aria-label={likedVideos.some((video) => video.id === currentVideo.id) ? "Quitar de Música que te gustó" : "Añadir a Música que te gustó"}
							aria-pressed={likedVideos.some((video) => video.id === currentVideo.id)}
							className={`hidden rounded-full p-2 transition-colors hover:bg-white/10 hover:text-white sm:block ${
								likedVideos.some((video) => video.id === currentVideo.id) ? "text-[var(--accent)]" : "text-[var(--text-secondary)]"
							}`}
						>
							<ThumbsUp size={18} fill={likedVideos.some((video) => video.id === currentVideo.id) ? "currentColor" : "none"} />
						</button>
					)}
					{/* Volume controls */}
					<button
						type="button"
						onClick={() => setIsVolumeControlsOpen((open) => !open)}
						aria-label="Abrir controles de volumen"
						aria-expanded={isVolumeControlsOpen}
						aria-controls="player-volume-controls"
						className="hidden rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white sm:block"
					>
						{volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
					</button>
					{/* More */}
					<button aria-label="Más opciones" className="rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white">
						<MoreHorizontal size={18} />
					</button>
					{/* Expand button (right side like YouTube Music) */}
					<button
						onClick={() => {
							if (currentVideo) {
								if (pathname === "/watch") {
									router.push("/");
								} else {
									navigateToVideo({ video: currentVideo, index: Math.max(0, videoQueueIndex) });
								}
							} else {
								toggleExpanded();
							}
						}}
						className="rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white"
						title={currentVideo ? (pathname === "/watch" ? "Minimizar reproductor" : "Abrir reproductor") : "Expandir"}
						aria-label={currentVideo ? (pathname === "/watch" ? "Minimizar reproductor" : "Abrir reproductor") : "Expandir"}
					>
						<ChevronUp size={20} />
					</button>
					{currentVideo && (
						<button
							onClick={() => setCurrentVideo(null)}
							className="rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-white/10 hover:text-white"
							title="Cerrar reproductor"
							aria-label="Cerrar reproductor"
						>
							<X size={18} />
						</button>
					)}
				</div>
			</div>
			{isVolumeControlsOpen && (
				<div
					id="player-volume-controls"
					role="group"
					aria-label="Controles de volumen"
					className="absolute bottom-full right-2 z-[80] mb-2 flex w-[min(16rem,calc(100vw-1rem))] items-center gap-3 rounded-xl border border-white/10 bg-[#252525] px-3 py-3 shadow-2xl sm:right-4"
				>
					<button
						type="button"
						onClick={() => setVolume(volume === 0 ? 70 : 0)}
						aria-label={volume === 0 ? "Activar sonido" : "Silenciar"}
						className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white hover:bg-white/10"
					>
						{volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}
					</button>
					<input
						type="range"
						min={0}
						max={100}
						value={volume}
						onChange={(event) => setVolume(Number(event.target.value))}
						aria-label="Volumen"
						className="min-w-0 flex-1 cursor-pointer accent-white"
					/>
					<span className="w-9 text-right text-xs tabular-nums text-white/65">{volume}%</span>
				</div>
			)}
		</div>
	);
}
