import { Badge } from '@laffa/ui/components/badge'
import { Button } from '@laffa/ui/components/button'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { Switch } from '@laffa/ui/components/switch'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { type Control, Controller, useFieldArray, type UseFormRegister, useFormState, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { EditButton } from '../../dashboard/edit-button'
import { GroupSheet } from './group-sheet'
import { type GroupFields, type ItemFields, newOption } from './item-values'

type OptionGroupProps = {
  index: number
  // The item is saved with other values than its fields have.
  control: Control<ItemFields, unknown, never>
  register: UseFormRegister<ItemFields>
  onChange(group: GroupFields): void
  onDelete(): void
}

/** One group of choices of an item, with its options in their order. */
export function OptionGroup({ index, control, register, onChange, onDelete }: OptionGroupProps) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const [isEditing, setIsEditing] = useState(false)
  const group = useWatch({ control, name: `groups.${index}` })
  const isByWeight = useWatch({ control, name: 'unit' }) === 'kg'
  const options = useFieldArray({ control, name: `groups.${index}.options`, keyName: 'key' })
  const errors = useFormState({ control }).errors.groups?.[index]
  const missing = fieldError(errors?.options?.root ?? (errors?.options as { message?: string } | undefined as never))
  const unit = t(isByWeight ? 'merchant.items.priceUnitKg' : 'common.currency')
  const name = group.isRequired ? group.name : t('merchant.items.groupUpTo', { name: group.name, count: Number(group.max) || 1 })
  return (
    <section aria-label={group.name} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 font-extrabold wrap-anywhere">
          <bdi>{name}</bdi>
        </h3>
        {group.isRequired && <Badge variant="rx">{t('common.required')}</Badge>}
        {!group.isRequired && <Badge variant="closed">{t('common.optional')}</Badge>}
        <EditButton name={group.name} onClick={() => setIsEditing(true)} />
      </div>
      <ul className="flex flex-col gap-2">
        {options.fields.map((option, place) => {
          const path = `groups.${index}.options.${place}` as const
          const wrong = errors?.options?.[place]
          const optionName = group.options[place]?.name || t('merchant.items.optionName')
          const message = fieldError(wrong?.name ?? wrong?.price ?? wrong?.nameEn)
          return (
            <li key={option.key}>
              <div className="grid grid-cols-[minmax(0,1fr)_5.25rem_auto_auto] items-center gap-1.5 lg:grid-cols-[minmax(0,1fr)_7rem_auto_auto] lg:gap-2">
                <Input
                  autoComplete="off"
                  aria-label={t('merchant.items.optionName')}
                  aria-invalid={wrong?.name ? true : undefined}
                  className="min-w-0 px-3"
                  {...register(`${path}.name`)}
                />
                <UnitInput
                  unit={isByWeight ? '' : unit}
                  aria-label={t('merchant.items.optionPrice')}
                  aria-invalid={wrong?.price ? true : undefined}
                  className="min-w-0 pe-2 [&>input]:ps-3 [&>input]:pe-1"
                  {...register(`${path}.price`)}
                />
                <Controller
                  control={control}
                  name={`${path}.isAvailable`}
                  render={({ field }) => (
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      label={t('merchant.items.availableFor', { name: optionName })}
                    />
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('upload.remove', { name: optionName })}
                  onClick={() => options.remove(place)}
                  className="-me-2 -ms-1 text-muted-foreground"
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              {isByWeight && <p className="text-hint text-muted-foreground">{unit}</p>}
              {message && <FieldError id={`${option.key}-error`}>{message}</FieldError>}
            </li>
          )
        })}
      </ul>
      {missing && <FieldError id={`group-${index}-error`}>{missing}</FieldError>}
      <Button
        type="button"
        variant="ghost"
        onClick={() => options.append(newOption(), { focusName: `groups.${index}.options.${options.fields.length}.name` })}
        className="min-h-11 self-start px-0 text-small text-orange-700"
      >
        <Plus aria-hidden className="size-4" />
        {t('merchant.items.addOption')}
      </Button>
      {isEditing && (
        <GroupSheet
          group={group}
          onDone={(next) => {
            onChange(next)
            setIsEditing(false)
          }}
          onDelete={() => {
            setIsEditing(false)
            onDelete()
          }}
          onClose={() => setIsEditing(false)}
        />
      )}
    </section>
  )
}
