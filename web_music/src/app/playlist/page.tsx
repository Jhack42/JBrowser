"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Clock3, Heart, ListMusic, LoaderCircle, LockKeyhole, LogIn, Play, Shuffle, Video, Volume2 } from "lucide-react";
import { requestLoginModal } from "@/components/AuthGate";
import { useAuth } from "@/context/AuthContext";
import { usePlayer, type PlayerVideo } from "@/context/PlayerContext";
import { getLocalStreamUrl, getRecommendedMusicVideos, getVideoManifestUrl, type ApiMusicVideo } from "@/lib/video-service";
import { getMusicLikes } from "@/lib/music-like-service";
import { normalizeMinioUrl } from "@/lib/config";
import { getMyPlaylistVideos, getMyPlaylists, getPlaylistBySlug, getSelectedChannelId, type MusicPlaylistVideo } from "@/lib/playlist-service";
import {
	clearCinematicLighting,
	createCinematicLightingGeometry,
	createCinematicLightingState,
	syncCinematicLighting,
} from "@/lib/cinematic-lighting";

type PlaylistView = {
	nombre: string;
	descripcion: string | null;
	slug: string;
	privacidad: string;
	totalVideos: number;
	thumbnailUrl: string | null;
	canalNombre: string;
};

type PlaylistLoadResult = {
	list: string;
	playlist: PlaylistView | null;
	videos: MusicPlaylistVideo[];
	error: string | null;
};

type SortMode = "manual" | "title" | "title-desc";
type VideoFilter = "all" | "videos" | "shorts";
const EMPTY_PLAYLIST_VIDEOS: MusicPlaylistVideo[] = [];

