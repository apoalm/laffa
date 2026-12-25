import type { Address } from '@laffa/api'
import type { Cart } from '@laffa/shared'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { addressesQuery } from '@laffa/api'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { useCustomer } from '../account/use-customer'
import { readDraft, saveDraft } from '../address/address-draft'
import { newAddress, useAddressForm } from '../address/address-form'
import { useLabelKind } from '../address/address-text'
import { findPlace } from '../place/place'
import { usePlace } from '../place/use-place'

const NEW = 'new'

/** Who orders, and where it goes. */
export function useCheckout({ centerId }: NonNullable<Cart>) {
  const { t } = useTranslation()
  const { customer, isUnknown } = useCustomer()
  const { place, towns } = usePlace()
  const { center } = findPlace(towns.data, { centerId, zoneId: null })
  const headerZoneId = place?.centerId === centerId ? place.zoneId : null
  const userId = customer?.id ?? null

  const [draft] = useState(() => readDraft(userId))
  const fresh = newAddress(t('address.home'), headerZoneId, customer?.phone)
  const form = useAddressForm(draft ? { ...draft, phone: draft.phone || fresh.phone } : fresh)
  const formZoneId = useWatch({ control: form.control, name: 'zoneId' })
  // Null until they choose, then the id of an address or "new".
  const [choice, setChoice] = useState<string | null>(draft?.street ? NEW : null)

  const addresses = useQuery({ ...addressesQuery(useSupabase(), userId ?? ''), enabled: customer !== null })
  const saved = customer ? addresses.data : []
  const isUsable = ({ zone }: Address) => zone?.centerId === centerId
  const usable = saved?.filter(isUsable) ?? []
  // The one that was chosen may be gone, or its area may have closed.
  const address = choice === NEW ? undefined : (usable.find(({ id }) => id === choice) ?? usable[0])
  const isNew = saved !== undefined && !address

  useEffect(() => form.subscribe({ formState: { values: true }, callback: ({ values }) => saveDraft(userId, values) }), [form, userId])

  // Somebody who changes the area in the header means this order too.
  const lastHeaderZone = useRef(headerZoneId)
  useEffect(() => {
    if (lastHeaderZone.current === headerZoneId) return
    lastHeaderZone.current = headerZoneId
    if (headerZoneId !== null) form.setValue('zoneId', headerZoneId)
  }, [form, headerZoneId])

  const kindOf = useLabelKind()
  function chooseNew() {
    const kinds = saved?.map(({ label }) => kindOf(label)) ?? []
    // Two addresses with one name help nobody.
    if (!form.formState.isDirty && !draft && kinds.includes('home')) form.setValue('label', kinds.includes('work') ? '' : t('address.work'))
    setChoice(NEW)
  }

  return {
    customer,
    isUnknown,
    isOtherTown: place?.centerId !== centerId,
    center,
    towns,
    addresses,
    saved,
    isUsable,
    address,
    isNew,
    choose: setChoice,
    chooseNew,
    form,
    zoneId: address ? address.zoneId : isNew ? formZoneId : null,
  }
}

export type Checkout = ReturnType<typeof useCheckout>
