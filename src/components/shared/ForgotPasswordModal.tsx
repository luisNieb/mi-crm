'use client'

import { FormEvent, useEffect, useRef, useState, useTransition } from 'react'
import { ArrowLeft, MailCheck, ShieldCheck, X } from 'lucide-react'

import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { PasswordInput } from '@/src/components/shared/PasswordInput'
import {
  requestPasswordResetAction,
  resetPasswordWithOtpAction,
} from '@/src/app/actions/auth-reset.actions'

interface ForgotPasswordModalProps {
  initialEmail?: string
  onClose: () => void
  onSuccess: (email: string) => void
}

type Step = 'request' | 'verify' | 'success'

const RESEND_COOLDOWN_SECONDS = 60
const MIN_PASSWORD_LENGTH = 6

export function ForgotPasswordModal({
  initialEmail = '',
  onClose,
  onSuccess,
}: ForgotPasswordModalProps) {
  const [step, setStep] = useState<Step>('request')
  const [email, setEmail] = useState(initialEmail.trim().toLowerCase())
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [resendIn, setResendIn] = useState(0)
  const [isPending, startTransition] = useTransition()

  // Mantenemos la referencia más reciente para usarla dentro de timers/eventos.
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Cuenta regresiva del botón "Reenviar código".
  useEffect(() => {
    if (resendIn <= 0) return

    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  // Cierre automático tras confirmar el cambio.
  useEffect(() => {
    if (step !== 'success') return

    const timer = window.setTimeout(() => onCloseRef.current(), 3500)
    return () => window.clearTimeout(timer)
  }, [step])

  const requestCode = (isResend: boolean) => {
    const normalizedEmail = email.trim().toLowerCase()

    if (!normalizedEmail) {
      setError('Ingresa tu correo electrónico.')
      return
    }

    setError(null)
    setNotice(null)

    startTransition(async () => {
      try {
        const result = await requestPasswordResetAction(normalizedEmail)

        setEmail(normalizedEmail)
        setCode('')
        setResendIn(RESEND_COOLDOWN_SECONDS)
        setNotice(
          isResend
            ? 'Te enviamos un código nuevo. Revisa tu correo.'
            : result.message
        )
        setStep('verify')
      } catch {
        setError('No pudimos enviar el código. Intenta de nuevo.')
      }
    })
  }

  const handleRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isPending) return
    requestCode(false)
  }

  const handleReset = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isPending) return

    setError(null)

    startTransition(async () => {
      try {
        const result = await resetPasswordWithOtpAction({
          email,
          code,
          newPassword,
        })

        if (!result.success) {
          setError(result.error)
          return
        }

        setStep('success')
        onSuccess(email)
      } catch {
        setError('Ocurrió un error inesperado. Intenta de nuevo.')
      }
    })
  }

  const handleBackdropClick = () => {
    if (isPending) return
    onClose()
  }

  const title =
    step === 'success'
      ? 'Contraseña actualizada'
      : step === 'verify'
        ? 'Revisa tu correo'
        : 'Recupera tu contraseña'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={handleBackdropClick}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="forgot-password-title"
        className="w-full max-w-md rounded-t-2xl bg-white p-5 shadow-xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div className="flex items-center gap-2">
            {step === 'verify' ? (
              <button
                type="button"
                onClick={() => {
                  if (isPending) return
                  setStep('request')
                  setError(null)
                  setNotice(null)
                }}
                disabled={isPending}
                aria-label="Volver"
                className="-ml-1 rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-gray-700">
                {step === 'success' ? (
                  <ShieldCheck className="h-4 w-4" />
                ) : (
                  <MailCheck className="h-4 w-4" />
                )}
              </span>
            )}
            <h3
              id="forgot-password-title"
              className="text-sm font-extrabold text-gray-900"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="pt-4">
          {step === 'request' && (
            <form onSubmit={handleRequest} className="flex flex-col gap-4">
              <p className="text-sm text-gray-600">
                Escribe el correo con el que creaste tu catálogo y te enviaremos
                un código de 6 dígitos.
              </p>

              <Input
                label="Correo electrónico"
                type="email"
                autoComplete="email"
                placeholder="tu@correo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoFocus
              />

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
                >
                  {error}
                </p>
              )}

              <Button type="submit" fullWidth size="lg" isLoading={isPending}>
                Enviar código
              </Button>
            </form>
          )}

          {step === 'verify' && (
            <form onSubmit={handleReset} className="flex flex-col gap-4">
              <p className="text-sm text-gray-600">
                Enviamos el código a{' '}
                <span className="font-semibold text-gray-900">{email}</span>.
                Revisa también tu carpeta de spam.
              </p>

              {notice && (
                <p
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700"
                >
                  {notice}
                </p>
              )}

              <Input
                label="Código de verificación"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="123456"
                maxLength={6}
                value={code}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 6))
                }
                required
                autoFocus
              />

              <PasswordInput
                label="Nueva contraseña"
                autoComplete="new-password"
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                minLength={MIN_PASSWORD_LENGTH}
                required
              />

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
                >
                  {error}
                </p>
              )}

              <Button type="submit" fullWidth size="lg" isLoading={isPending}>
                Restablecer contraseña
              </Button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => requestCode(true)}
                  disabled={isPending || resendIn > 0}
                  className="text-xs font-semibold text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {resendIn > 0
                    ? `Reenviar código en ${resendIn}s`
                    : 'Reenviar código'}
                </button>
              </div>
            </form>
          )}

          {step === 'success' && (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-8 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white">
                <ShieldCheck className="h-6 w-6" />
              </span>
              <div>
                <p className="text-sm font-bold text-emerald-900">
                  ¡Contraseña actualizada!
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  El correo {email} ya puede iniciar sesión con su nueva
                  contraseña.
                </p>
              </div>
              <Button type="button" className="mt-1" onClick={onClose}>
                Iniciar sesión
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
