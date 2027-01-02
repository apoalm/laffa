import { adjustWallet, ADMIN_MONEY_KEY, balanceQuery, recordPayout, WALLET_KEY, type WalletOwner, walletOwnerQuery } from '@laffa/api'
import { formatPrice, moveSchema, parsePrice, PAYOUT_METHODS, payoutSchema, priceText } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { Textarea } from '@laffa/ui/components/textarea'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { zodResolver } from '@hookform/resolvers/zod'
import { BalanceCard } from '@laffa/web-core/components/balance-card'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { WalletEntries } from '@laffa/web-core/components/wallet-entries'
import { newId } from '@laffa/web-core/lib/new-id'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { HandCoins, PenLine } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { Detail } from '../../dashboard/detail'
import { FormSheet } from '../../dashboard/form-sheet'
import { useChange } from '../../dashboard/use-change'
import { useLostAnswer } from '../../dashboard/use-lost-answer'
import { CallLink } from '../../orders/call-link'
import { CustomerLink } from '../customers/customer-link'
import { OwnerBadge } from './money-parts'
import type { WalletSearch } from './wallets-page'

/**
 * A write that the database takes once for its name, which is new each time the sheet opens. If the answer gets
 * lost, only the very same thing may be sent again: another amount under the same name would vanish without a word.
 */
function useOnce<T>(change: (requestId: string, value: T) => Promise<void>, onDone: () => void) {
  const queryClient = useQueryClient()
  const [requestId] = useState(newId)
  const write = useChange(WALLET_KEY, (value: T) => change(requestId, value), {
    quiet: true,
    onDone() {
      void queryClient.invalidateQueries({ queryKey: ADMIN_MONEY_KEY })
      onDone()
    },
  })
  const isLost = useLostAnswer(write.error)
  return { ...write, isLocked: write.isPending || isLost }
}

type SheetProps = { owner: WalletOwner; onClose(): void }

function MoveSheet({ owner, onClose }: SheetProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const client = useSupabase()
  const { control, register, setValue, handleSubmit, formState } = useForm<z.input<typeof moveSchema>, unknown, z.output<typeof moveSchema>>({
    resolver: zodResolver(moveSchema),
    defaultValues: { direction: 'add', amount: '', reason: '' },
  })
  const { errors } = formState
  const [direction, amount] = useWatch({ control, name: ['direction', 'amount'] })
  const cents = parsePrice(amount)
  const save = useOnce(
    (requestId, entry: z.output<typeof moveSchema>) => adjustWallet(client, { requestId, profileId: owner.id, ...entry }),
    () => {
      toast.success(t('admin.money.moved'))
      onClose()
    },
  )
  return (
    <FormSheet
      title={t('admin.money.move')}
      submitLabel={cents ? t(`admin.money.${direction}Confirm`, { amount: formatPrice(cents, locale) }) : t(`admin.money.${direction}`)}
      pending={save.isPending}
      error={save.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void handleSubmit((entry) => save.mutate(entry))(event)}
      onClose={onClose}
    >
      <p className="text-small text-muted-foreground">{t('admin.money.moveHint')}</p>
      <ChoiceRow
        look="segmented"
        label={t('admin.money.move')}
        value={direction}
        options={(['add', 'take'] as const).map((value) => ({ value, label: t(`admin.money.${value}`) }))}
        onChange={(next) => setValue('direction', next)}
        disabled={save.isLocked}
      />
      <Field label={t('admin.money.amount')} error={fieldError(errors.amount)}>
        <UnitInput unit={t('common.currency')} {...register('amount')} readOnly={save.isLocked} />
      </Field>
      <Field label={t('admin.money.reason')} error={fieldError(errors.reason)}>
        <Textarea {...register('reason')} readOnly={save.isLocked} />
      </Field>
    </FormSheet>
  )
}

