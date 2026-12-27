import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

/** To what a customer did so far, from wherever an admin meets them. */
export function CustomerLink({ id }: { id: string }) {
  const { t } = useTranslation()
  return (
    <Link
      to="/admin/customers/$customerId"
      params={{ customerId: id }}
      className="mt-1 inline-block rounded-lg text-small font-semibold text-orange-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {t('admin.customer.open')}
    </Link>
  )
}