function formatDuration(seconds: number) {
	const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
	return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function getImage(url: string | null | undefined) {
	return url ? normalizeMinioUrl(url) ?? url : null;
}

function toPlayerVideo(video: MusicPlaylistVideo): PlayerVideo {
	return {
		id: video.videoSlug,
		title: video.titulo,
		artist: video.canalNombre || "Canal",
		cover: getImage(video.thumbnailUrl) ?? "",
		streamUrl: getLocalStreamUrl(video.videoSlug),
		manifestUrl: getVideoManifestUrl(video),
		musicable: true,
		durationSeconds: video.duracionSegundos,
	};
}

function PlaylistContent() {
	const searchParams = useSearchParams();
	const list = searchParams.get("list");
	const { isLoggedIn, isLoading: authLoading } = useAuth();
	const { currentVideo, isPlaying, setCurrentVideo, setVideoQueue } = usePlayer();
	const [loadResult, setLoadResult] = useState<PlaylistLoadResult | null>(null);
	const [recommendations, setRecommendations] = useState<ApiMusicVideo[]>([]);
	const [recommendationsLoading, setRecommendationsLoading] = useState(true);
	const [recommendationsError, setRecommendationsError] = useState<string | null>(null);
	const [filter, setFilter] = useState<VideoFilter>("all");
	const [sort, setSort] = useState<SortMode>("manual");

	useEffect(() => {
		if (!list || authLoading) return;
		const listSlug = list;

		let active = true;
		async function loadPlaylist() {
			try {
				let playlist: PlaylistView;
				let videos: MusicPlaylistVideo[];

				if (listSlug === "LM") {
					if (!isLoggedIn) throw new Error("Inicia sesión para ver Música que te gustó.");
					const channelId = await getSelectedChannelId();
					if (!channelId) throw new Error("Selecciona un canal para ver tus canciones que te gustaron.");
					const likedVideos = await getMusicLikes(channelId);
					videos = likedVideos.map((video, index) => ({
						videoSlug: video.id,
						titulo: video.title,
						duracionSegundos: video.durationSeconds ?? 0,
						nOrden: index + 1,
						canalNombre: video.artist,
						canalSlug: "",
						thumbnailUrl: video.cover || null,
						manifestUrl: video.manifestUrl,
					}));
					playlist = {
						nombre: "Música que te gustó",
						descripcion: "Tus videos musicales favoritos, reunidos en un solo lugar.",
						slug: "LM",
						privacidad: "Personal",
						totalVideos: videos.length,
						thumbnailUrl: videos[0]?.thumbnailUrl ?? null,
						canalNombre: "",
					};
				} else {
					let myPlaylist: Awaited<ReturnType<typeof getMyPlaylists>>["playlists"][number] | undefined;
					let channelId: number | null = null;
					if (isLoggedIn) {
						const ownPlaylists = await getMyPlaylists();
						channelId = ownPlaylists.channelId;
						myPlaylist = ownPlaylists.playlists.find((item) => item.slug === listSlug);
					}

					if (myPlaylist && channelId) {
						const playlistVideos = await getMyPlaylistVideos(channelId, myPlaylist.id);
						playlist = {
							nombre: myPlaylist.nombre,
							descripcion: myPlaylist.descripcion,
							slug: myPlaylist.slug,
							privacidad: myPlaylist.privacidad,
							totalVideos: myPlaylist.totalVideos,
							thumbnailUrl: myPlaylist.thumbnailUrl,
							canalNombre: "",
						};
						videos = playlistVideos;
					} else {
						const publicPlaylist = await getPlaylistBySlug(listSlug);
						playlist = {
							...publicPlaylist.playlist,
							thumbnailUrl: publicPlaylist.videos[0]?.thumbnailUrl ?? null,
							canalNombre: "",
						};
						videos = publicPlaylist.videos;
					}
				}

				if (!active) return;
				setFilter("all");
				setSort("manual");
				setLoadResult({ list: listSlug, playlist, videos, error: null });
			} catch (error) {
				if (!active) return;
				console.error("Error cargando playlist:", error);
				setLoadResult({
					list: listSlug,
					playlist: null,
					videos: [],
					error: error instanceof Error ? error.message : "No se pudo cargar la playlist.",
				});
			}
		}

		void loadPlaylist();
		return () => {
			active = false;
		};
	}, [authLoading, isLoggedIn, list]);

	useEffect(() => {
		let active = true;
		getRecommendedMusicVideos()
			.then((items) => {
				if (active) setRecommendations(items);
			})
			.catch((error: unknown) => {
				if (!active) return;
				console.error("Error cargando sugerencias:", error);
				setRecommendationsError(error instanceof Error ? error.message : "No se pudieron cargar las sugerencias.");
			})
			.finally(() => {
				if (active) setRecommendationsLoading(false);
			});
		return () => {
			active = false;
		};
	}, []);

	const result = list && loadResult?.list === list ? loadResult : null;
	const playlist = result?.playlist ?? null;
	const videos = result?.videos ?? EMPTY_PLAYLIST_VIDEOS;
	const playingVideoId = isPlaying ? currentVideo?.id : null;
	const cover = getImage(playlist?.thumbnailUrl ?? videos[0]?.thumbnailUrl);
	const displayedVideos = useMemo(() => videos
		.map((video, index) => ({ video, index }))
		.filter(({ video }) => filter === "all"
			|| (filter === "shorts" ? video.duracionSegundos <= 60 : video.duracionSegundos > 60))
		.sort((a, b) => sort === "title"
			? a.video.titulo.localeCompare(b.video.titulo, "es")
			: sort === "title-desc"
				? b.video.titulo.localeCompare(a.video.titulo, "es")
				: a.index - b.index),
	[videos, filter, sort]);
	const playerVideos = useMemo(() => videos.map(toPlayerVideo), [videos]);
	const totalDuration = videos.reduce((total, video) => total + video.duracionSegundos, 0);

	useEffect(() => {
		const rootStyle = document.documentElement.style;
		const previousImage = rootStyle.getPropertyValue("--playlist-cover-image");
		if (!cover) {
			clearCinematicLighting();
			return;
		}

		const coverUrl = new URL(cover, window.location.href).href;
		rootStyle.setProperty("--playlist-cover-image", `url("${coverUrl}")`);
		let active = true;
		let frame = 0;
		let currentState: ReturnType<typeof createCinematicLightingState> | null = null;
		const image = new window.Image();
		image.crossOrigin = "anonymous";

		const sendLighting = () => {
			if (!active || !currentState) return;
			const state = currentState;
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				if (!active) return;
				const source = document.querySelector<HTMLElement>(".app-shell");
				const bounds = source?.getBoundingClientRect();
				const geometry = bounds
					? createCinematicLightingGeometry(bounds, 0, 70)
					: undefined;
				syncCinematicLighting({ ...state, geometry });
			});
		};

		image.onload = () => {
			if (!active) return;
			try {
				currentState = createCinematicLightingState(image);
				sendLighting();
			} catch (error) {
				console.warn("No se pudo analizar la portada para la iluminación cinematográfica:", error);
				clearCinematicLighting();
			}
		};
		image.onerror = () => {
			if (!active) return;
			console.warn("No se pudo cargar la portada para la iluminación cinematográfica.");
			clearCinematicLighting();
		};
		image.src = coverUrl;
		const source = document.querySelector<HTMLElement>(".app-shell");
		const observer = source ? new ResizeObserver(sendLighting) : null;
		if (source) observer?.observe(source);
		window.addEventListener("resize", sendLighting);

		return () => {
			active = false;
			cancelAnimationFrame(frame);
			observer?.disconnect();
			window.removeEventListener("resize", sendLighting);
			image.onload = null;
			image.onerror = null;
			clearCinematicLighting();
			if (previousImage) {
				rootStyle.setProperty("--playlist-cover-image", previousImage);
			} else {
				rootStyle.removeProperty("--playlist-cover-image");
			}
		};
	}, [cover]);

	function startPlaylist(index = 0) {
		const selected = playerVideos[index];
		if (!selected || !list) return;
		setVideoQueue(playerVideos, list);
		setCurrentVideo(selected, true);
	}

	function startRecommendation(video: ApiMusicVideo, index: number) {
		const queue = recommendations.map((item) => ({
			id: item.slug,
			title: item.titulo,
			artist: item.canal?.nombre || "Canal",
			cover: getImage(item.thumbnailUrl) ?? "",
			streamUrl: getLocalStreamUrl(item.slug),
			manifestUrl: getVideoManifestUrl(item),
			musicable: item.musicable,
			durationSeconds: item.durationSeconds,
		}));
		setVideoQueue(queue);
		const selected = queue[index];
		if (selected) setCurrentVideo(selected, true);
	}

	if (!list) {
		return (
			<PlaylistMessage
				icon={<ListMusic size={30} />}
				message="Selecciona una playlist desde la barra lateral."
				action={<Link href="/playlist?list=LM" className="mt-4 inline-flex rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Música que te gustó</Link>}
			/>
		);
	}

	if (authLoading || !result) {
		return <div className="flex min-h-[55vh] items-center justify-center"><LoaderCircle className="animate-spin text-white/60" size={30} /></div>;
	}

	if (result.error || !playlist) {
		const needsLogin = list === "LM" && !isLoggedIn;
		return (
			<PlaylistMessage
				icon={needsLogin ? <LogIn size={30} /> : <LockKeyhole size={30} />}
				message={result.error || "No se encontró esta playlist."}
				action={needsLogin
					? <button type="button" onClick={() => requestLoginModal()} className="mt-4 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black">Iniciar sesión</button>
					: <Link href="/playlist?list=LM" className="mt-4 inline-flex rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold text-white">Volver a Música que te gustó</Link>}
			/>
		);
	}

	return (
		<main className="relative min-h-full overflow-hidden">
			<div className="relative z-10 mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 sm:py-8 lg:px-10">
				<div className="grid gap-8 xl:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] xl:gap-10">
					<header className="relative isolate flex min-w-0 flex-col items-center text-center">
						<div className="relative aspect-video w-full max-w-[360px] overflow-hidden rounded-xl bg-white/[0.06] shadow-2xl shadow-black/40 xl:max-w-[280px]">
							{cover ? (
								<Image src={cover} alt={`Portada de ${playlist.nombre}`} fill priority unoptimized sizes="280px" className="object-cover" />
							) : (
								<div className="flex h-full items-center justify-center text-white/55">{list === "LM" ? <Heart size={54} /> : <ListMusic size={54} />}</div>
							)}
						</div>

						<div className="min-w-0 pt-4">
							<h1 className="break-words text-2xl font-bold tracking-tight text-white sm:text-3xl">{playlist.nombre}</h1>
							{playlist.canalNombre && <p className="mt-1 text-sm font-medium text-white/75">{playlist.canalNombre}</p>}
							<p className="mt-2 text-sm text-white/60">
								{list === "LM" ? "Playlist autogenerada" : `Playlist · ${playlist.privacidad}`}
							</p>
							<p className="mt-1 text-xs text-white/50">
								{videos.length} {videos.length === 1 ? "pista" : "pistas"}
								{totalDuration > 0 && ` · ${formatDuration(totalDuration)}`}
							</p>
							{playlist.descripcion && <p className="mt-2 line-clamp-2 text-xs leading-5 text-white/50">{playlist.descripcion}</p>}
						</div>

						<div className="mt-4 flex items-center justify-center gap-3">
							<button
								type="button"
								onClick={() => startPlaylist()}
								disabled={playerVideos.length === 0}
								aria-label="Reproducir playlist"
								className="inline-flex size-11 items-center justify-center rounded-full bg-white text-black transition hover:scale-105 hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-45"
							>
								<Play size={19} fill="currentColor" />
							</button>
							<button
								type="button"
								onClick={() => startPlaylist(Math.floor(Math.random() * playerVideos.length))}
								disabled={playerVideos.length === 0}
								aria-label="Reproducir en orden aleatorio"
								className="inline-flex size-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-45"
							>
								<Shuffle size={18} />
							</button>
						</div>
					</header>

					<section aria-label="Canciones de la playlist" className="min-w-0">
						<div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
							<div className="flex gap-1 overflow-x-auto">
								{([
									["all", "Todo"],
									["videos", "Videos"],
									["shorts", "Shorts"],
								] as const).map(([value, label]) => (
									<button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${filter === value ? "bg-white text-black" : "bg-white/[0.08] text-white/70 hover:bg-white/[0.14]"}`}>
										{label}
									</button>
								))}
							</div>
							<select value={sort} onChange={(event) => setSort(event.target.value as SortMode)} aria-label="Ordenar canciones" className="max-w-36 rounded-full border border-white/10 bg-[#181818] px-3 py-1.5 text-xs text-white/80 outline-none">
								<option value="manual">Orden original</option>
								<option value="title">Título A-Z</option>
								<option value="title-desc">Título Z-A</option>
							</select>
						</div>

						{displayedVideos.length > 0 ? (
							<div className="space-y-0.5">
								{displayedVideos.map(({ video, index }) => (
									<button key={`${video.videoSlug}-${index}`} type="button" onClick={() => startPlaylist(index)} aria-current={playingVideoId === video.videoSlug ? "true" : undefined} className={`group flex w-full min-w-0 items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-white/[0.07] sm:gap-3.5 ${playingVideoId === video.videoSlug ? "bg-white/[0.06]" : ""}`}>
										<div className="relative size-10 shrink-0 overflow-hidden rounded-md bg-white/[0.06]">
											{getImage(video.thumbnailUrl) ? <Image src={getImage(video.thumbnailUrl)!} alt="" fill unoptimized sizes="40px" className="object-cover" /> : <div className="flex h-full items-center justify-center text-white/35"><Video size={18} /></div>}
											{playingVideoId === video.videoSlug && (
												<span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white">
													<span className="sr-only">Reproduciéndose ahora</span>
													<Volume2 size={19} aria-hidden="true" className="animate-pulse" />
												</span>
											)}
										</div>
										<span className="min-w-0 flex-1">
											<span className="block truncate text-sm font-semibold text-white">{video.titulo}</span>
											<span className="mt-0.5 block truncate text-xs text-white/55">{video.canalNombre || "Canal"}</span>
										</span>
										<span className="shrink-0 text-xs tabular-nums text-white/50">{formatDuration(video.duracionSegundos)}</span>
										<span className="flex w-5 shrink-0 items-center justify-center text-white/70">
											<span className="group-hover:hidden">{index + 1}</span>
											<Play size={13} fill="currentColor" className="mx-auto hidden group-hover:block" />
										</span>
									</button>
								))}
							</div>
						) : (
							<div className="flex min-h-40 flex-col items-center justify-center text-center text-sm text-white/55">
								<ListMusic size={26} className="mb-3" />
								{videos.length === 0 ? "Esta playlist todavía no tiene canciones." : "No hay canciones en esta categoría."}
							</div>
						)}
					</section>
				</div>

				<section aria-labelledby="playlist-suggestions" className="mt-12">
					<div className="mb-4 flex items-end justify-between border-b border-white/10 pb-3">
						<div>
							<p className="text-xs font-semibold uppercase tracking-[0.16em] text-white/45">Para seguir escuchando</p>
							<h2 id="playlist-suggestions" className="mt-1 text-xl font-bold text-white">Sugerencias</h2>
						</div>
						<span className="text-xs text-white/45">{recommendations.length} videos</span>
					</div>
					{recommendationsLoading ? (
						<div className="flex min-h-36 items-center justify-center"><LoaderCircle className="animate-spin text-white/50" size={24} /></div>
					) : recommendationsError ? (
						<p role="alert" className="rounded-lg border border-red-900/50 bg-red-950/20 px-4 py-3 text-sm text-red-300">{recommendationsError}</p>
					) : recommendations.length > 0 ? (
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
							{recommendations.slice(0, 12).map((video, index) => (
								<button key={video.slug} type="button" onClick={() => startRecommendation(video, index)} className="group flex min-w-0 items-center gap-3 rounded-xl p-2 text-left transition-colors hover:bg-white/[0.07]">
									<div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-white/[0.06] sm:w-40">
										{getImage(video.thumbnailUrl) && <Image src={getImage(video.thumbnailUrl)!} alt="" fill unoptimized sizes="160px" className="object-cover transition-transform duration-300 group-hover:scale-105" />}
										<span className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-[10px] tabular-nums text-white">{formatDuration(video.durationSeconds)}</span>
									</div>
									<span className="min-w-0 flex-1">
										<span className="line-clamp-2 block text-sm font-semibold text-white">{video.titulo}</span>
										<span className="mt-1 block truncate text-xs text-white/55">{video.canal?.nombre || "Canal"}</span>
									</span>
									<Clock3 size={15} className="mr-1 shrink-0 text-white/35" />
								</button>
							))}
						</div>
					) : (
						<p className="rounded-xl px-4 py-8 text-center text-sm text-white/50">No hay sugerencias disponibles por ahora.</p>
					)}
				</section>
			</div>
		</main>
	);
}

function PlaylistMessage({ icon, message, action }: { icon: React.ReactNode; message: string; action?: React.ReactNode }) {
	return (
		<div className="flex min-h-[55vh] flex-col items-center justify-center px-5 text-center text-white/65">
			<div className="text-white/45">{icon}</div>
			<p className="mt-4 max-w-md text-sm">{message}</p>
			{action}
		</div>
	);
}

export default function PlaylistPage() {
	return (
		<Suspense fallback={<div className="flex min-h-[55vh] items-center justify-center"><LoaderCircle className="animate-spin text-white/60" size={30} /></div>}>
			<PlaylistContent />
		</Suspense>
	);
}
