"use client";

import { use, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, Film, Grid2X2, List, Tv2 } from "lucide-react";
import NormalEpisodes, { type Season } from "@/components/modulos/series/id/normal";
import TarjetasEpisodes from "@/components/modulos/series/id/tarjetas";
import { getSeriesViewCache, setSeriesViewCache } from "@/lib/seriesViewCache";
import { normalizeMinioUrl } from "@/lib/config";

interface SeriesDetails {
	id: number;
	title: string;
	description?: string | null;
	synopsis?: string | null;
	year?: number | null;
	status?: string | null;
	totalSeasons?: number | null;
	totalEpisodes?: number | null;
	averageRating?: number | null;
	totalViews?: number | null;
	posters?: Array<{ id: number; url: string; orden: number }>;
	backdrops?: Array<{ id: number; url: string; orden: number }>;
	genres?: Array<{ id: number; name: string; isPrimary?: boolean }>;
	contentTypes?: Array<{ id: number; name: string }>;
	seasons: Season[];
}

interface SeriesDetailViewState {
	series: SeriesDetails;
	selectedSeason: number;
	view: "normal" | "cards";
	cardColumns: 1 | 2 | 3 | 4;
}

function imageUrl(url: string | null | undefined) {
	if (!url) return undefined;
	try {
		const parsed = new URL(normalizeMinioUrl(url) || url);
		parsed.pathname = parsed.pathname.split("/").map((part) => encodeURIComponent(decodeURIComponent(part))).join("/");
		return parsed.toString();
	} catch {
		return undefined;
	}
}

