import { cookies } from 'next/headers'
import { SignJWT, jwtVerify } from 'jose'
import { prisma } from './prisma'




const COOKIE_NAME = 'catalogo_session'
const secretKey = new TextEncoder().encode(
  process.env.JWT_SECRET || 'fallback_dev_secret_key_change_in_prod'
)

export interface SessionPayload {
  userId: string
  email: string
}

// Crear cookie de sesión HttpOnly (duración 30 días para que el comerciante no tenga que loguearse diario en su celular)
export async function createSession(payload: SessionPayload) {
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)

  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(secretKey)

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

  try {
    const { payload } = await jwtVerify(token, secretKey)
    return {
      userId: payload.userId as string,
      email: payload.email as string,
    }
  } catch {
    return null
  }
}

// Helper usado por Server Actions y Route Handlers
export async function getCurrentUser() {
  const session = await verifySession()
  if (!session) return null

  return prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      name: true,
      role:true,
      store: {
        select: {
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
        },
      },
    },
    
  })
}