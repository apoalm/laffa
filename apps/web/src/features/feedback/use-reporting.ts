import { toast } from '@laffa/ui/components/toaster'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import type { ComplaintForm } from './use-complaint'

type Options = {
  complaint: ComplaintForm
  /** Undefined until the database has said it. */
  canComplain: boolean | undefined
  /** The link asks for the form. */
  isReporting: boolean
  onClose(): void
}

/** Whether the form for a problem is open. It closes by itself: it was sent, or its time is over, or the link was opened too early. */
export function useReporting({ complaint, canComplain, isReporting, onClose }: Options): boolean {
  const { t } = useTranslation()
  const mustClose = isReporting && canComplain === false
  useEffect(() => {
    if (!mustClose) return
    // Nobody writes for nothing without a word. After a report that was sent, nothing is written any more.
    if (complaint.isStarted) toast.error(t('errors.complaint_closed'))
    onClose()
    // Only when it becomes true, whatever the function is by then: going back twice would leave the order.
  }, [mustClose])
  return isReporting && canComplain === true
}
