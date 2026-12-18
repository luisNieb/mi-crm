import { revalidatePath } from 'next/cache'

import { invalidateCatalogAiContextCache } from '@/src/modules/catalog-ai/catalog-ai.context'

/**
 * Invalida de forma uniforme el caché en memoria del asistente IA y todas
 * las vistas del catálogo, inventario y operación dependientes de la tienda.
 */
export function invalidateStoreCatalogCaches(
  storeId: string,
  storeSlug: string,
  extraPaths: readonly string[] = []
): void {
  invalidateCatalogAiContextCache(storeId)
  revalidatePath('/inventario')
  revalidatePath('/vender')
  revalidatePath('/mesas')
  revalidatePath('/pedidos')
  revalidatePath('/dashboard')
  revalidatePath(`/${storeSlug}`)

  for (const path of extraPaths) {
    revalidatePath(path)
  }
}
