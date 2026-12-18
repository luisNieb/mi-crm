import { cacheLife, cacheTag } from 'next/cache'

import { prisma } from '@/src/lib/prisma'
import { evaluateTrialState } from '@/src/modules/subsbriptions/subscription'
import type { DemoStore } from './types'

const DEMO_STORE_SELECT = {
  slug: true,
  name: true,
  businessType: true,
  logoUrl: true,
  shippingInfo: true,
  address: true,
  status: true,
  trialEndsAt: true,
  createdAt: true,
} as const

type DemoStoreRow = {
  slug: string
  name: string
  businessType: string
  logoUrl: string | null
  shippingInfo: string | null
  address: string | null
  status: 'TRIAL' | 'ACTIVE' | 'SUSPENDED'
  trialEndsAt: Date | null
  createdAt: Date
}

function getDemoCategory(businessType: string, slug: string): string {
  if (slug.toLowerCase() === 'florencia') return 'Restaurante y Alimentos'

  switch (businessType) {
    case 'FOOD':
      return 'Cafetería y Alimentos'
    case 'CLOTHING':
      return 'Ropa y Moda'
    case 'FOOTWEAR':
      return 'Calzado y Moda'
    case 'BEAUTY':
      return 'Belleza y Cuidado Personal'
    case 'JEWELRY':
      return 'Joyería y Accesorios'
    default:
      return 'Comercio Local'
  }
}

function toDemoStore(row: DemoStoreRow): DemoStore {
  const category = getDemoCategory(row.businessType, row.slug)
  return {
    slug: row.slug,
    name: row.name,
    category,
    description: row.shippingInfo?.trim() || row.address?.trim() || category,
    logoUrl: row.logoUrl,
  }
}

function isPubliclyOperational(row: DemoStoreRow): boolean {
  if (row.status === 'SUSPENDED') return false
  return (
    evaluateTrialState(row.status, row.trialEndsAt, row.createdAt).status !==
    'SUSPENDED'
  )
}

function parseConfiguredDemoSlugs(): string[] {
  const listSlugs = (process.env.NEXT_PUBLIC_DEMO_STORE_SLUGS ?? '')
    .split(',')
    .map((slug) => slug.trim().replace(/^\/+/, ''))
    .filter(Boolean)

  const singleSlug = (process.env.NEXT_PUBLIC_DEMO_STORE_SLUG ?? '')
    .trim()
    .replace(/^\/+/, '')

  const slugs = [...listSlugs]
  if (singleSlug) slugs.push(singleSlug)
  slugs.push('florencia')

  return Array.from(new Set(slugs))
}

export async function resolveDemoStores(): Promise<DemoStore[]> {
  'use cache'
  cacheLife('hours')
  cacheTag('landing-demo-stores')

  const requestedSlugs = parseConfiguredDemoSlugs()

  try {
    const rows = await prisma.store.findMany({
      where: {
        slug: { in: requestedSlugs },
        status: { in: ['ACTIVE', 'TRIAL'] },
      },
      select: DEMO_STORE_SELECT,
    })

    const rowsBySlug = new Map(rows.map((row) => [row.slug, row]))
    const resolved: DemoStore[] = []

    for (const slug of requestedSlugs) {
      const row = rowsBySlug.get(slug)
      if (!row || !isPubliclyOperational(row)) continue
      resolved.push(toDemoStore(row))
    }

    // Si solo hay un demo explícito (o ninguno), completa con la tienda
    // pública más reciente para conservar el catálogo demo previo.
    if (resolved.length < 2) {
      const extraRows = await prisma.store.findMany({
        where: {
          status: { in: ['ACTIVE', 'TRIAL'] },
          slug: { notIn: resolved.map((store) => store.slug) },
        },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: DEMO_STORE_SELECT,
      })

      const sortedExtras = [...extraRows].sort(
        (a, b) => Number(b.status === 'ACTIVE') - Number(a.status === 'ACTIVE')
      )
      const fallback = sortedExtras.find(isPubliclyOperational)
      if (fallback) {
        resolved.push(toDemoStore(fallback))
      }
    }

    return resolved
  } catch {
    // Si la base de datos no está disponible, la landing sigue funcionando.
    return []
  }
}
