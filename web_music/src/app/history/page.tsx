"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Clock3, LoaderCircle, Search } from "lucide-react";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { getSelectedChannel } from "@/lib/playlist-service";
import { getLocalStreamUrl } from "@/lib/video-service";
import { usePlayer } from "@/context/PlayerContext";

interface HistoryVideo {
	id: number;
	videoId: number;
	fechaHistorial: string;
	videoSlug: string;
	videoTitulo: string;
	durationSeconds: number;
	videoTipoId: number;
	videoTipo: string;
	musicable: boolean;
	ultimoSegundoVisto: number;
	completado: boolean;
	terminoEn: string;
	thumbnailUrl: string | null;
	canalNombre: string;
	plataforma?: { id: number; nombre: string; urlImg: string | null } | null;
}

interface HistoryDay {
	fecha: string;
	videos: HistoryVideo[];
}

interface HistoryResponse {
	success: boolean;
	historial?: HistoryDay[];
	hasMore?: boolean;
	message?: string;
}

const DAYS_PER_PAGE = 2;

function formatDay(value: string) {
	const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
	const date = dateOnly
		? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
		: new Date(value);
	if (Number.isNaN(date.getTime())) return value;
	const today = new Date();
	const yesterday = new Date();
	yesterday.setDate(today.getDate() - 1);
	if (date.getFullYear() === today.getFullYear()
		&& date.getMonth() === today.getMonth()
		&& date.getDate() === today.getDate()) return "Hoy";
	if (date.getFullYear() === yesterday.getFullYear()
		&& date.getMonth() === yesterday.getMonth()
		&& date.getDate() === yesterday.getDate()) return "Ayer";
	return date.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
}

