import { usePublicClient } from '@laffa/web-core/lib/public-client'
import { useQuery } from '@tanstack/react-query'
import { getRouteApi, useRouter } from '@tanstack/react-router'

import { findPlace, type Place, townsQuery } from './place'
import { savePlace } from './place-cookie'

const root = getRouteApi('__root__')

export function usePlace() {
  const router = useRouter()
  // Missing only if the page data itself failed to load.
  const place = root.useRouteContext({ select: (context) => context.place as Place | null | undefined }) ?? null
  const towns = useQuery(townsQuery(usePublicClient()))

  async function choose(next: Place) {
    savePlace(next)
    await router.invalidate()
  }

  return { place, towns, choose, ...findPlace(towns.data, place) }
}
