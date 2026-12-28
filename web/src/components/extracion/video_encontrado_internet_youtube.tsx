"use client";

import { CheckCircle2, Download, X } from "lucide-react";

interface VideoEncontradoInternetYoutubeProps {
	taskId?: string;
	slug?: string;
	title?: string;
	message?: string;
	onClose: () => void;
}

export default function VideoEncontradoInternetYoutube({ taskId, slug, title, message, onClose }: VideoEncontradoInternetYoutubeProps) {
	return (
		<div className="rounded-xl border border-green-500/20 bg-green-500/10 p-4">
			{slug && (
				<div className="mb-4 aspect-video overflow-hidden rounded-lg border border-green-400/20 bg-black">
					<iframe
						className="h-full w-full"
						src={`https://www.youtube.com/embed/${encodeURIComponent(slug)}`}
						title={title || "Video de YouTube"}
						allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
						referrerPolicy="strict-origin-when-cross-origin"
						allowFullScreen
					/>
				</div>
			)}
			<div className="flex items-start gap-3">
				<CheckCircle2 className="mt-0.5 shrink-0 text-green-400" size={20} />
				<div className="min-w-0 flex-1">
					<p className="font-medium text-green-300">{title || "Video de YouTube"}</p>
					{message && <p className="mt-1 text-sm text-green-200/80">{message}</p>}
					{taskId && <p className="mt-2 truncate text-xs text-green-200/70">Tarea: {taskId}</p>}
				</div>
				<Download size={18} className="shrink-0 text-green-400" aria-hidden="true" />
			</div>
			<button onClick={onClose} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-green-400/30 px-4 py-2 text-sm font-medium text-green-200 transition hover:bg-green-400/10" type="button">
				<X size={16} />
				Cerrar
			</button>
		</div>
	);
}
