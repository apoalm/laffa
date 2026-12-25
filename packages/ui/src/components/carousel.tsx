import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Children, type ReactNode, useEffect, useRef, useState } from 'react'

import { cn } from '../lib/utils'

const EVERY_MS = 5_000

type CarouselProps = {
  label: string
  /** The name of a slide, and of its dot. The first is 1. */
  slideLabel(index: number): string
  previousLabel: string
  nextLabel: string
  children: ReactNode
}

/** Slides that move by themselves and by hand. The browser does the swiping, in the direction of the page. */
export function Carousel({ label, slideLabel, previousLabel, nextLabel, children }: CarouselProps) {
  const slides = Children.toArray(children)
  const count = slides.length
  const track = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  const [isHeld, setIsHeld] = useState(false)
  // Slides can go away while the page is open.
  const index = Math.min(current, count - 1)

  function show(next: number) {
    const element = track.current
    if (!element) return
    const [first, slide] = [element.children[0], element.children[(next + count) % count]]
    if (!(first instanceof HTMLElement) || !(slide instanceof HTMLElement)) return
    // From right to left both numbers are negative, as the browser counts there.
    const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    element.scrollTo({ left: slide.offsetLeft - first.offsetLeft, behavior: isCalm ? 'auto' : 'smooth' })
  }

  const move = useRef(show)
  useEffect(() => {
    move.current = show
  })
  useEffect(() => {
    if (count < 2 || isHeld || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const timer = setInterval(() => move.current(index + 1), EVERY_MS)
    return () => clearInterval(timer)
  }, [count, isHeld, index])

  const arrow =
    'absolute inset-y-0 z-10 my-auto hidden size-12 cursor-pointer items-center justify-center rounded-full bg-card shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:flex'
  return (
    <section
      aria-label={label}
      onPointerEnter={() => setIsHeld(true)}
      onPointerLeave={() => setIsHeld(false)}
      onPointerCancel={() => setIsHeld(false)}
      onFocus={() => setIsHeld(true)}
      onBlur={() => setIsHeld(false)}
    >
      <div className="relative">
        <div
          ref={track}
          onScroll={({ currentTarget }) => setCurrent(Math.round(Math.abs(currentTarget.scrollLeft) / currentTarget.clientWidth))}
          className="flex snap-x snap-mandatory overflow-x-auto rounded-2xl [scrollbar-width:none]"
        >
          {slides.map((slide, position) => (
            <div key={position} role="group" aria-label={slideLabel(position + 1)} className="w-full shrink-0 snap-start snap-always">
              {slide}
            </div>
          ))}
        </div>
        {count > 1 && (
          <>
            <button type="button" aria-label={previousLabel} onClick={() => show(index - 1)} className={cn(arrow, 'start-5')}>
              <ChevronLeft aria-hidden className="size-5 rtl:-scale-x-100" />
            </button>
            <button type="button" aria-label={nextLabel} onClick={() => show(index + 1)} className={cn(arrow, 'end-5')}>
              <ChevronRight aria-hidden className="size-5 rtl:-scale-x-100" />
            </button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="flex justify-center pt-1">
          {slides.map((_, position) => (
            <button
              key={position}
              type="button"
              aria-label={slideLabel(position + 1)}
              aria-current={position === index || undefined}
              onClick={() => show(position)}
              className="group flex h-6 cursor-pointer items-center px-1.5 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="h-2 w-2 rounded-full bg-navy-200 group-aria-[current]:w-6 group-aria-[current]:bg-orange-500 motion-safe:transition-[width]" />
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
