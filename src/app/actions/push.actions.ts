'use server'

import { z } from 'zod'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { assertStoreOperational } from '@/src/modules/subsbriptions/subscription'
import { sendPushToStore } from '@/src/modules/notifications/push.service'

async function getAuthorizedStore() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    throw new Error('No autorizado.')
  }

  const { store } = await assertStoreOperational(user.store.id)
  return store
}

const SubscribePushSchema = z.object({
  endpoint: z.string().url('El endpoint de la suscripción no es válido.'),
  keys: z.object({
    p256dh: z.string().min(1, 'Falta la llave p256dh.'),
    auth: z.string().min(1, 'Falta la llave auth.'),
  }),
  userAgent: z.string().max(512).optional().nullable(),
})

export type SubscribePushInput = z.infer<typeof SubscribePushSchema>

type PushActionResult = { success: true } | { success: false; error: string }

/**
 * Registra (o actualiza) la suscripción push del dispositivo actual para la
 * tienda autenticada. El `endpoint` es único, por lo que un mismo navegador
 * siempre reutiliza el mismo registro.
 */
export async function subscribePushAction(
  input: SubscribePushInput
): Promise<PushActionResult> {
  try {
    const store = await getAuthorizedStore()
    const parsed = SubscribePushSchema.safeParse(input)

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? 'Datos inválidos.',
      }
    }

    const { endpoint, keys, userAgent } = parsed.data

    await prisma.pushSubscription.upsert({
      where: { endpoint },
      create: {
        storeId: store.id,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: userAgent ?? null,
      },
      update: {
        storeId: store.id,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: userAgent ?? null,
      },
    })

    return { success: true }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la suscripción.',
    }
  }
}

/** Elimina la suscripción push de este dispositivo para la tienda actual. */
export async function unsubscribePushAction(
  endpoint: string
): Promise<PushActionResult> {
  try {
    const store = await getAuthorizedStore()

    if (!endpoint || typeof endpoint !== 'string') {
      return { success: false, error: 'Suscripción inválida.' }
    }

    await prisma.pushSubscription.deleteMany({
      where: { endpoint, storeId: store.id },
    })

    return { success: true }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la suscripción.',
    }
  }
}

type SendTestPushResult =
  | { success: true; sent: number; total: number }
  | { success: false; error: string }

/**
 * Envía una notificación de prueba a todos los dispositivos suscritos de la
 * tienda para validar que el navegador y las llaves VAPID funcionan.
 */
export async function sendTestPushAction(): Promise<SendTestPushResult> {
  try {
    const store = await getAuthorizedStore()

    const summary = await sendPushToStore(store.id, {
      type: 'NEW_ORDER',
      title: 'Prueba de notificación',
      body: 'Las notificaciones push de Catálogo Exprés IA funcionan correctamente.',
      url: '/pedidos',
      tag: 'push-test',
    })

    if (summary.total === 0) {
      return {
        success: false,
        error: 'No hay dispositivos suscritos. Activa las notificaciones primero.',
      }
    }

    if (!summary.configured) {
      return {
        success: false,
        error:
          'Las notificaciones push no están configuradas. Revisa las llaves VAPID del servidor.',
      }
    }

    if (summary.sent === 0) {
      return {
        success: false,
        error:
          'No se pudo entregar la notificación. Vuelve a activar las notificaciones en este dispositivo.',
      }
    }

    return { success: true, sent: summary.sent, total: summary.total }
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo enviar la notificación de prueba.',
    }
  }
}
