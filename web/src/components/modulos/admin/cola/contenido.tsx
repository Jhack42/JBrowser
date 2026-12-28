"use client";

import { useMemo } from "react";
import {
	CheckCircle2,
	Clock3,
	ExternalLink,
	ImageOff,
	Pencil,
	ShieldCheck,
	ShieldOff,
	Trash2,
} from "lucide-react";
import { ExpandButton } from "./popap";

export interface VideoCola {
	id: number;
	url: string;
	duracion: number | null;
	verificado: boolean;
	papelera?: boolean;
	progress?: number | null;
	etaSeconds?: number | null;
	stage?: string | null;
	stageLabel?: string | null;
	message?: string | null;
	status?: string | null;
	detalleEstado?: string | null;
	errorCode?: string | null;
	stageNumber?: number | null;
	totalStages?: number | null;
	estadoId: number | null;
	estado: string;
	creadoEn: string;
	actualizadoEn?: string | null;
	slug?: string | null;
	extraido?: boolean;
	canalId?: number | null;
	canalNombre?: string | null;
	canalSlug?: string | null;
	canalHandle?: string | null;
	canalChannelId?: string | null;
	canalUrl?: string | null;
	canalPlataformaId?: number | null;
	creadoPor?: number | null;
	actualizadoPor?: number | null;
	plataformaId?: number | null;
	esShort?: boolean | null;
	esVideo?: boolean | null;
	vistas?: number | null;
	likes?: number | null;
	comentarios?: number | null;
	titulo?: string | null;
	descripcion?: string | null;
	nombreDelCanal?: string | null;
	urlDelCanal?: string | null;
	duracionDetalle?: number | null;
	urlMiniatura?: string | null;
	consola?: string | null;
}

export interface ColaActions {
	onVerify: (id: number) => void;
	onUnverify: (id: number) => void;
	onSecondChance?: (id: number) => void;
	onRetryBotCheck?: (id: number) => Promise<void>;
	onEdit: (video: VideoCola) => void;
	onDelete: (id: number) => void;
	onOpenPlayer?: (video: VideoCola) => void;
	onRestore?: (id: number) => void;
	onPurge?: (id: number) => void;
	onLoadPoster?: (id: number) => Promise<void>;
	canDragVideo?: (video: VideoCola) => boolean;
}

export type QueueCategory = "porvalidar" | "proceso" | "descargado" | "bloqueados" | "errores" | "no_existen" | "papelera";

export interface ColaViewProps extends ColaActions {
	videos: VideoCola[];
}

export interface BoardColumnProps extends ColaViewProps {
	category: QueueCategory;
	count: number;
	loading: boolean;
	refreshing: boolean;
	hasMore: boolean;
	trash?: boolean;
	onLoadMore: () => void;
	onRefresh: () => void;
}

function getYoutubeId(url: string) {
	try {
		const parsed = new URL(url);
		if (parsed.hostname.includes("youtu.be")) return parsed.pathname.slice(1);
		if (parsed.hostname.includes("youtube.com")) {
			return parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:shorts|live|embed)\/([^/?]+)/)?.[1] || null;
		}
	} catch {
		return null;
	}
	return null;
}

function getYoutubeThumbnail(url: string, fallback?: string | null) {
	if (fallback) return fallback;
	const id = getYoutubeId(url);
	return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null;
}

export function YouTubePlayer({ url, title, compact = false, onExpand }: { url: string; title: string; compact?: boolean; onExpand?: () => void }) {
	const embedUrl = useMemo(() => {
		const id = getYoutubeId(url);
		return id ? `https://www.youtube.com/embed/${id}` : null;
	}, [url]);

	if (!embedUrl) {
		return <div className={`${compact ? "h-24" : "aspect-video"} flex items-center justify-center rounded-lg bg-black/30 text-xs text-text-secondary`}>URL no reproducible</div>;
	}

	return (
		<div className={`${compact ? "h-24" : "aspect-video"} relative overflow-hidden rounded-lg bg-black`}>
			<ExpandButton onClick={onExpand} />
			<iframe
				className="h-full w-full"
				src={embedUrl}
				title={title}
				loading="lazy"
				allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
				referrerPolicy="strict-origin-when-cross-origin"
				allowFullScreen
			/>
		</div>
	);
}

function formatDuration(duration: number | null) {
	return duration ? `${duration} min` : "Sin duración";
}

