import type { Center, Governorate, LaffaClient, Zone } from '@laffa/api'
import { placesQuery } from '@laffa/api'
import { safeRedirect } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

/** Where the visitor wants things delivered. Without an area they can look around, and not order. */
export type Place = { centerId: number; zoneId: number | null }

/** "7.3" or "7." */
export function parsePlace(value: string | null | undefined): Place | null {
  const [, center, zone] = /^([1-9]\d{0,14})\.([1-9]\d{0,14})?$/.exec(value ?? '') ?? []
  return center ? { centerId: Number(center), zoneId: zone ? Number(zone) : null } : null
}

export const formatPlace = ({ centerId, zoneId }: Place) => `${centerId}.${zoneId ?? ''}`

/** The towns as a guest sees them. They change rarely, and every page needs them. */
export const townsQuery = (client: LaffaClient) => queryOptions({ ...placesQuery(client), staleTime: 60_000 })

export type FoundPlace = { governorate: Governorate | null; center: Center | null; zone: Zone | null }

/** What was chosen, as far as it is still there: an admin may have hidden the town, or closed the area. */
export function findPlace(governorates: readonly Governorate[] | undefined, place: Place | null): FoundPlace {
  for (const governorate of governorates ?? []) {
    const center = governorate.centers.find(({ id }) => id === place?.centerId)
    if (center) return { governorate, center, zone: center.zones.find(({ id, isActive }) => isActive && id === place?.zoneId) ?? null }
  }
  return { governorate: null, center: null, zone: null }
}

/** The page to go back to after choosing a town, for its link. */
export const townSearch = (href: string) => {
  const to = safeRedirect(href)
  return to === '/' ? {} : { to }
}
