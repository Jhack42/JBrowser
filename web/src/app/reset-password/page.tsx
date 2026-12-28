"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle, Lock } from "lucide-react";
import { authService } from "@/lib/auth-service";

type PageState = "checking" | "ready" | "invalid" | "success";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const [pageState, setPageState] = useState<PageState>("checking");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    if (!token) {
      setPageState("invalid");
      setMessage("El enlace no contiene un token de recuperación.");
      return () => {
        active = false;
      };
    }

    authService.validateResetToken(token)
      .then((result) => {
        if (!active) return;
        if (result.valid) {
          setPageState("ready");
        } else {
          setPageState("invalid");
          setMessage(result.message || "El enlace es inválido o ha expirado.");
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setPageState("invalid");
        setMessage(error instanceof Error ? error.message : "No se pudo validar el enlace.");
      });

    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage("");

    if (!token) {
      setPageState("invalid");
      setMessage("El enlace no contiene un token de recuperación.");
      return;
    }
    if (password !== confirmPassword) {
      setMessage("Las contraseñas no coinciden.");
      return;
    }

    setLoading(true);
    try {
      const result = await authService.resetPassword({ token, password, confirmPassword });
      setMessage(result.message || "Tu contraseña se restableció correctamente.");
      setPageState("success");
    } catch (error: unknown) {
      setMessage(error instanceof Error ? error.message : "No se pudo restablecer la contraseña.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl border border-border bg-surface p-8 shadow-2xl">
        <div className="mb-6 flex justify-center">
          {pageState === "success" ? (
            <CheckCircle className="h-14 w-14 text-green-400" />
          ) : pageState === "invalid" ? (
            <AlertCircle className="h-14 w-14 text-yt-red" />
          ) : (
            <Lock className="h-14 w-14 text-yt-blue" />
          )}
        </div>

        <h1 className="mb-3 text-center text-2xl font-bold text-white">
          {pageState === "checking" && "Validando enlace..."}
          {pageState === "ready" && "Restablecer contraseña"}
          {pageState === "invalid" && "Enlace no válido"}
          {pageState === "success" && "Contraseña actualizada"}
        </h1>

        {pageState === "checking" && (
          <p className="text-center text-text-secondary">Estamos comprobando tu enlace de recuperación.</p>
        )}

        {pageState === "ready" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <p className="text-center text-sm text-text-secondary">
              La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.
            </p>
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={100}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Nueva contraseña"
              className="w-full rounded-lg border border-border bg-surface-hover px-4 py-3 text-sm outline-none transition-colors placeholder:text-text-secondary focus:border-yt-blue"
            />
            <input
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={100}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Confirmar contraseña"
              className="w-full rounded-lg border border-border bg-surface-hover px-4 py-3 text-sm outline-none transition-colors placeholder:text-text-secondary focus:border-yt-blue"
            />
            {message && <p role="alert" className="text-sm text-yt-red">{message}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-yt-blue py-3 text-sm font-medium text-black transition-colors hover:bg-yt-blue/90 disabled:opacity-50"
            >
              {loading ? "Actualizando..." : "Actualizar contraseña"}
            </button>
          </form>
        )}

        {pageState === "invalid" && (
          <div className="space-y-5">
            <p role="alert" className="text-center text-sm text-text-secondary">{message}</p>
            <Link
              href="/login"
              className="block w-full rounded-lg bg-yt-blue py-3 text-center text-sm font-medium text-black hover:bg-yt-blue/90"
            >
              Volver al inicio de sesión
            </Link>
          </div>
        )}

        {pageState === "success" && (
          <div className="space-y-5">
            <p className="text-center text-sm text-text-secondary">{message}</p>
            <Link
              href="/login"
              className="block w-full rounded-lg bg-yt-blue py-3 text-center text-sm font-medium text-black hover:bg-yt-blue/90"
            >
              Iniciar sesión
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
          <div className="h-14 w-14 animate-spin rounded-full border-2 border-border border-t-yt-blue" />
        </main>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
