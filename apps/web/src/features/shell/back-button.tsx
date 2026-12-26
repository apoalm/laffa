import { Button } from '@laffa/ui/components/button'
import { cn } from '@laffa/ui/lib/utils'
import { type LinkProps, useCanGoBack, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** Back to the page before, or home for somebody who came with a link: `to`, if there is a better place for them. */
export function BackButton({ to = '/', onBack, className }: { to?: LinkProps['to']; /** In the place of all that. */ onBack?(): void; className?: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={t('common.back')}
      onClick={onBack ?? (() => (canGoBack ? router.history.back() : void router.navigate({ to })))}
      className={cn('-ms-2', className)}
    >
      <ArrowLeft aria-hidden className="rtl:-scale-x-100" />
    </Button>
  )
}
