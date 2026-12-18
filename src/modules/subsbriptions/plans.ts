import type { StorePlan } from '@/src/generated/prisma'

/**
 * Configuración central del plan de Catálogo Exprés IA.
 * Mantener aquí los valores evita textos desincronizados entre la landing,
 * el registro y los avisos de prueba.
 */
export const DAY_MS = 24 * 60 * 60 * 1000

export const TRIAL_DAYS = 5
export const TRIAL_DURATION_MS = TRIAL_DAYS * DAY_MS

/** Ventana histórica para tiendas antiguas sin `trialEndsAt` guardado. */
export const LEGACY_TRIAL_DAYS = 15

/** Precio mensual de referencia del plan continuo (MXN). */
export const MONTHLY_PLAN_PRICE_MXN = 199

/** Límite mensual predeterminado de mensajes del asistente IA en catálogo (Plan Pro). */
export const PRO_ASSISTANT_MONTHLY_LIMIT = 500

/** Determina si la tienda cuenta con el plan PRO habilitado. */
export function isStorePro(plan?: StorePlan | string | null): boolean {
  return plan === 'PRO'
}
