'use client'

import { useState, FormEvent } from 'react'
import Link from 'next/link'

import { useAuthForm } from '@/src/hooks/useAuthForm'
import { BusinessTypeSelector } from '@/src/components/shared/BusinessTypeSelector'
import { PasswordInput } from '@/src/components/shared/PasswordInput'
import { Input } from '@/src/components/ui/Input'
import { Button } from '@/src/components/ui/Button'
import { AuthCard } from '@/src/components/shared/AuthCard'
import { registerMerchantAction } from '../../actions/auth.actions'
import { BusinessType } from '@/src/generated/prisma'

export default function RegisterPage() {
  const [ownerName, setOwnerName] = useState('')
  const [storeName, setStoreName] = useState('')
  const [businessType, setBusinessType] = useState<BusinessType>('CLOTHING')
  const [whatsappNumber, setWhatsappNumber] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  const { error, setError, isPending, handleSubmit } = useAuthForm(
    registerMerchantAction
  )

  // Validación visual inmediata mientras escribe la confirmación
  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword

  const onFormSubmit = (e: FormEvent) => {
    e.preventDefault()

    if (password !== confirmPassword) {
      setError('Las contraseñas no coinciden. Verifica que sean iguales.')
      return
    }

    handleSubmit({
      ownerName,
      storeName,
      businessType,
      whatsappNumber,
      email,
      password,
      confirmPassword,
    })
  }

  return (
    <AuthCard
      title="Crea tu catálogo en 1 minuto"
      subtitle="Sube tus productos con foto y voz y vende más por WhatsApp"
      error={error}
      footerText="¿Ya tienes una cuenta?"
      footerLinkText="Inicia sesión"
      footerHref="/login"
    >
      <form onSubmit={onFormSubmit} className="flex flex-col gap-4">
        <Input
          label="Nombre de tu tienda o local"
          type="text"
          placeholder="Ej. Modas Lupita o Café Kuricá"
          value={storeName}
          onChange={(e) => setStoreName(e.target.value)}
          required
        />

        <BusinessTypeSelector
          value={businessType}
          onChange={setBusinessType}
        />

        <Input
          label="WhatsApp para recibir pedidos"
          type="tel"
          inputMode="numeric"
          placeholder="445 123 4567"
          helperText="A 10 dígitos; los pedidos de tus clientes llegarán aquí."
          value={whatsappNumber}
          onChange={(e) => setWhatsappNumber(e.target.value)}
          required
        />

        <Input
          label="Tu nombre"
          type="text"
          autoComplete="name"
          placeholder="Ej. Guadalupe González"
          value={ownerName}
          onChange={(e) => setOwnerName(e.target.value)}
          required
        />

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
          label="Crea una contraseña"
          autoComplete="new-password"
          placeholder="Mínimo 6 caracteres"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={6}
          required
        />

        <PasswordInput
          label="Repite tu contraseña"
          autoComplete="new-password"
          placeholder="Vuelve a escribir tu contraseña"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={passwordsMismatch ? 'Las contraseñas no coinciden' : undefined}
          minLength={6}
          required
        />

        <Button
          type="submit"
          fullWidth
          size="lg"
          isLoading={isPending}
          disabled={passwordsMismatch}
        >
          Crear mi catálogo gratis
        </Button>
      </form>

      <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-3 text-center text-xs text-sky-900">
        <p className="font-bold">¿Eres colaborador de alguna tienda?</p>
        <Link
          href="/login?modo=colaborador"
          className="mt-1 inline-block font-semibold underline underline-offset-2 hover:text-sky-700"
        >
          Ingresa aquí con tu usuario y contraseña
        </Link>
      </div>
    </AuthCard>
  )
}