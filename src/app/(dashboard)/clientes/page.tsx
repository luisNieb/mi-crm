import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { guardStorePageAny } from '@/src/modules/auth/store-permissions'
import { CustomersDashboardClient } from '@/src/modules/loyalty/CustomersDashboardClient'
import {
  customerSnapshotSelect,
  serializeCustomerSnapshot,
} from '@/src/modules/loyalty/loyalty.service'

// Depende de la sesión y de los clientes reales de la tienda.
export const instant = false

export default async function ClientesPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  if (!user.store.loyaltyEnabled) {
    redirect('/vender')
  }

  guardStorePageAny(user, ['pos', 'orders', 'tables'])

  const [store, customers] = await Promise.all([
    prisma.store.findUniqueOrThrow({
      where: { id: user.store.id },
      select: {
        name: true,
        primaryColor: true,
        loyaltyEnabled: true,
        loyaltyType: true,
        loyaltyTarget: true,
        loyaltyRewardDescription: true,
        loyaltyRewardDiscount: true,
      },
    }),
    prisma.customer.findMany({
      where: { storeId: user.store.id },
      orderBy: [
        { lastVisitAt: { sort: 'desc', nulls: 'last' } },
        { createdAt: 'desc' },
      ],
      select: customerSnapshotSelect,
    }),
  ])

  return (
    <CustomersDashboardClient
      initialCustomers={customers.map(serializeCustomerSnapshot)}
      loyalty={{
        loyaltyEnabled: store.loyaltyEnabled,
        loyaltyType: store.loyaltyType === 'POINTS' ? 'POINTS' : 'STAMPS',
        loyaltyTarget: store.loyaltyTarget,
        loyaltyRewardDescription: store.loyaltyRewardDescription,
        loyaltyRewardDiscount: store.loyaltyRewardDiscount,
      }}
      storeName={store.name}
      primaryColor={store.primaryColor}
      isOwner={user.storeRole === 'OWNER'}
    />
  )
}
