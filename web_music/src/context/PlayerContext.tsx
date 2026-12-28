"use client";

import {
	createContext,
	useContext,
	useState,
	useCallback,
	useRef,
	useEffect,
	useLayoutEffect,
	type ReactNode,
	type RefObject,
} from "react";
import type { Song } from "@/lib/data";
import { useAuth } from "@/context/AuthContext";
import { getSelectedChannel } from "@/lib/playlist-service";
import { getMusicLikes, setMusicLike } from "@/lib/music-like-service";

type ShakaPlayerInstance = InstanceType<typeof import("shaka-player")["default"]["Player"]>;

interface PlayerState {
	currentSong: Song | null;
	currentVideo: PlayerVideo | null;
	isPlaying: boolean;
	volume: number;
	progress: number;
	duration: number;
	shuffle: boolean;
	repeat: "off" | "all" | "one";
	queue: Song[];
	videoQueue: PlayerVideo[];
	videoQueueIndex: number;
	videoQueuePlaylistSlug: string | null;
	likedVideos: PlayerVideo[];
	isExpanded: boolean;
	sidebarOpen: boolean;
	playbackError: string | null;
	likedVideosError: string | null;
	isVideoMiniPlayer: boolean;
	videoMiniProgress: number;
	isVideoMiniDragging: boolean;
	videoFrameReady: boolean;
	videoLoadVersion: number;
}

export interface PlayerVideo {
	id: string;
	numericVideoId?: number;
	title: string;
	artist: string;
	album?: string;
	cover: string;
	streamUrl: string;
	manifestUrl?: string;
	musicable?: boolean;
	durationSeconds?: number;
}

interface PlayerContextType extends PlayerState {
	audioElement: HTMLAudioElement | null;
	videoElementRef: RefObject<HTMLVideoElement | null>;
	setCurrentVideo: (video: PlayerVideo | null, autoplay?: boolean) => void;
	setVideoQueue: (videos: PlayerVideo[], playlistSlug?: string | null) => void;
	addVideoToQueue: (video: PlayerVideo, playNext?: boolean) => void;
	removeVideoFromQueue: (videoId: string) => void;
	clearVideoQueue: () => void;
	nextVideo: () => { video: PlayerVideo; index: number } | null;
	prevVideo: () => { video: PlayerVideo; index: number } | null;
	toggleLikedVideo: (video: PlayerVideo) => Promise<void>;
	playSong: (song: Song) => void;
	togglePlay: () => void;
	setVolume: (vol: number) => void;
	seekTo: (time: number) => void;
	toggleShuffle: () => void;
	cycleRepeat: () => void;
	nextSong: () => void;
	prevSong: () => void;
	setQueue: (songs: Song[]) => void;
	toggleExpanded: () => void;
	setSidebarOpen: (open: boolean) => void;
	setVideoMiniPlayer: (isMiniPlayer: boolean) => void;
	setVideoMiniProgress: (progress: number) => void;
	setVideoMiniDragging: (isDragging: boolean) => void;
}

