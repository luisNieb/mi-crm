'use server'

import { createHash, randomInt } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'

import { prisma } from '@/src/lib/prisma'
import { sendPasswordResetOtpEmail } from '@/src/lib/mail'

const GENERIC_MESSAGE =
  'Si el correo está registrado, te enviamos un código de 6 dígitos.'

const OTP_TTL_MS = 10 * 60 * 1000
const RESEND_COOLDOWN_MS = 60 * 1000
const MAX_ATTEMPTS = 5
// Misma longitud mínima que el registro (RegisterSchema).
const MIN_PASSWORD_LENGTH = 6

const RequestSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
})

const ResetSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo inválido'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'El código debe tener 6 dígitos'),
  newPassword: z
    .string()
    .min(MIN_PASSWORD_LENGTH, `Mínimo ${MIN_PASSWORD_LENGTH} caracteres`),
})

function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex')
}

async function issueResetCode(email: string): Promise<void> {
  const now = new Date()

  // Cooldown: evita reenvíos masivos para el mismo correo.
  const lastToken = await prisma.passwordResetToken.findFirst({
    where: { email },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true },
  })

  if (
    lastToken &&
    now.getTime() - lastToken.createdAt.getTime() < RESEND_COOLDOWN_MS
  ) {
    return
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  })

  // No creamos tokens para correos inexistentes (evita enumeración de usuarios).
  if (!user) return

  const code = String(randomInt(100000, 999999))
  const codeHash = hashOtp(code)
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS)

  // Un solo código vigente por correo: invalidamos los anteriores.
  await prisma.passwordResetToken.updateMany({
    where: { email, usedAt: null },
    data: { usedAt: now },
  })

  await prisma.passwordResetToken.create({
    data: { email, codeHash, expiresAt },
  })

  await sendPasswordResetOtpEmail(email, code)
}

export async function requestPasswordResetAction(email: string) {
  try {
    const parsed = RequestSchema.safeParse({ email })
    if (parsed.success) {
      await issueResetCode(parsed.data.email)
    }
  } catch (err) {
    // No revelamos fallos internos ni la existencia del correo.
    console.error('[requestPasswordResetAction]', err)
  }

  return { success: true as const, message: GENERIC_MESSAGE }
}

export async function resetPasswordWithOtpAction(input: {
  email: string
  code: string
  newPassword: string
}) {
  const parsed = ResetSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false as const, error: parsed.error.issues[0].message }
  }

  const { email, code, newPassword } = parsed.data

  try {
    const token = await prisma.passwordResetToken.findFirst({
      where: {
        email,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    })

    if (!token) {
      return {
        success: false as const,
        error: 'El código expiró o no es válido. Solicita uno nuevo.',
      }
    }

    if (token.attempts >= MAX_ATTEMPTS) {
      return {
        success: false as const,
        error:
          'Demasiados intentos fallidos. Solicita un código nuevo para continuar.',
      }
    }

    if (hashOtp(code) !== token.codeHash) {
      await prisma.passwordResetToken.update({
        where: { id: token.id },
        data: { attempts: { increment: 1 } },
      })

      return {
        success: false as const,
        error: 'Código incorrecto. Verifica e intenta de nuevo.',
      }
    }

    // Mismo algoritmo de hash que login y register.
    const hashedPassword = await bcrypt.hash(newPassword, 10)

    await prisma.$transaction([
      prisma.user.update({
        where: { email },
        data: { password: hashedPassword },
      }),
      prisma.passwordResetToken.update({
        where: { id: token.id },
        data: { usedAt: new Date() },
      }),
    ])

    return {
      success: true as const,
      message: 'Contraseña actualizada. Ya puedes iniciar sesión.',
    }
  } catch (err) {
    console.error('[resetPasswordWithOtpAction]', err)

    return {
      success: false as const,
      error: 'Ocurrió un error inesperado. Solicita un código nuevo e intenta de nuevo.',
    }
  }
}
