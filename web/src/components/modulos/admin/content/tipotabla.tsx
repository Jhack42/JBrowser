import { Clock, ImagePlus, LoaderCircle, PlaySquare, RefreshCw, Wrench } from "lucide-react";
import DetallesAdminVideo from "@/components/modulos/admin/content/detalles";
import EditarAdminVideo from "@/components/modulos/admin/content/editar";
import EliminarAdminVideo from "@/components/modulos/admin/content/eliminar";
import { formatDuration, VideoContentProps } from "@/components/modulos/admin/content/normal";

function formatCreatedAt(createdAt: string | null) {
	if (!createdAt) return "Sin fecha";
	const date = new Date(createdAt);
	return Number.isNaN(date.getTime()) ? "Sin fecha" : new Intl.DateTimeFormat("es-MX", {
		dateStyle: "short",
		timeStyle: "short",
	}).format(date);
}

export default function TipoTablaContent({ videos, loading, onSaved, onDiagnostic, onDownloadThumbnail, onRegenerateDuration, downloadingThumbnailIds, regeneratingDurationIds }: VideoContentProps) {
	if (loading) return <div className="flex items-center justify-center py-14"><RefreshCw size={24} className="animate-spin text-text-secondary" /></div>;
	if (!videos.length) return <div className="flex flex-col items-center justify-center py-14 px-5 text-center"><PlaySquare size={48} className="text-text-secondary mb-3" /><p className="text-text-secondary">No hay videos para mostrar</p></div>;

	return <div className="overflow-x-auto">
		<table className="w-full min-w-[1050px] text-left text-sm">
			<thead className="bg-studio-input/70 text-xs uppercase text-text-secondary">
				<tr>
					<th className="px-4 py-3 font-medium">Video</th>
					<th className="px-4 py-3 font-medium">Canal</th>
					<th className="px-4 py-3 font-medium">Creado</th>
					<th className="px-4 py-3 font-medium">Visibilidad</th>
					<th className="px-4 py-3 font-medium">Estado</th>
					<th className="px-4 py-3 font-medium">Duración</th>
					<th className="px-4 py-3 font-medium">Acciones</th>
				</tr>
			</thead>
			<tbody className="divide-y divide-border">
				{videos.map((video) => (
					<tr key={video.id} className="align-top hover:bg-surface-hover/60">
						<td className="max-w-sm px-4 py-3">
							<div className="font-medium line-clamp-2">{video.title || "Sin título"}</div>
							<div className="mt-1 text-xs text-text-secondary">ID: {video.videoId || video.id}</div>
							{video.description && <div className="mt-1 text-xs text-text-secondary line-clamp-2">{video.description}</div>}
						</td>
						<td className="px-4 py-3">{video.canal?.nombre || "Sin canal"}</td>
						<td className="whitespace-nowrap px-4 py-3 text-text-secondary">{formatCreatedAt(video.createdAt)}</td>
						<td className="px-4 py-3">{video.visibility || "Desconocida"}</td>
						<td className="px-4 py-3">{video.mediaStatus || "Desconocido"}</td>
						<td className="whitespace-nowrap px-4 py-3"><span className="inline-flex items-center gap-1.5"><Clock size={14} className="text-orange-400" />{formatDuration(video.duration)}</span></td>
						<td className="px-4 py-3">
							<div className="flex items-center gap-2">
								<DetallesAdminVideo videoId={video.id} videoYoutubeId={video.videoId} videoTitle={video.title} />
								<EditarAdminVideo videoId={video.id} videoYoutubeId={video.videoId} initialTitle={video.title} initialDescription={video.description} onSaved={() => onSaved(video.id)} />
								<EliminarAdminVideo videoId={video.id} videoYoutubeId={video.videoId} videoTitle={video.title} />
								<button onClick={() => onDiagnostic(video)} className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-2.5 py-2 text-xs hover:border-yt-blue hover:text-yt-blue" title="Diagnosticar video" type="button"><Wrench size={15} />Diagnóstico</button>
								<button
									onClick={() => onRegenerateDuration(video.id)}
									disabled={regeneratingDurationIds.has(video.id)}
									className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-2.5 py-2 text-xs hover:border-yt-blue hover:text-yt-blue disabled:opacity-50"
									title="Regenerar duración del video"
									type="button"
								>
									{regeneratingDurationIds.has(video.id) ? <LoaderCircle size={15} className="animate-spin" /> : <RefreshCw size={15} />}
									Tiempo
								</button>
								{!video.thumbnailUrl && (
									<button
										onClick={() => onDownloadThumbnail(video.id)}
										disabled={downloadingThumbnailIds.has(video.id)}
										className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 bg-studio-input px-2.5 py-2 text-xs hover:border-yt-blue hover:text-yt-blue disabled:opacity-50"
										title="Descargar miniatura desde la plataforma"
										type="button"
									>
										{downloadingThumbnailIds.has(video.id) ? <LoaderCircle size={15} className="animate-spin" /> : <ImagePlus size={15} />}
										Miniatura
									</button>
								)}
							</div>
						</td>
					</tr>
				))}
			</tbody>
		</table>
	</div>;
}
