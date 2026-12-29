import { CHAT_KEY, type ChatAuthor, prescriptionChatQuery, readChat, sendChatMessage } from '@laffa/api'
import { AppError, type AppErrorCode } from '@laffa/shared'
import { type QueryKey, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'

import { newId } from './new-id'
import { usePhotoUpload } from './use-photo-upload'
import { useSupabase } from './use-supabase'

/** The database refuses a longer one. */
export const MAX_MESSAGE = 1000

/** A message that is not in the chat yet, as far as this page knows. */
export type Outgoing = { id: string; body: string | null; photo: string | null; isFailed: boolean; at: string; /** The newest thing on the page when it was written. */ seenAt: string | null }
type Box = { draft: string; /** One that is uploaded, and goes with the next message. */ photo: string | null; outgoing: readonly Outgoing[]; problem: AppErrorCode | null }

const EMPTY: Box = { draft: '', photo: null, outgoing: [], problem: null }
/** What was written and not sent, by chat. It outlives the page: somebody looks at another order, and comes back. */
const boxes = new Map<string, Box>()
const listeners = new Set<() => void>()
function change(id: string, next: (box: Box) => Partial<Box>) {
  const box = boxes.get(id) ?? EMPTY
  boxes.set(id, { ...box, ...next(box) })
  listeners.forEach((listener) => listener())
}
/** For tests, which share the memory of one page. */
export function forgetMessages() {
  boxes.clear()
  listeners.forEach((listener) => listener())
}
const listen = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener))

const onVisibility = (listener: () => void) => {
  document.addEventListener('visibilitychange', listener)
  return () => document.removeEventListener('visibilitychange', listener)
}
const usePageIsSeen = () => useSyncExternalStore(onVisibility, () => document.visibilityState === 'visible', () => false)

/** Sending it once more could not help. What was written goes back into the field. */
const FINAL: readonly AppErrorCode[] = ['contact_not_allowed', 'chat_closed', 'too_many_messages', 'too_many_photos', 'text_too_long', 'message_empty', 'prescription_missing', 'prescription_not_found', 'not_allowed']

type Options = {
  /** Under the id of its order as well. */
  requestId: string
  /** Null for an admin, who only reads. */
  me: ChatAuthor | null
  /** False for an order that has no chat. */
  isOn: boolean
  /** The chat is in sight, and not behind another tab of the page. */
  isVisible: boolean
  /** What the other side wrote, as the order says it. */
  unread: number
  /** What the page knows of the order: see `chatVersion`. Null until it was read. */
  version: string | null
  /** What says so, and is read again when that changes. */
  keys: readonly QueryKey[]
}

