import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { normalizeStoredVariants } from '@/src/lib/color-hex'
import { InventoryClientView } from '@/src/components/shared/InventoryClientView'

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
    isActive: p.isActive,
    trackStock: p.trackStock,
    variants: normalizeStoredVariants(p.variants),
  }))

  return (
    <div className="mx-auto w-full max-w-7xl">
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