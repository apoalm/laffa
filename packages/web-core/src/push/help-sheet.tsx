import { Button } from '@laffa/ui/components/button'
import { FieldError } from '@laffa/ui/components/field-error'
import { Sheet } from '@laffa/ui/components/sheet'
import { Bell, Ellipsis, type LucideIcon, Settings, Share, SlidersHorizontal, SquarePlus } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { Trans, useTranslation } from 'react-i18next'

import { isApple, isComputer } from './device'
import { pageToFocus } from './focus'
import { PROBLEMS, type PushProblem, usePush } from './use-push'

/** A button of the phone or the browser, as it looks there. One without a word on it has a name for those who hear the page. */
const Sign = ({ icon: Icon, name, children }: { icon?: LucideIcon; name?: string; children?: ReactNode }) => (
  <span className="inline-flex items-center gap-1 rounded-lg bg-navy-50 px-1.5 align-middle text-small font-semibold text-navy-800">
    {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
    {name && <span className="sr-only">{name}</span>}
    {children}
  </span>
)
const SIGNS = { plain: <Sign />, bell: <Sign icon={Bell} />, settings: <Sign icon={Settings} />, share: <Sign icon={Share} />, add: <Sign icon={SquarePlus} /> }

const ANDROID = ['push.help.android.1', 'push.help.android.2', 'push.help.android.3'] as const
const DESKTOP = ['push.help.desktop.1', 'push.help.desktop.2', 'push.help.desktop.3'] as const
const IPHONE = ['push.help.iphone.1', 'push.help.iphone.2', 'push.help.iphone.3'] as const
const HOME = ['push.home.steps.1', 'push.home.steps.2', 'push.home.steps.3'] as const

type PushHelpSheetProps = {
  /** What is in the way: a browser that refuses, or an iPhone that wants Laffa on its home screen. */
  kind: 'unblock' | 'homeScreen'
  open: boolean
  onOpenChange(open: boolean): void
  /** False where the page that they come back to asks by itself. */
  hasAccount?: boolean
}

/** What only the person can do, step by step, as it is on their device. */
export function PushHelpSheet({ kind, open, onOpenChange, hasAccount = true }: PushHelpSheetProps) {
  const { t } = useTranslation()
  const { state, turnOn } = usePush()
  /** Why it is still not on, after they said that they allowed it. */
  const [problem, setProblem] = useState<'blocked' | PushProblem | null>(null)
  /** The button that opened it goes away once it is on. */
  const isDone = useRef(false)
  const isHome = kind === 'homeScreen'
  const signs = { ...SIGNS, tune: <Sign icon={SlidersHorizontal} name={t('push.help.siteSettings')} />, more: <Sign icon={Ellipsis} name={t('push.home.more')} /> }
  const change = (next: boolean) => {
    setProblem(null)
    onOpenChange(next)
  }
  // Only once it is open, because the server does not know the device.
  const steps = !open ? [] : isHome ? [...HOME, ...(hasAccount ? (['push.home.steps.4'] as const) : [])] : isApple() ? IPHONE : isComputer() ? DESKTOP : ANDROID
  return (
    <Sheet open={open} onOpenChange={change} nextFocus={() => (isDone.current ? pageToFocus() : null)} title={t(isHome ? 'push.home.title' : 'push.help.title')} hint={t(isHome ? 'push.home.why' : open && isApple() ? 'push.help.whyIphone' : 'push.help.why')}>
      <ol className="flex flex-col gap-3 py-1">
        {steps.map((step, index) => (
          <li key={step} className="flex gap-3">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-navy-800 text-small font-extrabold text-white">{index + 1}</span>
            <p className="min-w-0 pt-0.5 text-option">
              <Trans t={t} i18nKey={step} components={signs} />
            </p>
          </li>
        ))}
      </ol>
      {problem && <FieldError id="push-help-error">{t(problem === 'blocked' ? 'push.help.still' : PROBLEMS[problem])}</FieldError>}
      <div className="flex flex-col gap-2 pt-2">
        {!isHome && (
          <Button
            type="button"
            block
            loading={state === 'asking' || state === 'saving'}
            onClick={() => {
              setProblem(null)
              // It is said here, because not every page behind the sheet has a place for it.
              void turnOn().then((outcome) => {
                isDone.current = outcome === 'on' || outcome === 'off'
                if (outcome === 'on' || outcome === 'off') change(false)
                else setProblem(outcome)
              })
            }}
          >
            {t('push.help.done')}
          </Button>
        )}
        <Button type="button" variant={isHome ? 'secondary' : 'ghost'} block onClick={() => change(false)}>
          {t('common.back')}
        </Button>
      </div>
    </Sheet>
  )
}