/** One chat about a prescription: what was said, and what is being said. */
export function useChat({ requestId, me, isOn, isVisible, unread, version, keys }: Options) {
  const client = useSupabase()
  const queryClient = useQueryClient()
  const query = useQuery({ ...prescriptionChatQuery(client, requestId), enabled: isOn })
  const box = useSyncExternalStore(listen, () => boxes.get(requestId) ?? EMPTY, () => EMPTY)
  const { photo } = box
  const setPhoto = (path: string | null) => change(requestId, () => ({ photo: path }))
  const attachment = usePhotoUpload({ kinds: ['prescription'], hasPaths: false, onChange: (paths) => setPhoto(paths?.[0] ?? null) })
  const field = useRef<HTMLTextAreaElement>(null)
  const isSeen = usePageIsSeen() && isVisible
  const chat = query.data

  const readAgain = useCallback(
    () => Promise.all([[...CHAT_KEY, requestId], ...keys].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
    // The keys are the same ones all along.
    [queryClient, requestId],
  )

  // The two are read apart. When they disagree, one of them is old: both are read again at once, and once for each disagreement.
  const disagreement = chat && version !== null && chat.version !== version ? `${chat.version}, ${version}` : null
  const settled = useRef<string | null>(null)
  useEffect(() => {
    if (disagreement !== null && settled.current !== disagreement) void readAgain()
    settled.current = disagreement
  }, [disagreement, readAgain])

  // Only what is on the page counts as seen.
  const lastRead = useRef<string | null>(null)
  const isUpToDate = chat !== undefined && !query.isFetching
  const seen = chat?.entries.at(-1)?.at ?? null
  useEffect(() => {
    if (me === null || !isOn || !isSeen || !isUpToDate || unread === 0) return
    // The next answer says it again if this one gets lost.
    // The order may take longer than the chat to say that it was heard.
    if (seen === null || lastRead.current === seen) return
    lastRead.current = seen
    readChat(client, requestId, seen).then(readAgain, () => {
      lastRead.current = null
    })
  }, [client, me, isOn, isSeen, isUpToDate, unread, requestId, readAgain, seen, query.dataUpdatedAt])

  async function deliver({ id, body, photo: path, seenAt }: Outgoing) {
    try {
      await sendChatMessage(client, { requestId, messageId: id, body, photo: path, seen: seenAt })
      // It stays on the page until the chat has it: this read may fail, and nobody should write it again.
      await readAgain()
    } catch (error) {
      const code = error instanceof AppError ? error.code : 'unknown'
      if (!FINAL.includes(code)) {
        return change(requestId, ({ outgoing }) => ({ outgoing: outgoing.map((one) => (one.id === id ? { ...one, isFailed: true } : one)) }))
      }
      change(requestId, ({ outgoing, draft, photo: next }) => ({
        outgoing: outgoing.filter((one) => one.id !== id), problem: code, photo: next ?? path, draft: [body, draft].filter(Boolean).join('\n').slice(0, MAX_MESSAGE),
      }))
      if (code !== 'contact_not_allowed') await readAgain()
    }
  }

  const arrived = box.outgoing.filter(({ id }) => chat?.entries.some(({ key }) => key === id)).map(({ id }) => id).join(' ')
  useEffect(() => {
    if (arrived) change(requestId, ({ outgoing }) => ({ outgoing: outgoing.filter(({ id }) => !arrived.includes(id)) }))
  }, [arrived, requestId])
  /** Without those that are in the chat by now. */
  const outgoing = box.outgoing.filter(({ id }) => !arrived.includes(id))

  const body = box.draft.trim() || null
  const isAttaching = attachment.status === 'running' || attachment.status === 'failed'
  return {
    id: requestId,
    me,
    /** The time of the newest thing in it. */
    seen,
    /** Where it is written. */
    field,
    chat,
    error: query.error,
    isRetrying: query.isFetching,
    onRetry: () => void query.refetch(),
    outgoing,
    draft: box.draft,
    setDraft: (draft: string) => change(requestId, () => ({ draft, problem: null })),
    problem: box.problem,
    attachment,
    /** It came back with a message that was refused, or somebody left the page and returned. */
    hasOldPhoto: photo !== null && attachment.status === 'empty',
    dropPhoto: () => setPhoto(null),
    photosLeft: me === null ? 0 : (chat?.photosLeft[me] ?? 0) - outgoing.filter((one) => one.photo !== null).length,
    canSend: !isAttaching && (body !== null || photo !== null),
    send() {
      if (isAttaching || (body === null && photo === null)) return
      const message: Outgoing = { id: newId(), body, photo, isFailed: false, at: new Date().toISOString(), seenAt: isVisible ? seen : null }
      if (photo !== null) attachment.remove()
      change(requestId, ({ outgoing: others }) => ({ draft: '', photo: null, problem: null, outgoing: [...others, message] }))
      void deliver(message)
    },
    retry(id: string) {
      const message = box.outgoing.find((one) => one.id === id)
      if (!message?.isFailed) return
      change(requestId, ({ outgoing }) => ({ outgoing: outgoing.map((one) => (one.id === id ? { ...one, isFailed: false } : one)) }))
      void deliver(message)
    },
  }
}

export type ChatState = ReturnType<typeof useChat>
