'use server'

import { redirect } from 'next/navigation'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { BusinessType } from '@/src/generated/prisma'
import { prisma } from '@/src/lib/prisma'
import { createSession, deleteSession } from '@/src/lib/auth'
import { TRIAL_DURATION_MS } from '@/src/modules/subsbriptions/plans'
import { getBusinessPreset } from '@/src/config/business-presets'
import { normalizeStaffUsername } from '@/src/modules/team/team.utils'
import { getDefaultRouteForSession } from '@/src/lib/permissions'

// Helper para convertir "Modas Lupita" -> "modas-lupita" sin acentos ni símbolos
function generateSlug(storeName: string): string {
  return storeName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// Actualiza únicamente el bloque RegisterSchema en src/actions/auth.actions.ts
const RegisterSchema = z
  .object({
    ownerName: z.string().min(2, 'Ingresa tu nombre'),
    email: z.string().email('Correo inválido').toLowerCase(),
    password: z.string().min(6, 'Mínimo 6 caracteres'),
    confirmPassword: z.string().min(1, 'Confirma tu contraseña'),
    storeName: z.string().min(2, 'Ingresa el nombre de tu negocio'),
    businessType: z.nativeEnum(BusinessType),
    whatsappNumber: z
      .string()
      .min(10, 'Ingresa tu WhatsApp a 10 dígitos')
      .transform((val) => {
        const digits = val.replace(/\D/g, '')
        return digits.length === 10 ? `521${digits}` : digits
      }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  })

export async function registerMerchantAction(formData: z.infer<typeof RegisterSchema>) {
  const parsed = RegisterSchema.safeParse(formData)
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const { ownerName, email, password, storeName, businessType, whatsappNumber } = parsed.data

  const existingUser = await prisma.user.findUnique({ where: { email } })
  if (existingUser) {
    return { error: 'Este correo ya está registrado. Intenta iniciar sesión.' }
  }

  // Verificar que el slug sea único; si ya existe, agregamos un sufijo corto
  let baseSlug = generateSlug(storeName) || 'mi-tienda'
  const existingSlug = await prisma.store.findUnique({ where: { slug: baseSlug } })
  if (existingSlug) {
    baseSlug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`
  }

  // Etiquetas iniciales inteligentes según giro comercial
  const preset = getBusinessPreset(businessType)

  const hashedPassword = await bcrypt.hash(password, 10)
  const trialEndsAt = new Date(Date.now() + TRIAL_DURATION_MS)

  const newUser = await prisma.user.create({
    data: {
      name: ownerName,
      email,
      password: hashedPassword,
      store: {
        create: {
          name: storeName,
          slug: baseSlug,
          businessType,
          whatsappNumber,
          option1Label: preset.option1Label,
          option2Label: preset.option2Label,
          retailPriceLabel: preset.retailPriceLabel,
          wholesalePriceLabel: preset.wholesalePriceLabel,
          trackStock: preset.defaultTrackStock,
          enableOrderNotes: preset.defaultEnableOrderNotes,
          status: 'TRIAL',
          trialEndsAt,
        },
      },
    },
  })
 

  await createSession({ userId: newUser.id, email: newUser.email })
  redirect('/inventario')
}

const LoginSchema = z.object({
  email: z.string().email('Correo inválido').toLowerCase(),
  password: z.string().min(1, 'Ingresa tu contraseña'),
})

export async function loginAction(formData: z.infer<typeof LoginSchema>) {
  const parsed = LoginSchema.safeParse(formData)
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const { email, password } = parsed.data
  const user = await prisma.user.findUnique({ where: { email } })

  if (!user || !user.password) {
    return { error: 'Credenciales incorrectas' }
  }

  const isValid = await bcrypt.compare(password, user.password)
  if (!isValid) {
    return { error: 'Credenciales incorrectas' }
  }

  await createSession({ userId: user.id, email: user.email })
  redirect('/inventario')
}

// Botón rápido exclusivo en desarrollo para entrar con la tienda demo del seed
export async function loginDemoAction() {
  if (process.env.NODE_ENV === 'production') {
    return { error: 'No disponible en producción' }
  }

  const demoUser = await prisma.user.findUnique({
    where: { email: 'demo@moroleon.mx' },
  })

  if (!demoUser) {
    return { error: 'Ejecuta pnpm prisma db seed primero' }
  }

  await createSession({ userId: demoUser.id, email: demoUser.email })
  redirect('/inventario')
}

const StaffLoginSchema = z.object({
  storeIdentifier: z
    .string()
    .trim()
    .min(1, 'Ingresa el identificador o slug de la tienda.'),
  username: z
    .string()
    .transform((value) => normalizeStaffUsername(value))
    .refine((value) => value.length >= 3, 'Ingresa tu usuario.'),
  password: z.string().min(1, 'Ingresa tu contraseña.'),
})

/**
 * Inicio de sesión para colaboradores creados por el dueño (StoreStaff).
 * La tienda se ubica por slug o por su identificador (id).
 */
export async function loginStaffAction(
  formData: z.infer<typeof StaffLoginSchema>
) {
  const parsed = StaffLoginSchema.safeParse(formData)
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const storeIdentifier = parsed.data.storeIdentifier.trim()
  const store = await prisma.store.findFirst({
    where: {
      OR: [
        { slug: storeIdentifier.toLowerCase() },
        { id: storeIdentifier },
      ],
    },
    select: { id: true },
  })

  if (!store) {
    return { error: 'Usuario o contraseña incorrectos.' }
  }

  const staff = await prisma.storeStaff.findUnique({
    where: {
      storeId_username: {
        storeId: store.id,
        username: parsed.data.username,
      },
    },
    select: {
      id: true,
      passwordHash: true,
      active: true,
      permissions: true,
    },
  })

  if (!staff) {
    return { error: 'Usuario o contraseña incorrectos.' }
  }

  const isValid = await bcrypt.compare(
    parsed.data.password,
    staff.passwordHash
  )
  if (!isValid) {
    return { error: 'Usuario o contraseña incorrectos.' }
  }

  if (!staff.active) {
    return {
      error:
        'Tu acceso está pausado. Contacta al propietario de la tienda para reactivarlo.',
    }
  }

  await createSession({
    staffId: staff.id,
    storeId: store.id,
    role: 'STAFF',
  })
  redirect(
    getDefaultRouteForSession({
      storeRole: 'STAFF',
      permissions: staff.permissions,
    })
  )
}

export async function logoutAction() {
  await deleteSession()
  redirect('/login')
}