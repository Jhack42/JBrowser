"use client";

import Link from "next/link";
import { ChevronLeft, MessageCircle, Share2, ThumbsUp } from "lucide-react";
import StreamUrlLocalTablets from "@/components/reproductor/videos/mp4/short/StreamUrlLocaltablets";
import PopapCompartir from "@/components/modulos/shorts/PopapCompartir";
import type { ShortsLayoutProps } from "@/components/modulos/shorts/types";
import { SHORTS_PLAYER_TRANSITION_NAME } from "@/lib/watch-navigation-transition";

export default function Tablets(props: ShortsLayoutProps) {
	if (props.status !== "ready") {
		return (
			<div className="relative flex min-h-[calc(100dvh-3.5rem)] items-center justify-center bg-[#101010] px-8 text-center text-white">
				{props.status === "loading" && (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute left-1/2 top-1/2 h-[min(900px,calc(100dvh-7.5rem))] aspect-[9/16] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-black"
						style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
					/>
				)}
				{props.status === "loading" ? (
					<div className="flex items-center gap-4">
						<div className="h-9 w-9 animate-spin rounded-full border-4 border-white/20 border-t-white" />
						<p className="text-sm text-white/70">Cargando short</p>
					</div>
				) : (
					<div>
						<p className="mb-5 text-xl font-semibold">{props.error}</p>
						<Link href="/shorts" className="inline-flex rounded-lg bg-white px-5 py-3 text-sm font-semibold text-black">Ver otros Shorts</Link>
					</div>
				)}
			</div>
		);
	}

	return (
		<div className="relative h-[calc(100dvh-3.5rem)] overflow-hidden bg-[#101010] text-white">
			<div className="absolute inset-y-0 left-0 w-[min(30vw,320px)] bg-gradient-to-r from-black/70 to-transparent" />
			<button
				onClick={props.onBack}
				className="absolute left-5 top-5 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 backdrop-blur-md"
				aria-label="Volver"
			>
				<ChevronLeft size={21} />
			</button>

			<main className="relative flex h-full items-center justify-center gap-7 px-12 py-8">
				<section
					className="relative h-full max-h-[min(900px,calc(100dvh-7.5rem))] aspect-[9/16] overflow-hidden rounded-2xl bg-black shadow-2xl shadow-black/60"
					style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
				>
					<StreamUrlLocalTablets
						videoSlug={props.slug}
						backendUrl={props.backendUrl}
						poster={props.poster}
						title={props.videoTitle}
						artist={props.channelName}
						channelAvatar={props.channelAvatar}
						initialTime={props.initialTime}
						onTimeUpdate={props.onTimeUpdate}
						onPause={props.onPause}
						onSeeked={props.onSeeked}
						onEnded={props.onEnded}
					/>
					<div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-5 pt-20">
						<Link href={props.channelSlug ? `/@${props.channelSlug}` : "#"} className="pointer-events-auto flex items-center gap-3">
							<div className="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-white/20 bg-white/10">
								{props.channelAvatar ? (
									<img src={props.channelAvatar} alt={props.channelName} className="h-full w-full object-cover" />
								) : (
									<span className="flex h-full w-full items-center justify-center font-bold">{props.channelName.slice(0, 1).toUpperCase()}</span>
								)}
							</div>
							<div className="min-w-0">
								<p className="truncate text-sm font-semibold">{props.channelName}</p>
								<p className="truncate text-xs text-white/65">{props.videoTitle}</p>
							</div>
						</Link>
						{props.videoDescription && <p className="mt-3 line-clamp-3 text-xs leading-5 text-white/80">{props.videoDescription}</p>}
					</div>
				</section>

				<aside className="flex flex-col items-center gap-7">
					<button className="flex flex-col items-center gap-2" aria-label={`Me gusta: ${props.likes}`}>
						<span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10"><ThumbsUp size={25} strokeWidth={1.6} /></span>
						<span className="text-xs font-semibold">{props.likes}</span>
					</button>
					<button className="flex flex-col items-center gap-2" aria-label={`Comentarios: ${props.comments}`}>
						<span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10"><MessageCircle size={25} strokeWidth={1.6} /></span>
						<span className="text-xs font-semibold">{props.comments}</span>
					</button>
					<button onClick={props.onShareOpen} className="flex flex-col items-center gap-2" aria-label="Compartir">
						<span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10"><Share2 size={23} strokeWidth={1.6} /></span>
						<span className="text-xs font-semibold">Compartir</span>
					</button>
				</aside>
			</main>

			<PopapCompartir
				isOpen={props.shareModalOpen}
				onClose={props.onShareClose}
				shortId={props.slug}
				currentTimeParam={props.currentTimeParam}
				title={props.videoTitle}
			/>
		</div>
	);
}
