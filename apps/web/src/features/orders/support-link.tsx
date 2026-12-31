import { Button } from '@laffa/ui/components/button'
import { getRouteApi } from '@tanstack/react-router'
import { Headset } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const root = getRouteApi('__root__')

/** The number that the admin has set, if there is one. */
export const useSupportPhone = () => root.useRouteContext({ select: (context) => context.bootstrap.supportPhone })

/** Nothing until the admin has set a number. */
export function SupportLink({ variant = 'outline' }: { variant?: 'outline' | 'ghost' }) {
  const { t } = useTranslation()
  const phone = useSupportPhone()
  if (!phone) return null
  return (
    <Button asChild variant={variant} block>
      <a href={`tel:${phone}`}>
        <Headset aria-hidden />
        {t('order.support')}
      </a>
    </Button>
  )
}
