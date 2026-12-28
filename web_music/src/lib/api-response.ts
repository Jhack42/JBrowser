export class ApiResponseError extends Error {
	constructor(message: string, readonly status: number) {
		super(message);
		this.name = "ApiResponseError";
	}
}

export async function readApiResponse<T>(response: Response): Promise<T> {
	const body = await response.text();
	try {
		return JSON.parse(body) as T;
	} catch {
		throw new ApiResponseError(
			`El servicio respondió con HTTP ${response.status} y un contenido no válido.`,
			response.status,
		);
	}
}
