import { Button } from '@laffa/ui/components/button'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

type OrderButtonsProps = { name: string; index: number; count: number; onMove(step: -1 | 1): void }

/** Moves something up or down in its list. */
export function OrderButtons({ name, index, count, onMove }: OrderButtonsProps) {
  const { t } = useTranslation()
  const up = useRef<HTMLButtonElement>(null)
  const down = useRef<HTMLButtonElement>(null)
  const pressed = useRef<-1 | 1 | null>(null)

  // A row that moves in the page loses the focus, and so does an arrow that is no longer of use.
  useLayoutEffect(() => {
    if (pressed.current === null) return
    const [same, other] = pressed.current < 0 ? [up, down] : [down, up]
    pressed.current = null
    const target = same.current?.disabled ? other : same
    target.current?.focus()
  }, [index])

  const move = (step: -1 | 1) => {
    pressed.current = step
    onMove(step)
  }
  const look = { type: 'button', variant: 'ghost', size: 'icon-sm' } as const
  return (
    <div className="flex shrink-0">
      <Button ref={up} {...look} aria-label={t('common.moveUp', { name })} disabled={index === 0} onClick={() => move(-1)}>
        <ArrowUp aria-hidden />
      </Button>
      <Button ref={down} {...look} aria-label={t('common.moveDown', { name })} disabled={index === count - 1} onClick={() => move(1)}>
        <ArrowDown aria-hidden />
      </Button>
    </div>
  )
}
