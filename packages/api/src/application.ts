import { AppError, type Application, type PartnerRole } from '@laffa/shared'
import { queryOptions } from '@tanstack/react-query'

import { type LaffaClient, requireUser, send } from './client'

export type SentApplication = {
  /** True while an admin has not answered. */
  isWaiting: boolean
  rejectionReason: string | null
  values: Partial<Application>
}

/** The generated type says that every column has a value. A role fills only its own. */
type Loose<T> = { [K in keyof T]: T[K] | null }

// As a GET, because supabase-js sends only those again when the connection fails.
async function fetchMyApplication(client: LaffaClient): Promise<SentApplication | null> {
  const { data } = await send(client.rpc('my_partner_application', {}, { get: true }))
  const row: Loose<(typeof data)[number]> | undefined = data?.[0]
  if (!row) return null
  const values = {
    centerId: row.center_id,
    sectionId: row.section_id,
    zoneId: row.zone_id,
    storeName: row.store_name,
    storePhone: row.store_phone,
    storeAddress: row.store_address,
    tradeIds: row.trade_ids?.length ? row.trade_ids : null,
    frontPath: row.id_card_front_path,
    backPath: row.id_card_back_path,
    selfiePath: row.selfie_path,
    photoPath: row.photo_path,
  }
  return {
    isWaiting: row.reviewed_at === null,
    rejectionReason: row.rejection_reason,
    values: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null)),
  }
}

/** What a partner under review or rejected has sent, or null before the first time. */
export function myApplicationQuery(client: LaffaClient, userId: string) {
  return queryOptions({ queryKey: ['my-application', userId], queryFn: () => fetchMyApplication(client) })
}

/** `userId` is the user the form was opened for. Reload the application afterwards. */
export async function submitApplication(client: LaffaClient, userId: string, values: Application): Promise<void> {
  await requireUser(client, userId)
  try {
    await send(
      client.rpc('submit_partner_application', {
        p_center_id: values.centerId,
        p_section_id: values.sectionId,
        p_zone_id: values.zoneId,
        p_store_name: values.storeName,
        p_store_phone: values.storePhone,
        p_store_address: values.storeAddress,
        p_trade_ids: values.tradeIds,
        p_id_card_front_path: values.frontPath,
        p_id_card_back_path: values.backPath,
        p_selfie_path: values.selfiePath,
        p_photo_path: values.photoPath,
      }),
    )
  } catch (error) {
    // The answer to an earlier try may have been lost.
    if (!(error instanceof AppError && error.code === 'application_under_review')) throw error
  }
}

/** For somebody who chose the wrong work while registering. Reload the profile afterwards. */
export async function changePartnerRole(client: LaffaClient, userId: string, role: PartnerRole): Promise<void> {
  await requireUser(client, userId)
  await send(client.rpc('change_partner_role', { p_role: role }))
}
