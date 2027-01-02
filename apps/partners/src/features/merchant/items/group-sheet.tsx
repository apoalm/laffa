import { zodResolver } from '@hookform/resolvers/zod'
import { optionGroupSchema } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { Sheet } from '@laffa/ui/components/sheet'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { Labelled } from '../../dashboard/form-parts'
import { useUnsaved } from '../../dashboard/use-unsaved'
import type { GroupFields } from './item-values'

type GroupSheetProps = {
  /** Without a name it is new. */
  group: GroupFields
  onDone(group: GroupFields): void
  /** Missing for a new group. */
  onDelete?(): void
  onClose(): void
}

/** The name of a group, how many of its options a customer may take, and the English names of all of them. */
export function GroupSheet({ group, onDone, onDelete, onClose }: GroupSheetProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [english, setEnglish] = useState(() => group.options.map((option) => option.nameEn))
  const [isAsking, setIsAsking] = useState(false)
  const { control, register, setValue, handleSubmit, formState } = useForm({
    resolver: zodResolver(optionGroupSchema),
    defaultValues: { name: group.name, nameEn: group.nameEn, isRequired: group.isRequired, max: group.max },
  })
  const isRequired = useWatch({ control, name: 'isRequired' })
  const isDirty = formState.isDirty || group.options.some((option, index) => option.nameEn !== english[index])
  const unsaved = useUnsaved(isDirty)
  const close = () => (isDirty ? setIsAsking(true) : onClose())
  const submit = handleSubmit((values) =>
    onDone({
      ...group,
      name: values.name,
      nameEn: values.nameEn.trim(),
      isRequired: values.isRequired,
      max: values.max,
      options: group.options.map((option, index) => ({ ...option, nameEn: english[index] ?? '' })),
    }),
  )
  return (
    <Sheet open onOpenChange={close} title={t('merchant.items.group')}>
      <form
        method="post"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          // The item is a form too, and this one is drawn inside it.
          event.stopPropagation()
          void submit(event)
        }}
      >
        <Field label={t('merchant.items.name')} error={fieldError(formState.errors.name)}>
          <Input autoComplete="off" {...register('name')} />
        </Field>
        <Field label={t('merchant.items.nameEn')} optionalLabel={t('common.optional')} error={fieldError(formState.errors.nameEn)}>
          <Input autoComplete="off" {...register('nameEn')} />
        </Field>
        <Labelled label={t('merchant.items.mustChoose')}>
          <ChoiceRow
            look="segmented"
            label={t('merchant.items.mustChoose')}
            value={isRequired ? 'yes' : 'no'}
            options={[
              { value: 'yes', label: t('merchant.items.requiredOne') },
              { value: 'no', label: t('merchant.items.optionalMany') },
            ]}
            onChange={(next) => setValue('isRequired', next === 'yes', { shouldDirty: true })}
          />
        </Labelled>
        {!isRequired && (
          <Field label={t('merchant.items.upTo')} error={fieldError(formState.errors.max)}>
            <UnitInput unit={t('merchant.items.choicesUnit')} inputMode="numeric" {...register('max')} />
          </Field>
        )}
        {group.options.map(
          (option, index) =>
            option.name.trim() && (
              <Field key={option.id ?? index} label={`${option.name}: ${t('merchant.items.nameEn')}`} optionalLabel={t('common.optional')}>
                <Input
                  autoComplete="off"
                  maxLength={60}
                  value={english[index]}
                  onChange={(event) => setEnglish(english.with(index, event.target.value))}
                />
              </Field>
            ),
        )}
        <div className="flex flex-col gap-2">
          <Button type="submit" block>
            {t('merchant.items.done')}
          </Button>
          {onDelete ? (
            <Button type="button" variant="outline" block onClick={onDelete} className="text-danger">
              {t('merchant.items.deleteGroup')}
            </Button>
          ) : (
            <Button type="button" variant="ghost" block onClick={close}>
              {t('common.back')}
            </Button>
          )}
        </div>
      </form>
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t('dashboard.unsavedTitle')}
        hint={t('dashboard.unsavedBody')}
        confirmLabel={t('dashboard.leave')}
        cancelLabel={t('dashboard.stay')}
        danger
        onConfirm={onClose}
      />
      {unsaved.sheet}
    </Sheet>
  )
}
