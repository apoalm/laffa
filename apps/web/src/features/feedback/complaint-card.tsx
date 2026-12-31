import type { MyComplaint } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { OwnText } from '../../components/own-text'
import { kindText, type ReportAbout } from './complaint-kinds'

const LOOKS = { open: 'paused', resolved: 'open', rejected: 'closed' } as const

/** What was reported, and what Laffa said about it. */
export function ComplaintCard({ about, complaint }: { about: ReportAbout; complaint: MyComplaint }) {
  const { t } = useTranslation()
  const titleId = useId()
  // Only drivers and craftsmen report the others.
  const { kind: reported } = complaint
  const kind = reported === 'refund_refused' || reported === 'not_paid' || reported === 'no_show' ? 'other' : reported
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2 rounded-2xl bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <h2 id={titleId} className="text-body font-extrabold">
          {t('complaint.problem', { kind: t(kindText(about, kind)) })}
        </h2>
        <Badge variant={LOOKS[complaint.status]}>{t(`complaint.${complaint.status}`)}</Badge>
      </div>
      <OwnText lines="all" className="text-small text-muted-foreground">
        {complaint.description}
      </OwnText>
      {complaint.status === 'open' && <p className="text-hint text-muted-foreground">{t('complaint.waiting')}</p>}
      {complaint.answer && (
        <div className="rounded-xl bg-teal-50 p-3 text-small">
          <h3 className="text-hint font-normal text-teal-700">{t('complaint.answer')}</h3>
          <OwnText lines="all">{complaint.answer}</OwnText>
        </div>
      )}
    </section>
  )
}
