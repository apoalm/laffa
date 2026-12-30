import { zodResolver } from '@hookform/resolvers/zod'
import { requestTopup, type TopupAccounts, topupAccountsQuery, type TopupMethod, WALLET_KEY } from '@laffa/api'
import { TOPUP_METHODS, topupSchema } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { Field } from '@laffa/ui/components/field'
import { Notice } from '@laffa/ui/components/notice'
import { toast } from '@laffa/ui/components/toaster'
import { UnitInput } from '@laffa/ui/components/unit-input'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { LoadFailed } from '@laffa/web-core/components/load-failed'
import { Loading } from '@laffa/web-core/components/loading'
import { SupportButton } from '@laffa/web-core/components/support-button'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { usePhotoUpload } from '@laffa/web-core/lib/use-photo-upload'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Copy, ImagePlus } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import type { z } from 'zod'

import { UploadPhotoField } from '@laffa/web-core/components/upload-photo-field'
import { showFirstError } from '../../lib/show-first-error'
import { DashboardPage } from '../dashboard/page'
import { useChange } from '../dashboard/use-change'
import { useLostAnswer } from '../dashboard/use-lost-answer'

/** The address or the number of Laffa, to copy into the app of the bank. */
function Account({ account }: { account: string }) {
  const { t } = useTranslation()
  async function copy() {
    try {
      await navigator.clipboard.writeText(account)
      toast.success(t('wallet.copied'))
    } catch {
      // It is there to be read.
      toast.error(t('errors.unknown'))
    }
  }
  return (
    <div className="flex items-center gap-3 rounded-xl bg-navy-50 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-hint text-muted-foreground">{t('wallet.sendTo')}</p>
        <p className="text-title font-extrabold wrap-anywhere">
          <bdi dir="ltr">{account}</bdi>
        </p>
      </div>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={t('wallet.copy')} onClick={() => void copy()}>
        <Copy aria-hidden />
      </Button>
    </div>
  )
}

function TopupForm({ accounts, onDone }: { accounts: TopupAccounts; onDone(): void }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const methods = TOPUP_METHODS.filter((method) => accounts[method])
  const { control, register, setValue, handleSubmit, formState } = useForm<z.input<typeof topupSchema>, unknown, z.output<typeof topupSchema>>({
    resolver: zodResolver(topupSchema),
    shouldFocusError: false,
    defaultValues: { amount: '', method: methods[0] },
  })
  const { errors, isSubmitted } = formState
  const method = useWatch({ control, name: 'method' })
  const account = accounts[method]
  const upload = usePhotoUpload({
    kinds: ['topup_receipt'],
    hasPaths: false,
    onChange: (paths) => setValue('receiptPath', paths?.[0] as string, { shouldValidate: isSubmitted }),
  })
  const save = useChange(WALLET_KEY, (topup: z.output<typeof topupSchema>) => requestTopup(client, topup))
  // The first request stands, whatever is sent with the same photo.
  const isLocked = useLostAnswer(save.error) || save.isPending
  const submit = handleSubmit(
    (topup) =>
      save.mutate(topup, {
        onSuccess() {
          toast.success(t('wallet.sent'))
          onDone()
        },
      }),
    showFirstError,
  )
  return (
    <form
      method="post"
      noValidate
      className="flex flex-1 flex-col gap-3 lg:max-w-3xl lg:flex-none lg:gap-4 [&_input]:scroll-mb-32"
      onSubmit={(event) => {
        event.preventDefault()
        if (!save.isPending) void submit(event)
      }}
    >
      <Card className="flex flex-col gap-3">
        <h2 className="text-title font-extrabold">{t('wallet.step1')}</h2>
        {methods.length > 1 && (
          <ChoiceRow<TopupMethod>
            look="segmented"
            label={t('wallet.step1')}
            value={method}
            options={methods.map((value) => ({ value, label: t(`wallet.method.${value}`) }))}
            onChange={(next) => setValue('method', next)}
            disabled={isLocked}
          />
        )}
        {account && <Account key={account} account={account} />}
      </Card>
      <Card className="flex flex-col gap-4">
        <h2 className="text-title font-extrabold">{t('wallet.step2')}</h2>
        <Field label={t('wallet.amount')} error={fieldError(errors.amount)}>
          <UnitInput unit={t('common.currency')} {...register('amount')} readOnly={isLocked} />
        </Field>
        <UploadPhotoField
          label={t('wallet.receipt')}
          hint={t('wallet.receiptHint')}
          icon={ImagePlus}
          upload={upload}
          error={fieldError(errors.receiptPath)}
        />
        {/* The field of a running upload shows how it goes, and not what the form says. */}
        {errors.receiptPath && upload.status === 'running' && (
          <p role="alert" className="text-hint font-semibold text-danger">
            {t('errors.photo_uploading')}
          </p>
        )}
      </Card>
      <p className="text-hint text-muted-foreground">{t('wallet.after')}</p>
      <div className="sticky bottom-0 z-10 -mx-5 mt-auto -mb-6 flex gap-3 border-t bg-card px-5 py-3 lg:static lg:m-0 lg:border-0 lg:bg-transparent lg:p-0">
        <Button type="submit" block loading={save.isPending}>
          {t('wallet.send')}
        </Button>
        <Button type="button" variant="outline" className="max-lg:hidden" onClick={onDone}>
          {t('common.back')}
        </Button>
      </div>
    </form>
  )
}

/** A partner sends money to Laffa, and says so with a photo of the transfer. */
export function TopupPage({ backTo, supportPhone }: { backTo: '/driver/wallet' | '/craftsman/wallet' | '/merchant/store/wallet'; supportPhone: string | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isWide = useIsWide()
  const { data: accounts, error, isFetching, refetch } = useQuery(topupAccountsQuery(useSupabase()))
  const back = () => void navigate({ to: backTo })
  return (
    <DashboardPage title={t('wallet.topup')} onBack={back}>
      {!accounts && (error ? <LoadFailed error={error} isRetrying={isFetching} onRetry={() => void refetch()} /> : <Loading />)}
      {accounts &&
        (TOPUP_METHODS.some((method) => accounts[method]) ? (
          <TopupForm accounts={accounts} onDone={back} />
        ) : (
          <div className="flex flex-col gap-3 lg:max-w-3xl">
            <Notice tone="info">{t('wallet.noAccounts')}</Notice>
            <SupportButton phone={supportPhone} variant="secondary" />
            {/* A phone has it in the header. */}
            {isWide && (
              <Button type="button" variant="ghost" onClick={back}>
                {t('common.back')}
              </Button>
            )}
          </div>
        ))}
    </DashboardPage>
  )
}
