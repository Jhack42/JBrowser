const DEFAULT_NGINX_ORIGIN = "http://127.0.0.1:8081";
const LEGACY_MINIO_ORIGIN = "https://minio-api.jakdev.com";
const localHostPattern = /^(localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})$/;
const nginxOrigin = process.env.NGINX_API_URL || DEFAULT_NGINX_ORIGIN;
const publicApiUrl = new URL(
	process.env.NEXT_PUBLIC_API_URL || "/bak/api",
	"https://jtube.jakdev.com",
).toString().replace(/\/+$/, "");
const publicApiPath = new URL(publicApiUrl).pathname;
const serverApiUrl = new URL(publicApiPath, nginxOrigin).toString().replace(/\/+$/, "");

export const config = {
	apiUrl: serverApiUrl,
	minioEndpoint: process.env.NEXT_PUBLIC_MINIO_ENDPOINT || LEGACY_MINIO_ORIGIN,
	appSlug: process.env.NEXT_PUBLIC_APP_SLUG || "music",
} as const;

export function getApiUrl() {
	if (typeof window === "undefined") return config.apiUrl;

	if (window.location.protocol === "http:" && localHostPattern.test(window.location.hostname)) {
		return "/api/backend";
	}

	return publicApiUrl;
}

export function normalizeMinioUrl(url: string | null | undefined) {
	if (!url) return undefined;

	try {
		const imageUrl = new URL(url);
		if (imageUrl.origin !== LEGACY_MINIO_ORIGIN) return url;

		const endpoint = new URL(config.minioEndpoint);
		endpoint.pathname = `${endpoint.pathname.replace(/\/+$/, "")}${imageUrl.pathname}`;
		endpoint.search = imageUrl.search;
		endpoint.hash = imageUrl.hash;
		return endpoint.toString();
	} catch {
		return url;
	}
}