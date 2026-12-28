import Link from "next/link";
import { useState } from "react";
import { AlertCircle, CheckCircle2, Clock, ImagePlus, LoaderCircle, PlaySquare, RefreshCw, Wrench, XCircle } from "lucide-react";
import DetallesAdminVideo from "@/components/modulos/admin/content/detalles";
import EditarAdminVideo from "@/components/modulos/admin/content/editar";
import EliminarAdminVideo from "@/components/modulos/admin/content/eliminar";
import MiniPlayer from "@/components/reproductor/videos/mp4/mini/StreamUrlLocal";
import { config } from "@/lib/config";

export interface AdminVideo {
	id: number;
	videoId: string;
	slug: string | null;
	title: string;
	description: string;
	duration: number;
	active: boolean;
	createdAt: string | null;
	extractedAt: string | null;
	visibility: string | null;
	views: number;
	likes: number;
	dislikes: number;
	comments: number;
	shares: number;
	canal: { id: number; nombre: string; slug: string; avatarUrl?: string | null };
	canalExtractor?: { id: number; nombre: string; slug: string } | null;
	plataforma?: { id: number; nombre: string } | null;
	videoTipo?: { id: number; nombre: string } | null;
	localPath: string | null;
	mediaStatus: string | null;
	fileSize: number;
	thumbnailUrl: string | null;
}

export interface VideoContentProps {
	videos: AdminVideo[];
	loading: boolean;
	thumbnailRefreshToken: number;
	onSaved: (videoId: number) => void;
	onDiagnostic: (video: AdminVideo) => void;
	onDownloadThumbnail: (videoId: number) => void;
	onRegenerateDuration: (videoId: number) => void;
	downloadingThumbnailIds: Set<number>;
	regeneratingDurationIds: Set<number>;
}

const FALLBACK_THUMBNAIL = "/img/error-404-not-found-text-design-vector.webp";
const EMPTY_THUMBNAIL = "/img/no_hay_imagen.png";

export function formatDuration(seconds: number | null | undefined) {
	if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "--:--";
	const totalSeconds = Math.floor(seconds);
	const minutes = Math.floor(totalSeconds / 60);
	const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
	return `${minutes}:${remainingSeconds}`;
}

export function AdminVideoPreview({ video, className }: { video: AdminVideo; className: string }) {
	const [isHovered, setIsHovered] = useState(false);
	const backendUrl = config.apiBaseUrl;

	return <div className={`relative overflow-hidden bg-surface ${className}`} onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
		<img src={video.thumbnailUrl || EMPTY_THUMBNAIL} alt={video.title} className="absolute inset-0 h-full w-full object-cover" loading="lazy" onError={(event) => { event.currentTarget.src = FALLBACK_THUMBNAIL; }} />
		{isHovered && <div className="absolute inset-0 z-10" onMouseDown={(event) => event.stopPropagation()} onPointerDown={(event) => event.stopPropagation()}><MiniPlayer videoSlug={video.videoId} backendUrl={backendUrl} showAudioToggle={true} /></div>}
	</div>;
}

function statusIcon(status: string | null) {
	if (status === "READY") return <CheckCircle2 size={16} className="text-green-400" />;
	if (status === "PENDING") return <Clock size={16} className="text-yellow-400" />;
	if (status === "ERROR") return <XCircle size={16} className="text-red-400" />;
	return <AlertCircle size={16} className="text-gray-400" />;
}

function statusText(status: string | null) {
	if (status === "READY") return "Listo";
	if (status === "PENDING") return "Pendiente";
	if (status === "ERROR") return "Error";
	return "Desconocido";
}

function fileSize(bytes: number) {
	if (!bytes) return "N/A";
	const mb = bytes / (1024 * 1024);
	return mb < 1024 ? `${mb.toFixed(2)} MB` : `${(mb / 1024).toFixed(2)} GB`;
}

