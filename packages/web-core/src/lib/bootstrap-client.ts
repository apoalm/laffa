import type { Locale } from '@laffa/shared'
import { type QueryClient, queryOptions } from '@tanstack/react-query'

import { type Bootstrap, isAccountUnknown, mergeBootstrap } from './bootstrap'
import { limitedCall } from './limited-call'

// The only module that writes the page data in the browser. Answers can arrive in any order, so:
// - an answer asked for before a sign-in or sign-out is dropped;
// - the language chosen during this visit wins over every answer, as its cookie does on the server;
// - an answer that failed in part only adds to what is known.

const BOOTSTRAP_KEY = ['bootstrap']

/** Tells a new query client how this site asks its server. Both queries below use it. */
export function provideBootstrap(
  queryClient: QueryClient,
  getBootstrap: (options: { signal: AbortSignal }) => Promise<Bootstrap>,
) {
  queryClient.setQueryDefaults(BOOTSTRAP_KEY, {
    queryFn: ({ signal }) => limitedCall((limited) => getBootstrap({ signal: limited }), signal),
  })
}

/** Fetched once by the server and kept in the browser. */
export const bootstrapQuery = queryOptions<Bootstrap>({
  queryKey: BOOTSTRAP_KEY,
  staleTime: Infinity,
  gcTime: Infinity,
})

/** Every later request. It has its own key, so that its answer goes through the rules above. */
const requestQuery = queryOptions<Bootstrap>({
  queryKey: [...BOOTSTRAP_KEY, 'request'],
  staleTime: 0,
  gcTime: 0,
})

/** `session` counts the sign-ins and sign-outs. */
type Visit = { session: number; chosenLocale?: Locale }
const visits = new WeakMap<QueryClient, Visit>()

function visitOf(queryClient: QueryClient): Visit {
  let visit = visits.get(queryClient)
  if (!visit) visits.set(queryClient, (visit = { session: 0 }))
  return visit
}

const read = (queryClient: QueryClient) => queryClient.getQueryData(bootstrapQuery.queryKey)

function write(queryClient: QueryClient, next: Bootstrap) {
  const locale = visitOf(queryClient).chosenLocale ?? next.locale
  queryClient.setQueryData(bootstrapQuery.queryKey, { ...next, locale })
}

/** Aborts the running request, so that it cannot set a session cookie later, and drops its answer. */
export function dropBootstrapRequests(queryClient: QueryClient): Promise<void> {
  visitOf(queryClient).session += 1
  return queryClient.cancelQueries({ queryKey: BOOTSTRAP_KEY })
}

/** The answer, "failed", or "dropped" if there was a sign-in or a sign-out meanwhile. */
async function ask(queryClient: QueryClient): Promise<Bootstrap | 'failed' | 'dropped'> {
  const visit = visitOf(queryClient)
  const { session } = visit
  const answer = await queryClient.fetchQuery(requestQuery).catch(() => 'failed' as const)
  return visit.session === session ? answer : 'dropped'
}

/**
 * Call it after a sign-in. Never rejects, and returns the page data as it now stands. If the account does
 * not load, the profile is the last one known, and the recovery goes on asking.
 */
export async function refreshBootstrap(queryClient: QueryClient): Promise<Bootstrap | undefined> {
  await dropBootstrapRequests(queryClient)
  const answer = await ask(queryClient)
  const current = read(queryClient)
  if (answer !== 'dropped') {
    const old = current && { ...current, profileKnown: false }
    const next = answer === 'failed' ? old : old ? mergeBootstrap(old, answer) : answer
    if (next) write(queryClient, next)
  }
  return read(queryClient)
}

/**
 * Call it once the sign-out settles. It asks nothing: whoever signed out is a guest. Pass true if
 * somebody else signed in instead: until their profile loads, it is only unknown. What the last account
 * had loaded goes too, so that the next one never sees it.
 */
export function forgetProfile(queryClient: QueryClient, someoneElse = false) {
  void dropBootstrapRequests(queryClient)
  queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== BOOTSTRAP_KEY[0] })
  const current = read(queryClient)
  if (current) write(queryClient, { ...current, profile: null, profileKnown: !someoneElse })
}

/** Call it once the choice is saved. */
export function changeCachedLocale(queryClient: QueryClient, locale: Locale) {
  visitOf(queryClient).chosenLocale = locale
  const current = read(queryClient)
  if (current) write(queryClient, current)
}

const isComplete = (page: Bootstrap | undefined) => !page || (page.settingsKnown && page.profileKnown)

/** Asks once more if a part of the page data is missing. Never rejects. True if the page must change. */
export async function recoverBootstrap(queryClient: QueryClient): Promise<boolean> {
  if (isComplete(read(queryClient))) return false
  const answer = await ask(queryClient)
  const current = read(queryClient)
  if (typeof answer === 'string' || !current || isComplete(current)) return false

  const merged = mergeBootstrap(current, answer)
  write(queryClient, merged)
  // Equal parts keep their identity in the cache, so a profile that did not change compares equal.
  const written = read(queryClient)
  return (
    isAccountUnknown(current) !== isAccountUnknown(merged) ||
    (['locale', 'supportPhone', 'profile'] as const).some((part) => written?.[part] !== current[part])
  )
}
