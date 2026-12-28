"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Mail, Lock, AlertCircle, CheckCircle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { authService } from "@/lib/auth-service";
import { CanalServiceRequestError } from "@/lib/canal-service";
import { sileo } from "@/lib/sileo";
import { useDeviceDetection, useIPDetection, useLocationDetection, getDeviceFingerprintAsync } from "@/hooks";

function notifyLoginError(title: string, error: unknown) {
  const details = error instanceof CanalServiceRequestError
    ? error.details
    : error instanceof Error
      ? `${error.name}: ${error.message}\n${error.stack || ""}`
      : String(error);
  sileo.errorWithCopy(title, details);
}

function LoginPageContent() {
  const { login, loginWithGoogle, isLoggedIn, isLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<"login" | "register" | "forgot-password">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [terms, setTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [remember, setRemember] = useState(false);
  const [showVerificationDialog, setShowVerificationDialog] = useState(false);
  const [showAccountDisabledDialog, setShowAccountDisabledDialog] = useState(false);
  const [accountDisabledMessage, setAccountDisabledMessage] = useState("");

  // Device Detection - Se ejecuta al cargar la página
  const browserInfo = useDeviceDetection();
  const { ipInfo, loading: ipLoading } = useIPDetection();
  const { location: locationInfo, loading: locationLoading } = useLocationDetection();

  // Redirect authenticated users
  useEffect(() => {
    if (!isLoading && isLoggedIn) {
      const redirectTo = searchParams.get('redirect') || '/';
      router.push(redirectTo);
    }
  }, [isLoggedIn, isLoading, router, searchParams]);

  // Detectar error de cuenta deshabilitada desde URL (OAuth)
  useEffect(() => {
    const errorParam = searchParams.get('error');
    if (errorParam) {
      const decodedError = decodeURIComponent(errorParam);

      if (decodedError.includes('deshabilitada') || decodedError.includes('Cuenta deshabilitada')) {
        setAccountDisabledMessage('No puedes iniciar sesión con Google porque tu cuenta ha sido deshabilitada. Contacta al administrador para más información.');
        setShowAccountDisabledDialog(true);
        window.history.replaceState({}, '', window.location.pathname);
      } else if (decodedError.includes('bloqueada') || decodedError.includes('Cuenta bloqueada')) {
        setAccountDisabledMessage('No puedes iniciar sesión con Google porque tu cuenta está bloqueada. Contacta al administrador para desbloquearla.');
        setShowAccountDisabledDialog(true);
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [searchParams]);

  // Log device fingerprint components
  useEffect(() => {
    if (browserInfo.userAgent && !ipLoading && !locationLoading) {
      console.log('🎉 Huella digital lista para usar');
      console.log('   ✓ Navegador:', browserInfo.name, browserInfo.version);
      console.log('   ' + (ipInfo ? '✓' : '⚠️') + ' IP:', ipInfo ? 'OK' : 'No disponible');
      console.log('   ' + (locationInfo ? '✓' : '⚠️') + ' Ubicación:', locationInfo ? locationInfo.method.toUpperCase() : 'No disponible');
    }
  }, [browserInfo.userAgent, ipLoading, locationLoading, ipInfo, locationInfo, browserInfo.name, browserInfo.version]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    
    if (mode === "login") {
      if (!email || !password) {
        setError("Completa todos los campos");
        return;
      }
      setLoading(true);
      try {
        // Generar huella digital del dispositivo con datos ya cargados
        console.log('[LOGIN] Generando huella digital con datos precargados...');
        const deviceData = await getDeviceFingerprintAsync(browserInfo, ipInfo, locationInfo);
        console.log('[LOGIN] Huella digital generada:', deviceData.fingerprint);

        // 🍪 Guardar huella digital en cookies para uso posterior
        document.cookie = `device_fingerprint=${deviceData.fingerprint}; path=/; max-age=2592000; SameSite=Lax`;
        console.log('[LOGIN] 🍪 Huella digital guardada en cookies');

        const result = await login(email, password, remember);
        
        if (result.redirectUrl) {
          // Usar window.location.href para forzar recarga completa y procesar cookies
          console.log('[LOGIN] Redirigiendo a:', result.redirectUrl);
          window.location.href = result.redirectUrl;
        } else if (!result.needsChannelSelection) {
          console.log('[LOGIN] Redirigiendo a home');
          window.location.href = '/';
        }
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : "Error al iniciar sesión";
        notifyLoginError("No se pudo iniciar sesión", err);
        
        // Manejo de errores específicos
        if (errorMessage.includes('no verificado') || errorMessage.includes('verificación')) {
          setShowVerificationDialog(true);
        } else if (errorMessage.includes('deshabilitada') || errorMessage.includes('Cuenta deshabilitada')) {
          setError('Tu cuenta ha sido deshabilitada. Contacta al administrador para más información.');
        } else if (errorMessage.includes('bloqueada') || errorMessage.includes('Cuenta bloqueada')) {
          setError('Tu cuenta está bloqueada. Contacta al administrador para desbloquearla.');
        } else {
          setError(errorMessage);
        }
      } finally {
        setLoading(false);
      }
    } else if (mode === "register") {
      if (!username || !email || !password || !confirmPassword) {
        setError("Completa todos los campos");
        return;
      }
      if (password !== confirmPassword) {
        setError("Las contraseñas no coinciden");
        return;
      }
      if (!terms) {
        setError("Debes aceptar los términos y condiciones");
        return;
      }
      setLoading(true);
      try {
        const response = await authService.register({
          username,
          email,
          password,
          terms,
        });
        if (response.success) {
          setSuccess(response.message);
          setEmail("");
          setPassword("");
          setUsername("");
          setConfirmPassword("");
          setTerms(false);
          setTimeout(() => setMode("login"), 3000);
        } else {
          setError(response.message);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al registrarse");
      } finally {
        setLoading(false);
      }
    } else if (mode === "forgot-password") {
      if (!email) {
        setError("Ingresa tu correo electrónico");
        return;
      }
      setLoading(true);
      try {
        const response = await authService.forgotPassword({ email });
        if (response.success) {
          setSuccess(response.message);
          setEmail("");
        } else {
          setError(response.message);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al enviar correo");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleGoogle = async () => {
    console.log('[GOOGLE LOGIN] Iniciando proceso de login con Google');
    setLoading(true);
    setError("");
    
    try {
      // Generar huella digital del dispositivo con datos ya cargados
      console.log('[GOOGLE LOGIN] Generando huella digital con datos precargados...');
      const deviceData = await getDeviceFingerprintAsync(browserInfo, ipInfo, locationInfo);
      console.log('[GOOGLE LOGIN] Huella digital generada:', deviceData);

      // 🍪 Guardar huella digital en cookies para uso posterior
      document.cookie = `device_fingerprint=${deviceData.fingerprint}; path=/; max-age=2592000; SameSite=Lax`;
      console.log('[GOOGLE LOGIN] 🍪 Huella digital guardada en cookies');

      await loginWithGoogle();
      // loginWithGoogle ya hace la redirección a Google OAuth
    } catch (err) {
      notifyLoginError("No se pudo iniciar sesión con Google", err);
      setError(err instanceof Error ? err.message : "Error al iniciar sesión con Google");
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      const response = await authService.resendVerification(email);
      if (response.success) {
        setSuccess('Email de verificación enviado. Revisa tu bandeja de entrada.');
        setShowVerificationDialog(false);
      } else {
        setError(response.message || 'Error al enviar el email');
      }
    } catch {
      setError('Error de conexión con el servidor');
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-[400px]">
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Link href="/" className="flex items-center gap-2">
            <div className="bg-yt-red rounded-lg p-1.5 flex items-center justify-center">
              <svg viewBox="0 0 24 24" className="w-6 h-6 fill-white">
                <path d="M10 8.64L15.27 12 10 15.36V8.64M8 5v14l11-7L8 5z" />
              </svg>
            </div>
            <span className="text-2xl font-semibold">YouTube</span>
          </Link>
        </div>

        <div className="bg-surface border border-border rounded-xl p-8">
          <h1 className="text-2xl font-medium mb-1">
            {mode === "login" ? "Iniciar sesión" : mode === "register" ? "Crear cuenta" : "Recuperar contraseña"}
          </h1>
          <p className="text-sm text-text-secondary mb-6">
            {mode === "login"
              ? "Usa tu cuenta de Google o email"
              : mode === "register"
              ? "Crea una cuenta nueva"
              : "Te enviaremos un enlace para restablecer tu contraseña"}
          </p>

          {/* Google Button - Only show for login and register */}
          {mode !== "forgot-password" && (
            <button
              onClick={handleGoogle}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 border border-border rounded-lg px-4 py-2.5 hover:bg-surface-hover transition-colors mb-6 disabled:opacity-50"
            >
            <svg viewBox="0 0 24 24" className="w-5 h-5">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
              <span className="text-sm font-medium">Continuar con Google</span>
            </button>
          )}

          {mode !== "forgot-password" && (
            <div className="relative flex items-center mb-6">
              <div className="flex-1 border-t border-border" />
              <span className="px-3 text-xs text-text-secondary">o</span>
              <div className="flex-1 border-t border-border" />
            </div>
          )}

          {/* Email/Password Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2 text-sm text-red-400">
                <AlertCircle size={16} />
                {error}
              </div>
            )}
            
            {success && (
              <div className="flex items-center gap-2 bg-green-500/10 border border-green-500/30 rounded-lg px-3 py-2 text-sm text-green-400">
                <CheckCircle size={16} />
                {success}
              </div>
            )}

            {mode === "register" && (
              <div className="relative">
                <Mail
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
                />
                <input
                  type="text"
                  placeholder="Nombre de usuario"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-surface-hover border border-border rounded-lg pl-9 pr-4 py-2.5 text-sm outline-none focus:border-yt-blue placeholder-text-secondary transition-colors"
                />
              </div>
            )}

            <div className="relative">
              <Mail
                size={16}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
              />
              <input
                type="email"
                placeholder="Correo electrónico"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-surface-hover border border-border rounded-lg pl-9 pr-4 py-2.5 text-sm outline-none focus:border-yt-blue placeholder-text-secondary transition-colors"
              />
            </div>

            {mode !== "forgot-password" && (
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
                />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Contraseña"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-surface-hover border border-border rounded-lg pl-9 pr-10 py-2.5 text-sm outline-none focus:border-yt-blue placeholder-text-secondary transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-foreground"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            )}

            {mode === "register" && (
              <div className="relative">
                <Lock
                  size={16}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
                />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Confirmar contraseña"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full bg-surface-hover border border-border rounded-lg pl-9 pr-10 py-2.5 text-sm outline-none focus:border-yt-blue placeholder-text-secondary transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-secondary hover:text-foreground"
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            )}

            {mode === "register" && (
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  id="terms"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                  className="mt-1"
                />
                <label htmlFor="terms" className="text-xs text-text-secondary">
                  Acepto los términos y condiciones y la política de privacidad
                </label>
              </div>
            )}

            {mode === "login" && (
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="remember"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                  />
                  <label htmlFor="remember" className="text-xs text-text-secondary">
                    Recordarme
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => setMode("forgot-password")}
                  className="text-xs text-yt-blue hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-yt-blue text-black font-medium rounded-lg py-2.5 text-sm hover:bg-yt-blue/90 transition-colors disabled:opacity-50"
            >
              {loading
                ? "Cargando..."
                : mode === "login"
                ? "Iniciar sesión"
                : mode === "register"
                ? "Crear cuenta"
                : "Enviar enlace"}
            </button>
          </form>

          <p className="text-center text-sm text-text-secondary mt-6">
            {mode === "login" ? (
              <>
                ¿No tienes cuenta?{" "}
                <button
                  onClick={() => {
                    setMode("register");
                    setError("");
                    setSuccess("");
                  }}
                  className="text-yt-blue hover:underline"
                >
                  Regístrate
                </button>
              </>
            ) : mode === "register" ? (
              <>
                ¿Ya tienes cuenta?{" "}
                <button
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setSuccess("");
                  }}
                  className="text-yt-blue hover:underline"
                >
                  Inicia sesión
                </button>
              </>
            ) : (
              <>
                ¿Recordaste tu contraseña?{" "}
                <button
                  onClick={() => {
                    setMode("login");
                    setError("");
                    setSuccess("");
                  }}
                  className="text-yt-blue hover:underline"
                >
                  Inicia sesión
                </button>
              </>
            )}
          </p>
        </div>

        {/* Dialog para verificación de email */}
        {showVerificationDialog && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-surface border border-border rounded-xl p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-semibold mb-4">Verificación de Email Requerida</h2>
              <p className="text-sm text-text-secondary mb-4">
                Tu correo electrónico <strong>{email}</strong> aún no ha sido verificado.
              </p>
              <p className="text-sm text-text-secondary mb-6">
                ¿Deseas que te enviemos nuevamente el email de verificación?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowVerificationDialog(false)}
                  className="flex-1 border border-border rounded-lg py-2 text-sm hover:bg-surface-hover transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleResendVerification}
                  className="flex-1 bg-yt-blue text-black rounded-lg py-2 text-sm font-medium hover:bg-yt-blue/90 transition-colors"
                >
                  Reenviar Email
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Dialog para cuenta deshabilitada/bloqueada */}
        {showAccountDisabledDialog && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-surface border border-border rounded-xl p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-semibold mb-4">Cuenta No Disponible</h2>
              <p className="text-sm text-text-secondary mb-4">
                {accountDisabledMessage}
              </p>
              <p className="text-sm text-text-secondary mb-6">
                Si crees que esto es un error, por favor contacta al administrador del sistema.
              </p>
              <button
                onClick={() => setShowAccountDisabledDialog(false)}
                className="w-full bg-yt-blue text-black rounded-lg py-2 text-sm font-medium hover:bg-yt-blue/90 transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center px-4">
        <div className="w-full max-w-[400px]">
          <div className="bg-surface border border-border rounded-xl p-8 text-center">
            <div className="w-12 h-12 border-4 border-yt-blue border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-sm text-text-secondary">Cargando...</p>
          </div>
        </div>
      </div>
    }>
      <LoginPageContent />
    </Suspense>
  );
}
