"use client";

import { Maximize2, X } from "lucide-react";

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

export interface VideoPopupProps {
	url: string;
	title: string;
	onClose: () => void;
}

export function ExpandButton({ onClick }: { onClick?: () => void }) {
	if (!onClick) return null;

	return (
		<button
			type="button"
			onClick={onClick}
			className="absolute right-2 top-2 z-10 rounded-lg border border-white/20 bg-black/70 p-2 text-white transition-colors hover:bg-yt-blue"
			aria-label="Abrir reproductor grande"
			title="Abrir reproductor grande"
		>
			<Maximize2 size={15} />
		</button>
	);
}

export default function VideoPopup({ url, title, onClose }: VideoPopupProps) {
	const id = getYoutubeId(url);

	return (
		<div
			className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-3 sm:p-6"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			role="dialog"
			aria-modal="true"
			aria-label={title}
		>
			<div className="relative w-full max-w-6xl overflow-hidden rounded-xl border border-border bg-studio-card shadow-2xl">
				<div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
					<h2 className="truncate text-sm font-medium sm:text-base">{title}</h2>
					<button type="button" onClick={onClose} className="rounded-lg border border-border/70 bg-studio-input p-2 text-text-secondary transition-colors hover:border-red-400 hover:text-red-400" aria-label="Cerrar reproductor">
						<X size={18} />
					</button>
				</div>
				<div className="aspect-video bg-black">
					{id ? (
						<iframe
							className="h-full w-full"
							src={`https://www.youtube.com/embed/${id}`}
							title={title}
							allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
							referrerPolicy="strict-origin-when-cross-origin"
							allowFullScreen
						/>
					) : (
						<div className="flex h-full items-center justify-center text-sm text-text-secondary">URL no reproducible</div>
					)}
				</div>
			</div>
		</div>
	);
}
