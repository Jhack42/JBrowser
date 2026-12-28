import { getApiUrl } from "@/lib/config";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
	const { slug } = await params;
	if (!/^[\w-]+(?:\.[\w-]+)*$/.test(slug)) {
		return Response.json({ message: "Identificador de video inválido." }, { status: 400 });
	}

	const backendOrigin = getApiUrl().replace(/\/api\/?$/, "");
	const upstream = await fetch(
		`${backendOrigin}/api/streaming-local/videos/${encodeURIComponent(slug)}`,
		{ cache: "no-store" },
	);
	if (!upstream.ok || !upstream.body) {
		return Response.json(
			{ message: "No se pudo obtener el archivo de video." },
			{ status: upstream.status || 502 },
		);
	}

	const headers = new Headers({
		"Content-Type": upstream.headers.get("content-type") || "video/mp4",
		"Content-Disposition": `attachment; filename="video-${encodeURIComponent(slug)}.mp4"`,
		"Cache-Control": "no-store",
	});
	const contentLength = upstream.headers.get("content-length");
	if (contentLength) headers.set("Content-Length", contentLength);

	return new Response(upstream.body, { status: 200, headers });
}
