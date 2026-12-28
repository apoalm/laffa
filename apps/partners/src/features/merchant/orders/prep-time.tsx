import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { UnitInput } from '@laffa/ui/components/unit-input'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

const TIMES = ['10', '15', '20', '30', '45', '60'] as const
export type PrepTime = (typeof TIMES)[number] | 'other'

export const prepTimeOf = (minutes: number): PrepTime => TIMES.find((time) => Number(time) === minutes) ?? 'other'

type PrepTimeChoiceProps = {
  value: PrepTime
  onChange(value: PrepTime): void
  /** What is wrong with a time of their own. */
  error?: string
  /** The field for it. */
  input: Partial<ComponentProps<'input'>>
}

/** How long something takes to prepare. */
export function PrepTimeChoice({ value, onChange, error, input }: PrepTimeChoiceProps) {
  const { t } = useTranslation()
  return (
    <>
      <ChoiceRow<PrepTime>
        look="chips"
        label={t('merchant.orders.prepTitle')}
        value={value}
        onChange={onChange}
        options={[
          ...TIMES.map((time) => ({
            value: time,
            label: time === '60' ? t('merchant.orders.hour') : t('merchant.orders.minutes', { count: Number(time) }),
          })),
          { value: 'other', label: t('merchant.orders.otherTime') },
        ]}
        className="flex-wrap"
      />
      {value === 'other' && (
        <Field label={t('merchant.orders.otherTimeLabel')} error={error}>
          <UnitInput unit={t('merchant.orders.minutesUnit')} inputMode="numeric" {...input} />
        </Field>
      )}
    </>
  )
}
