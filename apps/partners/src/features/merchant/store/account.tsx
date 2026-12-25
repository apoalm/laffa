import { zodResolver } from '@hookform/resolvers/zod'
import { MY_STORE_KEY, saveMyName } from '@laffa/api'
import { accountSchema, formatPhone, type SessionProfile } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Field } from '@laffa/ui/components/field'
import { Input } from '@laffa/ui/components/input'
import { toast } from '@laffa/ui/components/toaster'
import { useFieldError } from '@laffa/ui/lib/use-field-error'
import { useSignOut } from '@laffa/web-core/auth/use-sign-out'
import { refreshBootstrap } from '@laffa/web-core/lib/bootstrap-client'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'

import { useUnsaved } from '../../dashboard/use-unsaved'
import { useChange } from '../../dashboard/use-change'
import { SAVE_FORM, SaveBar } from './save-bar'

export function SignOutButton() {
  const { t } = useTranslation()
  const signOut = useSignOut({ goHome: true })
  return (
    <Button type="button" variant="secondary" block loading={signOut.isPending} onClick={() => signOut.mutate()}>
      {t('account.signOut')}
    </Button>
  )
}

export function Account({ profile }: { profile: SessionProfile }) {
  const { t } = useTranslation()
  const fieldError = useFieldError()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const router = useRouter()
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
      <Card className="flex flex-col gap-4">
        <Field label={t('merchant.items.name')} error={fieldError(formState.errors.name)}>
          <Input autoComplete="name" {...register('name')} />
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
        <SignOutButton />
      </div>
      <SaveBar pending={save.isPending} />
      {unsaved.sheet}
    </form>
  )
}
