import { Button } from '@laffa/ui/components/button'
import { ChoiceList } from '@laffa/ui/components/choice-list'
import { FieldError } from '@laffa/ui/components/field-error'
import { Sheet } from '@laffa/ui/components/sheet'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import type { UseQueryResult } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CallLink } from '../../orders/call-link'

type Person = { id: string; name: string; phone: string | null }

type PickSheetProps<P extends Person> = {
  hint: string
  confirmLabel: string
  /** What they are read with, for the time until they are there. */
  query: Pick<UseQueryResult, 'data' | 'error' | 'isError' | 'isFetching' | 'refetch'>
  /** The best one first. */
  people: readonly P[]
  /** What somebody is doing now. */
  stateOf(person: P): string
  emptyText: string
  /** For a choice that is gone by now. */
  goneText: string
  /** Under all of them. */
  note?: string
  pending: boolean
  onAnswer(person: P): void
  onClose(): void
}

/** Drivers or craftsmen, one of whom gets the work. The admin calls one before they choose. Render it only while it is open. */
export function PickSheet<P extends Person>({ hint, confirmLabel, query, people, stateOf, emptyText, goneText, note, pending, onAnswer, onClose }: PickSheetProps<P>) {
  const { t } = useTranslation()
  // What the others do is read again and again, and nobody may change places under a thumb.
  const [places, setPlaces] = useState<string[]>([])
  const added = people.filter(({ id }) => !places.includes(id)).map(({ id }) => id)
  if (added.length > 0) setPlaces([...places, ...added])
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [isMissing, setIsMissing] = useState(false)
  // Gone if they were suspended in the meantime. Nobody takes their place without the admin.
  const chosen = people.find(({ id }) => id === (chosenId ?? places[0]))

  const close = () => {
    if (!pending) onClose()
  }
  return (
    <Sheet
      open
      onOpenChange={close}
      title={t('admin.orders.assignTitle')}
      hint={hint}
      // In sight under any number of them.
      footer={
        <div className="flex flex-col gap-2">
          {people.length > 0 && (
            <Button type="button" block loading={pending} onClick={() => (chosen ? onAnswer(chosen) : setIsMissing(true))}>
              {confirmLabel}
            </Button>
          )}
          <Button type="button" variant="ghost" block onClick={close}>
            {t('common.back')}
          </Button>
        </div>
      }
    >
      {people.length > 0 ? (
        <ChoiceList<string>
          label={t('admin.orders.assignTitle')}
          value={chosen?.id ?? null}
          onChange={setChosenId}
          rowClassName="py-2"
          options={people
            .toSorted((a, b) => places.indexOf(a.id) - places.indexOf(b.id))
            .map((person) => ({
              value: person.id,
              label: person.name,
              hint: stateOf(person),
              // Whom they call is whom they mean. A link does not press the row that it is in.
              extra: person.phone && (
                <CallLink phone={person.phone} label={t('admin.orders.callFor', { name: person.name })} text={t('admin.orders.call')} onPress={() => setChosenId(person.id)} />
              ),
            }))}
        />
      ) : query.data ? (
        <p className="py-4 text-center text-muted-foreground">{emptyText}</p>
      ) : query.isError ? (
        <LoadFailed error={query.error} isRetrying={query.isFetching} onRetry={() => void query.refetch()} />
      ) : (
        <Loading />
      )}
      {note && query.data !== undefined && <p className="text-hint text-muted-foreground">{note}</p>}
      {isMissing && !chosen && <FieldError id="pick-error">{goneText}</FieldError>}
    </Sheet>
  )
}
