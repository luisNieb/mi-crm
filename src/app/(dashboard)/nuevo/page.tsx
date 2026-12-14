import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { NuevoProductoClient } from './NuevoProductoClient'

// Depende de la sesión y de la configuración de existencias de la tienda
export const instant = false

export default async function NuevoProductoPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }
  guardStorePage(user.storeRole, 'manageCatalog')

  const store = await prisma.store.findUnique({
    where: { id: user.store.id },
    select: {
      businessType: true,
      option1Label: true,
      option2Label: true,
      retailPriceLabel: true,
      wholesalePriceLabel: true,
      trackStock: true,
    },
  })

  return (
    <NuevoProductoClient
      trackStock={store?.trackStock ?? false}
      storeInfo={store}
    />
  )
}