function ActionButtons({ video, onVerify, onUnverify, onEdit, onDelete }: ColaActions & { video: VideoCola }) {
	return (
		<div className="flex flex-wrap gap-2">
			<button
				onClick={() => video.verificado ? onUnverify(video.id) : onVerify(video.id)}
				className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-xs transition-colors hover:border-green-400 hover:text-green-400"
			>
				{video.verificado ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
				{video.verificado ? "Desverificar" : "Verificar"}
			</button>
			<button
				onClick={() => onEdit(video)}
				className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-xs transition-colors hover:border-yt-blue hover:text-yt-blue"
			>
				<Pencil size={14} /> Editar
			</button>
			<button
				onClick={() => onDelete(video.id)}
				className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-xs transition-colors hover:border-red-400 hover:text-red-400"
			>
				<Trash2 size={14} /> Eliminar
			</button>
		</div>
	);
}

export default function Contenido({ videos, ...actions }: ColaViewProps) {
	return (
		<div className="overflow-x-auto">
			<table className="w-full min-w-[1120px] text-left text-sm">
				<thead className="border-b border-border bg-studio-input/50 text-xs uppercase tracking-wide text-text-secondary">
					<tr>
						<th className="px-5 py-3 font-medium">Video</th>
						<th className="px-5 py-3 font-medium">Registro</th>
						<th className="px-5 py-3 font-medium">Estado</th>
						<th className="px-5 py-3 font-medium">Duración</th>
						<th className="px-5 py-3 font-medium">Consola de progreso</th>
						<th className="px-5 py-3 text-right font-medium">Acciones</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-border">
					{videos.map((video) => (
						<tr key={video.id} className="align-middle transition-colors hover:bg-surface-hover/60">
							<td className="w-[280px] px-5 py-4">
								<div className="flex gap-3">
									<button type="button" className="group relative h-20 w-32 shrink-0 overflow-hidden rounded-lg bg-black/30" onClick={() => actions.onOpenPlayer?.(video)} aria-label={`Reproducir ${video.titulo || `video ${video.id}`}`}>
										{getYoutubeThumbnail(video.url, video.urlMiniatura) ? <img src={getYoutubeThumbnail(video.url, video.urlMiniatura) || ""} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-105" loading="lazy" /> : <ImageOff className="m-auto text-text-secondary" size={22} />}
										<span className="absolute inset-0 flex items-center justify-center bg-black/20 text-white opacity-0 transition-opacity group-hover:opacity-100"><span className="rounded-full bg-red-600 px-2 py-1 text-[10px] font-semibold">Ver</span></span>
									</button>
									<div className="min-w-0">
										<p className="line-clamp-2 font-medium text-foreground">{video.titulo || "Video sin título"}</p>
										<p className="mt-1 truncate text-xs text-text-secondary">{video.nombreDelCanal || video.canalNombre || "Canal sin nombre"}</p>
									</div>
								</div>
							</td>
							<td className="max-w-[240px] px-5 py-4">
								<div className="font-mono text-xs text-text-secondary">#{video.id}</div>
								<a href={video.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-yt-blue hover:underline"><span className="truncate">{video.url}</span><ExternalLink size={13} className="shrink-0" /></a>
								<div className="mt-2 text-[11px] text-text-secondary">Actualizado: {video.actualizadoEn || "-"}</div>
							</td>
							<td className="px-5 py-4">
								<div className="flex flex-wrap gap-1.5">
									<span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${video.verificado ? "border-green-500/20 bg-green-500/10 text-green-400" : "border-orange-500/20 bg-orange-500/10 text-orange-400"}`}>
										{video.verificado ? <CheckCircle2 size={12} /> : <Clock3 size={12} />}
										{video.verificado ? "Verificado" : "Pendiente"}
									</span>
									<span className="rounded-full bg-black/20 px-2 py-1 text-xs text-text-secondary">{video.estado}</span>
									<span className={`rounded-full px-2 py-1 text-xs ${video.extraido ? "bg-green-500/10 text-green-400" : "bg-black/20 text-text-secondary"}`}>
										{video.extraido ? "Extraído" : "Sin extraer"}
									</span>
								</div>
								<div className="mt-2 text-xs font-medium text-foreground">{video.estado || "SIN ESTADO"}</div>
							</td>
							<td className="px-5 py-4 text-text-secondary">
								<div>{formatDuration(video.duracion)}</div>
								<div className="mt-1 font-mono text-xs text-text-secondary/70">{video.slug || "Sin ID"}</div>
							</td>
							<td className="max-w-[300px] px-5 py-4">
								<details className="group rounded-lg border border-border/70 bg-studio-input/40">
									<summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-2 text-xs font-medium text-text-secondary group-open:border-b group-open:border-border"><span>{video.consola ? "Ver historial de progreso" : "Sin mensajes todavía"}</span><span className="text-[10px] text-yt-blue">{video.consola ? "Abrir" : ""}</span></summary>
									<div className="max-h-32 overflow-y-auto whitespace-pre-wrap px-3 py-2 font-mono text-[10px] leading-relaxed text-text-secondary">{video.consola || "El registro aún no ha iniciado procesamiento."}</div>
								</details>
							</td>
							<td className="px-5 py-4"><div className="flex justify-end"><ActionButtons video={video} {...actions} /></div></td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
