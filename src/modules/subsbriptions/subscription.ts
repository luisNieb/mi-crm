import { SubscriptionStatus } from "@/src/generated/prisma"
import { prisma } from "@/src/lib/prisma"
import { LEGACY_TRIAL_DAYS, TRIAL_DAYS } from "./plans"

export {
  TRIAL_DAYS,
  TRIAL_DURATION_MS,
  MONTHLY_PLAN_PRICE_MXN,
  PRO_ASSISTANT_MONTHLY_LIMIT,
  isStorePro,
} from "./plans"

export interface StoreAccessState {
  status: SubscriptionStatus
  isTrialExpired: boolean
  daysRemaining: number | null
  trialEndsAt: Date | null
}

export function evaluateTrialState(
  status: SubscriptionStatus,
  trialEndsAt: Date | null,
  createdAt: Date
): StoreAccessState {
  if (status === 'ACTIVE') {
    return {
      status: 'ACTIVE',
      isTrialExpired: false,
      daysRemaining: null,
      trialEndsAt: null,
    }
  }

  if (status === 'SUSPENDED') {
    return {
      status: 'SUSPENDED',
      isTrialExpired: false,
      daysRemaining: 0,
      trialEndsAt,
    }
  }

  // Las tiendas existentes conservan su fecha guardada. Solo las tiendas
  // históricas sin `trialEndsAt` usan la ventana original para no acortarles
  // el acceso que ya tenían.
  const effectiveEnd =
    trialEndsAt ??
    new Date(createdAt.getTime() + LEGACY_TRIAL_DAYS * 24 * 60 * 60 * 1000)

  const diffMs = effectiveEnd.getTime() - Date.now()
  const daysRemaining = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)))
  const isTrialExpired = diffMs <= 0

  return {
    status: isTrialExpired ? 'SUSPENDED' : 'TRIAL',
    isTrialExpired,
    daysRemaining,
    trialEndsAt: effectiveEnd,
  }
}

export async function assertStoreOperational(storeId: string) {
  const store = await prisma.store.findUnique({
    where: { id: storeId },
    select: {
      id: true,
      name: true,
      slug: true,
      status: true,
      plan: true,
      trialEndsAt: true,
      createdAt: true,
      trackStock: true,
      businessHours: true,
      acceptOrdersWhenClosed: true,
      hasDelivery: true,
      deliveryFee: true,
      whatsappEnabled: true,
      whatsappNumber: true,
      businessType: true,
      wholesaleRuleType: true,
      wholesaleMinPieces: true,
      wholesaleMinAmount: true,
      option1Label: true,
      option2Label: true,
      retailPriceLabel: true,
      wholesalePriceLabel: true,
      loyaltyEnabled: true,
      loyaltyType: true,
      loyaltyTarget: true,
      loyaltyRewardDescription: true,
      loyaltyRewardDiscount: true,
    },
  })

  if (!store) {
    throw new Error('Tienda no encontrada.')
  }

  const access = evaluateTrialState(
    store.status,
    store.trialEndsAt,
    store.createdAt
  )

  // Si estaba en TRIAL y ya venció su periodo, sincronizar estado a SUSPENDED en BD
  if (store.status === 'TRIAL' && access.isTrialExpired) {
    await prisma.store.update({
      where: { id: store.id },
      data: { status: 'SUSPENDED' },
    })
  }

  if (access.status === 'SUSPENDED') {
    throw new Error(
      access.isTrialExpired
        ? `Tu prueba gratuita de ${TRIAL_DAYS} días ha finalizado. Contacta a soporte para activar tu plan.`
        : 'Tu suscripción está suspendida. Reactiva tu cuenta para continuar.'
    )
  }

  return { store, access }
}
