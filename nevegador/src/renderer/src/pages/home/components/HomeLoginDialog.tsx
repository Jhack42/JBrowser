import { Eye, EyeOff, Globe2, LockKeyhole, Mail, ShieldCheck, X } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { ElectronAuthUser } from '../../../../../preload/types'

interface HomeLoginDialogProps {
  onClose: () => void
  onSignedIn: (user: ElectronAuthUser) => void
}

function HomeLoginDialog({ onClose, onSignedIn }: HomeLoginDialogProps): React.JSX.Element {
  const [mode, setMode] = useState<'login' | 'register' | 'verification'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [verificationCode, setVerificationCode] = useState('')
  const [termsAccepted, setTermsAccepted] = useState(false)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [pending, setPending] = useState<
    'email' | 'google' | 'register' | 'resend' | 'verify' | null
  >(null)
  const [error, setError] = useState('')
  const [googleMessage, setGoogleMessage] = useState('')
  const [verificationMessage, setVerificationMessage] = useState('')
  const [verificationSent, setVerificationSent] = useState(false)
  const [verificationComplete, setVerificationComplete] = useState(false)
  const [canResendVerification, setCanResendVerification] = useState(false)

  useEffect(
    () =>
      window.browserHome.onAuthChanged(({ user, error: authError }) => {
        if (authError) {
          setPending(null)
          setError(authError)
          setGoogleMessage('')
        } else if (user) {
          onSignedIn(user)
          onClose()
        }
      }),
    [onClose, onSignedIn]
  )

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError('')
    setGoogleMessage('')
    setCanResendVerification(false)
    if (mode === 'verification') {
      setPending('verify')
      try {
        const message = await window.browserHome.verifyEmailCode(email, verificationCode)
        setVerificationComplete(true)
        setVerificationMessage(message)
      } catch (cause) {
        console.error('[JBrowser] Falló la verificación del correo', {
          endpoint: 'POST /api/electron/auth/verify-email',
          error: cause,
          message: cause instanceof Error ? cause.message : String(cause),
          stack: cause instanceof Error ? cause.stack : undefined
        })
        setError(cause instanceof Error ? cause.message : 'No se pudo verificar el correo.')
      } finally {
        setPending(null)
      }
      return
    }
    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.')
        return
      }
      setPending('register')
      try {
        const result = await window.browserHome.register(username, email, password, termsAccepted)
        if (!result.emailSent) {
          console.error('[JBrowser] Cuenta creada, pero falló el envío de verificación', {
            endpoint: 'POST /api/electron/auth/register',
            emailSent: result.emailSent,
            serverMessage: result.message
          })
        }
        setVerificationMessage(
          result.emailSent
            ? `${result.message} Enviamos un código de seis dígitos a ${email.trim()}. Revisa también la carpeta de correo no deseado.`
            : `${result.message} No pudimos enviar el correo a ${email.trim()}. Puedes intentar reenviarlo.`
        )
        setVerificationSent(result.emailSent)
        setVerificationComplete(false)
        setVerificationCode('')
        setMode('verification')
      } catch (cause) {
        console.error('[JBrowser] Falló el registro de cuenta', {
          endpoint: 'POST /api/electron/auth/register',
          error: cause,
          message: cause instanceof Error ? cause.message : String(cause),
          stack: cause instanceof Error ? cause.stack : undefined
        })
        setError(cause instanceof Error ? cause.message : 'No se pudo crear la cuenta.')
      } finally {
        setPending(null)
      }
      return
    }

    setPending('email')
    try {
      const user = await window.browserHome.signIn(email, password)
      onSignedIn(user)
      onClose()
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'No se pudo iniciar sesión.'
      setError(message)
      setCanResendVerification(message.toLowerCase().includes('verifica tu correo'))
    } finally {
      setPending(null)
    }
  }

  async function resendVerification(): Promise<void> {
    setError('')
    setPending('resend')
    try {
      const result = await window.browserHome.resendVerification(email)
      setVerificationMessage(
        result.emailSent
          ? `${result.message}. Revisa también la carpeta de correo no deseado.`
          : `${result.message}. Inténtalo de nuevo más tarde.`
      )
      setVerificationSent(result.emailSent)
      setCanResendVerification(false)
      setVerificationComplete(false)
      setVerificationCode('')
      setMode('verification')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo reenviar el correo.')
    } finally {
      setPending(null)
    }
  }

  function switchMode(nextMode: 'login' | 'register'): void {
    setMode(nextMode)
    setError('')
    setGoogleMessage('')
    setCanResendVerification(false)
  }

  async function signInWithGoogle(): Promise<void> {
    setError('')
    setGoogleMessage('')
    setPending('google')
    try {
      await window.browserHome.beginGoogleSignIn()
      setGoogleMessage('Se abrió el navegador. Al terminar, volverás a JBrowser.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo abrir el acceso de Google.')
    } finally {
      setPending(null)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] grid min-h-full place-items-center overflow-y-auto bg-[#060810]/70 p-4 backdrop-blur-md"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && pending === null) onClose()
      }}
    >
      <section
        aria-labelledby="jbrowser-login-title"
        aria-modal="true"
        className="relative my-4 w-full max-w-[420px] overflow-hidden rounded-[28px] border border-white/15 bg-[#121727]/95 p-7 text-left text-[#f6f7fb] shadow-[0_32px_100px_rgba(0,0,0,0.55)] sm:p-9"
        role="dialog"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#7048ff]/25 blur-[70px]"
        />
        <button
          aria-label="Cerrar inicio de sesión"
          className="absolute top-4 right-4 grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.04] text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a78bfa]"
          disabled={pending !== null}
          onClick={onClose}
          type="button"
        >
          <X size={18} />
        </button>

        <div className="relative">
          <div className="mb-6 grid h-14 w-14 place-items-center rounded-2xl border border-[#a78bfa]/30 bg-gradient-to-br from-[#3f70ff]/35 to-[#bd45ff]/25 text-[#dcd1ff] shadow-[inset_0_1px_rgba(255,255,255,0.14)]">
            <ShieldCheck size={27} strokeWidth={1.7} />
          </div>
          <p className="mb-2 text-[11px] font-semibold tracking-[0.2em] text-[#b9a6ff]">JBROWSER</p>
          <h2 className="text-[26px] font-semibold tracking-[-0.03em]" id="jbrowser-login-title">
            {mode === 'login'
              ? 'Inicia sesión'
              : mode === 'register'
                ? 'Crea tu cuenta'
                : 'Verifica tu correo'}
          </h2>
          <p className="mt-2 text-sm leading-6 text-white/55">
            {mode === 'login'
              ? 'Accede a tu cuenta para continuar.'
              : mode === 'register'
                ? 'Regístrate gratis para empezar a usar JBrowser.'
                : `Escribe el código de seis dígitos enviado a ${email.trim()}.`}
          </p>

          {mode === 'verification' ? (
            <div className="mt-7 grid gap-4">
              <div
                className={`rounded-xl border px-3.5 py-3 text-xs leading-5 ${
                  verificationComplete
                    ? 'border-emerald-300/20 bg-emerald-400/[0.08] text-emerald-100'
                    : verificationSent
                      ? 'border-violet-300/20 bg-violet-400/[0.08] text-violet-100'
                      : 'border-amber-300/20 bg-amber-400/[0.08] text-amber-100'
                }`}
                role="status"
              >
                {verificationMessage}
              </div>
              {error && (
                <p
                  className="rounded-xl border border-rose-300/20 bg-rose-400/[0.08] px-3.5 py-3 text-xs leading-5 text-rose-100"
                  role="alert"
                >
                  {error}
                </p>
              )}
              {verificationComplete ? (
                <button
                  className="inline-flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-[#557dff] to-[#9b52ed] px-4 text-sm font-semibold text-white transition hover:brightness-110"
                  onClick={() => switchMode('login')}
                  type="button"
                >
                  Ir a iniciar sesión
                </button>
              ) : (
                <>
                  {verificationSent && (
                    <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
                      <label
                        className="grid gap-2 text-xs font-medium text-white/75"
                        htmlFor="verification-code"
                      >
                        Código de verificación
                        <input
                          autoComplete="one-time-code"
                          autoFocus
                          className="h-14 rounded-xl border border-white/10 bg-black/20 px-4 text-center font-mono text-2xl tracking-[0.45em] text-white outline-none transition placeholder:text-white/25 focus:border-[#a78bfa]/70 focus:ring-2 focus:ring-[#a78bfa]/15"
                          id="verification-code"
                          inputMode="numeric"
                          maxLength={6}
                          onChange={(event) =>
                            setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          pattern="[0-9]{6}"
                          placeholder="000000"
                          required
                          title="Escribe los seis dígitos del correo."
                          value={verificationCode}
                        />
                      </label>
                      <button
                        className="inline-flex h-12 items-center justify-center rounded-xl bg-gradient-to-r from-[#557dff] to-[#9b52ed] px-4 text-sm font-semibold text-white transition hover:brightness-110 disabled:cursor-wait disabled:opacity-60"
                        disabled={pending !== null || verificationCode.length !== 6}
                        type="submit"
                      >
                        {pending === 'verify' ? 'Verificando…' : 'Verificar correo'}
                      </button>
                    </form>
                  )}
                  <button
                    className="h-10 text-sm text-[#c7b6ff] transition hover:text-white disabled:opacity-60"
                    disabled={pending !== null}
                    onClick={() => void resendVerification()}
                    type="button"
                  >
                    {pending === 'resend' ? 'Enviando…' : 'Reenviar código'}
                  </button>
                </>
              )}
              <button
                className="h-10 text-sm text-white/65 transition hover:text-white"
                disabled={pending !== null}
                onClick={() => switchMode('login')}
                type="button"
              >
                Volver a iniciar sesión
              </button>
            </div>
          ) : (
            <>
              <form className="mt-7 grid gap-4" onSubmit={(event) => void submit(event)}>
                {mode === 'register' && (
                  <label
                    className="grid gap-2 text-xs font-medium text-white/75"
                    htmlFor="login-username"
                  >
                    Nombre de usuario
                    <span className="flex h-12 items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3.5 transition focus-within:border-[#a78bfa]/70 focus-within:ring-2 focus-within:ring-[#a78bfa]/15">
                      <input
                        autoFocus
                        autoComplete="username"
                        className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                        id="login-username"
                        maxLength={50}
                        minLength={3}
                        onChange={(event) => setUsername(event.target.value)}
                        pattern="[A-Za-z0-9_]+"
                        placeholder="usuario"
                        required
                        title="Usa de 3 a 50 letras, números o guiones bajos."
                        value={username}
                      />
                    </span>
                  </label>
                )}
                <label
                  className="grid gap-2 text-xs font-medium text-white/75"
                  htmlFor="login-email"
                >
                  Correo electrónico
                  <span className="flex h-12 items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3.5 transition focus-within:border-[#a78bfa]/70 focus-within:ring-2 focus-within:ring-[#a78bfa]/15">
                    <Mail aria-hidden="true" className="shrink-0 text-white/35" size={17} />
                    <input
                      autoComplete={mode === 'register' ? 'email' : 'username'}
                      autoFocus={mode === 'login'}
                      className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                      id="login-email"
                      maxLength={320}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder="tu@correo.com"
                      required
                      type="email"
                      value={email}
                    />
                  </span>
                </label>

                <label
                  className="grid gap-2 text-xs font-medium text-white/75"
                  htmlFor="login-password"
                >
                  Contraseña
                  <span className="flex h-12 items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3.5 transition focus-within:border-[#a78bfa]/70 focus-within:ring-2 focus-within:ring-[#a78bfa]/15">
                    <LockKeyhole aria-hidden="true" className="shrink-0 text-white/35" size={17} />
                    <input
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                      id="login-password"
                      onChange={(event) => setPassword(event.target.value)}
                      maxLength={100}
                      minLength={mode === 'register' ? 6 : undefined}
                      placeholder="Tu contraseña"
                      required
                      type={passwordVisible ? 'text' : 'password'}
                      value={password}
                    />
                    <button
                      aria-label={passwordVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/35 transition hover:bg-white/10 hover:text-white/80 focus-visible:outline-2 focus-visible:outline-[#a78bfa]"
                      onClick={() => setPasswordVisible((visible) => !visible)}
                      type="button"
                    >
                      {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>

                {mode === 'register' && (
                  <>
                    <label
                      className="grid gap-2 text-xs font-medium text-white/75"
                      htmlFor="login-confirm-password"
                    >
                      Confirmar contraseña
                      <span className="flex h-12 items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3.5 transition focus-within:border-[#a78bfa]/70 focus-within:ring-2 focus-within:ring-[#a78bfa]/15">
                        <LockKeyhole
                          aria-hidden="true"
                          className="shrink-0 text-white/35"
                          size={17}
                        />
                        <input
                          autoComplete="new-password"
                          className="h-full min-w-0 flex-1 border-0 bg-transparent text-sm text-white outline-none placeholder:text-white/30"
                          id="login-confirm-password"
                          maxLength={100}
                          minLength={6}
                          onChange={(event) => setConfirmPassword(event.target.value)}
                          placeholder="Repite tu contraseña"
                          required
                          type={passwordVisible ? 'text' : 'password'}
                          value={confirmPassword}
                        />
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 text-xs leading-5 text-white/60">
                      <input
                        checked={termsAccepted}
                        className="mt-1 accent-[#9b7cff]"
                        onChange={(event) => setTermsAccepted(event.target.checked)}
                        required
                        type="checkbox"
                      />
                      <span>Acepto los términos y condiciones y la política de privacidad.</span>
                    </label>
                  </>
                )}

                {error && (
                  <p
                    className="rounded-xl border border-rose-300/20 bg-rose-400/[0.08] px-3.5 py-3 text-xs leading-5 text-rose-100"
                    role="alert"
                  >
                    {error}
                  </p>
                )}
                {canResendVerification && (
                  <button
                    className="text-left text-xs font-medium text-[#c7b6ff] underline decoration-[#c7b6ff]/40 underline-offset-4 transition hover:text-white"
                    disabled={pending !== null}
                    onClick={() => void resendVerification()}
                    type="button"
                  >
                    Reenviar correo de verificación
                  </button>
                )}
                {googleMessage && (
                  <p
                    className="rounded-xl border border-violet-300/20 bg-violet-400/[0.08] px-3.5 py-3 text-xs leading-5 text-violet-100"
                    role="status"
                  >
                    {googleMessage}
                  </p>
                )}

                <button
                  className="mt-1 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#557dff] to-[#9b52ed] px-4 text-sm font-semibold text-white shadow-[0_10px_28px_rgba(105,83,255,0.24)] transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#c5b5ff] disabled:cursor-wait disabled:opacity-60"
                  disabled={pending !== null}
                  type="submit"
                >
                  {pending === 'email'
                    ? 'Iniciando sesión…'
                    : pending === 'register'
                      ? 'Creando cuenta…'
                      : mode === 'register'
                        ? 'Crear cuenta'
                        : 'Iniciar sesión'}
                </button>
              </form>

              {mode === 'login' && (
                <>
                  <div className="my-5 flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.16em] text-white/30">
                    <span className="h-px flex-1 bg-white/10" />
                    o continúa con
                    <span className="h-px flex-1 bg-white/10" />
                  </div>
                  <button
                    className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl border border-white/12 bg-white/[0.045] text-sm font-medium text-white/85 transition hover:border-white/25 hover:bg-white/[0.085] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a78bfa] disabled:cursor-wait disabled:opacity-60"
                    disabled={pending !== null}
                    onClick={() => void signInWithGoogle()}
                    type="button"
                  >
                    <Globe2 aria-hidden="true" size={18} />
                    {pending === 'google' ? 'Conectando con Google…' : 'Google'}
                  </button>
                </>
              )}
              <p className="mt-5 text-center text-sm text-white/55">
                {mode === 'login' ? '¿No tienes cuenta?' : '¿Ya tienes cuenta?'}{' '}
                <button
                  className="font-medium text-[#c7b6ff] transition hover:text-white"
                  onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
                  type="button"
                >
                  {mode === 'login' ? 'Crear cuenta' : 'Inicia sesión'}
                </button>
              </p>
              <p className="mt-4 text-center text-[11px] leading-5 text-white/35">
                La conexión se realiza de forma segura con jbrowser.jakdev.com.
              </p>
            </>
          )}
        </div>
      </section>
    </div>,
    document.body
  )
}

export default HomeLoginDialog
