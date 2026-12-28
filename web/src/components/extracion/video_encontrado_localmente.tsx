"use client";

import { CheckCircle2, Clock, Eye, Loader2, MessageCircle, ThumbsUp, X } from "lucide-react";

export interface WatchVideoData {
	video?: {
		title?: string;
		description?: string;
		views?: string;
		likes?: number;
		comments?: number;
		duration?: string;
		thumbnailUrl?: string;
	};
	channel?: {
		name?: string;
		avatarUrl?: string;
		verified?: boolean;
	};
}

interface VideoEncontradoLocalmenteProps {
	slug: string;
	data: WatchVideoData | null;
	loading: boolean;
	backendUrl: string;
	onClose: () => void;
}

function formatNumber(value?: number) {
	return value?.toLocaleString() || "0";
}

export default function VideoEncontradoLocalmente({
	slug,
	data,
	loading,
	backendUrl,
	onClose,
}: VideoEncontradoLocalmenteProps) {
	return (
		<div className="space-y-4">
			<div className="flex items-center justify-between border-b border-border pb-4">
					<div>
						<div className="flex items-center gap-2">
							<span className="h-2 w-2 rounded-full bg-green-400" />
							<h2 className="text-base font-bold sm:text-lg">Encontrado localmente</h2>
						</div>
						<p className="mt-1 text-xs text-text-secondary">El video ya está disponible para reproducirse.</p>
					</div>
					<button onClick={onClose} className="rounded-lg p-2 transition hover:bg-surface-hover" aria-label="Cerrar resultado" type="button">
						<X size={20} />
					</button>
			</div>

			<div className="space-y-4">
					<div className="aspect-video overflow-hidden rounded-lg border border-border bg-black">
						<video
							src={`${backendUrl}/api/streaming-local/videos/${slug}`}
							className="h-full w-full object-contain"
							controls
							playsInline
							preload="metadata"
						/>
					</div>

					  <div className="space-y-4 rounded-xl border border-border bg-studio-input/40 p-4">
						{loading ? (
							<div className="flex items-center gap-2 text-sm text-text-secondary">
								<Loader2 size={16} className="animate-spin" />
								Cargando información del video...
							</div>
						) : data?.video ? (
							<>
								<div className="flex gap-3">
									{data.video.thumbnailUrl && <img src={data.video.thumbnailUrl} alt="" className="h-16 w-28 shrink-0 rounded-lg object-cover" />}
									<div className="min-w-0">
										<p className="line-clamp-2 font-semibold">{data.video.title || "Video encontrado"}</p>
										<div className="mt-1 flex items-center gap-2 text-xs text-text-secondary">
											{data.channel?.avatarUrl && <img src={data.channel.avatarUrl} alt="" className="h-5 w-5 rounded-full object-cover" />}
											<span className="truncate">{data.channel?.name || "Canal"}</span>
											{data.channel?.verified && <CheckCircle2 size={13} className="shrink-0 text-blue-400" />}
										</div>
									</div>
								</div>
								<div className="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs text-text-secondary sm:grid-cols-4">
									<span className="flex items-center gap-1.5"><Eye size={14} className="text-blue-400" />{data.video.views || "0"}</span>
									<span className="flex items-center gap-1.5"><ThumbsUp size={14} className="text-green-400" />{formatNumber(data.video.likes)} likes</span>
									<span className="flex items-center gap-1.5"><MessageCircle size={14} className="text-sky-400" />{formatNumber(data.video.comments)}</span>
									<span className="flex items-center gap-1.5"><Clock size={14} className="text-orange-400" />{data.video.duration || "0:00"}</span>
								</div>
								{data.video.description && <p className="line-clamp-3 border-t border-border pt-3 text-sm text-text-secondary">{data.video.description}</p>}
							</>
						) : (
							<p className="text-sm text-text-secondary">Video encontrado, pero no se pudo cargar su información.</p>
						)}
					</div>

			</div>
			</div>
	);
}
