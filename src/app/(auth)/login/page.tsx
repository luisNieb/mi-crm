'use client'

import { useState, FormEvent } from 'react'
import { loginAction } from '../../actions/auth.actions'
import { AuthCard } from '@/src/components/shared/AuthCard'
import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { PasswordInput } from '@/src/components/shared/PasswordInput'
import { ForgotPasswordModal } from '@/src/components/shared/ForgotPasswordModal'
import { useAuthForm } from '@/src/hooks/useAuthForm'


export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isForgotOpen, setIsForgotOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const { error, isPending, isDemoPending, handleSubmit, handleDemoLogin } =
    useAuthForm(loginAction)

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    setNotice(null)
    handleSubmit({ email, password })
  }

  return (
    <AuthCard
      title="Entra a tu catálogo"
      subtitle="Administra tu catálogo y recibe pedidos por WhatsApp"
      error={error}
      footerText="¿Aún no tienes tu catálogo digital?"
      footerLinkText="Crea tu tienda gratis"
      footerHref="/register"
    >
      {notice && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700"
        >
          {notice}
        </div>
      )}

      <form onSubmit={onFormSubmit} className="flex flex-col gap-4">
        <Input
          label="Correo electrónico"
          type="email"
          autoComplete="email"
          placeholder="tu@correo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <PasswordInput
          label="Contraseña"
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <div className="-mt-1 flex justify-end">
          <button
            type="button"
            onClick={() => setIsForgotOpen(true)}
            className="text-xs font-semibold text-gray-600 underline-offset-4 hover:text-gray-900 hover:underline cursor-pointer"
          >
            ¿Olvidaste tu contraseña?
          </button>
        </div>

        <Button type="submit" fullWidth size="lg" isLoading={isPending}>
          Iniciar sesión
        </Button>
      </form>

      {isForgotOpen && (
        <ForgotPasswordModal
          initialEmail={email}
          onClose={() => setIsForgotOpen(false)}
          onSuccess={(resetEmail) => {
            setEmail(resetEmail)
            setNotice(
              'Contraseña actualizada. Inicia sesión con tu nueva contraseña.'
            )
          }}
        />
      )}

      {process.env.NODE_ENV !== 'production' && (
        <div className="mt-5 border-t border-gray-100 pt-4">
          <Button
            type="button"
            variant="secondary"
            fullWidth
            isLoading={isDemoPending}
            onClick={handleDemoLogin}
          >
            Entrar rápido con Tienda Demo (Modas Lupita)
          </Button>
        </div>
      )}
    </AuthCard>
  )
}