import { zodResolver } from '@hookform/resolvers/zod'
import type { PrescriptionRequest } from '@laffa/api'
import { type PrescriptionQuote, prescriptionQuoteSchema, priceText } from '@laffa/shared'
import { useEffect, useState } from 'react'
import { type Resolver, useForm } from 'react-hook-form'

import { type PrepTime, prepTimeOf } from '../orders/prep-time'

export type QuoteItemFields = { name: string; pieces: string; price: string; isAvailable: boolean }
export type QuoteFields = { items: QuoteItemFields[]; minutes: string; note: string }

export const newQuoteItem = (): QuoteItemFields => ({ name: '', pieces: '1', price: '', isAvailable: true })

type Draft = { fields: QuoteFields; time: PrepTime; /** The quote it corrects. Null for the first one. */ from: string | null }

function startOf({ items, prepMinutes, quotedAt }: PrescriptionRequest): Draft {
  if (quotedAt === null) return { fields: { items: [newQuoteItem()], minutes: '20', note: '' }, time: '20', from: null }
  return {
    fields: {
      items: items.map((item) => ({
        name: item.name, pieces: String(item.pieces), price: item.unitCents === null ? '' : priceText(item.unitCents), isAvailable: item.unitCents !== null,
      })),
      minutes: String(prepMinutes ?? 20),
      // The chat has room for words. A note from before it goes with the old quote.
      note: '',
    },
    time: prepTimeOf(prepMinutes ?? 20),
    from: quotedAt,
  }
}

/** What was written and not sent. Another order rings meanwhile, and the pharmacist goes and looks. */
const drafts = new Map<string, Draft>()

/** Render it anew for each quote that is corrected. */
export function useQuoteForm(request: PrescriptionRequest) {
  const { id, quotedAt } = request
  const [start] = useState(() => {
    const draft = drafts.get(id)
    // One that another device has corrected since is not theirs to correct any more.
    return draft?.from === quotedAt ? draft : startOf(request)
  })
  const [time, setTime] = useState(start.time)
  const form = useForm<QuoteFields, unknown, PrescriptionQuote>({
    resolver: zodResolver(prescriptionQuoteSchema) as unknown as Resolver<QuoteFields, unknown, PrescriptionQuote>,
    defaultValues: start.fields,
  })
  const { from } = start
  useEffect(
    () => form.subscribe({ formState: { values: true }, callback: ({ values }) => void drafts.set(id, { fields: structuredClone(values), time, from }) }),
    [form, id, time, from],
  )
  return {
    form,
    time,
    setTime(next: PrepTime) {
      setTime(next)
      form.setValue('minutes', next === 'other' ? '' : next, { shouldValidate: form.formState.isSubmitted && next !== 'other' })
      drafts.set(id, { fields: structuredClone(form.getValues()), time: next, from })
    },
    from,
    /** It was sent, or nobody wants it any more. */
    forget: () => void drafts.delete(id),
  }
}

export type QuoteForm = ReturnType<typeof useQuoteForm>
export const hasDraft = (id: string) => drafts.has(id)
