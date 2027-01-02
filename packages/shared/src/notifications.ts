import texts from '../../../supabase/functions/send-push/ar.json'
import { type PushDetails, render } from '../../../supabase/functions/send-push/render'
import { pathOf, tagOf } from '../../../supabase/functions/send-push/routes'
import type { AppRole } from './access'
import type { Locale } from './locale'

// What stands under the bell. The words and the pages are those of the notifications that devices get. They live with the
// edge function, which can read nothing outside of its folder, and everything else reads them through this file.

/** The values that the database lets out. */
export type NotificationDetails = PushDetails

type Told = { kind: string; subjectId: string | null; details: NotificationDetails }

// An offer has a list of its own, and who is turned down has no bell. private.keep_notification leaves out the same.
const ELSEWHERE: readonly string[] = ['order_offer', 'job_offer', 'account_rejected']
export const BELL_KINDS: readonly string[] = Object.keys(texts.kinds).filter((kind) => !ELSEWHERE.includes(kind))

export const notificationText = ({ kind, details }: Pick<Told, 'kind' | 'details'>, locale: Locale, now: number): { title: string; body: string } =>
  render({ kind, locale, details }, now)

/** The page that it opens. */
export const notificationPath = ({ kind, subjectId, details }: Told, role: AppRole): string => pathOf({ kind, role, subject_id: subjectId, details })

/** Whether the page of this order shows it by itself. The answer to a complaint is not read again there. */
export const isNewsOfOrder = ({ kind, subjectId }: Pick<Told, 'kind' | 'subjectId'>, orderId: string): boolean =>
  tagOf({ kind, role: '', subject_id: subjectId, details: {} }) === `order-${orderId}`

export type NotificationTone = 'good' | 'bad' | 'waiting' | 'plain'
export type NotificationSign =
  | 'receipt' | 'store' | 'bike' | 'check' | 'cross' | 'file' | 'message' | 'wrench' | 'wallet' | 'gift' | 'complaint' | 'clock' | 'bell'
type Look = { tone: NotificationTone; sign: NotificationSign }

const LOOKS: readonly (readonly [NotificationTone, NotificationSign, ...kinds: string[]])[] = [
  ['good', 'check', 'order_delivered', 'account_approved', 'rx_accepted', 'price_agreed'],
  ['good', 'wallet', 'topup_approved'],
  ['good', 'gift', 'reward'],
  [
    'bad', 'cross', 'order_rejected', 'order_failed', 'order_cancelled', 'order_called_off', 'order_gone', 'rx_rejected', 'job_gone', 'job_cancelled',
    'price_declined', 'topup_rejected', 'subscription_stopped',
  ],
  ['waiting', 'clock', 'stuck_answer', 'stuck_driver', 'stuck_craftsman', 'stuck_time', 'subscription_ending', 'subscription_short'],
  ['plain', 'receipt', 'order_new', 'order_given'],
  ['plain', 'store', 'order_accepted'],
  ['plain', 'bike', 'order_on_way'],
  ['plain', 'file', 'rx_new', 'rx_quote'],
  ['plain', 'message', 'rx_message', 'rx_reply'],
  ['plain', 'wrench', 'job_given', 'job_accepted', 'job_price', 'job_again'],
  ['plain', 'complaint', 'complaint_answered'],
]
const LOOK_OF = new Map(LOOKS.flatMap(([tone, sign, ...kinds]) => kinds.map((kind): [string, Look] => [kind, { tone, sign }])))

/** A page that is open for days may not know a new kind yet. */
export const notificationLook = (kind: string): Look => LOOK_OF.get(kind) ?? { tone: 'plain', sign: 'bell' }
