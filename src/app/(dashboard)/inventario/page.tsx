import { Button } from '@/src/components/ui/Button'
import { redirect } from 'next/navigation'
import { logoutAction } from '../../actions/auth.actions'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { ColorVariant } from '@/src/types/catalog'
import { InventoryClientView } from '@/src/components/shared/InventoryClientView'


export default async function InventarioPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const rawProducts = await prisma.product.findMany({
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
      variants: true,
    },
  })

  // Convertimos Decimal de Prisma a number plano para pasarlo de Server a Client Component
  const initialProducts = rawProducts.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.category,
    retailPrice: Number(p.retailPrice),
    wholesalePrice: Number(p.wholesalePrice),
    processedImage: p.processedImage,
    isActive: p.isActive,
    variants: (Array.isArray(p.variants) ? p.variants : []) as ColorVariant[],
  }))

  return <InventoryClientView initialProducts={initialProducts} />
}