"use client";

import { Filter, Film, Grid2X2, List, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import NormalSeries, { type SeriesItem } from "@/components/modulos/series/normal";
import TarjetasSeries from "@/components/modulos/series/tarjetas";
import { getSeriesViewCache, setSeriesViewCache } from "@/lib/seriesViewCache";
import { normalizeMinioUrl } from "@/lib/config";

interface FilterOption {
	id: number;
	name: string;
	seriesCount?: number;
}

interface ApiListResponse<T> {
	success?: boolean;
	data?: T[];
	message?: string;
}

type SeriesTab = "all" | "ongoing" | "completed" | "popular" | "new";

interface SeriesListViewState {
	series: SeriesItem[];
	contentTypes: FilterOption[];
	genres: FilterOption[];
	selectedContentTypeIds: number[];
	selectedGenreIds: number[];
	sortBy: string;
	sortOrder: string;
	status: string;
	activeTab: SeriesTab;
	view: "normal" | "cards";
	cardColumns: 1 | 2 | 3 | 4;
}

const CONTENT_TYPE_COOKIE = "client_content_type_filter";
const GENRE_COOKIE = "client_genre_filter";
const DEFAULT_CONTENT_TYPE_ID = 2;
const SERIES_LIST_CACHE_KEY = "series:list";

function normalizeImageUrl(url: string | null | undefined) {
	if (!url) return undefined;

	try {
		const imageUrl = new URL(normalizeMinioUrl(url) || url);
		imageUrl.pathname = imageUrl.pathname
			.split("/")
			.map((part) => encodeURIComponent(decodeURIComponent(part)))
			.join("/");
		return imageUrl.toString();
	} catch {
		return undefined;
	}
}

function readCookieIds(name: string, fallback: number[]) {
	const cookie = document.cookie.split("; ").find((value) => value.startsWith(`${name}=`));
	if (!cookie) return fallback;

	try {
		const ids = JSON.parse(decodeURIComponent(cookie.slice(name.length + 1))) as unknown;
		return Array.isArray(ids) && ids.every((id) => typeof id === "number") ? ids : fallback;
	} catch {
		return fallback;
	}
}

function saveCookieIds(name: string, ids: number[]) {
	document.cookie = `${name}=${encodeURIComponent(JSON.stringify(ids))}; path=/; max-age=31536000; SameSite=Lax`;
}

export default function SeriesPage() {
	const [series, setSeries] = useState<SeriesItem[]>([]);
	const [contentTypes, setContentTypes] = useState<FilterOption[]>([]);
	const [genres, setGenres] = useState<FilterOption[]>([]);
	const [selectedContentTypeIds, setSelectedContentTypeIds] = useState<number[]>([]);
	const [selectedGenreIds, setSelectedGenreIds] = useState<number[]>([]);
	const [sortBy, setSortBy] = useState("release-date");
	const [sortOrder, setSortOrder] = useState("desc");
	const [status, setStatus] = useState("all");
	const [activeTab, setActiveTab] = useState<SeriesTab>("all");
	const [view, setView] = useState<"normal" | "cards">("normal");
	const [cardColumns, setCardColumns] = useState<1 | 2 | 3 | 4>(4);
	const [preferencesLoaded, setPreferencesLoaded] = useState(false);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const skipCachedSeriesFetchRef = useRef(false);
	const fetchingSeriesRef = useRef(false);

	useEffect(() => {
		const cached = getSeriesViewCache<SeriesListViewState>(SERIES_LIST_CACHE_KEY);
		if (cached) {
			skipCachedSeriesFetchRef.current = true;
			setSeries(cached.series);
			setContentTypes(cached.contentTypes);
			setGenres(cached.genres);
			setSelectedContentTypeIds(cached.selectedContentTypeIds);
			setSelectedGenreIds(cached.selectedGenreIds);
			setSortBy(cached.sortBy);
			setSortOrder(cached.sortOrder);
			setStatus(cached.status);
			setActiveTab(cached.activeTab);
			setView(cached.view);
			setCardColumns(cached.cardColumns);
			setLoading(false);
			setPreferencesLoaded(true);
			return;
		}

		setSelectedContentTypeIds(readCookieIds(CONTENT_TYPE_COOKIE, [DEFAULT_CONTENT_TYPE_ID]));
		setSelectedGenreIds(readCookieIds(GENRE_COOKIE, []));
		saveCookieIds(CONTENT_TYPE_COOKIE, readCookieIds(CONTENT_TYPE_COOKIE, [DEFAULT_CONTENT_TYPE_ID]));
		setPreferencesLoaded(true);

		const loadFilterOptions = async () => {
			const apiUrl = "/api/backend";
			const [contentTypesResponse, genresResponse] = await Promise.all([
				fetch(`${apiUrl}/cliente/serie/content-types/stats`),
				fetch(`${apiUrl}/cliente/serie/genres/stats`),
			]);
			const contentTypesResult = await contentTypesResponse.json() as ApiListResponse<FilterOption>;
			const genresResult = await genresResponse.json() as ApiListResponse<FilterOption>;
			if (contentTypesResult.success) setContentTypes(contentTypesResult.data || []);
			if (genresResult.success) setGenres(genresResult.data || []);
		};

		loadFilterOptions().catch((loadError) => console.error("Error cargando filtros de series:", loadError));
	}, []);

	useEffect(() => {
		if (!preferencesLoaded) return;
		if (skipCachedSeriesFetchRef.current) {
			skipCachedSeriesFetchRef.current = false;
			return;
		}
		if (selectedContentTypeIds.length === 0) {
			setSeries([]);
			setLoading(false);
			return;
		}

		const loadSeries = async () => {
			try {
				fetchingSeriesRef.current = true;
				setLoading(true);
				setError(null);
				const params = new URLSearchParams({ sortBy, sortOrder });
				if (status !== "all") params.set("status", status);
				selectedContentTypeIds.forEach((id) => params.append("contentTypeIds", id.toString()));
				selectedGenreIds.forEach((id) => params.append("genreIds", id.toString()));

				const apiUrl = "/api/backend";
				const response = await fetch(`${apiUrl}/cliente/serie?${params.toString()}`);
				const result = await response.json() as ApiListResponse<SeriesItem>;
				if (!response.ok || !result.success) throw new Error(result.message || "No se pudieron cargar las series");
				const loadedSeries = result.data || [];
				setSeries(loadedSeries);
				setSeriesViewCache<SeriesListViewState>(SERIES_LIST_CACHE_KEY, {
					series: loadedSeries,
					contentTypes,
					genres,
					selectedContentTypeIds,
					selectedGenreIds,
					sortBy,
					sortOrder,
					status,
					activeTab,
					view,
					cardColumns,
				});
			} catch (loadError) {
				console.error("Error cargando series:", loadError);
				setError("No se pudieron cargar las series. Inténtalo de nuevo más tarde.");
			} finally {
				fetchingSeriesRef.current = false;
				setLoading(false);
			}
		};

		loadSeries();
	}, [preferencesLoaded, selectedContentTypeIds, selectedGenreIds, sortBy, sortOrder, status]);

	useEffect(() => {
		if (!preferencesLoaded || loading || fetchingSeriesRef.current) return;
		setSeriesViewCache<SeriesListViewState>(SERIES_LIST_CACHE_KEY, {
			series,
			contentTypes,
			genres,
			selectedContentTypeIds,
			selectedGenreIds,
			sortBy,
			sortOrder,
			status,
			activeTab,
			view,
			cardColumns,
		});
	}, [preferencesLoaded, loading, series, contentTypes, genres, selectedContentTypeIds, selectedGenreIds, sortBy, sortOrder, status, activeTab, view, cardColumns]);

	const toggleId = (id: number, selectedIds: number[], setSelectedIds: (ids: number[]) => void, cookieName: string) => {
		const nextIds = selectedIds.includes(id) ? selectedIds.filter((selectedId) => selectedId !== id) : [...selectedIds, id];
		setSelectedIds(nextIds);
		saveCookieIds(cookieName, nextIds);
	};

	const visibleSeries = activeTab === "ongoing"
		? series.filter((item) => item.status?.toLowerCase() === "ongoing")
		: activeTab === "completed"
			? series.filter((item) => item.status?.toLowerCase() === "completed")
			: activeTab === "popular" || activeTab === "new" ? series.slice(0, 12) : series;

	const tabs: Array<{ id: SeriesTab; label: string }> = [
		{ id: "all", label: "Todas" },
		{ id: "ongoing", label: "En emisión" },
		{ id: "completed", label: "Finalizadas" },
		{ id: "popular", label: "Populares" },
		{ id: "new", label: "Nuevas" },
	];

	return (
		<div className="pb-8">
			<header className="border-b border-border px-4 py-6 sm:px-6 sm:py-8">
				<div className="mx-auto max-w-[1440px]">
					<h1 className="text-xl font-semibold sm:text-2xl">Series</h1>
					<p className="mt-1 text-sm text-text-secondary">Explora nuestra colección completa de series.</p>
				</div>
			</header>

			<div className="mx-auto max-w-[1440px] space-y-5 px-3 py-6 sm:px-4 sm:py-8">
				<div className="flex flex-wrap gap-2 border-b border-border pb-4">
					{tabs.map((tab) => (
						<button key={tab.id} type="button" onClick={() => setActiveTab(tab.id)} className={`rounded-lg px-3 py-2 text-sm font-medium transition-colors ${activeTab === tab.id ? "bg-red-600 text-white" : "text-text-secondary hover:bg-surface hover:text-foreground"}`}>
							{tab.label}
						</button>
					))}
				</div>

				{contentTypes.length > 0 && <FilterGroup title="Tipo de contenido" options={contentTypes} selectedIds={selectedContentTypeIds} onToggle={(id) => toggleId(id, selectedContentTypeIds, setSelectedContentTypeIds, CONTENT_TYPE_COOKIE)} />}
				{genres.length > 0 && <FilterGroup title="Géneros" options={genres} selectedIds={selectedGenreIds} onToggle={(id) => toggleId(id, selectedGenreIds, setSelectedGenreIds, GENRE_COOKIE)} />}

				<div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface/50 p-3">
					<div className="flex items-center gap-2 text-sm font-medium"><Filter size={16} /> Ordenar</div>
					<select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
						<option value="release-date">Fecha de lanzamiento</option><option value="title">Título</option><option value="year">Año</option>
					</select>
					<select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
						<option value="desc">Descendente</option><option value="asc">Ascendente</option>
					</select>
					<select value={status} onChange={(event) => setStatus(event.target.value)} className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
						<option value="all">Todos los estados</option><option value="ongoing">En emisión</option><option value="completed">Finalizadas</option>
					</select>
				</div>

				<div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface/50 p-3">
					<span className="text-sm font-medium">Forma de presentación</span>
					<div className="flex rounded-lg border border-border bg-background p-1">
						<button type="button" onClick={() => setView("normal")} className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${view === "normal" ? "bg-red-600 text-white" : "text-text-secondary hover:text-foreground"}`} aria-label="Mostrar series en vista normal">
							<List size={16} /> Normal
						</button>
						<button type="button" onClick={() => setView("cards")} className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${view === "cards" ? "bg-red-600 text-white" : "text-text-secondary hover:text-foreground"}`} aria-label="Mostrar series en vista de tarjetas">
							<Grid2X2 size={16} /> Tarjetas
						</button>
					</div>
					{view === "cards" && <label className="inline-flex items-center gap-2 text-sm text-text-secondary"><span>Columnas</span><select value={cardColumns} onChange={(event) => setCardColumns(Number(event.target.value) as 1 | 2 | 3 | 4)} className="rounded-lg border border-border bg-background px-3 py-2 text-foreground outline-none" aria-label="Cantidad de columnas de tarjetas"><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option><option value={4}>4</option></select></label>}
				</div>

				{loading ? <div className="flex min-h-[30vh] items-center justify-center text-text-secondary">Cargando series...</div> : error ? <div className="flex min-h-[30vh] items-center justify-center text-center text-red-400">{error}</div> : visibleSeries.length === 0 ? <div className="flex min-h-[30vh] flex-col items-center justify-center text-center text-text-secondary"><Film size={38} className="mb-3 opacity-60" /><p>No hay series disponibles con estos filtros.</p></div> : (
					view === "normal" ? <NormalSeries series={visibleSeries} imageUrl={normalizeImageUrl} /> : <TarjetasSeries series={visibleSeries} columns={cardColumns} imageUrl={normalizeImageUrl} />
				)}
			</div>
		</div>
	);
}

function FilterGroup({ title, options, selectedIds, onToggle }: { title: string; options: FilterOption[]; selectedIds: number[]; onToggle: (id: number) => void }) {
	return (
		<div className="rounded-xl border border-border bg-surface/50 p-3 sm:p-4">
			<div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Filter size={16} /> {title}</div>
			<div className="flex flex-wrap gap-2">
				{options.map((option) => {
					const selected = selectedIds.includes(option.id);
					return <button key={option.id} type="button" onClick={() => onToggle(option.id)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition-colors ${selected ? "border-red-600 bg-red-600 text-white" : "border-border bg-background text-text-secondary hover:text-foreground"}`}><span>{option.name}</span><span>{option.seriesCount || 0}</span>{selected && <X size={13} />}</button>;
				})}
			</div>
		</div>
	);
}
