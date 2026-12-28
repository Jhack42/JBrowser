import { NextRequest, NextResponse } from "next/server";
import { config } from "../../../lib/config";

export async function GET(request: NextRequest) {
	const rawUrl = request.nextUrl.searchParams.get("url");
	if (!rawUrl) {
		return NextResponse.json({ message: "Falta la URL de la portada." }, { status: 400 });
	}

	try {
		const targetUrl = new URL(rawUrl);
		const allowedOrigin = new URL(config.minioEndpoint).origin;
		if (targetUrl.protocol !== "https:" || targetUrl.origin !== allowedOrigin) {
			return NextResponse.json({ message: "La URL de la portada no está permitida." }, { status: 403 });
		}

		const response = await fetch(targetUrl, {
			cache: "no-store",
			headers: {
				accept: "image/*",
			},
		});
		if (!response.ok || !response.body) {
			return NextResponse.json({ message: "No se pudo cargar la portada." }, { status: 502 });
		}

		const headers = new Headers();
		const contentType = response.headers.get("content-type");
		if (!contentType?.startsWith("image/")) {
			return NextResponse.json({ message: "La portada no contiene una imagen." }, { status: 415 });
		}
		if (contentType) headers.set("content-type", contentType);
		headers.set("cache-control", "no-store");

		return new NextResponse(response.body, {
			status: response.status,
			headers,
		});
	} catch (error) {
		console.error("No se pudo cargar la portada para iluminación cinematográfica:", error);
		return NextResponse.json({ message: "La URL de la portada no es válida." }, { status: 400 });
	}
}
