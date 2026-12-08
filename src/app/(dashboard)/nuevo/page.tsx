import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/src/lib/auth'
import { prisma } from '@/src/lib/prisma'
import { NuevoProductoClient } from './NuevoProductoClient'

// Depende de la sesión y de la configuración de existencias de la tienda
export const instant = false

export default async function NuevoProductoPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  const store = await prisma.store.findUnique({
    where: { id: user.store.id },
    select: { trackStock: true },
  })

  console.log(store)

  return <NuevoProductoClient trackStock={store?.trackStock ?? false} />
}
