import { Button } from '@laffa/ui/components/button'
import type { ReactNode, SubmitEvent } from 'react'
import { useTranslation } from 'react-i18next'

import { FormCard } from '../../../components/form-card'

type SettingsCardProps = {
  title: string
  hint: string
  pending: boolean
  onSubmit(event: SubmitEvent<HTMLFormElement>): void
  children: ReactNode
}

/** A form of its own for each card, so a mistake in one does not stop the others. */
export function SettingsCard({ title, hint, pending, onSubmit, children }: SettingsCardProps) {
  const { t } = useTranslation()
  return (
    <form
      aria-label={title}
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!pending) onSubmit(event)
      }}
    >
      <FormCard title={title} hint={hint}>
        {children}
        <Button type="submit" variant="secondary" block loading={pending}>
          {t('common.save')}
        </Button>
      </FormCard>
    </form>
  )
}
