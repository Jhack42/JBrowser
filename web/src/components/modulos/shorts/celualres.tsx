"use client";

import Link from "next/link";
import {
	ChevronLeft,
	MessageCircle,
	Share2,
	ThumbsUp,
} from "lucide-react";

import StreamUrlLocalCelulares from "@/components/reproductor/videos/mp4/short/StreamUrlLocalcelulares";
import PopapCompartir from "@/components/modulos/shorts/PopapCompartir";
import type { ShortsLayoutProps } from "@/components/modulos/shorts/types";
import { SHORTS_PLAYER_TRANSITION_NAME } from "@/lib/watch-navigation-transition";

export default function Celulares(props: ShortsLayoutProps) {
	/*
	|--------------------------------------------------------------------------
	| LOADING
	|--------------------------------------------------------------------------
	*/

	if (props.status === "loading") {
		return (
			<div
				className="
					flex
					min-h-[calc(100dvh-3.5rem)]
					w-full
					relative
					items-center
					justify-center
					bg-black
					text-white
				"
			>
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-y-0 left-1/2 w-full max-w-[600px] -translate-x-1/2 bg-black"
					style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
				/>
				<div className="flex flex-col items-center gap-4">
					<div
						className="
							h-10
							w-10
							animate-spin
							rounded-full
							border-4
							border-white/20
							border-t-white
						"
					/>

					<p className="text-sm text-white/70">
						Cargando Short...
					</p>
				</div>
			</div>
		);
	}

	/*
	|--------------------------------------------------------------------------
	| ERROR
	|--------------------------------------------------------------------------
	*/

	if (props.status === "error") {
		return (
			<div
				className="
					flex
					min-h-[calc(100dvh-3.5rem)]
					w-full
					items-center
					justify-center
					bg-black
					px-6
					text-center
					text-white
				"
			>
				<div className="flex max-w-[320px] flex-col items-center">
					<div
						className="
							mb-5
							flex
							h-16
							w-16
							items-center
							justify-center
							rounded-full
							bg-white/10
						"
					>
						<span className="text-2xl">!</span>
					</div>

					<p className="mb-5 text-lg font-semibold">
						{props.error || "No se pudo cargar el Short"}
					</p>

					<Link
						href="/shorts"
						className="
							rounded-full
							bg-white
							px-6
							py-3
							text-sm
							font-semibold
							text-black
							transition
							active:scale-95
						"
					>
						Ver otros Shorts
					</Link>
				</div>
			</div>
		);
	}

	/*
	|--------------------------------------------------------------------------
	| SHORT MOBILE
	|--------------------------------------------------------------------------
	*/

	return (
		<div
			className="
				relative
				h-[calc(100dvh-3.5rem)]
				w-full
				overflow-hidden
				bg-black
				text-white
			"
		>
			{/*
			|--------------------------------------------------------------------------
			| CONTENEDOR PRINCIPAL
			|--------------------------------------------------------------------------
			*/}

			<div
				className="
					relative
					mx-auto
					h-full
					w-full
					max-w-[600px]
					overflow-hidden
					bg-black
				"
			>
				{/*
				|--------------------------------------------------------------------------
				| REPRODUCTOR
				|--------------------------------------------------------------------------
				|
				| IMPORTANTE:
				| Este reproductor debe encargarse solamente del video.
				|
				*/}

				<div
					className="absolute inset-0"
					style={{ viewTransitionName: SHORTS_PLAYER_TRANSITION_NAME }}
				>
					<StreamUrlLocalCelulares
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
				</div>

				{/*
				|--------------------------------------------------------------------------
				| GRADIENTE SUPERIOR
				|--------------------------------------------------------------------------
				*/}

				<div
					className="
						pointer-events-none
						absolute
						inset-x-0
						top-0
						z-20
						h-32
						bg-gradient-to-b
						from-black/65
						via-black/20
						to-transparent
					"
				/>

				{/*
				|--------------------------------------------------------------------------
				| GRADIENTE INFERIOR
				|--------------------------------------------------------------------------
				|
				| Da contraste al texto.
				|
				*/}

				<div
					className="
						pointer-events-none
						absolute
						inset-x-0
						bottom-0
						z-20
						h-[45%]
						bg-gradient-to-t
						from-black
						via-black/70
						to-transparent
					"
				/>

				{/*
				|--------------------------------------------------------------------------
				| BOTÓN VOLVER
				|--------------------------------------------------------------------------
				*/}

				<button
					type="button"
					onClick={props.onBack}
					aria-label="Volver"
					className="
						absolute
						left-3
						top-[calc(env(safe-area-inset-top)+12px)]
						z-[60]
						flex
						h-11
						w-11
						items-center
						justify-center
						rounded-full
						bg-black/50
						backdrop-blur-xl
						transition
						active:scale-90
					"
				>
					<ChevronLeft
						size={25}
						strokeWidth={2}
					/>
				</button>

				{/*
				|--------------------------------------------------------------------------
				| INFORMACIÓN DEL SHORT
				|--------------------------------------------------------------------------
				|
				| Todo este bloque está separado de los botones laterales.
				|
				*/}

				<div
					className="
						absolute
						bottom-0
						left-0
						z-40
						w-full
						pb-[calc(env(safe-area-inset-bottom)+18px)]
						pr-[90px]
					"
				>
					<div className="px-4">
						{/*
						--------------------------------------------------------------
						CANAL
						--------------------------------------------------------------
						*/}

						<Link
							href={
								props.channelSlug
									? `/@${props.channelSlug}`
									: "#"
							}
							className="
								mb-3
								flex
								max-w-full
								items-center
								gap-3
								transition
								active:scale-[0.97]
							"
						>
							<div
								className="
									h-10
									w-10
									shrink-0
									overflow-hidden
									rounded-full
									border
									border-white/30
									bg-white/10
									shadow-lg
								"
							>
								{props.channelAvatar ? (
									<img
										src={props.channelAvatar}
										alt={props.channelName}
										className="h-full w-full object-cover"
									/>
								) : (
									<div
										className="
											flex
											h-full
											w-full
											items-center
											justify-center
											bg-white/10
											text-sm
											font-bold
										"
									>
										{props.channelName
											.slice(0, 1)
											.toUpperCase()}
									</div>
								)}
							</div>

							<div className="min-w-0">
								<p
									className="
										max-w-[220px]
										truncate
										text-[14px]
										font-semibold
										leading-5
									"
								>
									{props.channelName}
								</p>

								{props.channelSlug && (
									<p
										className="
											max-w-[220px]
											truncate
											text-[11px]
											text-white/65
										"
									>
										@{props.channelSlug}
									</p>
								)}
							</div>
						</Link>

						{/*
						--------------------------------------------------------------
						TÍTULO
						--------------------------------------------------------------
						*/}

						{props.videoTitle && (
							<h1
								className="
									max-w-[calc(100vw-115px)]
									line-clamp-2
									text-[15px]
									font-semibold
									leading-[21px]
									text-white
									drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)]
								"
							>
								{props.videoTitle}
							</h1>
						)}

						{/*
						--------------------------------------------------------------
						DESCRIPCIÓN
						--------------------------------------------------------------
						*/}

						{props.videoDescription && (
							<p
								className="
									mt-1
									max-w-[calc(100vw-115px)]
									line-clamp-2
									text-[13px]
									font-normal
									leading-[18px]
									text-white/80
									drop-shadow-[0_2px_5px_rgba(0,0,0,0.9)]
								"
							>
								{props.videoDescription}
							</p>
						)}
					</div>
				</div>

				{/*
				|--------------------------------------------------------------------------
				| ACCIONES LATERALES
				|--------------------------------------------------------------------------
				*/}

				<aside
					className="
						absolute
						right-2
						bottom-[calc(env(safe-area-inset-bottom)+105px)]
						z-50
						flex
						w-[58px]
						flex-col
						items-center
						gap-5
					"
				>
					{/*
					--------------------------------------------------------------
					LIKE
					--------------------------------------------------------------
					*/}

					<button
						type="button"
						aria-label={`Me gusta: ${props.likes}`}
						className="
							flex
							w-full
							flex-col
							items-center
							gap-1
							transition
							active:scale-90
						"
					>
						<span
							className="
								flex
								h-12
								w-12
								items-center
								justify-center
								rounded-full
								bg-black/45
								backdrop-blur-xl
								shadow-lg
							"
						>
							<ThumbsUp
								size={24}
								strokeWidth={1.8}
							/>
						</span>

						<span
							className="
								max-w-[58px]
								truncate
								text-[11px]
								font-semibold
								drop-shadow-md
							"
						>
							{props.likes}
						</span>
					</button>

					{/*
					--------------------------------------------------------------
					COMENTARIOS
					--------------------------------------------------------------
					*/}

					<button
						type="button"
						aria-label={`Comentarios: ${props.comments}`}
						className="
							flex
							w-full
							flex-col
							items-center
							gap-1
							transition
							active:scale-90
						"
					>
						<span
							className="
								flex
								h-12
								w-12
								items-center
								justify-center
								rounded-full
								bg-black/45
								backdrop-blur-xl
								shadow-lg
							"
						>
							<MessageCircle
								size={24}
								strokeWidth={1.8}
							/>
						</span>

						<span className="text-[11px] font-semibold drop-shadow-md">
							{props.comments}
						</span>
					</button>

					{/*
					--------------------------------------------------------------
					COMPARTIR
					--------------------------------------------------------------
					*/}

					<button
						type="button"
						onClick={props.onShareOpen}
						aria-label="Compartir"
						className="
							flex
							w-full
							flex-col
							items-center
							gap-1
							transition
							active:scale-90
						"
					>
						<span
							className="
								flex
								h-12
								w-12
								items-center
								justify-center
								rounded-full
								bg-black/45
								backdrop-blur-xl
								shadow-lg
							"
						>
							<Share2
								size={23}
								strokeWidth={1.8}
							/>
						</span>

						<span className="text-[11px] font-semibold drop-shadow-md">
							Compartir
						</span>
					</button>
				</aside>

				{/*
				|--------------------------------------------------------------------------
				| POPUP COMPARTIR
				|--------------------------------------------------------------------------
				*/}

				<PopapCompartir
					isOpen={props.shareModalOpen}
					onClose={props.onShareClose}
					shortId={props.slug}
					currentTimeParam={props.currentTimeParam}
					title={props.videoTitle}
				/>
			</div>
		</div>
	);
}