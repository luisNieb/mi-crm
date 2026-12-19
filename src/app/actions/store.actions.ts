'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { BusinessType, Prisma, WholesaleRuleType } from '@/src/generated/prisma'
import { getCurrentUser } from '@/src/lib/auth'
import {
  deleteCloudinaryImageByUrl,
  extractCloudinaryPublicId,
} from '@/src/lib/cloudinary'
import { prisma } from '@/src/lib/prisma'
import { canManageSettings } from '@/src/modules/auth/store-permissions'
import {
  parseWeeklyBusinessHours,
  type WeeklyBusinessHours,
} from '@/src/modules/storefront/business-hours'
import { invalidateCatalogAiContextCache } from '@/src/modules/catalog-ai/catalog-ai.context'
import { invalidateStoreCatalogCaches } from '@/src/lib/cache-invalidation'
import { normalizeStoreNameColor } from '@/src/modules/catalog/brand-theme'


// Agrega este helper arriba en src/actions/store.actions.ts
function normalizeSocialUrl(
  raw: string | null | undefined,
  baseUrl: string
): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }
  const handle = trimmed.replace(/^@+/, '')
  return `${baseUrl}${handle}`
}

const UpdateStoreSettingsSchema = z.object({
  name: z.string().min(2, 'El nombre de la tienda es requerido'),
  businessType: z.nativeEnum(BusinessType),
  whatsappEnabled: z.boolean().optional(),
  whatsappNumber: z
    .preprocess((value) => {
      if (typeof value !== 'string') return value ?? null
      const trimmed = value.trim()
      return trimmed.length > 0 ? trimmed : null
    }, z.string().max(25, 'Número de WhatsApp inválido').nullable())
    .optional(),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color hexadecimal inválido'),
  logoUrl: z.string().url().optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  shippingInfo: z.string().max(300).optional().nullable(),
  instagramUrl: z.string().max(200).optional().nullable(),
  facebookUrl: z.string().max(200).optional().nullable(),
  tiktokUrl: z.string().max(200).optional().nullable(),
  wholesaleRuleType: z.nativeEnum(WholesaleRuleType),
  wholesaleMinPieces: z.coerce.number().int().min(1).default(6),
  wholesaleMinAmount: z.coerce.number().min(0).optional().nullable(),
  option1Label: z.string().min(1).max(30).default('Color'),
  option2Label: z.string().min(1).max(30).default('Talla'),
  retailPriceLabel: z.string().min(1).max(30).default('Menudeo'),
  wholesalePriceLabel: z.string().min(1).max(30).default('Mayoreo'),
  enableOrderNotes: z.boolean().optional(),
  headerBanner: z.string().max(50).optional().nullable(),
  coverUrl: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().url('La portada no es una URL válida').nullable()
  ).optional(),
  headerStyle: z.enum(['minimal', 'floating', 'hero']).default('minimal'),
  storeNameColor: z
    .preprocess((value) => {
      if (value == null) return null
      if (typeof value !== 'string') return value
      const trimmed = value.trim()
      return trimmed.length > 0 ? trimmed.toUpperCase() : null
    }, z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color del nombre inválido').nullable())
    .optional(),
  tagline: z
    .preprocess((value) => {
      if (typeof value !== 'string') return value ?? null
      const trimmed = value.trim()
      return trimmed.length > 0 ? trimmed : null
    }, z.string().max(120, 'El eslogan debe tener máximo 120 caracteres.').nullable())
    .optional(),
  cardVariant: z
    .enum([
      'classic',
      'editorial',
      'minimal',
      'premium',
      'compact',
      'wholesale',
      'boutique',
    ])
    .default('classic'),
  bgPattern: z
    .enum([
      'none',
      'dots',
      'grid',
      'diagonal',
      'zigzag',
      'rhombus',
      'waves',
      'cubes',
      'checkerboard',
      'stripes',
      'polka',
      'cross',
      'houndstooth',
      'terrazzo',
      'blueprint',
      'diamonds',
    ])
    .default('none'),
  bgPatternColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color de patrón inválido')
    .default('#0f172a'),
  bgPatternIntensity: z
    .enum(['subtle', 'medium', 'bold'])
    .default('subtle'),
  brandColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color de marca inválido')
    .default('#0f172a'),
  surfaceTheme: z.enum(['light', 'dark']).default('light'),
  mobileColumns: z
    .union([z.literal(1), z.literal(2)])
    .default(1),
  announcementText: z
    .string()
    .max(90, 'La cinta promocional debe tener máximo 90 caracteres.')
    .optional()
    .nullable(),
  trackStock: z.boolean().optional(),
  businessHours: z.unknown().optional().nullable(),
  acceptOrdersWhenClosed: z.boolean().optional(),
  hasDelivery: z.boolean().optional(),
  deliveryFee: z
    .number()
    .finite('El costo de envío no es válido.')
    .min(0, 'El costo de envío no puede ser negativo.')
    .optional(),
  hasTables: z.boolean().optional(),
  ticketPaperWidth: z.enum(['58mm', '80mm']).default('80mm'),
  ticketFooterMessage: z
    .preprocess((value) => {
      if (typeof value !== 'string') return value ?? null
      const trimmed = value.trim()
      return trimmed.length > 0 ? trimmed : null
    }, z.string().max(180, 'El mensaje del ticket debe tener máximo 180 caracteres.').nullable())
    .optional(),
  showLogoOnTicket: z.boolean().optional(),
})

