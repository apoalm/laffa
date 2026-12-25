import { type Center, type CenterStatus, PLACES_KEY, setCenterStatus } from '@laffa/api'
import { AppError, formatNumber, nameIn } from '@laffa/shared'
import { ChoiceRow } from '@laffa/ui/components/choice-row'
import { ConfirmSheet } from '@laffa/ui/components/confirm-sheet'
import { useSupabase } from '@laffa/web-core/lib/use-supabase'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useChange } from '../../dashboard/use-change'

const STATUSES: readonly CenterStatus[] = ['hidden', 'coming_soon', 'active']

/** Who sees the center. Customers notice when it opens or closes, so that needs a second press. */
export function CenterStatusField({ center, openSections }: { center: Center; openSections: number }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const client = useSupabase()
  /** What waits for an answer. It stays while the sheet goes away. */
  const [next, setNext] = useState<CenterStatus>(center.status)
  const [isAsking, setIsAsking] = useState(false)
  const quietly = useChange(PLACES_KEY, (status: CenterStatus) => setCenterStatus(client, center.id, status), { quiet: true })
  const directly = useChange(PLACES_KEY, (status: CenterStatus) => setCenterStatus(client, center.id, status))

  const name = nameIn(locale, center)
  const isOpening = next === 'active'
  const { error } = quietly
  return (
    <>
      <ChoiceRow
        look="segmented"
        label={t('admin.places.status.label')}
        value={directly.isPending ? directly.variables : center.status}
        options={STATUSES.map((value) => ({ value, label: t(`admin.places.status.${value}`) }))}
        onChange={(status) => {
          if (directly.isPending) return
          if (status !== 'active' && center.status !== 'active') return directly.mutate(status)
          quietly.reset()
          setNext(status)
          setIsAsking(true)
        }}
      />
      <ConfirmSheet
        open={isAsking}
        onOpenChange={setIsAsking}
        title={t(isOpening ? 'admin.places.openTitle' : 'admin.places.closeTitle', { name })}
        hint={
          isOpening
            ? t('admin.places.openBody', {
                zones: formatNumber(center.zones.filter((zone) => zone.isActive).length, locale),
                sections: formatNumber(openSections, locale),
              })
            : t('admin.places.closeBody')
        }
        confirmLabel={t(isOpening ? 'admin.places.openConfirm' : 'admin.places.closeConfirm')}
        cancelLabel={t('common.back')}
        danger={!isOpening}
        pending={quietly.isPending}
        error={error ? t(`errors.${error instanceof AppError ? error.code : 'unknown'}`) : undefined}
        onConfirm={() => quietly.mutate(next, { onSuccess: () => setIsAsking(false) })}
      />
    </>
  )
}
