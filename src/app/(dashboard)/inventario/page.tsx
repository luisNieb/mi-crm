import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import {
  firstSearchParam,
  parseLimitParam,
  parsePageParam,
  type SearchParamValue,
} from '@/src/lib/pagination'
import {
  canManageCatalog,
  guardStorePage,
} from '@/src/modules/auth/store-permissions'
import { InventoryClientView } from '@/src/components/shared/InventoryClientView'
import type { Prisma } from '@/src/generated/prisma'
import type { StatusFilter } from '@/src/modules/inventory/inventory.types'
import {
  getRawTotalProductStock,
  resolveLowStockThreshold,
} from '@/src/modules/inventory/stock.service'

// Depende de la sesión y de los productos de la tienda: render por request
export const instant = false

const DEFAULT_PAGE_LIMIT = 12
const ALLOWED_PAGE_LIMITS = [6, 12, 24] as const
const STATUS_TABS: readonly StatusFilter[] = [
  'ALL',
  'PUBLIC',
  'INTERNAL',
  'LOW_STOCK',
]

interface InventarioPageProps {
  searchParams: Promise<{
    page?: SearchParamValue
    limit?: SearchParamValue
    q?: SearchParamValue
    category?: SearchParamValue
    tab?: SearchParamValue
  }>
}

function parseStatusTab(value: SearchParamValue): StatusFilter {
  const raw = firstSearchParam(value)?.toUpperCase()
  return STATUS_TABS.find((tab) => tab === raw) ?? 'ALL'
}

export default async function InventarioPage({
  searchParams,
}: InventarioPageProps) {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'products')

  const params = await searchParams
  const storeId = user.store.id
  const page = parsePageParam(params.page)
  const limit = parseLimitParam(
    params.limit,
    ALLOWED_PAGE_LIMITS,
    DEFAULT_PAGE_LIMIT
  )
  const searchQuery = firstSearchParam(params.q)?.trim() ?? ''
  const categoryFilter = firstSearchParam(params.category)?.trim() ?? ''
  const statusFilter = parseStatusTab(params.tab)

  const baseWhere: Prisma.ProductWhereInput = {
    storeId,
    ...(categoryFilter ? { category: categoryFilter } : {}),
    ...(statusFilter === 'PUBLIC'
      ? { isInternalSupply: false }
      : statusFilter === 'INTERNAL'
        ? { isInternalSupply: true }
        : {}),
    ...(searchQuery
      ? {
          OR: [
            { name: { contains: searchQuery, mode: 'insensitive' } },
            { category: { contains: searchQuery, mode: 'insensitive' } },
          ],
        }
      : {}),
  }

  // El stock real vive dentro del JSON de variantes; solo para esta pestaña
  // resolvemos los IDs candidatos con el mínimo de columnas necesarias.
  let where: Prisma.ProductWhereInput = baseWhere
  if (statusFilter === 'LOW_STOCK') {
    const lowStockCandidates = await prisma.product.findMany({
      where: { ...baseWhere, trackStock: true },
      select: {
        id: true,
        variants: true,
        isInternalSupply: true,
        lowStockThreshold: true,
      },
    })
    const lowStockIds = lowStockCandidates
      .filter((product) => {
        const threshold = resolveLowStockThreshold(product)
        if (threshold === null) return false
        return (
          getRawTotalProductStock(
            normalizeStoredVariants(product.variants)
          ) <= threshold
        )
      })
      .map((product) => product.id)
    where = { ...baseWhere, trackStock: true, id: { in: lowStockIds } }
  }

  const skip = (page - 1) * limit
  const productOrderBy: Prisma.ProductOrderByWithRelationInput[] = [
    { createdAt: 'desc' },
    { id: 'desc' },
  ]
  const productSelect = {
    id: true,
    name: true,
    description: true,
    category: true,
    retailPrice: true,
    wholesalePrice: true,
    processedImage: true,
    secondaryImageUrl: true,
    isActive: true,
    trackStock: true,
    isInternalSupply: true,
    unitCost: true,
    lowStockThreshold: true,
    variants: true,
    addons: {
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        name: true,
        price: true,
        isAvailable: true,
        sortOrder: true,
      },
    },
  } satisfies Prisma.ProductSelect

  const [store, rawProducts, totalProducts, rawCategories, openCashShift] =
    await Promise.all([
      prisma.store.findUnique({
        where: { id: storeId },
        select: {
          name: true,
          slug: true,
          businessType: true,
          whatsappNumber: true,
          primaryColor: true,
          logoUrl: true,
          option1Label: true,
          option2Label: true,
          retailPriceLabel: true,
          wholesalePriceLabel: true,
          trackStock: true,
        },
      }),
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: productOrderBy,
        select: productSelect,
      }),
      prisma.product.count({ where }),
      prisma.product.findMany({
        where: { storeId, category: { not: null } },
        distinct: ['category'],
        orderBy: { category: 'asc' },
        select: { category: true },
      }),
      prisma.cashShift.findFirst({
        where: { storeId, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
        select: { id: true },
      }),
    ])

  const totalPages = Math.max(1, Math.ceil(totalProducts / limit))
  const currentPage = Math.min(page, totalPages)
  let pagedProducts = rawProducts
  if (totalProducts > 0 && page > totalPages) {
    pagedProducts = await prisma.product.findMany({
      where,
      skip: (currentPage - 1) * limit,
      take: limit,
      orderBy: productOrderBy,
      select: productSelect,
    })
  }

  const initialProducts = pagedProducts.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    category: p.category,
    retailPrice: Number(p.retailPrice),
    wholesalePrice: Number(p.wholesalePrice),
    processedImage: p.processedImage,
    secondaryImageUrl: p.secondaryImageUrl,
    isActive: p.isActive,
    trackStock: p.trackStock,
    isInternalSupply: p.isInternalSupply,
    unitCost: p.unitCost !== null ? Number(p.unitCost) : null,
    lowStockThreshold: p.lowStockThreshold,
    variants: normalizeStoredVariants(p.variants),
    addons: p.addons.map((addon) => ({
      id: addon.id,
      name: addon.name,
      price: Number(addon.price),
      isAvailable: addon.isAvailable,
      sortOrder: addon.sortOrder,
    })),
  }))

  const categories = rawCategories
    .map((item) => item.category?.trim())
    .filter((category): category is string => Boolean(category))

  const canUpload = canManageCatalog(user)

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-gray-900 sm:text-xl">
            Inventario
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">
            Administra tus productos e insumos internos.
          </p>
        </div>
      </div>

      <InventoryClientView
        initialProducts={initialProducts}
        totalItems={totalProducts}
        page={currentPage}
        pageSize={limit}
        filters={{
          q: searchQuery,
          category: categoryFilter,
          tab: statusFilter,
        }}
        categories={categories}
        trackStock={store?.trackStock ?? false}
        openCashShiftId={openCashShift?.id ?? null}
        canUpload={canUpload}
        storeInfo={
          store
            ? {
                name: store.name,
                slug: store.slug,
                businessType: store.businessType,
                whatsappNumber: store.whatsappNumber,
                primaryColor: store.primaryColor,
                logoUrl: store.logoUrl,
                option1Label: store.option1Label,
                option2Label: store.option2Label,
                retailPriceLabel: store.retailPriceLabel,
                wholesalePriceLabel: store.wholesalePriceLabel,
              }
            : null
        }
      />
    </div>
  )
}
