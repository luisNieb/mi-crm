import { NextResponse } from 'next/server'

import { getCurrentUser } from '@/src/lib/auth'
import { getActiveOrdersCount } from '@/src/modules/orders/order.active-count'

export async function GET() {
  const user = await getCurrentUser()
  if (!user?.store) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 })
  }

  try {
    const counts = await getActiveOrdersCount(user.store.id)
    return NextResponse.json(counts, {
      headers: {
        // Nunca cachear: es una sonda ligera en tiempo real.
        'Cache-Control': 'no-store',
      },
    })
  } catch {
    return NextResponse.json(
      { error: 'No se pudo consultar el estado de los pedidos.' },
      { status: 500 }
    )
  }
}
