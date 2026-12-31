import { type Reply, type Request } from '../../test-kit'

// A request for a craftsman in the database, as its customer reads it. The tests of the pages share it.

export type Status = 'pending' | 'accepted' | 'quoted' | 'approved' | 'completed' | 'rejected_after_quote' | 'cancelled'
export const ID = '00000000-0000-4000-f000-000000000001'
/** It is three in the afternoon. */
export const at = (time: string) => `2026-12-24T${time}:00+02:00`
const WAY: Status[] = ['pending', 'accepted', 'quoted', 'approved', 'completed']
const TIMES = ['14:50', '14:52', '14:54', '14:56', '14:58']

type Change = [to: Status, time: string, by?: string]
/** The changes of a request, each from the one before it. */
export const history = (...changes: Change[]) =>
  changes.map(([to_status, time, actor_id = 'other'], index) => ({
    id: index + 1, from_status: changes[index - 1]?.[0] ?? null, to_status, created_at: at(time), actor_id: index === 0 ? 'user-1' : actor_id,
  }))

/** On its usual way to this status. */
export function service(status: Status, more: object = {}) {
  const ends = status === 'rejected_after_quote' ? WAY.slice(0, 3) : status === 'cancelled' ? WAY.slice(0, 1) : WAY.slice(0, WAY.indexOf(status))
  const way = [...ends, status]
  const hasPrice = ['quoted', 'approved', 'completed', 'rejected_after_quote'].includes(status)
  const hasCraftsman = hasPrice || status === 'accepted'
  return {
    id: ID, number: 1042, status, timing: 'scheduled', scheduled_on: '2026-12-25', scheduled_period: 'afternoon', created_at: at('14:50'),
    trade_name_ar: 'سباك', trade_name_en: 'Plumber', zone_name_ar: 'الحمراء', zone_name_en: 'El Hamra', trade: { icon: 'droplet' },
    trade_id: 1, center_id: 7, customer_id: 'user-1', description: 'حنفية المطبخ بتنقط',
    quote_cents: hasPrice ? 35_000 : null, quote_note: hasPrice ? 'تغيير الخلاط كله' : null, quoted_at: hasPrice ? at('14:54') : null,
    craftsman_id: hasCraftsman ? 'm-1' : null, craftsman_name: hasCraftsman ? 'محمد عبد الرحيم' : null,
    craftsman_phone: hasCraftsman && status !== 'rejected_after_quote' ? '+201000000007' : null,
    craftsman: hasCraftsman ? { photo_path: null, rating_avg: 4.9, rating_count: 86, completed_jobs: 128 } : null,
    contact: { address_label: 'البيت', street: 'شارع المدارس', landmark: null, floor: '3' }, photos: [{ photo_path: 'service_photo/1.webp' }],
    history: history(...way.map((one, index): Change => [one, TIMES[index]!])),
    quotes: hasPrice ? [{ id: 1, quote_cents: 35_000 }] : [], review: null, complaints: [], ...more,
  }
}
export type ServiceRow = ReturnType<typeof service>

/** What the data API answers for these rows, in lists and one by one. */
export const servicesOf = (rows: () => readonly ServiceRow[]) => ({ query }: Request): Reply => ({
  body: query.id ? rows().filter(({ id }) => query.id === `eq.${id}`) : rows().filter(({ status }) => query.status?.includes(status)),
})
