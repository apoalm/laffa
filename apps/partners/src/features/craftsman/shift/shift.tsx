import {
  type CraftJobSummary, craftJobQuery, type CraftOffer, craftOffersQuery, CRAFTING_KEY, craftingQuery, setCraftsmanAvailable, watchCrafting,
} from '@laffa/api'
import type { Crafting } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { readNow } from '../../dashboard/read-now'
import { type ShiftNews, useShiftNews } from '../../dashboard/use-shift-news'
import { endedText, useRequestName } from '../jobs/job-state'

type CraftShift = Omit<ShiftNews<CraftJobSummary>, 'isSoundOn'> & {
  userId: string
  supportPhone: string | null
  crafting: Crafting
  /** Those that can be taken, the oldest first. Undefined until they are read once. */
  offers: CraftOffer[] | undefined
  /** Those that are with the craftsman, the oldest first. */
  jobs: CraftJobSummary[]
  /** Something may come that they want to hear: a new request, or the answer to a price. */
  isListening: boolean
  /** It will be heard. */
  isHearing: boolean
  /** The requests could not be read the last time, so one may be missing. */
  isOffline: boolean
}

const ShiftContext = createContext<CraftShift | null>(null)

export function useCraftShift(): CraftShift {
  const shift = useContext(ShiftContext)
  if (!shift) throw new Error('useCraftShift needs the CraftShiftProvider around it.')
  return shift
}

type CraftShiftProviderProps = {
  userId: string
  supportPhone: string | null
  crafting: Crafting
  jobs: CraftJobSummary[]
  /** When the jobs were read. */
  readAt: number
  /** Reading one of the two failed the last time. */
  isOffline: boolean
  children: ReactNode
}

const idsOf = (offers: CraftOffer[]) => offers.map(({ requestId }) => requestId)

/** Listens for requests on every page of the dashboard, and says once when one comes, changes or leaves. */
export function CraftShiftProvider({ userId, supportPhone, crafting, jobs, readAt, isOffline, children }: CraftShiftProviderProps) {
  const { t } = useTranslation()
  const nameOf = useRequestName()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const { data: offers, isError } = useQuery(craftOffersQuery(client))
  const centerId = crafting.center.id

  useEffect(
    () => watchCrafting(client, { userId, centerId }, () => void queryClient.invalidateQueries({ queryKey: CRAFTING_KEY })),
    [client, queryClient, userId, centerId],
  )

  // Who takes nothing new still waits for a customer who has a price.
  const waitsForAnswer = jobs.some((job) => job.status === 'quoted')
  const isListening = crafting.state === 'ready' || waitsForAnswer
  const { isSoundOn, ...news } = useShiftNews({
    queryKey: CRAFTING_KEY,
    offerIds: useMemo(() => offers && idsOf(offers), [offers]),
    readOfferIds: () => idsOf(queryClient.getQueryData(craftOffersQuery(client).queryKey) ?? []),
    jobs,
    readAt,
    isGiven: (job) => job.isAssignedByLaffa && job.status === 'accepted',
    isAnswer: (before, after) => before.status === 'quoted' && after.status === 'approved',
    async explain(job) {
      const now = await readNow(queryClient, craftJobQuery(client, job.id, userId))
      // Finished, here or on another phone.
      if (now?.status === 'completed') return null
      // An account that was suspended reads no requests at all, and gets a page of its own.
      if (!now) await queryClient.fetchQuery({ ...craftingQuery(client), staleTime: 0 })
      const ended = now && endedText(now)
      return { title: ended ? t(`craftsman.job.${ended}Title`) : t('craftsman.job.gone'), description: nameOf(job) }
    },
    setAvailable: (isAvailable) => setCraftsmanAvailable(client, userId, isAvailable),
    // A subscription may stop for a few minutes and go on by itself. Nobody is there to turn the sound on again.
    wantsSound: crafting.state !== 'off' || waitsForAnswer,
  })
  return (
    <ShiftContext
      value={{ userId, supportPhone, crafting, offers, jobs, isListening, isHearing: isSoundOn && isListening, isOffline: isOffline || isError, ...news }}
    >
      {children}
    </ShiftContext>
  )
}
