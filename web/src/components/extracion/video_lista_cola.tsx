"use client";

import { type MouseEvent, useState } from "react";
import { Check, CheckSquare, ChevronDown, Download, ImageOff, ListChecks, Loader2, RefreshCw, ShieldCheck } from "lucide-react";

interface VideoListaColaProps {
	queueItems?: Array<{ id: number; slug?: string; url?: string; titulo?: string; estado?: string; extraido?: boolean; verificado?: boolean; progress?: number; message?: string; stage?: string; consola?: string; actualizado_en?: string; actualizadoEn?: string }>;
	queueEvents?: Record<number, Array<{ id?: number; queueId?: number; message?: string; stage?: string; progress?: number; stageNumber?: number; totalStages?: number; status?: string }>>;
	validating?: boolean;
	onValidateQueue?: (queueIds: number[]) => void | Promise<void>;
	loadingMore?: boolean;
	hasMore?: boolean;
	fillAvailableHeight?: boolean;
	onLoadMore?: () => void;
	onOpenLocal?: (slug: string) => void;
	onOpenQueuedVideo?: (item: { slug?: string; url?: string; titulo?: string }) => void;
	onRefreshQueue?: () => void;
}

export default function VideoListaCola({
	queueItems = [],
	queueEvents = [],
	validating = false,
	onValidateQueue,
	loadingMore = false,
	hasMore = false,
	fillAvailableHeight = false,
	onLoadMore,
	onOpenLocal,
	onOpenQueuedVideo,
	onRefreshQueue,
}: VideoListaColaProps) {
	const stageLabel = (stage?: string) => stage?.replaceAll("_", " ") || "Esperando";
	const [expandedQueueId, setExpandedQueueId] = useState<number | null>(null);
	const [selectionMode, setSelectionMode] = useState(false);
	const [selectedQueueIds, setSelectedQueueIds] = useState<Set<number>>(new Set());
	const [validatedQueueIds, setValidatedQueueIds] = useState<Set<number>>(new Set());
	const captureScrollPositions = (target: HTMLElement) => {
		const positions: Array<{ element: HTMLElement; scrollTop: number }> = [];
		let element: HTMLElement | null = target;
		while (element) {
			const overflowY = window.getComputedStyle(element).overflowY;
			if ((overflowY === "auto" || overflowY === "scroll") && element.scrollHeight > element.clientHeight) {
				positions.push({ element, scrollTop: element.scrollTop });
			}
			element = element.parentElement;
		}
		const card = target.closest<HTMLElement>("[data-queue-id]");
		const list = positions[0]?.element;
		const cards = list ? Array.from(list.querySelectorAll<HTMLElement>("[data-queue-id]")) : [];
		const cardIndex = card ? cards.indexOf(card) : -1;
		const anchor = cardIndex >= 0 ? cards[cardIndex + 1] || cards[cardIndex - 1] || card : undefined;
		return {
			positions,
			anchor: anchor && list ? {
				element: list,
				queueId: anchor.dataset.queueId,
				offsetTop: anchor.getBoundingClientRect().top - list.getBoundingClientRect().top,
			} : undefined,
		};
	};
	const restoreScrollPositions = (snapshot: ReturnType<typeof captureScrollPositions>) => {
		requestAnimationFrame(() => {
			snapshot.positions.forEach(({ element, scrollTop }) => {
				if (element.isConnected) element.scrollTop = scrollTop;
			});
			const { anchor } = snapshot;
			if (!anchor?.queueId || !anchor.element.isConnected) return;
			const anchoredCard = anchor.element.querySelector<HTMLElement>(`[data-queue-id="${anchor.queueId}"]`);
			if (!anchoredCard) return;
			const offsetTop = anchoredCard.getBoundingClientRect().top - anchor.element.getBoundingClientRect().top;
			anchor.element.scrollTop += offsetTop - anchor.offsetTop;
		});
	};
	const toggleQueue = (id: number) => setSelectedQueueIds((current) => {
		const next = new Set(current);
		if (next.has(id)) next.delete(id); else next.add(id);
		return next;
	});
	const isValidated = (item: { id: number; verificado?: boolean }) => item.verificado === true || validatedQueueIds.has(item.id);
	const validateOne = async (id: number, event: MouseEvent<HTMLButtonElement>) => {
		const scrollPositions = captureScrollPositions(event.currentTarget);
		setValidatedQueueIds((current) => new Set(current).add(id));
		setSelectedQueueIds((current) => {
			const next = new Set(current);
			next.delete(id);
			return next;
		});
		try {
			await onValidateQueue?.([id]);
		} finally {
			restoreScrollPositions(scrollPositions);
		}
	};
	const youtubeId = (item: { slug?: string; url?: string }) => {
		if (item.slug) return item.slug;
		try {
			const parsed = new URL(item.url || "");
			return parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:shorts|live|embed)\/([^/?]+)/)?.[1] || null;
		} catch {
			return null;
		}
	};
	const statusStyle = (status?: string) => {
		switch ((status || "PENDIENTE").trim().toUpperCase()) {
			case "DESCARGADO": return "border-emerald-500/60 bg-emerald-500/10";
			case "PROCESANDO": return "border-blue-500/60 bg-blue-500/10";
			case "ERROR": return "border-red-500/60 bg-red-500/10";
			case "BLOQUEADO": return "border-orange-500/60 bg-orange-500/10";
			case "PRIVADO": return "border-violet-500/60 bg-violet-500/10";
			case "ELIMINADO": return "border-slate-500/60 bg-slate-500/10";
			default: return "border-amber-500/60 bg-amber-500/10";
		}
	};
	const statusLabel = (status?: string) => (status || "PENDIENTE").toUpperCase();
	const isLocal = (item: { estado?: string; extraido?: boolean }) => item.extraido === true || statusLabel(item.estado) === "DESCARGADO" || statusLabel(item.estado) === "LOCALMENTE";
	const activeItems = queueItems.filter((item) => !isLocal(item));
	const downloadedItems = queueItems.filter((item) => isLocal(item));
	const handleScroll = (event: import("react").UIEvent<HTMLDivElement>) => {
		const element = event.currentTarget;
		if (hasMore && !loadingMore && element.scrollTop + element.clientHeight >= element.scrollHeight - 80) onLoadMore?.();
	};
	return (
		<section className="flex min-h-0 flex-col rounded-xl border border-border bg-studio-input/30 md:h-full">
			<div className="flex min-h-0 flex-1 flex-col p-4 sm:p-5">
				<div className="flex items-center justify-between text-xs">
					<div className="flex items-center gap-2 text-text-secondary"><Download size={14} />Registros de cola</div>
					<div className="flex items-center gap-2">
						<span className="rounded-full bg-surface-hover px-2 py-1 font-medium">{queueItems.length}</span>
						<button
							type="button"
							onClick={() => {
								setSelectionMode((current) => !current);
								if (selectionMode) setSelectedQueueIds(new Set());
							}}
							className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${selectionMode ? "border-yt-blue/60 bg-yt-blue/10 text-blue-200" : "border-border text-text-secondary hover:border-yt-blue/60 hover:text-foreground"}`}
						>
							<ListChecks size={13} />{selectionMode ? "Cancelar" : "Seleccionar"}
						</button>
						<button
							type="button"
							onClick={onRefreshQueue}
							aria-label="Recargar pendientes"
							title="Recargar pendientes"
							className="rounded-md p-1.5 text-text-secondary transition hover:bg-surface-hover hover:text-foreground"
						>
							<RefreshCw size={14} />
						</button>
					</div>
				</div>
				{selectionMode && selectedQueueIds.size > 0 && (
					<button
						type="button"
						onClick={async (event) => {
							const scrollPositions = captureScrollPositions(event.currentTarget);
							setValidatedQueueIds((current) => new Set([...current, ...selectedQueueIds]));
							setSelectedQueueIds(new Set());
							try {
								await onValidateQueue?.(Array.from(selectedQueueIds));
							} finally {
								restoreScrollPositions(scrollPositions);
							}
						}}
						disabled={validating}
						className="mt-3 inline-flex items-center gap-2 rounded-md bg-yt-blue px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-yt-blue/90 disabled:cursor-not-allowed disabled:opacity-50"
					>
						{validating ? <Loader2 size={13} className="animate-spin" /> : <ShieldCheck size={13} />}
						{validating ? "Validando..." : `Validar seleccionados (${selectedQueueIds.size})`}
					</button>
				)}
				<div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-5 xl:grid-cols-2">
					<div className="flex min-h-0 min-w-0 flex-col space-y-2">
						<div className="flex items-center justify-between border-b border-border pb-2">
							<h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary">En proceso</h3>
							<span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] text-blue-300">{activeItems.length}</span>
						</div>
					<div onScroll={handleScroll} className={`min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-2 ${fillAvailableHeight ? "" : "max-h-[min(46vh,30rem)]"}`}>
					{activeItems.length === 0 ? (
						<div className="rounded-lg border border-dashed border-border px-3 py-5 text-center">
							<p className="text-xs text-text-secondary">No hay descargas activas</p>
						</div>
					) : activeItems.map((item) => {
						const events = queueEvents[item.id] || [];
						const latestEvent = events[events.length - 1];
						const isExpanded = expandedQueueId === item.id;
						const videoId = youtubeId(item);
						const progress = item.extraido ? 100 : Math.min(100, Math.max(0, Number(item.progress || 0)));
						return (
						<div key={item.id} data-queue-id={item.id} className={`overflow-hidden rounded-xl border p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-yt-blue/70 ${statusStyle(item.estado)}`}>
							<div className="flex gap-3">
								{selectionMode && <label className="flex shrink-0 cursor-pointer items-start pt-1">
									<input type="checkbox" checked={selectedQueueIds.has(item.id)} onChange={() => toggleQueue(item.id)} className="h-4 w-4 accent-blue-500" />
								</label>}
								<button type="button" onClick={() => isLocal(item) ? (videoId && onOpenLocal?.(videoId)) : onOpenQueuedVideo?.(item)} disabled={!videoId} className={`relative h-16 w-28 shrink-0 overflow-hidden rounded-lg bg-black/30 ${isLocal(item) ? "cursor-pointer ring-1 ring-emerald-400/50 hover:ring-emerald-300" : "cursor-pointer ring-1 ring-blue-400/30 hover:ring-blue-300"}`} title={isLocal(item) ? "Abrir video local" : "Abrir video de YouTube"}>
									{videoId ? <img src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} alt="" className="h-full w-full object-cover" loading="lazy" /> : <ImageOff className="m-auto mt-5 text-text-secondary" size={18} />}
									<span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] text-white">#{item.id}</span>
									{isLocal(item) && <span className="absolute right-1 top-1 rounded bg-emerald-500/90 px-1.5 py-0.5 text-[9px] font-semibold text-white">LOCAL</span>}
								</button>
								<div className="min-w-0 flex-1">
									<div className="flex items-start justify-between gap-2">
										<p className="line-clamp-2 text-xs font-semibold text-foreground">{item.titulo || item.slug || "Video en cola"}</p>
										<span className="shrink-0 rounded-full border border-white/10 bg-black/20 px-1.5 py-0.5 text-[9px] font-semibold text-text-secondary">{statusLabel(item.estado)}</span>
									</div>
									<p className="mt-1 truncate text-[10px] text-text-secondary">{item.slug || "ID de YouTube pendiente"}</p>
								</div>
							</div>
							<div className="mt-2 flex items-center justify-between gap-2 text-[10px] text-text-secondary">
								<span>{item.stage ? item.stage.replaceAll("_", " ") : item.message || "Esperando validación"}</span>
								<div className="flex shrink-0 items-center gap-2">
									<span className="font-mono font-semibold">{progress}%</span>
									<button
										type="button"
										onClick={(event) => void validateOne(item.id, event)}
										disabled={validating || isValidated(item)}
										className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold transition ${isValidated(item) ? "cursor-default border-emerald-400/50 bg-emerald-500/10 text-emerald-300" : "border-blue-400/50 bg-blue-500/10 text-blue-200 hover:bg-blue-500/20"}`}
										title={isValidated(item) ? "Validación completada" : "Validar descarga"}
									>
										{isValidated(item) ? <Check size={12} /> : <CheckSquare size={12} />}
										{isValidated(item) ? "Validado" : "Validar"}
									</button>
								</div>
							</div>
							<div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/20">
								<div className={`h-full rounded-full transition-all ${item.extraido ? "bg-emerald-400" : "bg-yt-blue"}`} style={{ width: `${progress}%` }} />
							</div>
							{item.message && <p className="mt-1.5 truncate text-[10px] text-text-secondary">{item.message}</p>}
							<button
								type="button"
								onClick={() => setExpandedQueueId(isExpanded ? null : item.id)}
								className="mt-3 flex w-full items-center justify-between border-t border-border pt-2 text-left text-[10px] uppercase tracking-wide text-text-secondary hover:text-foreground"
							>
								<span>Consola de progreso {events.length > 0 ? `(${events.length})` : ""}</span>
								<ChevronDown size={14} className={`transition-transform ${isExpanded ? "rotate-180" : ""}`} />
							</button>
							{isExpanded && (
								<div className="mt-2 overflow-hidden rounded-lg border border-slate-700 bg-slate-950 text-slate-200">
									<div className="flex items-center justify-between border-b border-slate-800 px-3 py-2 text-[10px] text-slate-400">
										<span>Etapa actual</span>
										<span>{latestEvent ? `${latestEvent.stageNumber || "-"}/${latestEvent.totalStages || "-"}` : "-"}</span>
									</div>
									<div className="max-h-44 space-y-1 overflow-y-auto p-3 font-mono text-[10px]">
										{events.length === 0 && !item.consola ? <p className="text-slate-500">Aún no hay mensajes.</p> : item.consola ? <pre className="whitespace-pre-wrap text-slate-300">{item.consola}</pre> : events.map((event, index) => (
											<div key={`${event.queueId || event.id || "event"}-${index}`} className="flex gap-2 leading-relaxed">
												<span className="shrink-0 text-emerald-400">[{event.stageNumber || "-"}/{event.totalStages || "-"}]</span>
												<span className="text-cyan-300">{stageLabel(event.stage)}:</span>
												<span className="text-slate-300">{event.message || event.status || "Actualización recibida"}</span>
											</div>
										))}
									</div>
								</div>
							)}
						</div>
						);
					})}
					{loadingMore && <div className="py-3 text-center text-[10px] text-text-secondary"><Loader2 size={14} className="mx-auto animate-spin" /></div>}
					</div>
					</div>
					<div className="flex min-h-0 min-w-0 flex-col space-y-2">
						<div className="flex items-center justify-between border-b border-border pb-2">
							<h3 className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">Descargados</h3>
							<span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">{downloadedItems.length}</span>
						</div>
						<div onScroll={handleScroll} className={`min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-2 ${fillAvailableHeight ? "" : "max-h-[min(46vh,30rem)]"}`}>
						{downloadedItems.length === 0 ? (
							<div className="rounded-lg border border-dashed border-border px-3 py-5 text-center"><p className="text-xs text-text-secondary">Aún no hay videos descargados</p></div>
						) : downloadedItems.map((item) => {
							const videoId = youtubeId(item);
							return (
								<button key={item.id} type="button" onClick={() => videoId && onOpenLocal?.(videoId)} className="group flex w-full items-center gap-2 rounded-xl border border-emerald-500/50 bg-emerald-500/10 p-2 text-left transition hover:border-emerald-300 hover:bg-emerald-500/15">
									<div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-black/30">
										{videoId ? <img src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" /> : <ImageOff className="m-auto mt-4 text-text-secondary" size={18} />}
										<span className="absolute right-1 top-1 rounded bg-emerald-500 px-1 py-0.5 text-[8px] font-bold text-white">OK</span>
									</div>
									<div className="min-w-0"><p className="line-clamp-2 text-xs font-semibold text-foreground">{item.titulo || item.slug || "Video descargado"}</p><p className="mt-1 truncate text-[10px] text-emerald-200">Disponible localmente</p></div>
								</button>
							);
						})}
						{loadingMore && <div className="py-3 text-center text-[10px] text-text-secondary"><Loader2 size={14} className="mx-auto animate-spin" /></div>}
						</div>
					</div>
				</div>
			</div>
		</section>
	);
}
