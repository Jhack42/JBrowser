"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { authService, type AuthUser, type LoginRequest } from "@/lib/auth-service";
import { getDeviceData } from "@/lib/device-fingerprint";

interface AuthContextValue {
	user: AuthUser | null;
	isLoggedIn: boolean;
	isLoading: boolean;
	login: (email: string, password: string, remember?: boolean) => Promise<void>;
	loginWithGoogle: () => Promise<void>;
	logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<AuthUser | null>(null);
	const [isLoading, setIsLoading] = useState(true);

	useEffect(() => {
		let active = true;
		authService.checkAuth().then((response) => {
			if (!active) return;
			setUser(response.authenticated && response.user ? response.user : null);
			setIsLoading(false);
		});
		return () => {
			active = false;
		};
	}, []);

	const login = useCallback(async (email: string, password: string, remember = false) => {
		const deviceData = await getDeviceData();
		const request: LoginRequest = { email, password, remember, ...deviceData };
		const response = await authService.login(request);
		if (!response.success || !response.user) throw new Error(response.message || "No se pudo iniciar sesión");
		setUser(response.user);
	}, []);

	const loginWithGoogle = useCallback(async () => {
		const deviceData = await getDeviceData();
		await authService.prepareGoogleLogin(deviceData);
		const response = await authService.getGoogleAuthUrl(window.location.origin);
		if (!response.success || !response.redirect_url) throw new Error(response.message || "No se pudo iniciar sesión con Google");
		window.location.href = response.redirect_url;
	}, []);

	const logout = useCallback(async () => {
		try {
			await authService.logout();
		} finally {
			setUser(null);
		}
	}, []);

	return <AuthContext.Provider value={{ user, isLoggedIn: !!user, isLoading, login, loginWithGoogle, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
	const context = useContext(AuthContext);
	if (!context) throw new Error("useAuth must be used inside AuthProvider");
	return context;
}