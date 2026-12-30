import { Button } from '@laffa/ui/components/button'
import { Card } from '@laffa/ui/components/card'
import { Switch } from '@laffa/ui/components/switch'
import { cn } from '@laffa/ui/lib/utils'
import { useIsWide } from '@laffa/web-core/lib/use-is-wide'
import { BellRing, type LucideIcon, Volume2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { OfflineNotice } from './offline-notice'
import { StartBand } from './start-band'

// How a dashboard shows whether its owner receives something: a driver orders, and a craftsman requests.

function PressButton({ label, onPress, className }: { label: string; onPress(): Promise<void>; className?: string }) {
  const [isWorking, setIsWorking] = useState(false)
  return (
    <Button
      type="button"
      loading={isWorking}
      onClick={() => {
        setIsWorking(true)
        void onPress().finally(() => setIsWorking(false))
      }}
      className={className}
    >
      <Volume2 aria-hidden />
      {label}
    </Button>
  )
}

const Dot = () => <span aria-hidden className="mx-1 size-2.5 shrink-0 rounded-full bg-teal-500 ring-4 ring-teal-100" />

type ShiftCardProps = {
  icon: LucideIcon
  isOn: boolean
  isHearing: boolean
  isChanging: boolean
  /** In the place of the notice that something may be missing. Undefined while everything is read. */
  offline?: string
  texts: { offHint: string; start: string; hint: string; switch: string }
  start(): Promise<void>
  stop(): void
  hear(): Promise<void>
}

/** Whether they receive something, and the one thing to press if they do not. */
export function ShiftCard({ icon, isOn, isHearing, isChanging, offline, texts, start, stop, hear }: ShiftCardProps) {
  const { t } = useTranslation()
  if (!isOn) {
    return (
      <StartBand
        icon={icon}
        title={t('driver.shift.off')}
        hint={texts.offHint}
        action={<PressButton label={texts.start} onPress={start} className="max-lg:w-full" />}
      />
    )
  }
  return (
    <div className="flex shrink-0 flex-col gap-3 lg:max-w-xl">
      {offline && <OfflineNotice text={offline} />}
      <Card className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 font-extrabold">
            <Dot />
            {t('driver.shift.on')}
          </p>
          <p className="text-hint text-muted-foreground">{texts.hint}</p>
        </div>
        <Switch checked onCheckedChange={stop} pending={isChanging} label={texts.switch} />
      </Card>
      {!isHearing && <PressButton label={t('driver.shift.sound')} onPress={hear} className="w-full" />}
    </div>
  )
}

/** Says at the side of a wide screen that something new will be heard. */
export const ShiftPill = ({ children }: { children: string }) => (
  <p className="flex min-h-11 items-center gap-2 rounded-xl bg-teal-50 px-3 text-small font-semibold text-success">
    <Dot />
    {children}
  </p>
)

type ShiftBarProps = {
  /** What an admin gave them. It stays until they open it. */
  given: { title: string; hint: string; onOpen(): void } | undefined
  /** Only where the card of the shift is not in sight. */
  offline: string | undefined
  /** The sound is off. Missing if it is on, or if there is a button for it already. */
  onHear: (() => Promise<void>) | undefined
  /** What else stands above every page. */
  children?: ReactNode
}

/** What stands above every page of a dashboard until somebody does something about it. */
export function ShiftBar({ given, offline, onHear, children }: ShiftBarProps) {
  const { t } = useTranslation()
  const isWide = useIsWide()
  if (!given && !offline && !onHear && !children) return null
  return (
    <div className="sticky top-0 z-20 mx-auto flex w-full max-w-phone shrink-0 flex-col gap-2 bg-background px-5 pt-3 lg:static lg:mx-0 lg:max-w-none lg:px-6 lg:pt-4">
      {given && (
        <section aria-label={given.title} className="flex items-center gap-3 rounded-xl bg-primary px-4 py-2.5 text-small text-primary-foreground">
          <BellRing aria-hidden className="size-5 shrink-0" />
          <p role="status" className="min-w-0 flex-1">
            <span className="block font-extrabold">{given.title}</span>
            <span className="block wrap-anywhere">{given.hint}</span>
          </p>
          <Button type="button" variant="outline" onClick={given.onOpen} className="min-h-11 border-0 px-4 text-small">
            {t('driver.orders.open')}
          </Button>
        </section>
      )}
      {offline && <OfflineNotice text={offline} />}
      {onHear && <PressButton label={t('driver.shift.sound')} onPress={onHear} className={cn('w-full', isWide && 'w-auto self-start')} />}
      {children}
    </div>
  )
}
