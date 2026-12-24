import { changePartnerRole } from '@laffa/api'
import { AppError, type PartnerRole } from '@laffa/shared'
import { Button } from '@laffa/ui/components/button'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { RadioGroup, RadioGroupItem } from '@laffa/ui/components/radio-group'
import { refreshSession } from '@laffa/web-core/auth/session'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { clearDraft } from './application-draft'

const ROLES = ['merchant', 'driver', 'craftsman'] as const

/** For somebody who chose the wrong work while registering. Only before the first application. */
export function WrongRole({ userId, role }: { userId: string; role: PartnerRole }) {
  const { t } = useTranslation()
  const client = useSupabase()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [isOpen, setIsOpen] = useState(false)
  const [chosen, setChosen] = useState<PartnerRole>(role)

  const change = useMutation({
    async mutationFn() {
      if (chosen !== role) {
        await changePartnerRole(client, userId, chosen)
        clearDraft(userId)
        await refreshSession(queryClient)
        await router.invalidate()
      }
      setIsOpen(false)
    },
  })

  return (
    <>
      <Button type="button" variant="ghost" block onClick={() => setIsOpen(true)}>
        {t('application.wrongRole.link')}
      </Button>
      <ConfirmSheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={t('application.wrongRole.title')}
        hint={t('application.wrongRole.hint')}
        confirmLabel={t('application.wrongRole.submit')}
        cancelLabel={t('common.back')}
        pending={change.isPending}
        error={change.error ? t(`errors.${change.error instanceof AppError ? change.error.code : 'unknown'}`) : undefined}
        onConfirm={() => change.mutate()}
      >
        <RadioGroup title={t('auth.profile.role.title')} value={chosen} onValueChange={(next) => setChosen(next as PartnerRole)}>
          {ROLES.map((name) => (
            <RadioGroupItem key={name} value={name}>
              {t(`auth.profile.role.${name}`)}
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </ConfirmSheet>
    </>
  )
}