export async function updateStoreSettingsAction(
  input: z.infer<typeof UpdateStoreSettingsSchema>
) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    return { error: 'No autorizado' }
  }
  if (!canManageSettings(user)) {
    return { error: 'Solo el propietario puede modificar la configuración de la tienda.' }
  }

  const parsed = UpdateStoreSettingsSchema.safeParse(input)
  if (!parsed.success) {
    return { error: parsed.error.issues[0].message }
  }

  const data = parsed.data
  const whatsappEnabled = data.whatsappEnabled ?? true
  const rawWhatsappDigits = (data.whatsappNumber ?? '').replace(/\D/g, '')
  if (whatsappEnabled && rawWhatsappDigits.length < 10) {
    return { error: 'Ingresa un número de WhatsApp válido de al menos 10 dígitos.' }
  }
  const normalizedWhatsappNumber = rawWhatsappDigits
    ? rawWhatsappDigits.length === 10
      ? `521${rawWhatsappDigits}`
      : rawWhatsappDigits
    : null

  let parsedBusinessHours: WeeklyBusinessHours | null = null
  if (data.businessHours != null) {
    parsedBusinessHours = parseWeeklyBusinessHours(data.businessHours)
    if (!parsedBusinessHours) {
      return { error: 'El horario de atención no es válido.' }
    }
  }

  const currentStore = await prisma.store.findUnique({
    where: { id: user.store.id },
    select: { coverUrl: true },
  })

  if (!currentStore) {
    return { error: 'No se encontró la tienda.' }
  }

  const previousCoverUrl = currentStore.coverUrl
  const nextCoverUrl = data.coverUrl ?? null

  const updated = await prisma.store.update({
    where: { id: user.store.id },
    data: {
      name: data.name,
      businessType: data.businessType,
      whatsappEnabled,
      whatsappNumber: normalizedWhatsappNumber,
      primaryColor: data.primaryColor,
      logoUrl: data.logoUrl || null,
      address: data.address || null,
      shippingInfo: data.shippingInfo || null,
      instagramUrl: normalizeSocialUrl(data.instagramUrl, 'https://instagram.com/'),
      facebookUrl: normalizeSocialUrl(data.facebookUrl, 'https://facebook.com/'),
      tiktokUrl: normalizeSocialUrl(data.tiktokUrl, 'https://tiktok.com/@'),
      wholesaleRuleType: data.wholesaleRuleType,
      wholesaleMinPieces: data.wholesaleMinPieces,
      wholesaleMinAmount:
        data.wholesaleRuleType === 'MIN_AMOUNT' ? data.wholesaleMinAmount ?? 0 : null,
      option1Label: data.option1Label,
      option2Label: data.option2Label,
      retailPriceLabel: data.retailPriceLabel,
      wholesalePriceLabel: data.wholesalePriceLabel,
      enableOrderNotes: data.enableOrderNotes ?? false,
      headerBanner: data.headerBanner || null,
      coverUrl: nextCoverUrl,
      headerStyle: data.headerStyle,
      ...(data.storeNameColor !== undefined
        ? { storeNameColor: normalizeStoreNameColor(data.storeNameColor) }
        : {}),
      tagline: data.tagline ?? null,
      cardVariant: data.cardVariant,
      bgPattern: data.bgPattern,
      bgPatternColor: data.bgPatternColor,
      bgPatternIntensity: data.bgPatternIntensity,
      brandColor: data.brandColor,
      surfaceTheme: data.surfaceTheme,
      mobileColumns: data.mobileColumns,
      announcementText: data.announcementText?.trim() || null,
      trackStock: data.trackStock ?? false,
      businessHours: parsedBusinessHours
        ? (parsedBusinessHours as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull,
      acceptOrdersWhenClosed: data.acceptOrdersWhenClosed ?? true,
      hasDelivery: data.hasDelivery ?? false,
      deliveryFee: data.deliveryFee ?? 0,
      hasTables: data.hasTables ?? false,
      ticketPaperWidth: data.ticketPaperWidth,
      ticketFooterMessage: data.ticketFooterMessage ?? null,
      showLogoOnTicket: data.showLogoOnTicket ?? true,
    },
  })

  // La portada anterior se libera solo después de persistir la nueva. Si el
  // usuario descartó cambios, la URL guardada sigue intacta y no se toca.
  if (previousCoverUrl && previousCoverUrl !== nextCoverUrl) {
    await deleteCloudinaryImageByUrl(previousCoverUrl)
  }

  invalidateStoreCatalogCaches(user.store.id, updated.slug, ['/configuracion'])

  return { success: true }
}

