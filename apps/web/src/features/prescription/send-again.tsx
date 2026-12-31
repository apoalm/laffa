import type { MyOrderSummary, MyPrescription } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'

import { cartStoreName } from '../../lib/names'

type SendAgainLinkProps = Pick<ComponentProps<typeof Button>, 'variant' | 'block' | 'className'> & {
  prescription: MyOrderSummary | MyPrescription
  /** The pharmacy did not help, or was too expensive. */
  isElsewhere?: boolean
  /** Its name says which pharmacy, in a list of many. */
  isLabeled?: boolean
}

/** The same photos in a new request. An order that came from a prescription has its id. */
export function SendAgainLink({ prescription, isElsewhere = false, isLabeled, ...button }: SendAgainLinkProps) {
  const { t } = useTranslation()
  const locale = useLocale()
  const label = t(isElsewhere ? 'rx.follow.sendElsewhere' : 'rx.follow.sendAgain')
  // A pharmacy that customers do not see any more takes nothing.
  const store = isElsewhere || !prescription.store ? undefined : prescription.storeId
  return (
    <Button asChild {...button}>
      <Link to="/prescription" search={{ again: prescription.id, store }} aria-label={isLabeled ? `${label} ${cartStoreName(locale, prescription)}` : undefined}>
        {label}
      </Link>
    </Button>
  )
}
