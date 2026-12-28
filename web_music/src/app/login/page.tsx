"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { authService } from "@/lib/auth-service";
import { useAuth } from "@/context/AuthContext";

type Mode = "login" | "register" | "forgot";

function LoginPageContent() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const { isLoggedIn, isLoading, login, loginWithGoogle } = useAuth();
	const [mode, setMode] = useState<Mode>("login");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [username, setUsername] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [terms, setTerms] = useState(false);
	const [remember, setRemember] = useState(false);
	const [message, setMessage] = useState("");
	const [error, setError] = useState("");
	const [submitting, setSubmitting] = useState(false);

	useEffect(() => {
		if (!isLoading && isLoggedIn) router.replace("/");
	}, [isLoading, isLoggedIn, router]);

	const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		setError("");
		setMessage("");
		setSubmitting(true);
		try {
			if (mode === "login") {
				await login(email, password, remember);
				router.replace(searchParams.get("redirect") || "/");
			} else if (mode === "register") {
				if (password !== confirmPassword) throw new Error("Las contraseñas no coinciden");
				if (!terms) throw new Error("Debes aceptar los términos y condiciones");
				const response = await authService.register({ username, email, password, terms });
				if (!response.success) throw new Error(response.message);
				setMessage(response.message || "Cuenta creada. Revisa tu correo para verificarla.");
				setMode("login");
			} else {
				const response = await authService.forgotPassword(email);
				if (!response.success) throw new Error(response.message);
				setMessage(response.message || "Revisa tu correo para continuar.");
			}
		} catch (submitError) {
			setError(submitError instanceof Error ? submitError.message : "No se pudo completar la operación");
		} finally {
			setSubmitting(false);
		}
	};

	const title = mode === "login" ? "Inicia sesión" : mode === "register" ? "Crea tu cuenta" : "Recupera tu contraseña";

	return (
		<main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] px-4 text-white">
			<section className="w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-7 shadow-2xl">
				<div className="mb-7 text-center">
					<div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold">M</div>
					<h1 className="text-2xl font-semibold">{title}</h1>
					<p className="mt-2 text-sm text-[var(--text-secondary)]">Accede a tu biblioteca musical</p>
				</div>

				{mode !== "forgot" && <button type="button" onClick={() => void loginWithGoogle()} disabled={submitting} className="mb-5 w-full rounded-lg border border-[var(--border-color)] py-2.5 text-sm font-medium hover:bg-[var(--bg-hover)] disabled:opacity-50">Continuar con Google</button>}
				{mode !== "forgot" && <div className="mb-5 flex items-center gap-3 text-xs text-[var(--text-tertiary)]"><span className="h-px flex-1 bg-[var(--border-color)]" />o<span className="h-px flex-1 bg-[var(--border-color)]" /></div>}

				<form onSubmit={handleSubmit} className="space-y-3">
					{error && <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</p>}
					{message && <p className="rounded-lg bg-green-500/10 px-3 py-2 text-sm text-green-300">{message}</p>}
					{mode === "register" && <input required value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Nombre de usuario" className="auth-input" />}
					<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="Correo electrónico" className="auth-input" />
					{mode !== "forgot" && <input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Contraseña" className="auth-input" />}
					{mode === "register" && <input required type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Confirmar contraseña" className="auth-input" />}
					{mode === "register" && <label className="flex items-start gap-2 text-xs text-[var(--text-secondary)]"><input type="checkbox" checked={terms} onChange={(event) => setTerms(event.target.checked)} />Acepto los términos y condiciones</label>}
					{mode === "login" && <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Recordarme</label>}
					<button disabled={submitting} className="w-full rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50">{submitting ? "Procesando..." : mode === "login" ? "Iniciar sesión" : mode === "register" ? "Crear cuenta" : "Enviar enlace"}</button>
				</form>

				<div className="mt-5 flex justify-between text-xs text-[var(--text-secondary)]">
					<button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")} className="hover:text-white">{mode === "login" ? "Crear cuenta" : "Volver a iniciar sesión"}</button>
					{mode === "login" && <button type="button" onClick={() => setMode("forgot")} className="hover:text-white">¿Olvidaste tu contraseña?</button>}
				</div>
			</section>
		</main>
	);
}

export default function LoginPage() {
	return (
		<Suspense fallback={<main className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] text-white">Cargando...</main>}>
			<LoginPageContent />
		</Suspense>
	);
}