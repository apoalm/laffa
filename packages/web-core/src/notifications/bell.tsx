import { UNREAD_LIMIT } from '@laffa/api'
import { Button } from '@laffa/ui/components/button'
import { Popover } from '@laffa/ui/components/popover'
import { cn } from '@laffa/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { Bell } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useIsWide } from '../lib/use-is-wide'
import { NotificationList } from './notification-list'
import { useNotifications } from './use-notifications'

/** The sign, with how many are new, and its name for somebody who cannot see it. */
function useFace() {
  const { t } = useTranslation()
  const { count } = useNotifications()
  const number = count < UNREAD_LIMIT ? String(count) : `${UNREAD_LIMIT - 1}+`
  return {
    name: count > 0 ? t('notifications.bell', { number }) : t('common.notifications'),
    face: (
      <>
        <Bell aria-hidden />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border border-white bg-primary px-1 text-caption text-white"
          >
            {number}
          </span>
        )}
      </>
    ),
  }
}

/** With a state of its own, so that a list which went away with its window does not come back. */
function PanelBell({ place }: { place: 'below' | 'beside' }) {
  const { t } = useTranslation()
  const { name, face } = useFace()
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
      title={t('common.notifications')}
      place={place}
      trigger={
        <Button type="button" variant="outline" size="icon" aria-label={name} className={cn('relative', isOpen && 'border-navy-800 bg-navy-50')}>
          {face}
        </Button>
      }
    >
      <NotificationList onLeave={() => setIsOpen(false)} />
    </Popover>
  )
}

function LinkBell({ path }: { path: string }) {
  const { name, face } = useFace()
  return (
    <Button asChild variant="outline" size="icon" className="relative">
      <Link to={path} aria-label={name}>
        {face}
      </Link>
    </Button>
  )
}

type NotificationBellProps = {
  /** Where its list opens on a wide screen. */
  place: 'below' | 'beside'
}

/** What happened: a list on a wide screen, where the page behind it stays, and a page of its own on a phone. Nothing for a guest. */
export function NotificationBell({ place }: NotificationBellProps) {
  const { path } = useNotifications()
  const isWide = useIsWide()
  if (!path) return null
  return isWide ? <PanelBell place={place} /> : <LinkBell path={path} />
}