/**
 * Elimina una portada temporal subida durante una sesión de edición que el
 * usuario reemplazó o descartó antes de guardar. Nunca elimina la portada que
 * sigue persistida en la base de datos.
 */
export async function discardUnsavedStoreCoverAction(coverUrl: string) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado' }
    }
    if (!canManageSettings(user)) {
      return { error: 'No tienes permisos para modificar la tienda.' }
    }

    const store = await prisma.store.findUnique({
      where: { id: user.store.id },
      select: { slug: true, coverUrl: true },
    })

    if (!store) {
      return { error: 'No se encontró la tienda.' }
    }

    if (store.coverUrl === coverUrl) {
      return { success: true }
    }

    const publicId = extractCloudinaryPublicId(coverUrl)
    const expectedPrefix = `catalogo-expres/${store.slug}/`

    if (!publicId || !publicId.startsWith(expectedPrefix)) {
      return { error: 'La portada no pertenece a esta tienda.' }
    }

    await deleteCloudinaryImageByUrl(coverUrl)
    return { success: true }
  } catch {
    return { error: 'No se pudo limpiar la portada temporal.' }
  }
}

const UpdateDeliverySettingsSchema = z.object({
  hasDelivery: z.boolean(),
  deliveryFee: z
    .number()
    .finite('El costo de envío no es válido.')
    .min(0, 'El costo de envío no puede ser negativo.'),
})

/**
 * Guardado rápido únicamente del bloque de servicio a domicilio, sin tocar
 * el resto de los ajustes que el usuario tenga en edición.
 */
export async function updateDeliverySettingsAction(input: {
  hasDelivery: boolean
  deliveryFee: number
}) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado' }
    }
    if (!canManageSettings(user)) {
      return { error: 'Solo el propietario puede modificar la configuración de la tienda.' }
    }

    const parsed = UpdateDeliverySettingsSchema.safeParse(input)
    if (!parsed.success) {
      return { error: parsed.error.issues[0].message }
    }

    const updated = await prisma.store.update({
      where: { id: user.store.id },
      data: {
        hasDelivery: parsed.data.hasDelivery,
        deliveryFee: parsed.data.deliveryFee,
      },
      select: { slug: true },
    })

    invalidateCatalogAiContextCache(user.store.id)
    revalidatePath('/configuracion')
    revalidatePath(`/${updated.slug}`)

    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la configuración de envío.',
    }
  }
}

/**
 * Guardado rápido del interruptor "Servicio en mesas" sin tocar el resto de
 * los ajustes que el usuario tenga en edición.
 */
export async function updateTablesEnabledAction(hasTables: boolean) {
  try {
    const user = await getCurrentUser()
    if (!user || !user.store) {
      return { error: 'No autorizado' }
    }
    if (!canManageSettings(user)) {
      return {
        error:
          'Solo el propietario puede modificar la configuración de la tienda.',
      }
    }

    const parsed = z.boolean().safeParse(hasTables)
    if (!parsed.success) {
      return { error: 'Valor inválido para el servicio en mesas.' }
    }

    await prisma.store.update({
      where: { id: user.store.id },
      data: { hasTables: parsed.data },
    })

    invalidateCatalogAiContextCache(user.store.id)
    revalidatePath('/configuracion')
    revalidatePath('/mesas')

    return { success: true }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la configuración de mesas.',
    }
  }
}

/**
 * Incrementa métricas simples de conversión desde el catálogo público (fire-and-forget)
 */
export async function trackStoreEventAction(
  storeId: string,
  event: 'VIEW' | 'WHATSAPP_CLICK',
  productId?: string
) {
  try {
    if (event === 'VIEW') {
      await prisma.store.update({
        where: { id: storeId },
        data: { viewsCount: { increment: 1 } },
      })
    } else if (event === 'WHATSAPP_CLICK') {
      await prisma.store.update({
        where: { id: storeId },
        data: { whatsappClicks: { increment: 1 } },
      })

      if (productId) {
        await prisma.product.update({
          where: { id: productId },
          data: { clicksCount: { increment: 1 } },
        })
      }
    }
  } catch {
    // Silenciamos errores de telemetría para no interrumpir la navegación del cliente
  }
}