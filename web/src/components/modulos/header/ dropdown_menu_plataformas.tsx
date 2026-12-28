"use client";

import { useEffect, useState } from "react";
import { Check, ChevronDown, Filter } from "lucide-react";
import { readPlatformIds, savePlatformIds, subscribeToPlatformFilter } from "@/lib/platform-filter";

interface Platform {
	id: number;
	nombre: string;
	urlImg: string | null;
}

interface PlatformsResponse {
	success: boolean;
	plataformas?: Platform[];
}

export default function DropdownMenuPlataformas() {
	const [open, setOpen] = useState(false);
	const [platforms, setPlatforms] = useState<Platform[]>([]);
	const [selectedIds, setSelectedIds] = useState<number[]>([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		setSelectedIds(readPlatformIds());
		const unsubscribe = subscribeToPlatformFilter(setSelectedIds);
		const controller = new AbortController();

		fetch("/api/backend/public/recomendaciones/plataformas", { signal: controller.signal })
			.then((response) => response.json() as Promise<PlatformsResponse>)
			.then((data) => {
				if (data.success) setPlatforms(data.plataformas || []);
			})
			.catch((error: unknown) => {
				if (error instanceof DOMException && error.name === "AbortError") return;
				console.error("Error cargando plataformas", error);
			})
			.finally(() => setLoading(false));

		return () => {
			controller.abort();
			unsubscribe();
		};
	}, []);

	const togglePlatform = (platformId: number) => {
		const nextIds = selectedIds.includes(platformId)
			? selectedIds.filter((id) => id !== platformId)
			: [...selectedIds, platformId];
		savePlatformIds(nextIds);
		setSelectedIds(nextIds);
	};

	const clearFilter = () => {
		savePlatformIds([]);
		setSelectedIds([]);
	};

	return (
		<div className="relative" onMouseLeave={() => setOpen(false)}>
			<button
				type="button"
				onClick={() => setOpen((current) => !current)}
				className="flex items-center gap-2 rounded-full p-2 hover:bg-surface-hover transition-colors"
				aria-label="Filtrar por plataforma"
				aria-expanded={open}
				title="Filtrar por plataforma"
			>
				<Filter className="h-5 w-5" />
				<span className="hidden md:inline text-sm">Plataformas</span>
				{selectedIds.length > 0 && (
					<span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-yt-red px-1 text-xs text-white">
						{selectedIds.length}
					</span>
				)}
				<ChevronDown className="hidden sm:block h-4 w-4" />
			</button>

			{open && (
				<div className="absolute right-0 top-full z-[60] w-64 rounded-lg border border-border bg-background p-2 shadow-xl">
					<div className="flex items-center justify-between border-b border-border px-2 pb-2">
						<span className="text-sm font-semibold">Filtrar contenido</span>
						<button type="button" onClick={clearFilter} className="text-xs text-text-secondary hover:text-foreground">
							Todas
						</button>
					</div>
					{loading ? (
						<p className="px-2 py-4 text-sm text-text-secondary">Cargando plataformas...</p>
					) : platforms.length === 0 ? (
						<p className="px-2 py-4 text-sm text-text-secondary">No hay plataformas disponibles</p>
					) : (
						<ul className="max-h-64 overflow-y-auto py-1">
							{platforms.map((platform) => {
								const checked = selectedIds.includes(platform.id);
								return (
									<li key={platform.id}>
										<label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-surface-hover">
											<input
												type="checkbox"
												checked={checked}
												onChange={() => togglePlatform(platform.id)}
												className="sr-only"
											/>
											<span className={`flex h-4 w-4 items-center justify-center rounded border ${checked ? "border-yt-red bg-yt-red text-white" : "border-border"}`}>
												{checked && <Check className="h-3 w-3" />}
											</span>
											{platform.urlImg ? (
												<img src={platform.urlImg} alt="" className="h-5 w-5 shrink-0 rounded object-contain" />
											) : (
												<span aria-hidden="true" className="h-5 w-5 shrink-0 rounded bg-surface-hover" />
											)}
											<span>{platform.nombre}</span>
										</label>
									</li>
								);
							})}
						</ul>
					)}
				</div>
			)}
		</div>
	);
}