function formatDuration(seconds: number) {
	const safeSeconds = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
	const hours = Math.floor(safeSeconds / 3600);
	const minutes = Math.floor((safeSeconds % 3600) / 60);
	const remainder = safeSeconds % 60;
	return hours
		? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
		: `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export default function HistoryPage() {
	const { setCurrentVideo } = usePlayer();
	const [search, setSearch] = useState("");
	const [history, setHistory] = useState<HistoryDay[]>([]);
	const [channelName, setChannelName] = useState("");
	const [channelId, setChannelId] = useState<number | null>(null);
	const [historyContextReady, setHistoryContextReady] = useState(false);
	const [loading, setLoading] = useState(true);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [offset, setOffset] = useState(0);
	const [error, setError] = useState<string | null>(null);

	const fetchHistory = useCallback(async (currentChannelId: number, currentOffset: number, append: boolean, signal?: AbortSignal) => {
		const params = new URLSearchParams({
			offset: String(currentOffset),
			limit: String(DAYS_PER_PAGE),
		});
		const response = await fetch(`${getApiUrl()}/music/canales/${currentChannelId}/historial?${params.toString()}`, {
			credentials: "include",
			cache: "no-store",
			signal,
		});
		const data = await response.json() as HistoryResponse;
		if (!response.ok || !data.success) {
			throw new Error(data.message || `No se pudo cargar el historial (${response.status}).`);
		}

		setHistory((current) => append
			? [...current, ...(data.historial ?? [])]
			: data.historial ?? []);
		setHasMore(data.hasMore ?? false);
		setOffset(currentOffset + DAYS_PER_PAGE);
	}, []);

	useEffect(() => {
		const controller = new AbortController();
		async function loadHistoryContext() {
			try {
				const channel = await getSelectedChannel();
				if (controller.signal.aborted) return;
				setChannelId(channel?.id ?? null);
				setChannelName(channel?.nombre ?? "");
				if (!channel) setLoading(false);
				setHistoryContextReady(true);
			} catch (loadError: unknown) {
				if (controller.signal.aborted) return;
				console.error("Error cargando historial:", loadError);
				setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el historial.");
			}
		}
		void loadHistoryContext();
		return () => controller.abort();
	}, []);

	useEffect(() => {
		if (!historyContextReady || channelId === null) return;

		const controller = new AbortController();
		Promise.resolve()
			.then(() => fetchHistory(channelId, 0, false, controller.signal))
			.catch((loadError: unknown) => {
				if (controller.signal.aborted) return;
				console.error("Error cargando historial:", loadError);
				setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el historial.");
			})
			.finally(() => {
				if (!controller.signal.aborted) setLoading(false);
			});
		return () => controller.abort();
	}, [channelId, fetchHistory, historyContextReady]);

	async function loadMore() {
		if (!channelId || loadingMore || !hasMore) return;
		try {
			setLoadingMore(true);
			setError(null);
			await fetchHistory(channelId, offset, true);
		} catch (loadError) {
			console.error("Error cargando más historial:", loadError);
			setError(loadError instanceof Error ? loadError.message : "No se pudo cargar más historial.");
		} finally {
			setLoadingMore(false);
		}
	}

	const groupedHistory = useMemo(() => {
		const normalizedSearch = search.trim().toLocaleLowerCase();
		const videos = history.flatMap((day) => day.videos)
			.filter((video) => video.musicable === true)
			.filter((video) => video.videoTipoId !== 2 && !video.videoTipo?.toLowerCase().includes("short"))
			.filter((video) => video.plataforma?.nombre.trim().toLowerCase() === "youtube")
			.filter((video) => !normalizedSearch
				|| video.videoTitulo.toLocaleLowerCase().includes(normalizedSearch)
				|| video.canalNombre.toLocaleLowerCase().includes(normalizedSearch))
			.sort((left, right) => right.fechaHistorial.localeCompare(left.fechaHistorial));
		return videos.reduce<Record<string, HistoryVideo[]>>((groups, video) => {
			const label = formatDay(video.fechaHistorial);
			(groups[label] ??= []).push(video);
			return groups;
		}, {});
	}, [history, search]);

	return (
		<div className="min-h-full px-4 py-6 sm:px-6 lg:px-8">
			<div className="mx-auto max-w-[1200px]">
				<header className="mb-6">
					<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">Tu biblioteca</p>
					<h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Historial</h1>
				</header>

				<div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_250px]">
					<section className="min-w-0">
						<label className="relative mb-6 block">
							<Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]" />
							<input
								type="search"
								value={search}
								onChange={(event) => setSearch(event.target.value)}
								placeholder="Buscar en el historial"
								aria-label="Buscar en el historial"
								className="w-full rounded-lg border border-[var(--border-color)] bg-[var(--bg-secondary)] py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[var(--text-secondary)]"
							/>
						</label>

						{loading ? (
							<div className="flex min-h-52 items-center justify-center">
								<LoaderCircle size={28} className="animate-spin text-[var(--text-secondary)]" />
							</div>
						) : error && history.length === 0 ? (
							<div role="alert" className="rounded-lg border border-red-900/70 bg-red-950/30 px-4 py-5 text-sm text-red-300">
								{error}
							</div>
						) : Object.entries(groupedHistory).length === 0 ? (
							<div className="flex flex-col items-center justify-center py-16 text-center text-[var(--text-secondary)]">
								<Clock3 size={36} />
								<p className="mt-3 text-sm">
									{search ? "No se encontraron videos en el historial." : "Aún no hay videos en el historial."}
								</p>
							</div>
						) : Object.entries(groupedHistory).map(([day, videos]) => (
							<div key={day} className="mb-8">
								<h2 className="mb-3 text-sm font-semibold capitalize text-[var(--text-secondary)]">{day}</h2>
								<div className="flex flex-col gap-3">
									{videos.map((video) => {
										const progress = video.durationSeconds > 0
											? Math.min(100, Math.round((video.ultimoSegundoVisto / video.durationSeconds) * 100))
											: 0;
										const timestamp = !video.completado && video.ultimoSegundoVisto > 0
											? `&t=${Math.floor(video.ultimoSegundoVisto)}s`
											: "";
										const href = `/watch?v=${encodeURIComponent(video.videoSlug)}&source=library${timestamp}&autoplay=1`;
										const thumbnail = normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl;
										const startVideo = () => setCurrentVideo({
											id: video.videoSlug,
											numericVideoId: video.videoId,
											title: video.videoTitulo,
											artist: video.canalNombre || "Canal",
											cover: thumbnail ?? "",
											streamUrl: getLocalStreamUrl(video.videoSlug),
											musicable: video.musicable,
											durationSeconds: video.durationSeconds,
										}, false);

										return (
											<article key={video.id} className="group flex min-w-0 gap-3">
												<Link href={href} onClick={startVideo} className="relative aspect-video w-[42vw] max-w-[200px] shrink-0 overflow-hidden rounded-lg bg-[var(--bg-tertiary)]">
													{thumbnail && (
														<Image src={thumbnail} alt="" fill sizes="(max-width: 640px) 42vw, 200px" unoptimized className="object-cover transition-transform group-hover:scale-105" />
													)}
													<span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-xs text-white">
														{formatDuration(video.durationSeconds)}
													</span>
													<div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/25">
														<div className="h-full bg-[var(--accent)]" style={{ width: `${progress}%` }} />
													</div>
												</Link>
												<div className="min-w-0 flex-1">
													<Link href={href} onClick={startVideo} className="line-clamp-2 text-sm font-medium hover:text-[var(--text-secondary)]">
														{video.videoTitulo}
													</Link>
													<p className="mt-1 truncate text-xs text-[var(--text-secondary)]">{video.canalNombre}</p>
													<p className="mt-1 text-xs text-[var(--text-tertiary)]">
														{video.terminoEn && new Date(video.terminoEn).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
														{video.completado && <span className="ml-2">Completado</span>}
													</p>
												</div>
											</article>
										);
									})}
								</div>
							</div>
						))}

						{error && history.length > 0 && <p role="alert" className="mb-4 text-sm text-red-300">{error}</p>}
						{hasMore && !search && (
							<button
								onClick={() => void loadMore()}
								disabled={loadingMore}
								className="flex w-full items-center justify-center gap-2 rounded-lg py-3 text-sm text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-60"
							>
								{loadingMore && <LoaderCircle size={16} className="animate-spin" />}
								{loadingMore ? "Cargando..." : "Cargar más historial"}
							</button>
						)}
					</section>

					<aside className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4 lg:sticky lg:top-4">
						<h2 className="text-sm font-semibold">Historial de reproducciones</h2>
						<p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
							{channelName
								? `Mostrando el historial del canal ${channelName}.`
								: "El historial se obtiene desde el canal seleccionado en tu sesión."}
						</p>
					</aside>
				</div>
			</div>
		</div>
	);
}
