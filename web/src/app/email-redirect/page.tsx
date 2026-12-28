'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { getApiUrl } from '@/lib/config';

type VerifyEmailResponse = {
  success?: boolean;
  message?: string;
};

function EmailRedirectContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');
  const type = searchParams.get('type');
  const token = searchParams.get('token');

  useEffect(() => {
    const handleRedirect = async () => {
      if (!type || !token) {
        setStatus('error');
        setMessage('Enlace inválido. Faltan parámetros requeridos.');
        return;
      }

      try {
        if (type === 'verify-email') {
          const response = await fetch(`${getApiUrl()}/auth/verify-email?token=${encodeURIComponent(token)}`, {
            credentials: 'include',
          });
          const data: VerifyEmailResponse = await response.json();

          if (data.success) {
            setStatus('success');
            setMessage(data.message || 'Email verificado exitosamente. Ya puedes iniciar sesión.');

            setTimeout(() => {
              router.push('/login?verified=true');
            }, 3000);
          } else {
            setStatus('error');
            setMessage(data.message || 'Error al verificar el email.');
          }
        } else if (type === 'reset-password') {
          router.replace(`/reset-password?token=${encodeURIComponent(token)}`);
        } else {
          setStatus('error');
          setMessage('Tipo de acción no reconocido.');
        }
      } catch (error) {
        console.error('Error procesando la solicitud:', error);
        setStatus('error');
        setMessage('Error al conectar con el servidor. Por favor intenta nuevamente.');
      }
    };

    handleRedirect();
  }, [type, token, router]);

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        <div className="bg-surface rounded-2xl shadow-2xl p-8 border border-border">
          <div className="flex justify-center mb-6">
            {status === 'loading' && (
              <div className="animate-spin rounded-full h-16 w-16 border-2 border-border border-t-yt-blue"></div>
            )}
            {status === 'success' && (
              <div className="w-16 h-16 bg-yt-blue rounded-full flex items-center justify-center">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
            )}
            {status === 'error' && (
              <div className="w-16 h-16 bg-yt-red rounded-full flex items-center justify-center">
                <svg className="w-10 h-10 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
            )}
          </div>

          <h1 className="text-2xl font-bold text-center mb-4 text-white">
            {status === 'loading' && 'Procesando...'}
            {status === 'success' && '¡Verificación Exitosa!'}
            {status === 'error' && 'Error'}
          </h1>

          <p className="text-text-secondary text-center mb-6">
            {status === 'loading' && 'Estamos verificando tu solicitud. Por favor espera...'}
            {message}
          </p>

          {status === 'success' && (
            <div className="space-y-3">
              <div className="text-center text-sm text-text-secondary">
                Redirigiendo al inicio de sesión en 3 segundos...
              </div>
              <Link
                href="/login"
                className="block w-full bg-yt-red text-white py-3 px-4 rounded-lg font-medium hover:brightness-110 transition-[filter] text-center"
              >
                Ir al inicio de sesión
              </Link>
            </div>
          )}

          {status === 'error' && (
            <div className="space-y-3">
              <Link
                href="/login"
                className="block w-full bg-yt-red text-white py-3 px-4 rounded-lg font-medium hover:brightness-110 transition-[filter] text-center"
              >
                Volver al inicio de sesión
              </Link>
              <Link
                href="/"
                className="block w-full bg-surface-hover text-white py-3 px-4 rounded-lg font-medium hover:brightness-110 transition-[filter] text-center border border-border"
              >
                Ir al inicio
              </Link>
            </div>
          )}
        </div>

        <div className="mt-6 text-center">
          <p className="text-text-secondary text-sm">
            © {new Date().getFullYear()}.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function EmailRedirectPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
          <div className="animate-spin rounded-full h-16 w-16 border-2 border-border border-t-yt-blue"></div>
        </div>
      }
    >
      <EmailRedirectContent />
    </Suspense>
  );
}
