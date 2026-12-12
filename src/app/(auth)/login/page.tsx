'use client'

import { useState, FormEvent } from 'react'
import { loginAction } from '../../actions/auth.actions'
import { AuthCard } from '@/src/components/shared/AuthCard'
import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { PasswordInput } from '@/src/components/shared/PasswordInput'
import { useAuthForm } from '@/src/hooks/useAuthForm'


export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const { error, isPending, isDemoPending, handleSubmit, handleDemoLogin } =
    useAuthForm(loginAction)

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault()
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

        <Button type="submit" fullWidth size="lg" isLoading={isPending}>
          Iniciar sesión
        </Button>
      </form>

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