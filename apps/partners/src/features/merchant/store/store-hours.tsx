import { zodResolver } from '@hookform/resolvers/zod'
import { MY_STORE_KEY, type MyStore, saveStoreHours } from '@laffa/api'
import { type DayHours, formatTime, storeHoursSchema, WEEK } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { FieldError } from '@laffa/ui/components/field-error'
import { Input } from '@laffa/ui/components/input'
import { Switch } from '@laffa/ui/components/switch'
import { toast } from '@laffa/ui/components/toaster'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Copy } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { showFirstError } from '../../../lib/show-first-error'
import { useChange } from '../../dashboard/use-change'
import { useUnsaved } from '../../dashboard/use-unsaved'
import { useMyStore } from '../shell/my-store'
import { SAVE_FORM, SaveBar } from './save-bar'

type Fields = z.input<typeof storeHoursSchema>

/** For a day that opens for the first time. */
const USUAL = { opensAt: '13:00', closesAt: '00:00' }

const valuesOf = ({ hours }: MyStore): Fields => ({
  days: WEEK.map((weekday) => {
    const day = hours.find((one) => one.weekday === weekday)
    return { weekday, isOpen: Boolean(day), opensAt: day?.opensAt ?? USUAL.opensAt, closesAt: day?.closesAt ?? USUAL.closesAt }
  }),
})

export function StoreHours() {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  const store = useMyStore()
  const { control, register, setValue, getValues, reset, handleSubmit, formState } = useForm<Fields, unknown, DayHours[]>({
    resolver: zodResolver(storeHoursSchema),
    shouldFocusError: false,
    defaultValues: valuesOf(store),
  })
  const days = useWatch({ control, name: 'days' })
  const unsaved = useUnsaved(formState.isDirty)
  const save = useChange(MY_STORE_KEY, (hours: DayHours[]) => saveStoreHours(client, hours))
  const submit = handleSubmit(
    (hours) =>
      save.mutate(hours, {
        onSuccess() {
          reset(getValues())
          toast.success(t('common.saved'))
        },
      }),
    showFirstError,
  )
  const first = days.find((day) => day.isOpen)
  const nameOf = (weekday: number) => t(`days.${weekday as (typeof WEEK)[number]}`)

  return (
    <form
      method="post"
      noValidate
      className={SAVE_FORM}
      onSubmit={(event) => {
        event.preventDefault()
        if (!save.isPending) void submit(event)
      }}
    >
      <fieldset disabled={save.isPending} className="contents">
        <Card className="py-1">
          <ul className="divide-y divide-sand-200">
            {days.map(({ weekday, isOpen, opensAt, closesAt }, index) => {
              const day = nameOf(weekday)
              const errors = formState.errors.days?.[index]
              const isWrong = Boolean(errors?.opensAt ?? errors?.closesAt)
              const time = formatTime(closesAt, locale)
              const note =
                !isOpen || !opensAt || !closesAt
                  ? null
                  : opensAt === closesAt
                    ? t('merchant.store.allDay', { day })
                    : // Closing at midnight needs no explanation.
                      closesAt < opensAt && closesAt !== '00:00'
                      ? t('merchant.store.nextDay', { day, time })
                      : null
              return (
                <li key={weekday} className="py-2">
                  {/* A phone has no room for the times beside the day. */}
                  <div className="grid min-h-12 grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 lg:grid-cols-[4.5rem_auto_1fr]">
                    <p aria-hidden className="text-small font-extrabold">
                      {day}
                      {!isOpen && <span className="ms-2 font-normal text-muted-foreground lg:hidden">{t('merchant.store.dayOff')}</span>}
                    </p>
                    <Switch
                      checked={isOpen}
                      onCheckedChange={(next) =>
                        setValue(`days.${index}.isOpen`, next, { shouldDirty: true, shouldValidate: formState.isSubmitted })
                      }
                      label={t('merchant.store.dayOpen', { day })}
                    />
                    {isOpen ? (
                      <div className="grid grid-cols-2 gap-2 max-lg:col-span-2">
                        {(['opensAt', 'closesAt'] as const).map((part) => (
                          <Input
                            key={part}
                            type="time"
                            dir="ltr"
                            aria-label={t(part === 'opensAt' ? 'merchant.store.opens' : 'merchant.store.closes', { day })}
                            aria-invalid={errors?.[part] ? true : undefined}
                            className="min-w-0 px-3"
                            {...register(`days.${index}.${part}`)}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="text-muted-foreground max-lg:sr-only">{t('merchant.store.dayOff')}</p>
                    )}
                  </div>
                  {isWrong ? (
                    <FieldError id={`day-${weekday}-error`}>{t('errors.hours_invalid')}</FieldError>
                  ) : (
                    note && <p className="text-hint text-muted-foreground">{note}</p>
                  )}
                </li>
              )
            })}
          </ul>
          {first && (
            <Button
              type="button"
              variant="ghost"
              className="px-0 text-small text-orange-700"
              onClick={() =>
                setValue(
                  'days',
                  days.map((day) => ({ ...first, weekday: day.weekday })),
                  { shouldDirty: true, shouldValidate: formState.isSubmitted },
                )
              }
            >
              <Copy aria-hidden className="size-4" />
              {t('merchant.store.copy', { day: nameOf(first.weekday) })}
            </Button>
          )}
        </Card>
      </fieldset>
      <SaveBar pending={save.isPending} />
      {unsaved.sheet}
    </form>
  )
}
