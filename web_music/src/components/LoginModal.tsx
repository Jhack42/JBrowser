"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { LoaderCircle, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export default function LoginModal({
	onClose,
	onSuccess,
}: {
	onClose: () => void;
	onSuccess: () => void;
}) {
	const { login, loginWithGoogle } = useAuth();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [remember, setRemember] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const emailInputRef = useRef<HTMLInputElement>(null);
	const submittingRef = useRef(false);

	useEffect(() => {
		emailInputRef.current?.focus();
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape" && !submittingRef.current) onClose();
		};
		window.addEventListener("keydown", closeOnEscape);
		return () => window.removeEventListener("keydown", closeOnEscape);
	}, [onClose]);

	async function submitLogin(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		submittingRef.current = true;
		setSubmitting(true);
		try {
			await login(email, password, remember);
			onSuccess();
		} catch (loginError) {
			setError(loginError instanceof Error ? loginError.message : "No se pudo iniciar sesión.");
		} finally {
			submittingRef.current = false;
			setSubmitting(false);
		}
	}

	async function submitGoogleLogin() {
		setError(null);
		submittingRef.current = true;
		setSubmitting(true);
		try {
			await loginWithGoogle();
		} catch (loginError) {
			setError(loginError instanceof Error ? loginError.message : "No se pudo iniciar sesión con Google.");
			submittingRef.current = false;
			setSubmitting(false);
		}
	}

	return (
		<div
			className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-4 py-6 backdrop-blur-sm"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget && !submitting) onClose();
			}}
		>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="quick-login-title"
				className="relative w-full max-w-md rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-6 text-white shadow-2xl sm:p-8"
			>
				<button
					type="button"
					onClick={onClose}
					disabled={submitting}
					aria-label="Cerrar inicio de sesión"
					className="absolute right-3 top-3 rounded-full p-2 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-white disabled:opacity-50"
				>
					<X size={20} />
				</button>

				<div className="mb-6 text-center">
					<div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-xl font-bold">
						M
					</div>
					<h1 id="quick-login-title" className="text-2xl font-semibold">Inicia sesión</h1>
					<p className="mt-2 text-sm text-[var(--text-secondary)]">Accede a tu biblioteca musical</p>
				</div>

				<button
					type="button"
					onClick={() => void submitGoogleLogin()}
					disabled={submitting}
					className="w-full rounded-lg border border-[var(--border-color)] py-2.5 text-sm font-medium transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
				>
					Continuar con Google
				</button>

				<div className="my-5 flex items-center gap-3 text-xs text-[var(--text-tertiary)]">
					<span className="h-px flex-1 bg-[var(--border-color)]" />o<span className="h-px flex-1 bg-[var(--border-color)]" />
				</div>

				<form onSubmit={submitLogin} className="space-y-4">
					{error && (
						<p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
							{error}
						</p>
					)}
					<input
						ref={emailInputRef}
						required
						type="email"
						autoComplete="email"
						value={email}
						onChange={(event) => setEmail(event.target.value)}
						placeholder="Correo electrónico"
						aria-label="Correo electrónico"
						className="auth-input"
					/>
					<input
						required
						type="password"
						autoComplete="current-password"
						value={password}
						onChange={(event) => setPassword(event.target.value)}
						placeholder="Contraseña"
						aria-label="Contraseña"
						className="auth-input"
					/>
					<label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
						<input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
						Recordarme
					</label>
					<button
						type="submit"
						disabled={submitting}
						className="flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
					>
						{submitting && <LoaderCircle size={16} className="animate-spin" />}
						{submitting ? "Iniciando sesión..." : "Iniciar sesión"}
					</button>
				</form>
			</section>
		</div>
	);
}
