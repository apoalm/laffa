import type { Named } from '@laffa/shared'
import { MapPin } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AddressLines } from './address-lines'
import { Box } from './box'
import { CallLink } from './call-link'

type CustomerBoxProps = {
  name: string
  zone: Named
  contact: { phone: string; street: string; landmark: string | null; floor: string | null; location: { latitude: number; longitude: number } | null }
}

/** Whom to go to, for somebody who accepted. */
export function CustomerBox({ name, zone, contact }: CustomerBoxProps) {
  const { t } = useTranslation()
  const { location } = contact
  return (
    <Box>
      <p className="text-hint font-semibold text-muted-foreground">{t('driver.orders.customer')}</p>
      <p className="font-extrabold wrap-anywhere">
        <bdi>{name}</bdi>
      </p>
      <AddressLines zone={zone} address={contact} />
      <div className="mt-3 flex flex-wrap gap-2">
        <CallLink phone={contact.phone} label={t('driver.orders.callCustomer', { name })} className="lg:bg-card" />
        {location && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 shrink-0 items-center gap-2 rounded-full bg-navy-50 px-4 text-small font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <MapPin aria-hidden className="size-4" />
            {t('driver.orders.map')}
          </a>
        )}
      </div>
    </Box>
  )
}
