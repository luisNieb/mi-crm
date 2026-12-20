import { cookies } from 'next/headers'
import { SignJWT, jwtVerify } from 'jose'
import type { StoreRole } from '@/src/generated/prisma'
import { prisma } from './prisma'
import { APP_PERMISSION_IDS } from './permissions'
import { getJwtSecretKey } from './jwt-secret'

const COOKIE_NAME = 'catalogo_session'

export interface SessionPayload {
  userId?: string
  email?: string
  staffId?: string
  storeId?: string
  role?: 'STAFF'
}

// Crear cookie de sesión HttpOnly (duración 30 días para que el comerciante no tenga que loguearse diario en su celular)
export async function createSession(payload: SessionPayload) {
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)

  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(getJwtSecretKey())

  const cookieStore = await cookies()
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    expires: expiresAt,
    path: '/',
  })
}

export async function deleteSession() {
  const cookieStore = await cookies()
  cookieStore.delete(COOKIE_NAME)
}

export async function verifySession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  if (!token) return null

  const secretKey = getJwtSecretKey()

  try {
    const { payload } = await jwtVerify(token, secretKey)
    return {
      userId:
        typeof payload.userId === 'string' ? payload.userId : undefined,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      staffId:
        typeof payload.staffId === 'string' ? payload.staffId : undefined,
      storeId:
        typeof payload.storeId === 'string' ? payload.storeId : undefined,
      role: payload.role === 'STAFF' ? 'STAFF' : undefined,
    }
  } catch {
    return null
  }
}

const activeStoreSelect = {
  id: true,
  slug: true,
  name: true,
  businessType: true,
  status: true,
  trialEndsAt: true,
  createdAt: true,
  option1Label: true,
  option2Label: true,
  retailPriceLabel: true,
  wholesalePriceLabel: true,
  hasTables: true,
  loyaltyEnabled: true,
  eventsEnabled: true,
} as const

// Helper usado por Server Actions, páginas y Route Handlers.
// Resuelve la sesión de dueño (User) o de colaborador (StoreStaff activo).
export async function getCurrentUser() {
  const session = await verifySession()
  if (!session) return null

  if (session.staffId) {
    if (session.role !== 'STAFF') return null

    const staff = await prisma.storeStaff.findUnique({
      where: { id: session.staffId },
      select: {
        id: true,
        name: true,
        username: true,
        active: true,
        storeId: true,
        permissions: true,
        store: { select: activeStoreSelect },
      },
    })

    // Si el dueño pausa o elimina al colaborador, la sesión deja de ser válida.
    if (
      !staff ||
      !staff.active ||
      (session.storeId && staff.storeId !== session.storeId)
    ) {
      return null
    }

    return {
      id: staff.id,
      email: staff.username,
      name: staff.name,
      role: 'USER' as const,
      store: staff.store,
      storeRole: 'STAFF' as StoreRole,
      permissions: staff.permissions,
    }
  }

  if (!session.userId) return null

  const data = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      store: {
        select: activeStoreSelect,
      },
    },
  })

  if (!data) return null

  return {
    ...data,
    storeRole: (data.store ? 'OWNER' : null) as StoreRole | null,
    permissions: data.store ? [...APP_PERMISSION_IDS] : [],
  }
}
