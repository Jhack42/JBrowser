"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Copy, Play, Volume2 } from "lucide-react";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import { getLocalStreamUrl, getVideoManifestUrl } from "@/lib/video-service";
import { usePlayer, type PlayerVideo } from "@/context/PlayerContext";

type FeedView = "recommended" | "recent";

interface HomeFeedCache {
	view: FeedView;
	platform: Platform | null;
	videos: RecommendedVideo[];
	scrollTop: number;
}

let homeFeedCache: HomeFeedCache | null = null;
const homeFeedCacheListeners = new Set<() => void>();

function subscribeToHomeFeedCache(listener: () => void) {
	homeFeedCacheListeners.add(listener);
	return () => homeFeedCacheListeners.delete(listener);
}

function getHomeFeedCache() {
	return homeFeedCache;
}

function getServerHomeFeedCache() {
	return null;
}

function writeHomeFeedCache(cache: HomeFeedCache | null) {
	homeFeedCache = cache;
	homeFeedCacheListeners.forEach((listener) => listener());
}

interface Platform {
	id: number;
	nombre: string;
	urlImg: string | null;
}

interface RecommendedVideo {
	id: number;
	slug: string;
	titulo: string;
	durationSeconds: number;
	vistas: number;
	musicable: boolean;
	creadoEn: string;
	videoTipo?: string;
	videoTipoId?: number;
	thumbnailUrl: string | null;
	manifestUrl?: string | null;
	hlsManifestUrl?: string | null;
	dashManifestUrl?: string | null;
	hlsUrl?: string | null;
	dashUrl?: string | null;
	plataforma?: {
		id: number;
		nombre: string;
		urlImg: string | null;
	} | null;
	canal: {
		nombre: string;
		slug: string;
		verificado: boolean;
		avatarUrl: string | null;
	};
}

interface PlatformsResponse {
	success: boolean;
	plataformas?: Platform[];
	message?: string;
}

interface RecommendationsResponse {
	success: boolean;
	videos?: RecommendedVideo[];
	message?: string;
}

interface CspViolationDetails {
	blockedURI: string;
	violatedDirective: string;
	effectiveDirective: string;
	documentURI: string;
	sourceFile: string;
	lineNumber: number;
	columnNumber: number;
	originalPolicy: string;
}

function getCspViolationDetails(ref: { current: CspViolationDetails | null }) {
	return ref.current;
}

function isShort(video: RecommendedVideo) {
	return video.videoTipo?.toLowerCase().includes("short") ?? false;
}