export default function SeriesDetailPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = use(params);
	const viewCacheKey = `series:detail:${id}`;
	const [series, setSeries] = useState<SeriesDetails | null>(null);
	const [selectedSeason, setSelectedSeason] = useState(0);
	const [view, setView] = useState<"normal" | "cards">("normal");
	const [cardColumns, setCardColumns] = useState<1 | 2 | 3 | 4>(4);
	const [backdropLoaded, setBackdropLoaded] = useState(false);
	const [backdropFailed, setBackdropFailed] = useState(false);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		document.title = series?.title ? `${series.title} - YouTube Series` : "YouTube Series";
	}, [series?.title]);

	useEffect(() => () => {
		document.title = "YouTube";
	}, []);

	useEffect(() => {
		const cached = getSeriesViewCache<SeriesDetailViewState>(viewCacheKey);
		if (cached) {
			setSeries(cached.series);
			setSelectedSeason(cached.selectedSeason);
			setView(cached.view);
			setCardColumns(cached.cardColumns);
			setLoading(false);
			setError(null);
			return;
		}

		const loadSeries = async () => {
			try {
				setLoading(true);
				const apiUrl = "/api/backend";
				const response = await fetch(`${apiUrl}/cliente/serie/${id}`);
				const result = await response.json() as { success?: boolean; data?: SeriesDetails; message?: string };
				if (!response.ok || !result.success || !result.data) throw new Error(result.message || "No se pudo cargar la serie");
				setSeries(result.data);
			} catch (loadError) {
				console.error("Error cargando serie:", loadError);
				setError("No se pudo cargar la serie.");
			} finally {
				setLoading(false);
			}
		};
		loadSeries();
		}, [id, viewCacheKey]);

	useEffect(() => {
		if (!series) return;
		setSeriesViewCache<SeriesDetailViewState>(viewCacheKey, {
			series,
			selectedSeason,
			view,
			cardColumns,
		});
	}, [series, selectedSeason, view, cardColumns, viewCacheKey]);

	if (loading) return <div className="flex min-h-[70vh] items-center justify-center text-text-secondary">Cargando serie...</div>;
	if (error || !series) return <div className="flex min-h-[70vh] items-center justify-center px-4 text-center text-red-400">{error || "Serie no encontrada"}</div>;

	const poster = imageUrl(series.posters?.[0]?.url) || "/placeholder-thumbnail.svg";
	const backdrop = imageUrl(series.backdrops?.[0]?.url) || poster;
	const season = series.seasons[selectedSeason];
	const description = series.synopsis || series.description;
	const statusLabel = series.status?.toLowerCase() === "ongoing" ? "En emisión" : series.status?.toLowerCase() === "completed" ? "Finalizada" : series.status;

	return (
		<>
			<main className="min-h-screen bg-background">
				<section className="relative isolate min-h-[70vh] overflow-hidden border-b border-border sm:min-h-[620px]">
					<div className="absolute inset-0 z-0">
						<Image
							src={backdropFailed ? poster : backdrop}
							alt=""
							fill
							priority
							unoptimized
							sizes="100vw"
							onLoad={() => setBackdropLoaded(true)}
							onError={() => {
								setBackdropFailed(true);
								setBackdropLoaded(true);
							}}
							className={`object-cover object-center transition-opacity duration-700 ${backdropLoaded ? "opacity-80" : "opacity-0"}`}
						/>
						<div className="absolute inset-0 bg-gradient-to-b from-background/10 via-background/25 to-background/80" />
						<div className="absolute inset-0 bg-gradient-to-r from-background/80 via-background/35 to-transparent" />
					</div>
					<div className="relative z-10 mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-10">
						<Link href="/series" className="mb-8 inline-flex items-center gap-2 text-sm text-text-secondary hover:text-foreground"><ArrowLeft size={16} /> Volver a series</Link>
						<div className="flex flex-col gap-7 sm:flex-row sm:items-end">
							<div className="relative hidden h-[270px] w-[180px] shrink-0 overflow-hidden rounded-xl border border-white/10 bg-surface shadow-2xl sm:block"><Image src={poster} alt={series.title} fill sizes="180px" className="object-cover" /></div>
							<div className="max-w-3xl">
								<div className="mb-3 flex flex-wrap gap-2 text-xs text-text-secondary">{statusLabel && <span className="rounded-full bg-red-600 px-3 py-1 font-medium text-white">{statusLabel}</span>}{series.year && <span className="rounded-full border border-border px-3 py-1">{series.year}</span>}{series.contentTypes?.map((type) => <span key={type.id} className="rounded-full border border-border px-3 py-1">{type.name}</span>)}</div>
								<h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{series.title}</h1>
								<div className="mt-4 flex flex-wrap gap-4 text-sm text-text-secondary"><span className="inline-flex items-center gap-1.5"><Tv2 size={16} /> {series.totalSeasons || series.seasons.length} temporadas</span><span className="inline-flex items-center gap-1.5"><Film size={16} /> {series.totalEpisodes || 0} episodios</span>{series.averageRating ? <span>★ {series.averageRating.toFixed(1)}</span> : null}</div>
								{series.genres?.length ? <div className="mt-4 flex flex-wrap gap-2">{series.genres.map((genre) => <span key={genre.id} className="text-xs text-text-secondary">#{genre.name}</span>)}</div> : null}
								{description && <p className="mt-5 max-w-2xl text-sm leading-6 text-text-secondary">{description}</p>}
							</div>
						</div>
					</div>
				</section>

				<div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_300px]">
					<section className="min-w-0">
						<div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.18em] text-red-500">Contenido</p><h2 className="mt-1 text-xl font-semibold">Episodios</h2></div><span className="text-sm text-text-secondary">{series.seasons.length} temporadas</span></div>
						{series.seasons.length === 0 ? <div className="rounded-xl border border-border p-8 text-center text-text-secondary">No hay episodios disponibles.</div> : <>
							<div className="mb-5 flex flex-wrap items-center gap-3">
								<div className="flex gap-2 overflow-x-auto pb-1">{series.seasons.map((item, index) => <button key={item.id} type="button" onClick={() => setSelectedSeason(index)} className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium ${selectedSeason === index ? "bg-red-600 text-white" : "border border-border text-text-secondary hover:text-foreground"}`}>Temporada {item.seasonNumber}</button>)}</div>
								<div className="ml-auto flex rounded-lg border border-border bg-surface/50 p-1">
									<button type="button" onClick={() => setView("normal")} className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${view === "normal" ? "bg-red-600 text-white" : "text-text-secondary hover:text-foreground"}`} aria-label="Mostrar episodios en vista normal"><List size={15} /> Normal</button>
									<button type="button" onClick={() => setView("cards")} className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-medium ${view === "cards" ? "bg-red-600 text-white" : "text-text-secondary hover:text-foreground"}`} aria-label="Mostrar episodios en vista de tarjetas"><Grid2X2 size={15} /> Tarjetas</button>
								</div>
								{view === "cards" && <label className="inline-flex items-center gap-2 text-xs text-text-secondary"><span>Columnas</span><select value={cardColumns} onChange={(event) => setCardColumns(Number(event.target.value) as 1 | 2 | 3 | 4)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-foreground" aria-label="Cantidad de columnas de tarjetas"><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label>}
							</div>
							{season && (view === "normal" ? <NormalEpisodes id={id} season={season} imageUrl={imageUrl} /> : <TarjetasEpisodes id={id} season={season} imageUrl={imageUrl} columns={cardColumns} />)}
						</>}
					</section>

					<aside className="h-fit rounded-xl border border-border bg-surface/40 p-5 lg:sticky lg:top-20"><h2 className="text-sm font-semibold">Información</h2><dl className="mt-4 space-y-4 text-sm"><div><dt className="text-xs uppercase tracking-wide text-text-secondary">Estado</dt><dd className="mt-1">{statusLabel || "No disponible"}</dd></div><div><dt className="text-xs uppercase tracking-wide text-text-secondary">Temporadas</dt><dd className="mt-1">{series.totalSeasons || series.seasons.length}</dd></div><div><dt className="text-xs uppercase tracking-wide text-text-secondary">Episodios</dt><dd className="mt-1">{series.totalEpisodes || 0}</dd></div>{series.totalViews ? <div><dt className="text-xs uppercase tracking-wide text-text-secondary">Visualizaciones</dt><dd className="mt-1">{series.totalViews.toLocaleString("es-ES")}</dd></div> : null}</dl></aside>
				</div>
			</main>
		</>
	);
}
