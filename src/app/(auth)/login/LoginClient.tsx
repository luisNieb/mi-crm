'use client'

import { useState, FormEvent } from 'react'
import { loginAction, loginStaffAction } from '../../actions/auth.actions'
import { AuthCard } from '@/src/components/shared/AuthCard'
import { Button } from '@/src/components/ui/Button'
import { Input } from '@/src/components/ui/Input'
import { PasswordInput } from '@/src/components/shared/PasswordInput'
import { ForgotPasswordModal } from '@/src/components/shared/ForgotPasswordModal'
import { useAuthForm } from '@/src/hooks/useAuthForm'

type LoginMode = 'owner' | 'staff'

interface LoginClientProps {
  initialMode: LoginMode
}

export function LoginClient({ initialMode }: LoginClientProps) {
  const [mode, setMode] = useState<LoginMode>(initialMode)

  // Flujo dueño (correo + contraseña)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isForgotOpen, setIsForgotOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  // Flujo colaborador (tienda + usuario + contraseña)
  const [storeIdentifier, setStoreIdentifier] = useState('')
  const [staffUsername, setStaffUsername] = useState('')
  const [staffPassword, setStaffPassword] = useState('')

  const {
    error: ownerError,
    isPending,
    isDemoPending,
    handleSubmit: handleOwnerSubmit,
    handleDemoLogin,
  } = useAuthForm(loginAction)

  const {
    error: staffError,
    isPending: isStaffPending,
    handleSubmit: handleStaffSubmit,
  } = useAuthForm(loginStaffAction)

  const onOwnerSubmit = (e: FormEvent) => {
    e.preventDefault()
    setNotice(null)
    handleOwnerSubmit({ email, password })
  }

  const onStaffSubmit = (e: FormEvent) => {
    e.preventDefault()
    setNotice(null)
    handleStaffSubmit({
      storeIdentifier,
      username: staffUsername,
      password: staffPassword,
    })
  }

  const activeError = mode === 'owner' ? ownerError : staffError

  return (
    <AuthCard
      title="Entra a tu catálogo"
      subtitle={
        mode === 'owner'
          ? 'Administra tu catálogo y recibe pedidos por WhatsApp'
          : 'Accede con el usuario y contraseña que te asignó tu tienda'
      }
      error={activeError}
      footerText="¿Aún no tienes tu catálogo digital?"
      footerLinkText="Crea tu tienda gratis"
      footerHref="/register"
    >
      <div className="mb-4 grid grid-cols-2 rounded-xl bg-gray-100 p-1">
        <button
          type="button"
          onClick={() => {
            setMode('owner')
            setNotice(null)
          }}
          className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
            mode === 'owner'
              ? 'bg-white text-gray-900 shadow-2xs'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Soy Dueño
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('staff')
            setNotice(null)
          }}
          className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
            mode === 'staff'
              ? 'bg-white text-gray-900 shadow-2xs'
              : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          Soy Colaborador
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-700"
        >
          {notice}
        </div>
      )}

      {mode === 'owner' ? (
        <>
          <form onSubmit={onOwnerSubmit} className="flex flex-col gap-4">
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
        </>
      ) : (
        <form onSubmit={onStaffSubmit} className="flex flex-col gap-4">
          <Input
            label="Identificador o slug de la tienda"
            type="text"
            autoComplete="organization"
            placeholder="Ej. modas-lupita"
            helperText="Pídeselo al propietario de tu tienda."
            value={storeIdentifier}
            onChange={(e) => setStoreIdentifier(e.target.value)}
            required
          />

          <Input
            label="Usuario"
            type="text"
            autoComplete="username"
            placeholder="Ej. ana"
            autoCapitalize="none"
            autoCorrect="off"
            value={staffUsername}
            onChange={(e) => setStaffUsername(e.target.value)}
            required
          />

          <PasswordInput
            label="Contraseña"
            autoComplete="current-password"
            placeholder="••••••••"
            value={staffPassword}
            onChange={(e) => setStaffPassword(e.target.value)}
            required
          />

          <Button
            type="submit"
            fullWidth
            size="lg"
            isLoading={isStaffPending}
          >
            Entrar como colaborador
          </Button>
        </form>
      )}
    </AuthCard>
  )
}
