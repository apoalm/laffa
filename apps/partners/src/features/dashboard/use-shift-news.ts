import { toast } from '@laffa/ui/components/toaster'
import type { QueryKey } from '@tanstack/react-query'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'

import { isRefused } from './read-now'
import { useChange } from './use-change'
import { useSound } from './use-sound'

type News = { title: string; description?: string }

type ShiftNewsOptions<Job extends { id: string }> = {
  /** The key of everything that a change of the shift may change. */
  queryKey: QueryKey
  /** What can be taken. Undefined until it is read once. Keep it the same while nothing changes. */
  offerIds: readonly string[] | undefined
  /** The same, as it was read last. The page may not be drawn with it yet. */
  readOfferIds(): readonly string[] | undefined
  /** What is with them. */
  jobs: Job[]
  /** When the jobs were read. */
  readAt: number
  /** An admin gave it to them, and they did not go for it yet. */
  isGiven(job: Job): boolean
  /** It may leave without a word. */
  endsQuietly?(job: Job): boolean
  /** They wait for this change of a job. */
  isAnswer?(before: Job, after: Job): boolean
  /** What to say about a job that left, or null if they know why. Throws if nobody could be asked. */
  explain(job: Job): Promise<News | null>
  setAvailable(isAvailable: boolean): Promise<void>
  /** Something may come that they want to hear. The sound ends with it, and the screen may sleep again. */
  wantsSound: boolean
}

export type ShiftNews<Job> = {
  /** The browser lets the page be heard. */
  isSoundOn: boolean
  isChanging: boolean
  /** What an admin gave them and they did not open yet. */
  given: Job[]
  /** They opened a job. */
  see(id: string): void
  /** Makes them available, with the sound. Call it from a press. */
  start(): Promise<void>
  stop(): void
  /** Only the sound, after a reload. Call it from a press. */
  hear(): Promise<void>
}

/** The sound of a dashboard whose owner goes to people: it plays once when something new can be taken, or when a job changes or leaves. */
export function useShiftNews<Job extends { id: string }>({
  queryKey, offerIds, readOfferIds, jobs, readAt, isGiven, endsQuietly, isAnswer, explain, setAvailable, wantsSound,
}: ShiftNewsOptions<Job>): ShiftNews<Job> {
  const sound = useSound()
  const { chime } = sound

  // What waited already when they start is not new.
  const isStarting = useRef(false)
  const knownOffers = useRef<ReadonlySet<string> | null>(null)
  useEffect(() => {
    if (!offerIds) return
    const before = knownOffers.current
    knownOffers.current = new Set(offerIds)
    if (before && !isStarting.current && offerIds.some((id) => !before.has(id))) chime()
  }, [offerIds, chime])

  /** Those that left their hands, until it is known why. */
  const unexplained = useRef(new Map<string, Job>())
  const sayWhy = useEffectEvent(async (job: Job) => {
    unexplained.current.delete(job.id)
    try {
      const news = await explain(job)
      if (!news) return
      chime()
      toast.error(news.title, { description: news.description })
    } catch (error) {
      // Not being able to ask is no answer: it asks again when the jobs are read the next time.
      if (!isRefused(error)) unexplained.current.set(job.id, job)
    }
  })
  const compare = useEffectEvent((before: Job[]) => {
    for (const job of before) if (!endsQuietly?.(job) && !jobs.some(({ id }) => id === job.id)) unexplained.current.set(job.id, job)
    for (const job of jobs) unexplained.current.delete(job.id)
    for (const job of [...unexplained.current.values()]) void sayWhy(job)
    const isNews = (job: Job) => {
      const old = before.find(({ id }) => id === job.id)
      return old ? isAnswer?.(old, job) : isGiven(job)
    }
    if (jobs.some(isNews)) chime()
  })
  const knownJobs = useRef(jobs)
  useEffect(() => {
    const before = knownJobs.current
    knownJobs.current = jobs
    compare(before)
    // The list may be the same as before when it is read again, and then it is time to ask again.
  }, [jobs, readAt])

  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set())
  const see = useCallback((id: string) => setSeen((before) => (before.has(id) ? before : new Set(before).add(id))), [])
  const given = jobs.filter((job) => isGiven(job) && !seen.has(job.id))

  // Only when it changes: the sound of somebody who starts is on before the page knows that they are available.
  const stopSound = useEffectEvent(() => sound.stop())
  useEffect(() => {
    if (!wantsSound) stopSound()
  }, [wantsSound])

  const { mutate, mutateAsync, isPending } = useChange(queryKey, setAvailable)
  return {
    isSoundOn: sound.isOn,
    isChanging: isPending,
    given,
    see,
    async start() {
      isStarting.current = true
      // Both at once: the browser allows a sound only right after the press.
      const [change] = await Promise.allSettled([mutateAsync(true), sound.start()])
      // The page draws them later, and they are old by then.
      knownOffers.current = new Set(readOfferIds())
      isStarting.current = false
      if (change.status === 'rejected' && !wantsSound) sound.stop()
    },
    stop: () => mutate(false),
    async hear() {
      await sound.start()
    },
  }
}
