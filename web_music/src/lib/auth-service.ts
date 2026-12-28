import { config, getApiUrl } from "./config";

export interface AuthUser {
	id: number;
	nombreUsuario: string;
	correo: string;
	nombre?: string;
	apellido?: string;
	correoVerificado: boolean;
	roles: string[];
	picture?: string;
}

export interface LoginRequest {
	email: string;
	password: string;
	remember?: boolean;
	deviceFingerprint?: string;
	deviceInfo?: Record<string, unknown>;
	appSlug?: string;
}

export interface AuthResponse {
	success: boolean;
	message: string;
	redirectUrl?: string;
	user?: AuthUser;
}

export interface CheckAuthResponse {
	authenticated: boolean;
	user?: AuthUser;
}

class AuthService {
	private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
		const response = await fetch(`${getApiUrl()}${endpoint}`, {
			...options,
			credentials: "include",
			cache: "no-store",
			headers: {
				"Content-Type": "application/json",
				...options.headers,
			},
		});

		const data = (await response.json()) as T & { message?: string };
		if (!response.ok) {
			throw new Error(data.message || `API Error: ${response.status}`);
		}
		return data;
	}

	login(request: LoginRequest) {
		return this.request<AuthResponse>("/auth/login", {
			method: "POST",
			body: JSON.stringify({ ...request, appSlug: config.appSlug }),
		});
	}

	register(request: { username: string; email: string; password: string; terms: boolean }) {
		return this.request<{ success: boolean; message: string }>("/auth/register", {
			method: "POST",
			body: JSON.stringify(request),
		});
	}

	async checkAuth(): Promise<CheckAuthResponse> {
		try {
			return await this.request<CheckAuthResponse>("/auth/check");
		} catch {
			return { authenticated: false };
		}
	}

	logout() {
		return this.request<{ success: boolean; message: string }>("/auth/logout", { method: "POST" });
	}

	forgotPassword(email: string) {
		return this.request<{ success: boolean; message: string }>("/auth/forgot-password", {
			method: "POST",
			body: JSON.stringify({ email }),
		});
	}

	prepareGoogleLogin(deviceData: { deviceFingerprint?: string; deviceInfo?: Record<string, unknown> }) {
		return this.request<{ success: boolean; message: string }>("/auth/google/prepare", {
			method: "POST",
			body: JSON.stringify(deviceData),
		});
	}

	getGoogleAuthUrl(frontendUrl: string) {
		return this.request<{ success: boolean; redirect_url: string; message: string }>(
			`/auth/google/redirect?frontend_url=${encodeURIComponent(frontendUrl)}&app_source=${encodeURIComponent(config.appSlug)}`,
		);
	}
}

export const authService = new AuthService();