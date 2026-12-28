"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDraggable } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { CheckCircle2, ChevronDown, Clock3, ExternalLink, GripVertical, ImageOff, ImagePlus, LoaderCircle, Pencil, RotateCcw, ShieldCheck, ShieldOff, Sparkles, Trash2 } from "lucide-react";
import { type ColaViewProps, type QueueCategory, type VideoCola } from "./contenido";

type DraggableState = ReturnType<typeof useDraggable>;

function DraggableVideo({ id, category, video, disabled, children }: { id: number; category: QueueCategory; video: VideoCola; disabled: boolean; children: ReactNode }) {
	if (disabled) return <div className="min-w-0">{children}</div>;
	return <ActiveDraggableVideo id={id} category={category} video={video}>{children}</ActiveDraggableVideo>;
}

function ActiveDraggableVideo({ id, category, video, children }: { id: number; category: QueueCategory; video: VideoCola; children: ReactNode }) {
	const draggable = useDraggable({ id: `video:${id}`, data: { type: "video", videoId: id, category, video } });
	return (
		<div
			ref={draggable.setNodeRef}
			{...draggable.listeners}
			tabIndex={draggable.attributes.tabIndex}
			aria-describedby={draggable.attributes["aria-describedby"]}
			aria-roledescription={draggable.attributes["aria-roledescription"]}
			style={{ transform: CSS.Transform.toString(draggable.transform), visibility: draggable.isDragging ? "hidden" : undefined }}
			className="min-w-0"
		>
			{children}
		</div>
	);
}


function QueueDragHandle({ enabled }: { enabled: boolean }) {
	if (!enabled) return null;
	return (
		<span className="cursor-grab active:cursor-grabbing" title="Arrastra la tarjeta a una columna permitida" aria-hidden="true">
			<GripVertical size={15} aria-hidden="true" />
		</span>
	);
}

function durationLabel(duration: number | null) {
	if (duration === null || !Number.isFinite(duration) || duration <= 0) return "Sin duración";
	const totalSeconds = Math.floor(duration);
	const minutes = Math.floor(totalSeconds / 60);
	const seconds = String(totalSeconds % 60).padStart(2, "0");
	return `${minutes}:${seconds}`;
}

function etaLabel(seconds: number) {
	const minutes = Math.floor(seconds / 60);
	const remainingSeconds = seconds % 60;
	return minutes > 0 ? `${minutes} min ${remainingSeconds} s` : `${remainingSeconds} s`;
}

function minutesUntilRetry(updatedAt: string | null | undefined, now: number) {
	if (!updatedAt) return null;
	const detectedAt = Date.parse(updatedAt);
	if (Number.isNaN(detectedAt)) return null;
	return Math.max(0, Math.ceil((detectedAt + 10 * 60_000 - now) / 60_000));
}

function detectedAtLabel(updatedAt: string | null | undefined) {
	if (!updatedAt) return "Hora no disponible";
	const detectedAt = new Date(updatedAt);
	if (Number.isNaN(detectedAt.getTime())) return "Hora no disponible";
	return new Intl.DateTimeFormat("es", { dateStyle: "short", timeStyle: "short" }).format(detectedAt);
}

function youtubeId(url: string) {
	try {
		const parsed = new URL(url);
		return parsed.hostname.includes("youtu.be") ? parsed.pathname.slice(1) : parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:shorts|live|embed)\/([^/?]+)/)?.[1] || null;
	} catch {
		return null;
	}
}

function statusStyle(status: string) {
	switch (status.trim().toUpperCase()) {
		case "DESCARGADO": return "border-emerald-500/60 bg-emerald-500/10 shadow-[inset_3px_0_0_#10b981]";
		case "PROCESANDO": return "border-blue-500/60 bg-blue-500/10 shadow-[inset_3px_0_0_#3b82f6]";
		case "ERROR": return "border-red-500/60 bg-red-500/10 shadow-[inset_3px_0_0_#ef4444]";
		case "BLOQUEADO": return "border-orange-500/60 bg-orange-500/10 shadow-[inset_3px_0_0_#f97316]";
		case "PRIVADO": return "border-violet-500/60 bg-violet-500/10 shadow-[inset_3px_0_0_#8b5cf6]";
		case "ELIMINADO": return "border-slate-500/60 bg-slate-500/10 shadow-[inset_3px_0_0_#64748b]";
		default: return "border-amber-500/60 bg-amber-500/10 shadow-[inset_3px_0_0_#f59e0b]";
	}
}

function statusText(status: string) {
	const normalized = status.trim().toUpperCase();
	return normalized || "SIN ESTADO";
}

