import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import {
  canManageCatalog,
  guardStorePage,
} from '@/src/modules/auth/store-permissions'
import { InventoryClientView } from '@/src/components/shared/InventoryClientView'

// Depende de la sesión y de los productos de la tienda: render por request


export const instant = false

export default async function InventarioPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user, 'products')

  const [store, rawProducts, openCashShift] = await Promise.all([
   prisma.store.findUnique({
    where: { id: user.store.id },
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
      where: { storeId: user.store.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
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
      },
    }),
    prisma.cashShift.findFirst({
      where: { storeId: user.store.id, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      select: { id: true },
    }),
  ])

  const initialProducts = rawProducts.map((p) => ({
    id: p.id,
    name: p.name,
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