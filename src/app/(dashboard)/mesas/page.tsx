import { redirect } from 'next/navigation'

import { getCurrentUser } from '@/src/lib/auth'
import { guardStorePage } from '@/src/modules/auth/store-permissions'
import { getTablesBoardData } from '@/src/modules/tables/table.queries'
import { TablesBoardClient } from '@/src/modules/tables/TablesBoardClient'

// Depende de la sesión, de las mesas y del consumo activo en tiempo real.
export const instant = false

export default async function MesasPage() {
  const user = await getCurrentUser()
  if (!user || !user.store) {
    redirect('/login')
  }

  if (!user.store.hasTables) {
    redirect('/vender')
  }

  guardStorePage(user.storeRole, 'operate_pos')

  const data = await getTablesBoardData(user.store.id)

  return (
    <div className="mx-auto w-full max-w-7xl pt-1">
      <TablesBoardClient
        data={data}
        isOwner={user.storeRole === 'OWNER'}
      />
    </div>
  )
}