export default function Icono({ videos, category, columns = 4, onVerify, onUnverify, onSecondChance, onRetryBotCheck, onEdit, onDelete, onOpenPlayer, onRestore, onPurge, onThumbnailError, onLoadPoster, canDragVideo, trashMode = false, compact = false }: ColaViewProps & { category: QueueCategory; columns?: 1 | 2 | 3 | 4; trashMode?: boolean; compact?: boolean; onThumbnailError?: (id: number) => void }) {
	const [expandedId, setExpandedId] = useState<number | null>(null);
	const [retryingId, setRetryingId] = useState<number | null>(null);
	const [now, setNow] = useState(() => Date.now());
	const [failedThumbnails, setFailedThumbnails] = useState<Set<number>>(() => new Set());
	const [loadedThumbnails, setLoadedThumbnails] = useState<Set<string>>(() => new Set());
		const [loadingPosterId, setLoadingPosterId] = useState<number | null>(null);
		const [posterErrorId, setPosterErrorId] = useState<number | null>(null);
	const reportedThumbnailErrors = useRef(new Set<number>());
	useEffect(() => {
		const interval = window.setInterval(() => setNow(Date.now()), 30_000);
		return () => window.clearInterval(interval);
	}, []);

	const retryBotCheck = async (id: number) => {
		if (!onRetryBotCheck) return;
		setRetryingId(id);
		try {
			await onRetryBotCheck(id);
		} finally {
			setRetryingId(null);
		}
	};
		const loadPoster = async (id: number) => {
			if (!onLoadPoster) return;
			setLoadingPosterId(id);
			setPosterErrorId(null);
			try {
				await onLoadPoster(id);
				setFailedThumbnails((current) => {
					if (!current.has(id)) return current;
					const next = new Set(current);
					next.delete(id);
					return next;
				});
			} catch (error) {
				console.error("No se pudo cargar el póster:", error);
				setPosterErrorId(id);
			} finally {
				setLoadingPosterId(null);
			}
		};
	const gridClass = {
		1: "grid-cols-1",
		2: "grid-cols-1 sm:grid-cols-2",
		3: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
		4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4",
	}[columns];

	return (
		<div className={`grid gap-4 ${gridClass}`}>
			{videos.map((video: VideoCola) => {
				const canDrag = canDragVideo?.(video) === true;
				const thumbnailId = `${video.id}:${video.urlMiniatura || ""}`;
				return (
				<DraggableVideo key={video.id} id={video.id} category={category} video={video} disabled={!canDrag}>
				<article
					style={{ viewTransitionName: `queue-video-${video.id}` }}
					className={`group relative flex ${compact ? "min-h-0" : "min-h-[360px]"} flex-col overflow-hidden rounded-lg border p-3 transition-all hover:-translate-y-0.5 hover:border-yt-blue/70 ${statusStyle(video.estado)} ${expandedId === video.id ? "z-30" : "z-0"}`}
				>
					<button type="button" onClick={() => onOpenPlayer?.(video)} className="relative aspect-video w-full overflow-hidden rounded-lg bg-black/30 text-left" aria-label={`Ver ${video.titulo || `video ${video.id}`}`}>
						{(video.urlMiniatura || youtubeId(video.url)) && !failedThumbnails.has(video.id) ? <>
							<img src={video.urlMiniatura || `https://i.ytimg.com/vi/${youtubeId(video.url)}/hqdefault.jpg`} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" loading="lazy" onLoad={() => setLoadedThumbnails((current) => new Set(current).add(thumbnailId))} onError={() => {
							setFailedThumbnails((current) => new Set(current).add(video.id));
							if (youtubeId(video.url) && ["porvalidar", "bloqueados", "papelera"].includes(category) && !reportedThumbnailErrors.current.has(video.id)) {
								reportedThumbnailErrors.current.add(video.id);
								onThumbnailError?.(video.id);
							}
							}} />
							{video.urlMiniatura && !loadedThumbnails.has(thumbnailId) && <span className="absolute inset-0 flex items-center justify-center gap-2 bg-black/65 text-xs text-white"><LoaderCircle size={15} className="animate-spin" />Cargando póster...</span>}
						</> : <ImageOff className="m-auto text-text-secondary" size={28} />}
						<span className="absolute bottom-2 left-2 rounded bg-black/75 px-2 py-1 text-[10px] font-medium text-white">{durationLabel(video.duracion)}</span>
						<span className="absolute right-2 top-2 rounded-full border border-white/20 bg-black/70 px-2 py-1 text-[10px] font-semibold text-white">{statusText(video.estado)}</span>
					</button>
					{["porvalidar", "descargado"].includes(category) && (!video.urlMiniatura || failedThumbnails.has(video.id)) && video.plataformaId != null && !youtubeId(video.url) && onLoadPoster && (
						<div className="mt-2">
							<button type="button" onClick={() => void loadPoster(video.id)} disabled={loadingPosterId === video.id} className="inline-flex items-center gap-1.5 rounded border border-yt-blue/40 bg-yt-blue/10 px-2.5 py-1.5 text-[11px] font-medium text-yt-blue hover:bg-yt-blue/20 disabled:cursor-wait disabled:opacity-60">
								{loadingPosterId === video.id ? <LoaderCircle size={13} className="animate-spin" /> : <ImagePlus size={13} />}
								{loadingPosterId === video.id ? "Obteniendo URL..." : failedThumbnails.has(video.id) ? "Reextraer miniatura" : "Obtener miniatura"}
							</button>
							{posterErrorId === video.id && <p role="alert" className="mt-1 text-[10px] text-red-300">No se pudo extraer la URL de la miniatura. Inténtalo de nuevo.</p>}
						</div>
					)}
					<div className="mb-3 mt-3 min-w-0">
						<div className="flex items-start justify-between gap-2">
							<p className="line-clamp-2 text-sm font-semibold text-foreground">{video.titulo || "Video sin título"}</p>
							<div className="flex shrink-0 items-center gap-1 text-text-secondary">
								<QueueDragHandle enabled={canDrag} />
								<span className="font-mono text-[10px]">#{video.id}</span>
							</div>
						</div>
						<p className="mt-1 truncate text-xs text-text-secondary">{video.nombreDelCanal || video.canalNombre || "Canal sin nombre"}</p>
					</div>
					<div className="mb-3 flex items-start justify-between gap-3 text-xs">
						<span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${video.verificado ? "border-green-500/20 bg-green-500/10 text-green-400" : "border-orange-500/20 bg-orange-500/10 text-orange-400"}`}>
							{video.verificado ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
							{video.stageLabel || (video.verificado ? "Verificado" : "Pendiente")}
						</span>
					</div>
					<div className="mb-4 space-y-3 text-sm">
						<a href={video.url} target="_blank" rel="noreferrer" className="flex items-start gap-1 break-all text-yt-blue hover:underline">
							<span>{video.url}</span><ExternalLink size={13} className="mt-0.5 shrink-0" />
						</a>
						<div className="grid grid-cols-2 gap-2 text-xs">
							<div><span className="text-text-secondary">Estado</span><p className="mt-1 font-medium">{statusText(video.estado)}</p></div>
							<div><span className="text-text-secondary">Duración</span><p className="mt-1 font-medium">{durationLabel(video.duracion)}</p></div>
						</div>
						{video.errorCode === "YOUTUBE_BOT_CHECK" ? (
							<div className="space-y-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-2.5 py-2 text-xs text-amber-100">
								<p className="flex items-center gap-1.5 font-medium"><Clock3 size={13} />En espera de que YouTube permita verificar</p>
								<p>Detectado: {detectedAtLabel(video.actualizadoEn)}</p>
								<p>{minutesUntilRetry(video.actualizadoEn, now) === 0 ? "La verificación automática ya está pendiente." : `Siguiente verificación en ${minutesUntilRetry(video.actualizadoEn, now) ?? 10} min.`}</p>
								<button type="button" onClick={() => void retryBotCheck(video.id)} disabled={!onRetryBotCheck || retryingId === video.id} className="inline-flex items-center gap-1 rounded border border-amber-400/30 px-2 py-1 text-[11px] font-medium text-amber-100 hover:bg-amber-400/10 disabled:cursor-not-allowed disabled:opacity-50">
									<RotateCcw size={12} className={retryingId === video.id ? "animate-spin" : ""} />
									{retryingId === video.id ? "Comprobando..." : "Probar ahora"}
								</button>
							</div>
						) : video.detalleEstado && <p className="rounded-md border border-orange-500/20 bg-orange-500/5 px-2 py-1.5 text-xs text-orange-200">{video.detalleEstado}</p>}
					</div>
						{typeof video.progress === "number" && (
							<div className="mb-3 space-y-1.5">
								<div className="flex items-center justify-between gap-2 text-[10px] text-text-secondary">
									<span className="truncate">{video.stageNumber && video.totalStages ? `${video.stageNumber}/${video.totalStages} · ` : ""}{video.stageLabel || video.stage?.replaceAll("_", " ") || "Procesando"}</span>
									<span>{Math.max(0, Math.min(100, video.progress))}%</span>
								</div>
								<div role="progressbar" aria-valuenow={Math.max(0, Math.min(100, video.progress))} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-black/30">
									<div className="h-full rounded-full bg-yt-blue transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(100, video.progress))}%` }} />
								</div>
								{video.message && <p className="line-clamp-2 text-[10px] text-text-secondary">{video.message}</p>}
								{typeof video.etaSeconds === "number" && video.progress < 100 && <p className="text-[10px] text-text-secondary">Tiempo restante estimado: {etaLabel(video.etaSeconds)}</p>}
							</div>
						)}

					<button
						type="button"
						onClick={() => setExpandedId(expandedId === video.id ? null : video.id)}
						className="mb-3 inline-flex items-center justify-center gap-2 rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-xs text-text-secondary transition-colors hover:border-yt-blue hover:text-yt-blue"
						aria-expanded={expandedId === video.id}
					>
						<ChevronDown size={14} className={`transition-transform ${expandedId === video.id ? "rotate-180" : ""}`} />
						{expandedId === video.id ? "Ocultar detalles" : "Expandir detalles"}
					</button>

					{expandedId === video.id && (
						<div className="absolute inset-x-2 top-2 z-40 max-h-[calc(100%-1rem)] overflow-y-auto rounded-xl border border-yt-blue/50 bg-studio-card p-4 shadow-2xl">
							<div className="mb-3 flex items-center justify-between gap-3">
								<strong className="text-sm">Detalles del video #{video.id}</strong>
								<button type="button" onClick={() => setExpandedId(null)} className="text-xs text-text-secondary hover:text-foreground">Cerrar</button>
							</div>
							<dl className="grid grid-cols-2 gap-3 text-xs">
								<div><dt className="text-text-secondary">Extracción</dt><dd className="mt-1 font-medium">{video.extraido ? "Extraído" : "Pendiente"}</dd></div>
								<div><dt className="text-text-secondary">Estado ID</dt><dd className="mt-1 font-mono">{video.estadoId ?? "Sin estado"}</dd></div>
								<div className="col-span-2"><dt className="text-text-secondary">Slug</dt><dd className="mt-1 break-all font-mono">{video.slug || "Sin slug"}</dd></div>
								<div className="col-span-2"><dt className="text-text-secondary">Canal</dt><dd className="mt-1 font-medium">{video.canalNombre || "Sin canal"}{video.canalHandle ? ` (${video.canalHandle})` : ""}</dd></div>
								<div><dt className="text-text-secondary">Creado</dt><dd className="mt-1 font-medium">{video.creadoEn}</dd></div>
								<div><dt className="text-text-secondary">Actualizado</dt><dd className="mt-1 font-medium">{video.actualizadoEn || "-"}</dd></div>
								<div><dt className="text-text-secondary">Canal ID</dt><dd className="mt-1 font-mono">{video.canalId ?? "-"}</dd></div>
								<div><dt className="text-text-secondary">Plataforma</dt><dd className="mt-1 font-mono">{video.canalPlataformaId ?? "-"}</dd></div>
								<div className="col-span-2"><dt className="text-text-secondary">Consola de progreso ({video.consola?.split(/\r?\n/).filter(Boolean).length ?? 0})</dt><dd className="mt-1 max-h-32 overflow-y-auto whitespace-pre-wrap rounded-lg bg-black/20 p-2 font-mono text-[10px] leading-relaxed">{video.consola || "Sin mensajes todavía."}</dd></div>
							</dl>
						</div>
					)}
					<div className="mt-auto flex flex-wrap gap-2 border-t border-border/70 pt-3">
						{trashMode ? (
							<>
								<button onClick={() => onRestore?.(video.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-2.5 py-2 text-xs hover:border-green-400 hover:text-green-400"><RotateCcw size={14} /> Restaurar</button>
								<button onClick={() => onPurge?.(video.id)} aria-label="Eliminar definitivamente" className="rounded-lg border border-border/70 bg-studio-input p-2 hover:border-red-400 hover:text-red-400"><Trash2 size={14} /></button>
							</>
						) : (
							<>
								{category === "bloqueados" && <button onClick={() => onSecondChance?.(video.id)} title="Dar otra oportunidad e iniciar la extracción" className="inline-flex items-center gap-1.5 rounded-lg border border-green-500/30 bg-green-500/10 px-2.5 py-2 text-xs text-green-300 hover:border-green-400 hover:text-green-200"><Sparkles size={14} /> Reintentar extracción</button>}
								<button onClick={() => video.verificado ? onUnverify(video.id) : onVerify(video.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-2.5 py-2 text-xs hover:border-green-400 hover:text-green-400">
									{video.verificado ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
									{video.verificado ? "Desverificar" : "Verificar"}
								</button>
								<button onClick={() => onEdit(video)} aria-label="Editar URL" className="rounded-lg border border-border/70 bg-studio-input p-2 hover:border-yt-blue hover:text-yt-blue"><Pencil size={14} /></button>
								<button onClick={() => onDelete(video.id)} aria-label="Mover a papelera" className="rounded-lg border border-border/70 bg-studio-input p-2 hover:border-red-400 hover:text-red-400"><Trash2 size={14} /></button>
							</>
						)}
					</div>
				</article>
				</DraggableVideo>
				);
			})}
		</div>
	);
}
