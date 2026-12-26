import { zodResolver } from '@hookform/resolvers/zod'
import { saveTrade, type Trade, TRADES_KEY, tradesQuery } from '@laffa/api'
import { nameIn, tradeSchema } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { IconPicker } from '@laffa/ui/components/icon-picker'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useNavigate } from '@tanstack/react-router'
import { useId } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { showFirstError } from '../../../lib/show-first-error'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { Labelled, SwitchRow } from '../../dashboard/form-parts'
import { ListItem } from '../../dashboard/list-item'
import { NameFields } from '../../dashboard/name-fields'
import { nextPosition } from '../../dashboard/position'
import { Detail, DetailPart } from '../../dashboard/detail'
import { useChange } from '../../dashboard/use-change'
import { TradeTile } from './trade-tile'

type Values = z.output<typeof tradeSchema>
type Fields = z.input<typeof tradeSchema>

function TradeForm({ trade, trades, onClose }: { trade?: Trade; trades: Trade[]; onClose(): void }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const isWide = useIsWide()
  const fieldError = useFieldError()
  const client = useSupabase()
  const navigate = useNavigate()
  const formId = useId()
  const { control, register, setValue, handleSubmit, formState } = useForm<Fields, unknown, Values>({
    shouldFocusError: false,
    resolver: zodResolver(tradeSchema),
    defaultValues: {
      nameAr: trade?.nameAr ?? '',
      nameEn: trade?.nameEn ?? '',
      icon: trade?.icon as Fields['icon'] | undefined,
      isActive: trade?.isActive ?? true,
    },
  })
  const { errors } = formState
  const { nameAr = '', nameEn = '', icon, isActive = true } = useWatch({ control })

  const save = useChange(TRADES_KEY, (values: Values) =>
    saveTrade(client, { ...values, id: trade?.id, position: trade?.position ?? nextPosition(trades) }),
  )
  const submit = handleSubmit((values) => {
    save.mutate(values, {
      onSuccess(id) {
        toast.success(t('common.saved'))
        if (trade) return
        void (isWide
          ? navigate({ to: '/admin/trades/$tradeId', params: { tradeId: String(id) }, replace: true })
          : navigate({ to: '/admin/trades', replace: true }))
      },
    })
  }, showFirstError)

  return (
    <Detail
      title={<bdi>{nameIn(locale, { nameAr, nameEn }).trim() || t('admin.sections.newTrade')}</bdi>}
      icon={<TradeTile icon={icon ?? null} />}
      footer={
        <Button type="submit" form={formId} block loading={save.isPending}>
          {t('common.save')}
        </Button>
      }
      onClose={onClose}
    >
      <DetailPart>
        <form
          id={formId}
          method="post"
          noValidate
          className="flex flex-col gap-4 [&_button]:scroll-mb-32 [&_input]:scroll-mb-32"
          onSubmit={(event) => void submit(event)}
        >
          <NameFields nameAr={register('nameAr')} nameEn={register('nameEn')} errors={errors} />
          <Labelled label={t('admin.sections.icon')} error={fieldError(errors.icon)}>
            <IconPicker
              label={t('admin.sections.icon')}
              value={icon}
              onChange={(next) => setValue('icon', next, { shouldValidate: formState.isSubmitted })}
              aria-describedby={errors.icon && 'choice-error'}
            />
          </Labelled>
          <SwitchRow label={t('admin.sections.tradeVisible')} checked={isActive} onChange={(next) => setValue('isActive', next)} />
        </form>
      </DetailPart>
    </Detail>
  )
}

/** The trade that is open in the list, or an empty form for "new". */
export function TradeDetail({ id }: { id: string }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const close = () => void navigate({ to: '/admin/trades' })
  return (
    <ListItem id={id} query={tradesQuery(useSupabase())} pick={t('admin.sections.pick')} onClose={close}>
      {(trade, trades) => <TradeForm trade={trade} trades={trades} onClose={close} />}
    </ListItem>
  )
}
