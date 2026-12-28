"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, CheckCircle, XCircle } from "lucide-react";

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("Procesando autenticación...");

  useEffect(() => {
    const success = searchParams.get("success");
    const error = searchParams.get("error");
    const redirect = searchParams.get("redirect");

    if (success === "true") {
      setStatus("success");
      setMessage("¡Autenticación exitosa! Redirigiendo...");
      
      setTimeout(() => {
        router.push(redirect || "/");
      }, 1500);
    } else if (error) {
      setStatus("error");
      setMessage(decodeURIComponent(error));
      
      setTimeout(() => {
        router.push("/login");
      }, 3000);
    } else {
      setStatus("error");
      setMessage("Error desconocido en la autenticación");
      
      setTimeout(() => {
        router.push("/login");
      }, 3000);
    }
  }, [searchParams, router]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="bg-surface border border-border rounded-xl p-8 text-center">
          {status === "loading" && (
            <>
              <Loader2 className="w-16 h-16 mx-auto mb-4 animate-spin text-yt-blue" />
              <h1 className="text-xl font-medium mb-2">Procesando...</h1>
              <p className="text-sm text-text-secondary">{message}</p>
            </>
          )}

          {status === "success" && (
            <>
              <CheckCircle className="w-16 h-16 mx-auto mb-4 text-green-500" />
              <h1 className="text-xl font-medium mb-2">¡Éxito!</h1>
              <p className="text-sm text-text-secondary">{message}</p>
            </>
          )}

          {status === "error" && (
            <>
              <XCircle className="w-16 h-16 mx-auto mb-4 text-red-500" />
              <h1 className="text-xl font-medium mb-2">Error</h1>
              <p className="text-sm text-text-secondary mb-4">{message}</p>
              <p className="text-xs text-text-secondary">
                Serás redirigido al login en unos segundos...
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="bg-surface border border-border rounded-xl p-8 text-center">
            <Loader2 className="w-16 h-16 mx-auto mb-4 animate-spin text-yt-blue" />
            <h1 className="text-xl font-medium mb-2">Cargando...</h1>
          </div>
        </div>
      </div>
    }>
      <AuthCallbackContent />
    </Suspense>
  );
}
