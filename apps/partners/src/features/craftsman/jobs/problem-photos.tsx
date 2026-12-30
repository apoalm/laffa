import { formatNumber } from '@laffa/shared'
import { useLocale } from '@laffa/web-core/locale/use-locale'
import { useTranslation } from 'react-i18next'

import { PrivatePhoto } from '../../../components/photo'

/** What a customer took pictures of. Each one opens with a press. */
export function ProblemPhotos({ paths }: { paths: string[] }) {
  const { t } = useTranslation()
  const locale = useLocale()
  if (paths.length === 0) return null
  return (
    <ul className="flex flex-wrap gap-2">
      {paths.map((path, index) => (
        <li key={path} className="w-18">
          <PrivatePhoto path={path} label={t('craftsman.job.photo', { number: formatNumber(index + 1, locale) })} caption={null} className="h-18" />
        </li>
      ))}
    </ul>
  )
}