export default function NormalContent({ videos, loading, onSaved, onDiagnostic, onDownloadThumbnail, onRegenerateDuration, downloadingThumbnailIds, regeneratingDurationIds }: VideoContentProps) {
	if (loading) return <div className="flex items-center justify-center py-14"><RefreshCw size={24} className="animate-spin text-text-secondary" /></div>;
	if (!videos.length) return <div className="flex flex-col items-center justify-center py-14 px-5 text-center"><PlaySquare size={48} className="text-text-secondary mb-3" /><p className="text-text-secondary mb-2">No hay videos para mostrar</p></div>;

	return <div className="divide-y divide-border">
		{videos.map((video) => (
			<article key={`${video.id}:${video.videoId}:${video.createdAt ?? ""}`} className="p-4 sm:px-5 sm:py-4 hover:bg-surface-hover/70 transition-colors">
				<div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
					<AdminVideoPreview video={video} className="w-full sm:w-40 aspect-video sm:h-[90px] sm:aspect-auto rounded-lg shrink-0" />
					<div className="min-w-0 flex-1">
						<Link href={`/watch?v=${video.videoId}`} target="_blank" className="block"><h3 className="text-sm sm:text-base font-medium line-clamp-2 hover:text-yt-blue transition-colors">{video.title}</h3></Link>
						<p className="text-xs sm:text-sm text-text-secondary mt-1 line-clamp-2">{video.description || ""}</p>
						<div className="mt-2 flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm">
							<span className="text-text-secondary">ID: {video.videoId}</span>
							<span className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/20"><Clock size={14} className="text-orange-400" />{formatDuration(video.duration)}</span>
							<span className="text-text-secondary truncate">Canal: {video.canal?.nombre}</span>
							{video.canalExtractor && <span className="px-2 py-1 rounded-full bg-purple-500/10 text-purple-400 border border-purple-500/20">Extraído por: {video.canalExtractor.nombre}</span>}
							{video.plataforma && <span className="px-2 py-1 rounded-full bg-blue-500/10 text-blue-400 border border-blue-500/20">{video.plataforma.nombre}</span>}
							{video.videoTipo && <span className="px-2 py-1 rounded-full bg-green-500/10 text-green-400 border border-green-500/20">{video.videoTipo.nombre}</span>}
							{video.visibility && <span className="px-2 py-1 rounded-full bg-black/20 text-text-secondary">{video.visibility}</span>}
							<span className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-black/20">{statusIcon(video.mediaStatus)}<span>{statusText(video.mediaStatus)}</span></span>
							{video.fileSize > 0 && <span className="text-text-secondary">{fileSize(video.fileSize)}</span>}
						</div>
						{video.localPath && <p className="mt-2 text-[11px] sm:text-xs text-text-secondary truncate">{video.localPath}</p>}
					</div>
					<div className="flex items-center justify-between sm:flex-col sm:items-end gap-2 shrink-0">
						<DetallesAdminVideo videoId={video.id} videoYoutubeId={video.videoId} videoTitle={video.title} />
						<EditarAdminVideo videoId={video.id} videoYoutubeId={video.videoId} initialTitle={video.title} initialDescription={video.description} onSaved={() => onSaved(video.id)} />
						<EliminarAdminVideo videoId={video.id} videoYoutubeId={video.videoId} videoTitle={video.title} />
						<button onClick={() => onDiagnostic(video)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-xs sm:text-sm" title="Diagnosticar video" type="button"><Wrench size={16} />Diagnóstico</button>
						<button
							onClick={() => onRegenerateDuration(video.id)}
							disabled={regeneratingDurationIds.has(video.id)}
							className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-xs sm:text-sm disabled:opacity-50"
							title="Regenerar duración del video"
							type="button"
						>
							{regeneratingDurationIds.has(video.id) ? <LoaderCircle size={16} className="animate-spin" /> : <RefreshCw size={16} />}
							Regenerar tiempo
						</button>
						{!video.thumbnailUrl && (
							<button
								onClick={() => onDownloadThumbnail(video.id)}
								disabled={downloadingThumbnailIds.has(video.id)}
								className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-xs sm:text-sm disabled:opacity-50"
								title="Descargar miniatura desde la plataforma"
								type="button"
							>
								{downloadingThumbnailIds.has(video.id) ? <LoaderCircle size={16} className="animate-spin" /> : <ImagePlus size={16} />}
								Descargar miniatura
							</button>
						)}
					</div>
				</div>
			</article>
		))}
	</div>;
}
