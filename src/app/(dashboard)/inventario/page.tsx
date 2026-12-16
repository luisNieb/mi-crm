import { redirect } from 'next/navigation'
import Link from 'next/link'
import { Plus } from 'lucide-react'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { canManageCatalog } from '@/src/modules/auth/store-permissions'
import { InventoryClientView } from '@/src/components/shared/InventoryClientView'
import { MenuBulkImportButton } from '@/src/modules/products/components/MenuBulkImportButton'

// Depende de la sesión y de los productos de la tienda: render por request


export const instant = false

export default async function InventarioPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const [store, rawProducts] = await Promise.all([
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
        variants: true,
      },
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
    variants: normalizeStoredVariants(p.variants),
  }))

  const canUpload = canManageCatalog(user.storeRole)

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-gray-900 sm:text-xl">
            Inventario
          </h1>
          <p className="mt-0.5 text-xs text-gray-500 sm:text-sm">
            Administra tus productos y publícalos en tu catálogo.
          </p>
        </div>
        {canUpload && (
          <div className="flex flex-wrap items-center gap-2">
            <MenuBulkImportButton />
            <Link
              href="/nuevo"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-emerald-700 sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Subir producto con IA
            </Link>
          </div>
        )}
      </div>

      <InventoryClientView
        initialProducts={initialProducts}
        trackStock={store?.trackStock ?? false}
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