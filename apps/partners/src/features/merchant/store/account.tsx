import { zodResolver } from '@hookform/resolvers/zod'
import { MY_STORE_KEY, saveMyName } from '@laffa/api'
import { accountSchema, formatPhone, type SessionProfile } from '@laffa/shared'
import { Card } from '@laffa/ui/components/card'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { LanguageRow } from '@laffa/web-core/components/language-row'
import { refreshBootstrap } from '@laffa/web-core/lib/bootstrap-client'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { PushDeviceCard } from '@laffa/web-core/push/device-card'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { SignOutButton } from '../../dashboard/sign-out-button'
import { useChange } from '../../dashboard/use-change'
import { useUnsaved } from '../../dashboard/use-unsaved'
import { useMyStore } from '../shell/my-store'
import { SAVE_FORM, SaveBar } from './save-bar'

export function Account({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const router = useRouter()
  const { section } = useMyStore()
  const { register, handleSubmit, reset, formState } = useForm({
    resolver: zodResolver(accountSchema),
    defaultValues: { name: profile.fullName ?? '' },
  })
  const unsaved = useUnsaved(formState.isDirty)
  const save = useChange(MY_STORE_KEY, (name: string) => saveMyName(client, profile.id, name))
  const submit = handleSubmit(({ name }) =>
    save.mutate(name, {
      onSuccess() {
        reset({ name })
        toast.success(t('common.saved'))
        // The name is part of the page data.
        void refreshBootstrap(queryClient).then(() => router.invalidate())
      },
    }),
  )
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
      <PushDeviceCard gets={t(section?.allowsPrescription ? 'push.gets.pharmacy' : 'push.gets.merchant')} />
      <Card className="shrink-0 p-0">
        <LanguageRow />
      </Card>
      <Card className="flex flex-col gap-4">
        <Field label={t('merchant.items.name')} error={fieldError(formState.errors.name)}>
          <Input autoComplete="name" {...register('name')} readOnly={save.isPending} />
        </Field>
        <div>
          <p className="text-small font-semibold">{t('account.phone')}</p>
          <p className="font-extrabold">
            <bdi dir="ltr">{profile.phone && formatPhone(profile.phone)}</bdi>
          </p>
          <p className="text-hint text-muted-foreground">{t('merchant.store.phoneHint')}</p>
        </div>
      </Card>
      <div className="max-lg:hidden">
        <SignOutButton variant="secondary" />
      </div>
      <SaveBar pending={save.isPending} />
      {unsaved.sheet}
    </form>
  )
}
