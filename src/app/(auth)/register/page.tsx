'use client'

import { useState, FormEvent } from 'react'
import { Eye, EyeOff } from 'lucide-react'

import { useAuthForm } from '@/src/hooks/useAuthForm'
import { BusinessTypeSelector } from '@/src/components/shared/BusinessTypeSelector'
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
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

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

        <div className="relative">
          <Input
            label="Crea una contraseña"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Mínimo 6 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            minLength={6}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute right-3 top-[38px] text-gray-500 hover:text-gray-800 focus:outline-none"
            aria-label={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
          >
            {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>

        <div className="relative">
          <Input
            label="Repite tu contraseña"
            type={showConfirmPassword ? 'text' : 'password'}
            autoComplete="new-password"
            placeholder="Vuelve a escribir tu contraseña"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={passwordsMismatch ? 'Las contraseñas no coinciden' : undefined}
            minLength={6}
            required
          />
          <button
            type="button"
            onClick={() => setShowConfirmPassword((prev) => !prev)}
            className="absolute right-3 top-[38px] text-gray-500 hover:text-gray-800 focus:outline-none"
            aria-label={
              showConfirmPassword
                ? 'Ocultar confirmación de contraseña'
                : 'Ver confirmación de contraseña'
            }
          >
            {showConfirmPassword ? (
              <EyeOff className="h-5 w-5" />
            ) : (
              <Eye className="h-5 w-5" />
            )}
          </button>
        </div>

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
    </AuthCard>
  )
}