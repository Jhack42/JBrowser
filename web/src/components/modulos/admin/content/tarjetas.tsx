import Link from "next/link";
import { Clock, ImagePlus, LoaderCircle, PlaySquare, RefreshCw, Wrench } from "lucide-react";
import DetallesAdminVideo from "@/components/modulos/admin/content/detalles";
import EditarAdminVideo from "@/components/modulos/admin/content/editar";
import EliminarAdminVideo from "@/components/modulos/admin/content/eliminar";
import { AdminVideoPreview, formatDuration, VideoContentProps } from "@/components/modulos/admin/content/normal";

const gridColumnsClass: Record<1 | 2 | 3 | 4, string> = {
	1: "grid-cols-1",
	2: "grid-cols-1 md:grid-cols-2",
	3: "grid-cols-1 md:grid-cols-2 xl:grid-cols-3",
	4: "grid-cols-1 md:grid-cols-2 xl:grid-cols-4",
};

export default function TarjetasContent({ videos, loading, onSaved, onDiagnostic, onDownloadThumbnail, onRegenerateDuration, downloadingThumbnailIds, regeneratingDurationIds, columns }: VideoContentProps & { columns: 1 | 2 | 3 | 4 }) {
	if (loading) return <div className="flex items-center justify-center py-14"><RefreshCw size={24} className="animate-spin text-text-secondary" /></div>;
	if (!videos.length) return <div className="flex flex-col items-center justify-center py-14 px-5 text-center"><PlaySquare size={48} className="text-text-secondary mb-3" /><p className="text-text-secondary mb-2">No hay videos para mostrar</p></div>;

	return <div className={`grid ${gridColumnsClass[columns]} gap-4 p-4 sm:p-5`}>
		{videos.map((video) => (
			<article key={`${video.id}:${video.videoId}:${video.createdAt ?? ""}`} className="overflow-hidden rounded-xl border border-border bg-studio-input/40 hover:border-yt-blue/60 transition-colors">
				<AdminVideoPreview video={video} className="block aspect-video" />
				<div className="p-4 space-y-3">
					<Link href={`/watch?v=${video.videoId}`} target="_blank" className="block"><h3 className="font-medium line-clamp-2 hover:text-yt-blue">{video.title}</h3></Link>
					<p className="text-xs text-text-secondary line-clamp-2 min-h-8">{video.description || "Sin descripción"}</p>
					<div className="flex flex-wrap gap-2 text-xs text-text-secondary"><span className="inline-flex items-center gap-1.5 rounded-full bg-black/20 px-2 py-1"><Clock size={14} className="text-orange-400" />{formatDuration(video.duration)}</span><span>{video.canal?.nombre}</span>{video.visibility && <span className="rounded-full bg-black/20 px-2 py-1">{video.visibility}</span>}{video.mediaStatus && <span className="rounded-full bg-black/20 px-2 py-1">{video.mediaStatus}</span>}</div>
					<div className="flex flex-wrap gap-2 border-t border-border pt-3">
						<DetallesAdminVideo videoId={video.id} videoYoutubeId={video.videoId} videoTitle={video.title} />
						<EditarAdminVideo videoId={video.id} videoYoutubeId={video.videoId} initialTitle={video.title} initialDescription={video.description} onSaved={() => onSaved(video.id)} />
						<EliminarAdminVideo videoId={video.id} videoYoutubeId={video.videoId} videoTitle={video.title} />
						<button onClick={() => onDiagnostic(video)} className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-xs" title="Diagnosticar video" type="button"><Wrench size={15} />Diagnóstico</button>
						<button
							onClick={() => onRegenerateDuration(video.id)}
							disabled={regeneratingDurationIds.has(video.id)}
							className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-xs disabled:opacity-50"
							title="Regenerar duración del video"
							type="button"
						>
							{regeneratingDurationIds.has(video.id) ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}
							Regenerar tiempo
						</button>
						{!video.thumbnailUrl && (
							<button
								onClick={() => onDownloadThumbnail(video.id)}
								disabled={downloadingThumbnailIds.has(video.id)}
								className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-studio-input border border-border/70 hover:border-yt-blue hover:text-yt-blue transition-colors text-xs disabled:opacity-50"
								title="Descargar miniatura desde la plataforma"
								type="button"
							>
								{downloadingThumbnailIds.has(video.id) ? <LoaderCircle size={15} className="animate-spin" /> : <ImagePlus size={15} />}
								Descargar miniatura
							</button>
						)}
					</div>
				</div>
			</article>
		))}
	</div>;
}