function formatViews(views: number) {
	if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)} M de vistas`;
	if (views >= 1_000) return `${(views / 1_000).toFixed(1)} mil de vistas`;
	return `${views} vistas`;
}

function formatDuration(seconds: number) {
	const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
	return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

export default function Home() {
	const router = useRouter();
	const { currentVideo, isPlaying, setCurrentVideo } = usePlayer();
	const cachedFeed = useSyncExternalStore(
		subscribeToHomeFeedCache,
		getHomeFeedCache,
		getServerHomeFeedCache,
	);
	const [selectedView, setSelectedView] = useState<FeedView | null>(null);
	const [loadingView, setLoadingView] = useState<FeedView>("recommended");
	const [requestError, setRequestError] = useState<{
		view: FeedView;
		message: string;
		diagnostic: string;
	} | null>(null);
	const [diagnosticCopied, setDiagnosticCopied] = useState(false);
	const [diagnosticCopyError, setDiagnosticCopyError] = useState<string | null>(null);
	const scrollRestoredRef = useRef(false);
	const cspViolationRef = useRef<CspViolationDetails | null>(null);
	const view = selectedView ?? cachedFeed?.view ?? "recommended";
	const currentFeed = cachedFeed?.view === view ? cachedFeed : null;
	const platform = currentFeed?.platform ?? null;
	const videos = currentFeed?.videos ?? [];
	const currentError = requestError?.view === view ? requestError : null;
	const error = currentError?.message ?? null;
	const loading = !currentFeed && loadingView === view && !error;

	useLayoutEffect(() => {
		const main = document.getElementById("app-main-scroll-container");
		if (!currentFeed || scrollRestoredRef.current || !main) return;
		main.scrollTop = currentFeed.scrollTop;
		scrollRestoredRef.current = true;
	}, [currentFeed]);

	useEffect(() => {
		return () => {
			const main = document.getElementById("app-main-scroll-container");
			if (homeFeedCache && main) {
				homeFeedCache = { ...homeFeedCache, scrollTop: main.scrollTop };
			}
		};
	}, []);

	function startVideoFromClick(video: RecommendedVideo) {
		const playerVideo: PlayerVideo = {
			id: video.slug,
			numericVideoId: video.id,
			title: video.titulo,
			artist: video.canal.nombre,
			cover: normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl ?? "",
			streamUrl: getLocalStreamUrl(video.slug),
			manifestUrl: getVideoManifestUrl(video),
			musicable: video.musicable,
			durationSeconds: video.durationSeconds,
		};
		setCurrentVideo(playerVideo, true);
	}

	function navigateToWatch(
		event: React.MouseEvent<HTMLAnchorElement>,
		video: RecommendedVideo,
		href: string,
	) {
		startVideoFromClick(video);
		const transitionDocument = document as Document & {
			startViewTransition?: (callback: () => void | Promise<void>) => { finished: Promise<void> };
		};
		if (!transitionDocument.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			return;
		}

		event.preventDefault();
		const source = event.currentTarget.querySelector<HTMLElement>("[data-watch-transition-source]");
		if (source) source.style.viewTransitionName = "watch-video";

		const transition = transitionDocument.startViewTransition(async () => {
			router.push(href);
			await new Promise<void>((resolve) => {
				if (document.querySelector("[data-watch-transition-target]")) {
					resolve();
					return;
				}

				const observer = new MutationObserver(() => {
					if (document.querySelector("[data-watch-transition-target]")) {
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
		void transition.finished.catch((error: unknown) => {
			console.error("No se pudo completar la transición a la reproducción:", error);
		});
	}

	useEffect(() => {
		if (selectedView === null && homeFeedCache && cachedFeed === null) return;
		if (homeFeedCache?.view === view) {
			return;
		}

		const controller = new AbortController();

		async function loadVideos() {
			let requestUrl = "";
			let requestStage = "Preparar solicitud";
			cspViolationRef.current = null;
			const onSecurityPolicyViolation = (event: SecurityPolicyViolationEvent) => {
				cspViolationRef.current = {
					blockedURI: event.blockedURI,
					violatedDirective: event.violatedDirective,
					effectiveDirective: event.effectiveDirective,
					documentURI: event.documentURI,
					sourceFile: event.sourceFile,
					lineNumber: event.lineNumber,
					columnNumber: event.columnNumber,
					originalPolicy: event.originalPolicy,
				};
			};
			try {
				setLoadingView(view);
				setRequestError(null);

				const apiUrl = getApiUrl();
				requestStage = "Cargar plataformas disponibles";
				requestUrl = `${apiUrl}/music/public/recomendaciones/plataformas`;
				document.addEventListener("securitypolicyviolation", onSecurityPolicyViolation);
				const platformsResponse = await fetch(requestUrl, {
					credentials: "include",
					cache: "no-store",
					signal: controller.signal,
				});
				const platformsData = await platformsResponse.json() as PlatformsResponse;
				if (!platformsResponse.ok || !platformsData.success) {
					throw new Error(platformsData.message || "No se pudieron cargar las plataformas.");
				}

				const youtubePlatform = platformsData.plataformas?.find(
					(item) => item.nombre.trim().toLowerCase() === "youtube",
				);
				if (!youtubePlatform) {
					writeHomeFeedCache({ view, platform: null, videos: [], scrollTop: 0 });
					return;
				}

				requestStage = "Cargar videos recomendados";
				requestUrl = `${apiUrl}/music/public/recomendaciones`;
				const recommendationsResponse = await fetch(requestUrl, {
					method: "POST",
					credentials: "include",
					cache: "no-store",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						limitVideos: 24,
						limitShorts: 0,
						plataformaIds: [youtubePlatform.id],
						recent: view === "recent",
						canalId: null,
					}),
					signal: controller.signal,
				});
				const recommendationsData = await recommendationsResponse.json() as RecommendationsResponse;
				if (!recommendationsResponse.ok || !recommendationsData.success) {
					throw new Error(recommendationsData.message || "No se pudieron cargar los videos.");
				}

				const youtubeVideos = (recommendationsData.videos ?? []).filter((video) => {
					if (!video.musicable || isShort(video)) return false;
					return video.plataforma?.id === youtubePlatform.id
						|| video.plataforma?.nombre.trim().toLowerCase() === "youtube";
				});
				writeHomeFeedCache({
					view,
					platform: youtubePlatform,
					videos: youtubeVideos,
					scrollTop: 0,
				});
			} catch (loadError) {
				if (controller.signal.aborted) return;
				await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
				if (controller.signal.aborted) return;
				console.error("Error cargando videos de YouTube:", loadError);
				const message = loadError instanceof Error ? loadError.message : "No se pudieron cargar los videos.";
				const errorDetails = loadError instanceof Error
					? `${loadError.name}: ${loadError.message}`
					: String(loadError);
				const cspViolation = getCspViolationDetails(cspViolationRef);
				const diagnostic = [
					"Diagnóstico de carga de videos musicales",
					`Fecha: ${new Date().toISOString()}`,
					`Página: ${window.location.href}`,
					`Vista: ${view === "recent" ? "Recientes" : "Para ti"}`,
					`Etapa: ${requestStage}`,
					`URL solicitada: ${requestUrl || "No se alcanzó a crear la solicitud"}`,
					`Error: ${errorDetails}`,
					...(cspViolation ? [
						"",
						"Violación de Content Security Policy (CSP):",
						`URI bloqueada: ${cspViolation.blockedURI}`,
						`Directiva infringida: ${cspViolation.violatedDirective}`,
						`Directiva efectiva: ${cspViolation.effectiveDirective}`,
						`Documento: ${cspViolation.documentURI}`,
						`Origen del código: ${cspViolation.sourceFile}:${cspViolation.lineNumber}:${cspViolation.columnNumber}`,
						`Política CSP: ${cspViolation.originalPolicy}`,
					] : []),
					...(loadError instanceof Error && loadError.stack
						? ["", "Stack:", loadError.stack]
						: []),
					`Navegador: ${navigator.userAgent}`,
				].join("\n");
				setDiagnosticCopied(false);
				setDiagnosticCopyError(null);
				setRequestError({ view, message, diagnostic });
			} finally {
				document.removeEventListener("securitypolicyviolation", onSecurityPolicyViolation);
			}
		}

		void loadVideos();
		return () => controller.abort();
	}, [cachedFeed, selectedView, view]);

	return (
		<div className="min-h-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
			<div className="mx-auto max-w-[1500px]">
				<div className="mb-7 flex flex-wrap items-end justify-between gap-4">
					<div>
						<div className="mb-2 flex items-center gap-2">
							{platform?.urlImg && (
								<Image
									src={normalizeMinioUrl(platform.urlImg) ?? platform.urlImg}
									alt=""
									width={20}
									height={20}
									unoptimized
									className="h-5 w-5 rounded-full object-contain"
								/>
							)}
							<p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--text-secondary)]">
								{platform?.nombre ?? "YouTube Music"}
							</p>
						</div>
						<h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
							{view === "recent" ? "Videos musicales recientes" : "Videos musicales para ti"}
						</h1>
					</div>

					<div className="flex items-center gap-2">
						<button
							type="button"
							aria-pressed={view === "recommended"}
							onClick={() => {
								setSelectedView("recommended");
								setLoadingView("recommended");
							}}
							className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
								view === "recommended"
									? "bg-white text-black"
									: "bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white"
							}`}
						>
							Para ti
						</button>
						<button
							type="button"
							aria-pressed={view === "recent"}
							onClick={() => {
								setSelectedView("recent");
								setLoadingView("recent");
							}}
							className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
								view === "recent"
									? "bg-white text-black"
									: "bg-[var(--bg-tertiary)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-white"
							}`}
						>
							Recientes
						</button>
					</div>
				</div>

				{loading && (
					<div className="flex min-h-52 items-center justify-center">
						<p className="text-sm text-[var(--text-secondary)]">Cargando videos de YouTube...</p>
					</div>
				)}

				{!loading && error && (
					<div role="alert" className="rounded-xl border border-red-900/70 bg-red-950/30 px-5 py-4 text-sm text-red-300">
						<div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
							<p className="min-w-0 break-words">{error}</p>
							<button
								type="button"
								onClick={async () => {
									if (!currentError) return;
									try {
										await navigator.clipboard.writeText(currentError.diagnostic);
										setDiagnosticCopied(true);
										setDiagnosticCopyError(null);
									} catch (copyError) {
										console.error("No se pudo copiar el diagnóstico:", copyError);
										setDiagnosticCopied(false);
										setDiagnosticCopyError("No se pudo copiar. Puedes abrir y copiar el diagnóstico manualmente.");
									}
								}}
								className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-full border border-red-200/30 px-3 py-2 text-xs font-semibold text-red-100 transition-colors hover:bg-red-100/10 sm:w-auto"
							>
								{diagnosticCopied ? <Check size={14} /> : <Copy size={14} />}
								{diagnosticCopied ? "Diagnóstico copiado" : "Copiar diagnóstico"}
							</button>
						</div>
						{diagnosticCopyError && <p className="mt-2 text-xs text-red-200">{diagnosticCopyError}</p>}
						{currentError && (
							<details className="mt-3 text-xs text-red-200">
								<summary className="cursor-pointer">Ver diagnóstico técnico</summary>
								<pre className="mt-2 max-h-64 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/30 p-3 font-mono">
									{currentError.diagnostic}
								</pre>
							</details>
						)}
					</div>
				)}

				{!loading && !error && !platform && (
					<div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-5 py-10 text-center">
						<p className="font-medium">La plataforma YouTube no está disponible.</p>
						<p className="mt-2 text-sm text-[var(--text-secondary)]">No se cargó contenido de otras plataformas.</p>
					</div>
				)}

				{!loading && !error && platform && videos.length === 0 && (
					<div className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-5 py-10 text-center">
						<p className="font-medium">No hay videos musicales para mostrar.</p>
						<p className="mt-2 text-sm text-[var(--text-secondary)]">La API no devolvió videos de YouTube para esta sección.</p>
					</div>
				)}

				{videos.length > 0 && (
					<section aria-label="Videos musicales de YouTube">
						<div className="mb-4 flex items-center justify-between">
							<h2 className="text-lg font-semibold sm:text-xl">
								{view === "recent" ? "Recién añadidos" : "Videos musicales para ti"}
							</h2>
							<span className="text-xs text-[var(--text-tertiary)]">{videos.length} videos</span>
						</div>
						<div className="grid grid-cols-1 gap-x-3 gap-y-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
							{videos.map((video) => {
								const thumbnail = normalizeMinioUrl(video.thumbnailUrl) ?? video.thumbnailUrl;
								const avatar = normalizeMinioUrl(video.canal.avatarUrl) ?? video.canal.avatarUrl;
								const isCurrentlyPlaying = currentVideo?.id === video.slug && isPlaying;

								return (
									<Link
										key={video.id}
										href={`/watch?v=${encodeURIComponent(video.slug)}&source=library&autoplay=1&transition=home`}
										onClick={(event) => navigateToWatch(
											event,
											video,
											`/watch?v=${encodeURIComponent(video.slug)}&source=library&autoplay=1&transition=home`,
										)}
										className="group min-w-0 rounded-xl p-2 transition-colors hover:bg-[var(--bg-hover)]"
									>
										<div
											data-watch-transition-source
											data-home-transition-target={currentVideo?.id === video.slug ? "" : undefined}
											style={{ viewTransitionName: currentVideo?.id === video.slug ? "watch-video" : "none" }}
											className="relative aspect-video overflow-hidden rounded-lg bg-[var(--bg-tertiary)]"
										>
											{thumbnail && (
												<Image
													src={thumbnail}
													alt={video.titulo}
													fill
													unoptimized
													sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
													className="object-cover transition-transform duration-300 group-hover:scale-105"
												/>
											)}
											<div className={`absolute inset-0 flex items-center justify-center transition-colors ${isCurrentlyPlaying ? "bg-black/35" : "bg-black/0 group-hover:bg-black/35"}`}>
												{isCurrentlyPlaying ? (
													<Volume2 size={42} aria-label="Reproduciéndose ahora" className="animate-pulse text-white drop-shadow-lg" />
												) : (
													<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
														<Play size={22} fill="currentColor" className="ml-0.5" />
													</span>
												)}
											</div>
											<span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium">
												{formatDuration(video.durationSeconds)}
											</span>
										</div>

										<div className="flex items-start gap-3 px-1 pt-3">
											<div className="relative mt-0.5 h-10 w-10 shrink-0 overflow-hidden rounded-full bg-[var(--bg-tertiary)]">
												{avatar && (
													<Image src={avatar} alt="" fill unoptimized sizes="40px" className="object-cover" />
												)}
											</div>
											<div className="min-w-0 flex-1">
												<h3 className="line-clamp-2 text-sm font-semibold leading-5">{video.titulo}</h3>
												<p className="mt-1 truncate text-xs text-[var(--text-secondary)]">
													{video.canal.nombre}{video.canal.verificado ? " · Verificado" : ""}
												</p>
												<p className="mt-1 text-xs text-[var(--text-tertiary)]">{formatViews(video.vistas)}</p>
											</div>
											<ArrowRight size={16} className="mt-1 shrink-0 text-[var(--text-tertiary)] opacity-0 transition-opacity group-hover:opacity-100" />
										</div>
									</Link>
								);
							})}
						</div>
					</section>
				)}
			</div>
		</div>
	);
}
