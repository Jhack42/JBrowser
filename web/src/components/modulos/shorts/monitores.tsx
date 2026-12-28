"use client";

import Link from "next/link";
import { ChevronLeft, EllipsisVertical, MessageCircle, Share2, ThumbsUp } from "lucide-react";
import StreamUrlLocalMonitores from "@/components/reproductor/videos/mp4/short/StreamUrlLocalmonitores";
import PopapCompartir from "@/components/modulos/shorts/PopapCompartir";
import type { ShortsLayoutProps } from "@/components/modulos/shorts/types";
import { SHORTS_PLAYER_TRANSITION_NAME } from "@/lib/watch-navigation-transition";

function rgbToRgba(color: string, alpha: number) {
	const match = color.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
	if (!match) return `rgba(24, 24, 24, ${alpha})`;
	return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})`;
}

export default function Monitores(props: ShortsLayoutProps) {
	if (props.status !== "ready") {
		return (
			<div className="relative flex min-h-[calc(100dvh-3.5rem)] items-center justify-center bg-[#080808] px-10 text-white">
				{props.status === "loading" && (
					<div
						aria-hidden="true"
						className="pointer-events-none absolute left-1/2 top-1/2 h-[min(900px,calc(100dvh-7.5rem))] aspect-[9/16] -translate-x-1/2 -translate-y-1/2 rounded-xl bg-black"
						style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
					/>
				)}
				{props.status === "loading" ? (
					<div className="flex items-center gap-5">
						<div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-white" />
						<p className="text-sm text-white/65">Cargando short</p>
					</div>
				) : (
					<div className="max-w-lg text-center">
						<p className="mb-6 text-2xl font-semibold">{props.error}</p>
						<Link href="/shorts" className="inline-flex rounded-md bg-white px-5 py-3 text-sm font-semibold text-black">Ver otros Shorts</Link>
					</div>
				)}
			</div>
		);
	}

	return (
		<div className="relative h-[calc(100dvh-3.5rem)] overflow-hidden bg-[#080808] text-white">
			<button
				onClick={props.onBack}
				className="absolute left-6 top-6 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
				aria-label="Volver"
			>
				<ChevronLeft size={21} />
			</button>

			<main className="mx-auto grid h-full max-w-[1440px] grid-cols-[minmax(220px,1fr)_minmax(360px,520px)_minmax(220px,1fr)] items-center gap-10 px-16 py-8">
				<section className="justify-self-end text-right">
					<Link href={props.channelSlug ? `/@${props.channelSlug}` : "#"} className="inline-flex max-w-full items-center gap-3">
						<span className="min-w-0">
							<span className="block truncate text-base font-semibold">{props.channelName}</span>
							<span className="block truncate text-sm text-white/60">{props.videoTitle}</span>
						</span>
						<span className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-white/20 bg-white/10">
							{props.channelAvatar ? (
								<img src={props.channelAvatar} alt={props.channelName} className="h-full w-full object-cover" />
							) : (
								<span className="flex h-full w-full items-center justify-center font-bold">{props.channelName.slice(0, 1).toUpperCase()}</span>
							)}
						</span>
					</Link>
					{props.videoDescription && <p className="mt-5 line-clamp-5 text-sm leading-6 text-white/65">{props.videoDescription}</p>}
				</section>

				<div
					className="relative max-h-[min(900px,calc(100dvh-7.5rem))] justify-self-center"
					style={{
						width: `min(100%, ${Math.min(props.maxPlayerHeight, 900) * props.aspectRatio}px)`,
						aspectRatio: String(props.aspectRatio),
					}}
				>
					{props.cinematicState.enabled && (
						<div className="pointer-events-none absolute inset-[-10%] z-0 overflow-visible">
							{props.cinematicState.mode === "segmentado" ? (
								<>
									<div className="absolute left-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at left center, ${rgbToRgba(props.cinematicState.leftColor, 0.76)} 0%, ${rgbToRgba(props.cinematicState.leftColor, 0.26)} 42%, transparent 76%)` }} />
									<div className="absolute right-[-12%] top-[6%] h-[88%] w-[38%] blur-[110px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `radial-gradient(ellipse at right center, ${rgbToRgba(props.cinematicState.rightColor, 0.76)} 0%, ${rgbToRgba(props.cinematicState.rightColor, 0.26)} 42%, transparent 76%)` }} />
								</>
							) : props.cinematicState.mode === "anillo" ? (
								<>
									<div className="absolute left-[4%] top-[-12%] h-[34%] w-[92%] blur-[108px] opacity-95 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(props.cinematicState.topLeftColor, 0.54)} 0%, ${rgbToRgba(props.cinematicState.topColor, 0.7)} 50%, ${rgbToRgba(props.cinematicState.topRightColor, 0.54)} 100%)` }} />
									<div className="absolute left-[4%] bottom-[-12%] h-[34%] w-[92%] blur-[108px] opacity-93 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(props.cinematicState.bottomLeftColor, 0.52)} 0%, ${rgbToRgba(props.cinematicState.bottomColor, 0.66)} 50%, ${rgbToRgba(props.cinematicState.bottomRightColor, 0.52)} 100%)` }} />
									<div className="absolute left-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(props.cinematicState.topLeftColor, 0.52)} 0%, ${rgbToRgba(props.cinematicState.leftColor, 0.74)} 50%, ${rgbToRgba(props.cinematicState.bottomLeftColor, 0.52)} 100%)` }} />
									<div className="absolute right-[-12%] top-[4%] h-[92%] w-[38%] blur-[112px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(props.cinematicState.topRightColor, 0.52)} 0%, ${rgbToRgba(props.cinematicState.rightColor, 0.74)} 50%, ${rgbToRgba(props.cinematicState.bottomRightColor, 0.52)} 100%)` }} />
								</>
							) : props.cinematicState.mode === "pegado" ? (
								<>
									<div className="absolute left-[6%] top-[6%] h-[20%] w-[88%] blur-[84px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(props.cinematicState.topLeftColor, 0.58)} 0%, ${rgbToRgba(props.cinematicState.topColor, 0.82)} 50%, ${rgbToRgba(props.cinematicState.topRightColor, 0.58)} 100%)` }} />
									<div className="absolute left-[6%] bottom-[6%] h-[20%] w-[88%] blur-[84px] opacity-96 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to right, ${rgbToRgba(props.cinematicState.bottomLeftColor, 0.56)} 0%, ${rgbToRgba(props.cinematicState.bottomColor, 0.78)} 50%, ${rgbToRgba(props.cinematicState.bottomRightColor, 0.56)} 100%)` }} />
									<div className="absolute left-[6%] top-[6%] h-[88%] w-[18%] blur-[88px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(props.cinematicState.topLeftColor, 0.56)} 0%, ${rgbToRgba(props.cinematicState.leftColor, 0.82)} 50%, ${rgbToRgba(props.cinematicState.bottomLeftColor, 0.56)} 100%)` }} />
									<div className="absolute right-[6%] top-[6%] h-[88%] w-[18%] blur-[88px] opacity-98 mix-blend-screen transition-[background] duration-120" style={{ background: `linear-gradient(to bottom, ${rgbToRgba(props.cinematicState.topRightColor, 0.56)} 0%, ${rgbToRgba(props.cinematicState.rightColor, 0.82)} 50%, ${rgbToRgba(props.cinematicState.bottomRightColor, 0.56)} 100%)` }} />
								</>
							) : null}
						</div>
					)}
					<section
						className="absolute inset-0 z-10 overflow-hidden rounded-xl bg-black shadow-2xl shadow-black/50"
						style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
					>
						<StreamUrlLocalMonitores
							videoSlug={props.slug}
							backendUrl={props.backendUrl}
							poster={props.poster}
							title={props.videoTitle}
							artist={props.channelName}
							channelAvatar={props.channelAvatar}
							initialTime={props.initialTime}
							onAspectRatioChange={props.onAspectRatioChange}
							onCinematicStateChange={props.onCinematicStateChange}
							onTimeUpdate={props.onTimeUpdate}
							onPause={props.onPause}
							onSeeked={props.onSeeked}
							onEnded={props.onEnded}
						/>
					</section>
				</div>

				<aside className="flex flex-col items-start gap-7">
					<button className="flex items-center gap-4" aria-label={`Me gusta: ${props.likes}`}>
						<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10"><ThumbsUp size={23} strokeWidth={1.6} /></span>
						<span className="text-sm font-semibold">{props.likes} me gusta</span>
					</button>
					<button className="flex items-center gap-4" aria-label={`Comentarios: ${props.comments}`}>
						<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10"><MessageCircle size={23} strokeWidth={1.6} /></span>
						<span className="text-sm font-semibold">{props.comments} comentarios</span>
					</button>
					<button onClick={props.onShareOpen} className="flex items-center gap-4" aria-label="Compartir">
						<span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10"><Share2 size={21} strokeWidth={1.6} /></span>
						<span className="text-sm font-semibold">Compartir</span>
					</button>
					<button className="mt-2 flex h-12 w-12 items-center justify-center rounded-full bg-white/10" aria-label="Más opciones">
						<EllipsisVertical size={22} strokeWidth={1.6} />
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
