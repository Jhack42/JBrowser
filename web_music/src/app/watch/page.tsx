import type { Metadata } from "next";
import { headers } from "next/headers";
import { getApiUrl, normalizeMinioUrl } from "@/lib/config";
import WatchClient from "./WatchClient";

type WatchPageProps = {
	searchParams: Promise<{ v?: string | string[]; autoplay?: string | string[]; transition?: string | string[] }>;
};

interface WatchMetadataResponse {
	success: boolean;
	data?: {
		video?: {
			title?: string;
			description?: string | null;
			thumbnailUrl?: string | null;
		};
		canal?: {
			nombre?: string;
		} | null;
	};
	message?: string;
}

function getSingleQueryValue(value: string | string[] | undefined) {
	return Array.isArray(value) ? value[0] : value;
}

function trimDescription(value: string | null | undefined) {
	const normalized = (value || "").replace(/\s+/g, " ").trim();
	if (!normalized) return "Mira este video musical.";
	if (normalized.length <= 180) return normalized;
	return `${normalized.slice(0, 179).trimEnd()}…`;
}

async function getSiteOrigin() {
	const configuredUrl =
		process.env.NEXT_PUBLIC_SITE_URL ||
		process.env.SITE_URL ||
		process.env.NEXT_PUBLIC_APP_URL;

	if (configuredUrl) {
		try {
			return new URL(configuredUrl).origin;
		} catch {
			console.warn("La URL pública del sitio no es válida; se usará el host de la solicitud.");
		}
	}

	const requestHeaders = await headers();
	const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host") || "localhost:3000";
	const protocol = requestHeaders.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
	return `${protocol}://${host}`;
}

function toAbsoluteUrl(url: string | undefined, origin: string) {
	if (!url) return undefined;
	try {
		return new URL(url, origin).toString();
	} catch {
		return undefined;
	}
}

export async function generateMetadata({ searchParams }: WatchPageProps): Promise<Metadata> {
	const videoId = getSingleQueryValue((await searchParams).v)?.trim();
	const origin = await getSiteOrigin();
	const watchUrl = new URL("/watch", origin);
	if (videoId) watchUrl.searchParams.set("v", videoId);

	if (!videoId) {
		return {
			title: "Reproductor de música",
			description: "Reproduce videos y música.",
			alternates: { canonical: watchUrl.toString() },
		};
	}

	try {
		const response = await fetch(
			`${getApiUrl()}/music/public/app/videos/${encodeURIComponent(videoId)}`,
			{ cache: "no-store" },
		);
		const result = await response.json() as WatchMetadataResponse;
		const video = result.success ? result.data?.video : undefined;

		if (!response.ok || !video) {
			console.warn(`No se pudieron cargar los metadatos de vista previa para el video "${videoId}".`);
			return {
				title: "Video musical",
				description: "Mira este video musical.",
				alternates: { canonical: watchUrl.toString() },
				openGraph: {
					title: "Video musical",
					description: "Mira este video musical.",
					url: watchUrl.toString(),
					type: "video.other",
				},
				twitter: {
					card: "summary",
					title: "Video musical",
					description: "Mira este video musical.",
				},
			};
		}

		const title = video.title || "Video musical";
		const description = trimDescription(video.description);
		const artist = result.data?.canal?.nombre;
		const imageUrl = toAbsoluteUrl(normalizeMinioUrl(video.thumbnailUrl), origin);

		return {
			title,
			description,
			alternates: { canonical: watchUrl.toString() },
			robots: { index: false, follow: true },
			openGraph: {
				title,
				description,
				url: watchUrl.toString(),
				siteName: artist || "Música",
				type: "video.other",
				images: imageUrl
					? [{ url: imageUrl, width: 1200, height: 630, alt: title }]
					: undefined,
			},
			twitter: {
				card: imageUrl ? "summary_large_image" : "summary",
				title,
				description,
				images: imageUrl ? [imageUrl] : undefined,
			},
		};
	} catch (error) {
		console.error(`Error generando metadatos de vista previa para el video "${videoId}":`, error);
		return {
			title: "Video musical",
			description: "Mira este video musical.",
			alternates: { canonical: watchUrl.toString() },
			openGraph: {
				title: "Video musical",
				description: "Mira este video musical.",
				url: watchUrl.toString(),
				type: "video.other",
			},
		};
	}
}

export default async function WatchPage({ searchParams }: WatchPageProps) {
	const { transition } = await searchParams;
	const transitionFromHome = getSingleQueryValue(transition) === "home";

	return <WatchClient transitionFromHome={transitionFromHome} />;
}