function PayoutSheet({ owner, cents, onClose }: SheetProps & { cents: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const fieldError = useFieldError()
  const client = useSupabase()
  // What the admin saw when they sent the money. The database checks the balance of the moment.
  const [schema] = useState(() => payoutSchema(cents))
  type Schema = typeof schema
  const { control, register, setValue, handleSubmit, formState } = useForm<z.input<Schema>, unknown, z.output<Schema>>({
    resolver: zodResolver(schema),
    defaultValues: { amount: priceText(cents), method: 'instapay' },
  })
  const method = useWatch({ control, name: 'method' })
  const save = useOnce(
    (requestId, payout: z.output<Schema>) => recordPayout(client, { requestId, profileId: owner.id, ...payout }),
    () => {
      toast.success(t('admin.money.paidOut'))
      onClose()
    },
  )
  return (
    <FormSheet
      title={t('admin.money.payoutTitle')}
      submitLabel={t('admin.money.payoutConfirm')}
      pending={save.isPending}
      error={save.error}
      isDirty={formState.isDirty}
      onSubmit={(event) => void handleSubmit((payout) => save.mutate(payout))(event)}
      onClose={onClose}
    >
      <p className="text-small text-muted-foreground">
        {t('admin.money.payoutBody', { name: `\u2068${owner.name}\u2069`, balance: formatPrice(cents, locale) })}
      </p>
      <Field label={t('admin.money.payoutAmount')} hint={t('admin.money.payoutMax')} error={fieldError(formState.errors.amount)}>
        <UnitInput unit={t('common.currency')} {...register('amount')} readOnly={save.isLocked} />
      </Field>
      <ChoiceRow
        look="segmented"
        label={t('admin.money.method')}
        value={method}
        options={PAYOUT_METHODS.map((value) => ({ value, label: t(`wallet.method.${value}`) }))}
        onChange={(next) => setValue('method', next)}
        disabled={save.isLocked}
      />
    </FormSheet>
  )
}

function OpenWallet({ owner, cents, onClose }: SheetProps & { cents: number }) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  const [sheet, setSheet] = useState<'move' | 'payout' | null>(null)
  const call = owner.phone && <CallLink phone={owner.phone} label={t('admin.orders.callFor', { name: owner.name })} />
  const canPayOut = owner.role !== 'customer' && cents > 0
  return (
    <Detail
      title={<bdi>{owner.name}</bdi>}
      badge={<OwnerBadge role={owner.role} />}
      action={call}
      footer={
        <div className="flex flex-col gap-2 lg:flex-row lg:gap-3">
          <Button type="button" className="flex-1" onClick={() => setSheet('move')}>
            <PenLine aria-hidden />
            {t('admin.money.move')}
          </Button>
          {canPayOut && (
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setSheet('payout')}>
              <HandCoins aria-hidden />
              {t('admin.money.payout')}
            </Button>
          )}
        </div>
      }
      onClose={onClose}
    >
      <BalanceCard cents={cents} labels={{ has: t('admin.money.has'), owes: t('admin.money.owes') }} />
      {!isWide && <div className="flex">{call}</div>}
      {owner.role === 'customer' && (
        <p>
          <CustomerLink id={owner.id} />
        </p>
      )}
      <WalletEntries profileId={owner.id} byText={(name) => t('admin.money.by', { name: `\u2068${name}\u2069` })} />
      {sheet === 'move' && <MoveSheet owner={owner} onClose={() => setSheet(null)} />}
      {sheet === 'payout' && <PayoutSheet owner={owner} cents={cents} onClose={() => setSheet(null)} />}
    </Detail>
  )
}

/** The wallet that is open in the list. */
export function WalletDetail({ id, search }: { id: string; search: WalletSearch }) {
  const client = useSupabase()
  const navigate = useNavigate()
  const owner = useQuery(walletOwnerQuery(client, id))
  const balance = useQuery(balanceQuery(client, id))
  const close = () => void navigate({ to: '/admin/money/wallets', search })
  if (owner.data && balance.data !== undefined) return <OpenWallet owner={owner.data} cents={balance.data} onClose={close} />
  const error = owner.error ?? balance.error
  return (
    <Detail onClose={close}>
      {error ? (
        <LoadFailed
          error={error}
          isRetrying={owner.isFetching || balance.isFetching}
          onRetry={() => {
            void owner.refetch()
            void balance.refetch()
          }}
        />
      ) : (
        <Loading />
      )}
    </Detail>
  )
}