const PlayerContext = createContext<PlayerContextType | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
	const { isLoggedIn, isLoading: isAuthLoading } = useAuth();
	const audioRef = useRef<HTMLAudioElement | null>(null);
	const videoElementRef = useRef<HTMLVideoElement | null>(null);
	const currentVideoRef = useRef<PlayerVideo | null>(null);
	const loadedVideoIdRef = useRef<string | null>(null);
	const shakaPlayerRef = useRef<ShakaPlayerInstance | null>(null);
	const shakaModuleRef = useRef<Promise<(typeof import("shaka-player"))["default"]> | null>(null);
	const videoLoadSequenceRef = useRef(0);
	const autoplayVideoIdRef = useRef<string | null>(null);
	const [state, setState] = useState<PlayerState>({
		currentSong: null,
		currentVideo: null,
		isPlaying: false,
		volume: 70,
		progress: 0,
		duration: 0,
		shuffle: false,
		repeat: "off",
		queue: [],
		videoQueue: [],
		videoQueueIndex: -1,
		videoQueuePlaylistSlug: null,
		likedVideos: [],
		isExpanded: false,
		sidebarOpen: false,
		playbackError: null,
		likedVideosError: null,
		isVideoMiniPlayer: false,
		videoMiniProgress: 0,
		isVideoMiniDragging: false,
		videoFrameReady: true,
		videoLoadVersion: 0,
	});
	const likesChannelIdRef = useRef<number | null>(null);
	const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);

	useEffect(() => {
		let cancelled = false;
		if (isAuthLoading) return () => {
			cancelled = true;
		};
		if (!isLoggedIn) {
			likesChannelIdRef.current = null;
			setState((prev) => ({
				...prev,
				likedVideos: [],
				likedVideosError: "Inicia sesión para ver tus Me gusta.",
			}));
			return () => {
				cancelled = true;
			};
		}

		async function loadMusicLikes() {
			try {
				const channel = await getSelectedChannel();
				if (cancelled) return;
				if (!channel) {
					likesChannelIdRef.current = null;
					setState((prev) => ({
						...prev,
						likedVideos: [],
						likedVideosError: "Inicia sesión y selecciona un canal para guardar tus Me gusta.",
					}));
					return;
				}
				likesChannelIdRef.current = channel.id;
				const likedVideos = await getMusicLikes(channel.id);
				if (cancelled) return;
				setState((prev) => ({ ...prev, likedVideos, likedVideosError: null }));
			} catch (error) {
				if (cancelled) return;
				console.error("No se pudieron cargar los Me gusta musicales:", error);
				setState((prev) => ({
					...prev,
					likedVideosError: error instanceof Error ? error.message : "No se pudieron cargar los Me gusta.",
				}));
			}
		}
		void loadMusicLikes();
		return () => {
			cancelled = true;
		};
	}, [isAuthLoading, isLoggedIn]);

	// Initialize audio element
	useEffect(() => {
		if (typeof window !== "undefined" && !audioRef.current) {
			audioRef.current = new Audio();
			audioRef.current.volume = state.volume / 100;
			setAudioElement(audioRef.current);

			audioRef.current.addEventListener("timeupdate", () => {
				setState((prev) => ({
					...prev,
					progress: audioRef.current?.currentTime ?? 0,
				}));
			});

			audioRef.current.addEventListener("loadedmetadata", () => {
				setState((prev) => ({
					...prev,
					duration: audioRef.current?.duration ?? 0,
				}));
			});

			audioRef.current.addEventListener("play", () => {
				setState((prev) => ({ ...prev, isPlaying: true }));
			});
			audioRef.current.addEventListener("pause", () => {
				setState((prev) => ({ ...prev, isPlaying: false }));
			});

			audioRef.current.addEventListener("ended", () => {
				setState((prev) => {
					if (prev.repeat === "one") {
						if (audioRef.current) {
							audioRef.current.currentTime = 0;
							audioRef.current.play();
						}
						return prev;
					}
					if (prev.queue.length === 0) return { ...prev, isPlaying: false };
					const currentIndex = prev.queue.findIndex((s) => s.id === prev.currentSong?.id);
					let nextIndex: number;
					if (prev.shuffle) {
						nextIndex = Math.floor(Math.random() * prev.queue.length);
					} else {
						nextIndex = currentIndex + 1;
					}
					if (nextIndex >= prev.queue.length) {
						if (prev.repeat === "all") {
							nextIndex = 0;
						} else {
							return { ...prev, isPlaying: false };
						}
					}
					const nextSong = prev.queue[nextIndex];
					if (nextSong?.audioUrl && audioRef.current) {
						audioRef.current.src = nextSong.audioUrl;
						audioRef.current.play();
					}
					return { ...prev, currentSong: nextSong, progress: 0, isPlaying: !!nextSong?.audioUrl };
				});
			});
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	// Sync volume
	useEffect(() => {
		if (audioRef.current) {
			audioRef.current.volume = state.volume / 100;
		}
	}, [state.volume]);

	const videoSourceKey = state.currentVideo
		? `${state.currentVideo.id}\n${state.currentVideo.manifestUrl ?? ""}\n${state.currentVideo.streamUrl}`
		: null;

	useEffect(() => {
		currentVideoRef.current = state.currentVideo;
	}, [state.currentVideo]);

	useLayoutEffect(() => {
		const mountedVideoElement = videoElementRef.current;
		if (!mountedVideoElement) return;

		const requestId = ++videoLoadSequenceRef.current;
		const currentVideo = state.currentVideo;
		const loadingVideoId = currentVideo?.id;
		const setCurrentPlaybackError = (message: string | null) => {
			setState((prev) => ({ ...prev, playbackError: message }));
		};
		const showVideoFrame = () => {
			if (requestId === videoLoadSequenceRef.current) {
				setState((prev) => prev.videoFrameReady ? prev : { ...prev, videoFrameReady: true });
			}
		};
		const handleLoadedData = () => {
			if (!currentVideo) {
				showVideoFrame();
				return;
			}
			if (currentVideo.manifestUrl) return;
			const expectedSource = new URL(currentVideo.streamUrl, document.baseURI).href;
			if (mountedVideoElement.currentSrc === expectedSource) showVideoFrame();
		};
		const handleNativeError = () => {
			if (requestId !== videoLoadSequenceRef.current) return;
			const videoElement = videoElementRef.current;
			if (!videoElement) return;
			const message = videoElement.error?.message || "No se pudo cargar el video.";
			console.error("Error reproduciendo video:", videoElement.error);
			setCurrentPlaybackError(message);
		};
		mountedVideoElement.addEventListener("loadeddata", handleLoadedData);
		mountedVideoElement.addEventListener("error", handleNativeError);

		async function loadVideo(videoElement: HTMLVideoElement) {
			const shouldAutoplay = !!currentVideo && autoplayVideoIdRef.current === currentVideo.id;
			try {
				if (!currentVideo) {
					videoElement.pause();
					loadedVideoIdRef.current = null;
					showVideoFrame();
					if (shakaPlayerRef.current) {
						await shakaPlayerRef.current.unload();
					} else {
						videoElement.removeAttribute("src");
						videoElement.load();
					}
					return;
				}

				if (!state.isPlaying && !shouldAutoplay) {
					videoElement.pause();
					if (loadedVideoIdRef.current !== currentVideo.id) {
						if (shakaPlayerRef.current) {
							await shakaPlayerRef.current.unload();
							if (requestId !== videoLoadSequenceRef.current) return;
						}
						videoElement.removeAttribute("src");
						videoElement.load();
						loadedVideoIdRef.current = null;
					}
					showVideoFrame();
					return;
				}

				if (!shouldAutoplay || loadedVideoIdRef.current !== currentVideo.id) videoElement.pause();

				if (currentVideo.manifestUrl) {
					if (!shakaModuleRef.current) {
						shakaModuleRef.current = import("shaka-player").then((module) => module.default);
					}
					const shaka = await shakaModuleRef.current;
					if (requestId !== videoLoadSequenceRef.current) return;

					shaka.polyfill.installAll();
					if (!shaka.Player.isBrowserSupported()) {
						throw new Error("Este navegador no es compatible con streaming HLS/DASH.");
					}

					let player = shakaPlayerRef.current;
					const hasLoadedShakaPlayer = !!player;
					if (!player) {
						player = new shaka.Player(videoElement);
						player.configure({
							streaming: {
								retryParameters: {
									timeout: 30000,
									maxAttempts: 3,
									baseDelay: 1000,
									backoffFactor: 2,
								},
							},
						});
						player.addEventListener("error", (event: Event) => {
							const detail = (event as CustomEvent<{ message?: string }>).detail;
							const message = detail?.message || "Shaka Player no pudo reproducir este manifiesto.";
							console.error("Error de Shaka Player:", detail ?? event);
							setCurrentPlaybackError(message);
						});
						shakaPlayerRef.current = player;
					}

					if (hasLoadedShakaPlayer) {
						await player.unload();
						if (requestId !== videoLoadSequenceRef.current) return;
					}
					await player.load(currentVideo.manifestUrl);
					if (requestId !== videoLoadSequenceRef.current) return;
					loadedVideoIdRef.current = currentVideo.id;
					showVideoFrame();
					if (shouldAutoplay && videoElement.paused) {
						await videoElement.play();
					}
					if (shouldAutoplay) autoplayVideoIdRef.current = null;
					return;
				}

				if (shakaPlayerRef.current) {
					await shakaPlayerRef.current.unload();
					if (requestId !== videoLoadSequenceRef.current) return;
				}
				if (videoElement.src !== currentVideo.streamUrl) {
					videoElement.src = currentVideo.streamUrl;
					videoElement.load();
				} else {
					showVideoFrame();
				}
				loadedVideoIdRef.current = currentVideo.id;
				if (shouldAutoplay && videoElement.paused) {
					await videoElement.play();
				}
				if (shouldAutoplay) autoplayVideoIdRef.current = null;
			} catch (error) {
				if (requestId !== videoLoadSequenceRef.current) return;
				if (error instanceof DOMException && error.name === "NotAllowedError" && shouldAutoplay) {
					autoplayVideoIdRef.current = null;
					setState((prev) => loadingVideoId && prev.currentVideo?.id === loadingVideoId
						? { ...prev, isPlaying: false, playbackError: "El navegador bloqueó la reproducción. Presiona reproducir para continuar." }
						: prev);
					return;
				}
				if (error instanceof DOMException && error.name === "NotAllowedError") {
					return;
				}
				if (loadingVideoId && autoplayVideoIdRef.current === loadingVideoId) {
					autoplayVideoIdRef.current = null;
					setState((prev) => prev.currentVideo?.id === loadingVideoId
						? { ...prev, isPlaying: false }
						: prev);
				}
				console.error("No se pudo cargar el medio:", error);
				setCurrentPlaybackError(error instanceof Error ? error.message : "No se pudo reproducir este video.");
			}
		}

		void loadVideo(mountedVideoElement);
		return () => {
			videoLoadSequenceRef.current += 1;
			mountedVideoElement.removeEventListener("loadeddata", handleLoadedData);
			mountedVideoElement.removeEventListener("error", handleNativeError);
		};
	}, [state.currentVideo, state.isPlaying, state.videoLoadVersion, videoSourceKey]);

	useEffect(() => () => {
		const player = shakaPlayerRef.current;
		shakaPlayerRef.current = null;
		if (player) {
			void player.destroy().catch((error: unknown) => {
				console.error("No se pudo destruir Shaka Player:", error);
			});
		}
	}, []);

	useEffect(() => {
		if (videoElementRef.current) {
			videoElementRef.current.volume = state.volume / 100;
		}
	}, [state.volume]);

	useEffect(() => {
		const video = videoElementRef.current;
		if (!video) return;

		const updateProgress = () => {
			setState((prev) => ({
				...prev,
				progress: video.currentTime || 0,
				duration: Number.isFinite(video.duration) ? video.duration : 0,
			}));
		};
		const updatePlaying = () => {
			setState((prev) => ({ ...prev, isPlaying: !video.paused }));
		};

		video.addEventListener("timeupdate", updateProgress);
		video.addEventListener("loadedmetadata", updateProgress);
		video.addEventListener("durationchange", updateProgress);
		video.addEventListener("play", updatePlaying);
		video.addEventListener("pause", updatePlaying);
		video.addEventListener("ended", updatePlaying);
		updateProgress();
		updatePlaying();

		return () => {
			video.removeEventListener("timeupdate", updateProgress);
			video.removeEventListener("loadedmetadata", updateProgress);
			video.removeEventListener("durationchange", updateProgress);
			video.removeEventListener("play", updatePlaying);
			video.removeEventListener("pause", updatePlaying);
			video.removeEventListener("ended", updatePlaying);
		};
	}, [state.currentVideo]);

	const playSong = useCallback((song: Song) => {
		videoElementRef.current?.pause();
		if (audioRef.current) {
			if (song.audioUrl) {
				audioRef.current.src = song.audioUrl;
				audioRef.current.play().catch(() => {});
			} else {
				audioRef.current.pause();
				audioRef.current.src = "";
			}
		}
		setState((prev) => ({
			...prev,
			currentVideo: null,
			currentSong: song,
			isPlaying: !!song.audioUrl,
			progress: 0,
			duration: song.durationSeconds,
			playbackError: null,
		}));
	}, []);

	const setCurrentVideo = useCallback((video: PlayerVideo | null, autoplay = false) => {
		videoLoadSequenceRef.current += 1;
		if (video) {
			audioRef.current?.pause();
			const isSameVideo = currentVideoRef.current?.id === video.id;
			videoElementRef.current?.pause();
			currentVideoRef.current = video;
			autoplayVideoIdRef.current = autoplay ? video.id : null;
			setState((prev) => ({
				...prev,
				currentSong: null,
				currentVideo: video,
				playbackError: null,
				videoQueueIndex: prev.videoQueue.findIndex((item) => item.id === video.id) >= 0
					? prev.videoQueue.findIndex((item) => item.id === video.id)
					: prev.videoQueueIndex,
				isPlaying: autoplay,
				progress: prev.currentVideo?.id === video.id ? prev.progress : 0,
				duration: prev.currentVideo?.id === video.id ? prev.duration : 0,
				videoFrameReady: isSameVideo ? prev.videoFrameReady : false,
				videoLoadVersion: prev.videoLoadVersion + 1,
			}));
			return;
		}

		autoplayVideoIdRef.current = null;
		currentVideoRef.current = null;
		setState((prev) => ({
			...prev,
			currentVideo: null,
			isPlaying: false,
			progress: 0,
			duration: 0,
			playbackError: null,
			videoFrameReady: true,
			videoLoadVersion: prev.videoLoadVersion + 1,
		}));
	}, []);

	const setVideoQueue = useCallback((videos: PlayerVideo[], playlistSlug: string | null = null) => {
		setState((prev) => {
			const currentIndex = videos.findIndex((video) => video.id === prev.currentVideo?.id);
			return {
				...prev,
				videoQueue: videos,
				videoQueueIndex: currentIndex >= 0 ? currentIndex : 0,
				videoQueuePlaylistSlug: playlistSlug,
			};
		});
	}, []);

	const addVideoToQueue = useCallback((video: PlayerVideo, playNext = false) => {
		setState((prev) => {
			const existingIndex = prev.videoQueue.findIndex((item) => item.id === video.id);
			const queueWithoutVideo = existingIndex >= 0 && video.id !== prev.currentVideo?.id
				? prev.videoQueue.filter((_, index) => index !== existingIndex)
				: [...prev.videoQueue];
			const currentIndex = queueWithoutVideo.findIndex((item) => item.id === prev.currentVideo?.id);
			const insertAt = playNext && currentIndex >= 0 ? currentIndex + 1 : queueWithoutVideo.length;
			const videoQueue = queueWithoutVideo;
			videoQueue.splice(insertAt, 0, video);
			return {
				...prev,
				videoQueue,
				videoQueueIndex: currentIndex,
				videoQueuePlaylistSlug: null,
			};
		});
	}, []);

	const removeVideoFromQueue = useCallback((videoId: string) => {
		setState((prev) => {
			const videoQueue = prev.videoQueue.filter((video) => video.id !== videoId);
			if (videoQueue.length === prev.videoQueue.length) return prev;
			const currentIndex = videoQueue.findIndex((video) => video.id === prev.currentVideo?.id);
			return {
				...prev,
				videoQueue,
				videoQueueIndex: currentIndex,
				videoQueuePlaylistSlug: null,
			};
		});
	}, []);

	const clearVideoQueue = useCallback(() => {
		setState((prev) => ({
			...prev,
			videoQueue: [],
			videoQueueIndex: -1,
			videoQueuePlaylistSlug: null,
		}));
	}, []);

	const nextVideo = useCallback(() => {
		const { videoQueue, videoQueueIndex, repeat, shuffle, currentVideo } = state;
		if (!videoQueue.length || videoQueueIndex < 0) return null;
		if (repeat === "one" && currentVideo && videoElementRef.current) {
			videoElementRef.current.currentTime = 0;
			if (state.isPlaying) {
				autoplayVideoIdRef.current = currentVideo.id;
				setState((prev) => ({ ...prev, isPlaying: true }));
			}
			return { video: currentVideo, index: videoQueueIndex };
		}

		let nextIndex = videoQueueIndex + 1;
		if (shuffle && videoQueue.length > 1) {
			const choices = videoQueue.map((_, index) => index).filter((index) => index !== videoQueueIndex);
			nextIndex = choices[Math.floor(Math.random() * choices.length)];
		} else if (nextIndex >= videoQueue.length) {
			if (repeat !== "all") {
				setState((prev) => ({ ...prev, isPlaying: false }));
				return null;
			}
			nextIndex = 0;
		}

		const next = videoQueue[nextIndex];
		if (!next) return null;
		audioRef.current?.pause();
		setCurrentVideo(next, state.isPlaying);
		return { video: next, index: nextIndex };
	}, [setCurrentVideo, state]);

	const prevVideo = useCallback(() => {
		const { videoQueue, videoQueueIndex, repeat, currentVideo } = state;
		if (!videoQueue.length || videoQueueIndex < 0) return null;
		const element = videoElementRef.current;
		if (element && element.currentTime > 3 && currentVideo) {
			element.currentTime = 0;
			void element.play().catch((error: unknown) => {
				console.error("No se pudo reiniciar el video:", error);
			});
			return { video: currentVideo, index: videoQueueIndex };
		}

		let previousIndex = videoQueueIndex - 1;
		if (previousIndex < 0) {
			if (repeat !== "all") return null;
			previousIndex = videoQueue.length - 1;
		}

		const previous = videoQueue[previousIndex];
		if (!previous) return null;
		setCurrentVideo(previous, state.isPlaying);
		return { video: previous, index: previousIndex };
	}, [setCurrentVideo, state]);

	const toggleLikedVideo = useCallback(async (video: PlayerVideo) => {
		let channelId = likesChannelIdRef.current;
		if (!channelId) {
			try {
				const channel = await getSelectedChannel();
				channelId = channel?.id ?? null;
				likesChannelIdRef.current = channelId;
			} catch (error) {
				console.error("No se pudo obtener el canal para guardar el Me gusta:", error);
				setState((prev) => ({
					...prev,
					likedVideosError: error instanceof Error ? error.message : "No se pudo obtener el canal seleccionado.",
				}));
				return;
			}
			if (!channelId) {
				setState((prev) => ({
					...prev,
					likedVideosError: "Inicia sesión y selecciona un canal para guardar tus Me gusta.",
				}));
				return;
			}
		}

		const wasLiked = state.likedVideos.some((item) => item.id === video.id);
		const nextLikedVideos = wasLiked
			? state.likedVideos.filter((item) => item.id !== video.id)
			: [video, ...state.likedVideos];
		setState((prev) => ({ ...prev, likedVideos: nextLikedVideos, likedVideosError: null }));

		try {
			await setMusicLike(channelId, video.id, !wasLiked);
		} catch (error) {
			console.error("No se pudo actualizar el Me gusta musical:", error);
			setState((prev) => ({
				...prev,
				likedVideos: wasLiked
					? [video, ...prev.likedVideos.filter((item) => item.id !== video.id)]
					: prev.likedVideos.filter((item) => item.id !== video.id),
				likedVideosError: error instanceof Error ? error.message : "No se pudo actualizar el Me gusta.",
			}));
		}
	}, [state.likedVideos]);

	const togglePlay = useCallback(() => {
		if (state.currentVideo && videoElementRef.current) {
			if (videoElementRef.current.paused) {
				autoplayVideoIdRef.current = state.currentVideo.id;
				setState((prev) => ({ ...prev, isPlaying: true, playbackError: null }));
			} else {
				autoplayVideoIdRef.current = null;
				videoElementRef.current.pause();
				setState((prev) => ({ ...prev, isPlaying: false }));
			}
			return;
		}

		setState((prev) => {
			if (audioRef.current && prev.currentSong?.audioUrl) {
				if (prev.isPlaying) {
					audioRef.current.pause();
				} else {
					audioRef.current.play().catch(() => {});
				}
			}
			return { ...prev, isPlaying: !prev.isPlaying };
		});
	}, [state.currentVideo]);

	const setVolume = useCallback((volume: number) => {
		if (videoElementRef.current) videoElementRef.current.volume = volume / 100;
		setState((prev) => ({ ...prev, volume }));
	}, []);

	const seekTo = useCallback((time: number) => {
		if (state.currentVideo && videoElementRef.current) {
			videoElementRef.current.currentTime = time;
		}
		if (audioRef.current && audioRef.current.src) {
			audioRef.current.currentTime = time;
		}
		setState((prev) => ({ ...prev, progress: time }));
	}, [state.currentVideo]);

	const toggleShuffle = useCallback(() => {
		setState((prev) => ({ ...prev, shuffle: !prev.shuffle }));
	}, []);

	const cycleRepeat = useCallback(() => {
		setState((prev) => ({
			...prev,
			repeat: prev.repeat === "off" ? "all" : prev.repeat === "all" ? "one" : "off",
		}));
	}, []);

	const nextSong = useCallback(() => {
		if (state.currentVideo) {
			nextVideo();
			return;
		}
		setState((prev) => {
			if (prev.queue.length === 0 || !prev.currentSong) return prev;
			const currentIndex = prev.queue.findIndex((s) => s.id === prev.currentSong?.id);
			let nextIndex: number;
			if (prev.shuffle) {
				nextIndex = Math.floor(Math.random() * prev.queue.length);
			} else {
				nextIndex = (currentIndex + 1) % prev.queue.length;
			}
			const next = prev.queue[nextIndex];
			if (audioRef.current && next?.audioUrl) {
				audioRef.current.src = next.audioUrl;
				audioRef.current.play().catch(() => {});
			} else if (audioRef.current) {
				audioRef.current.pause();
				audioRef.current.src = "";
			}
			return { ...prev, currentSong: next, progress: 0, isPlaying: !!next?.audioUrl, duration: next?.durationSeconds ?? 0 };
		});
	}, [nextVideo, state.currentVideo]);

	const prevSong = useCallback(() => {
		if (state.currentVideo) {
			prevVideo();
			return;
		}
		setState((prev) => {
			if (prev.queue.length === 0 || !prev.currentSong) return prev;
			// If past 3 seconds, restart current song
			if (audioRef.current && audioRef.current.currentTime > 3) {
				audioRef.current.currentTime = 0;
				return { ...prev, progress: 0 };
			}
			const currentIndex = prev.queue.findIndex((s) => s.id === prev.currentSong?.id);
			const prevIndex = currentIndex <= 0 ? prev.queue.length - 1 : currentIndex - 1;
			const prevSongItem = prev.queue[prevIndex];
			if (audioRef.current && prevSongItem?.audioUrl) {
				audioRef.current.src = prevSongItem.audioUrl;
				audioRef.current.play().catch(() => {});
			} else if (audioRef.current) {
				audioRef.current.pause();
				audioRef.current.src = "";
			}
			return { ...prev, currentSong: prevSongItem, progress: 0, isPlaying: !!prevSongItem?.audioUrl, duration: prevSongItem?.durationSeconds ?? 0 };
		});
	}, [prevVideo, state.currentVideo]);

	const setQueue = useCallback((songs: Song[]) => {
		setState((prev) => ({ ...prev, queue: songs }));
	}, []);

	const toggleExpanded = useCallback(() => {
		setState((prev) => ({ ...prev, isExpanded: !prev.isExpanded }));
	}, []);

	const setSidebarOpen = useCallback((open: boolean) => {
		setState((prev) => ({ ...prev, sidebarOpen: open }));
	}, []);

	const setVideoMiniPlayer = useCallback((isMiniPlayer: boolean) => {
		setState((prev) => ({
			...prev,
			isVideoMiniPlayer: isMiniPlayer,
			videoMiniProgress: isMiniPlayer ? 1 : 0,
			isVideoMiniDragging: false,
		}));
	}, []);

	const setVideoMiniProgress = useCallback((progress: number) => {
		setState((prev) => ({
			...prev,
			videoMiniProgress: Math.max(0, Math.min(1, progress)),
		}));
	}, []);

	const setVideoMiniDragging = useCallback((isDragging: boolean) => {
		setState((prev) => ({ ...prev, isVideoMiniDragging: isDragging }));
	}, []);

	return (
		<PlayerContext.Provider
			value={{
				...state,
				playbackError: state.playbackError,
				audioElement,
				videoElementRef,
				setCurrentVideo,
				setVideoQueue,
				addVideoToQueue,
				removeVideoFromQueue,
				clearVideoQueue,
				nextVideo,
				prevVideo,
				toggleLikedVideo,
				playSong,
				togglePlay,
				setVolume,
				seekTo,
				toggleShuffle,
				cycleRepeat,
				nextSong,
				prevSong,
				setQueue,
				toggleExpanded,
				setSidebarOpen,
				setVideoMiniPlayer,
				setVideoMiniProgress,
				setVideoMiniDragging,
			}}
		>
			{children}
		</PlayerContext.Provider>
	);
}

export function usePlayer() {
	const ctx = useContext(PlayerContext);
	if (!ctx) throw new Error("usePlayer must be used within PlayerProvider");
	return ctx;
}
