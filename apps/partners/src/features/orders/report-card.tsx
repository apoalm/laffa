import type { DriverReport } from '@laffa/api'
import { Badge } from '@laffa/ui/components/badge'
import { useTranslation } from 'react-i18next'

import { Box } from './box'

const LOOKS = { open: 'paused', resolved: 'open', rejected: 'closed' } as const

/** What somebody reported to Laffa, and what Laffa said about it. */
export function ReportCard({ title, report }: { title: string; report: DriverReport }) {
  const { t } = useTranslation()
  return (
    <Box>
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-extrabold">{title}</h3>
        <Badge variant={LOOKS[report.status]}>{t(report.status === 'open' ? 'driver.orders.reviewing' : `driver.orders.${report.status}`)}</Badge>
      </div>
      <p className="mt-1 text-small whitespace-pre-line text-muted-foreground wrap-anywhere">
        <bdi>{report.description}</bdi>
      </p>
      {report.answer && (
        <div className="mt-3 rounded-xl bg-teal-50 p-3 text-small">
          <h4 className="text-hint font-normal text-teal-700">{t('driver.orders.answer')}</h4>
          <p className="whitespace-pre-line wrap-anywhere">
            <bdi>{report.answer}</bdi>
          </p>
        </div>
      )}
    </Box>
  )
}
