import { zodResolver } from '@hookform/resolvers/zod'
import { PLACES_KEY } from '@laffa/api'
import { type Named, namesSchema } from '@laffa/shared'
import { toast } from '@laffa/ui/components/toaster'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { FormSheet } from '../../dashboard/form-sheet'
import { NameFields } from '../../dashboard/name-fields'
import { useChange } from '../../dashboard/use-change'

type NameSheetProps<T> = {
  title: string
  submitLabel: string
  /** The names now. Something new has none. */
  names?: Named
  save(names: Named): Promise<T>
  onSaved?(result: T): void
  onClose(): void
}

/** Names a governorate or a center. */
export function NameSheet<T>({ title, submitLabel, names, save, onSaved, onClose }: NameSheetProps<T>) {
  const { t } = useTranslation()
  const { register, handleSubmit, formState } = useForm<Named>({
    resolver: zodResolver(namesSchema),
    defaultValues: { nameAr: names?.nameAr ?? '', nameEn: names?.nameEn ?? '' },
  })
  const change = useChange(PLACES_KEY, save, { quiet: true })
  const submit = handleSubmit((values) =>
    change.mutate(values, {
      onSuccess(result) {
        toast.success(t('common.saved'))
        onClose()
        onSaved?.(result as T)
      },
    }),
  )
  return (
    <FormSheet
      title={title}
      submitLabel={submitLabel}
      pending={change.isPending}
      error={change.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void submit(event)}
      onClose={onClose}
    >
      <NameFields nameAr={register('nameAr')} nameEn={register('nameEn')} errors={formState.errors} />
    </FormSheet>
  )
}
