import { describe, expect, test } from 'vitest'

import { restrictedPhysicalClasses } from './rtl-classes.js'
import { restrictedArbitraryClasses } from './token-classes.js'

const isArbitrary = (className: string) =>
  restrictedArbitraryClasses.some(({ pattern }) => new RegExp(pattern).test(className))

const banned = [
  // colors
  'bg-[#fff]',
  'text-[#D43F0C]',
  'border-[#eee]',
  'border-s-[#eee]',
  'border-t-[rgb(0,0,0)]',
  'hover:text-[red]',
  'bg-[oklch(0.5_0.1_20)]',
  'bg-[var(--brand)]',
  'bg-[color:var(--brand)]',
  'bg-[linear-gradient(to_right,red,blue)]',
  'ring-[#000]',
  'ring-offset-[white]',
  'outline-[2px_solid_red]',
  'fill-[#000]',
  'stroke-[hsl(0_0%_0%)]',
  'from-[#000]',
  'via-[red]',
  'to-[#fff]',
  'decoration-[red]',
  'caret-[red]',
  'accent-[red]',
  'divide-[#eee]',
  '[color:red]',
  '[background-color:#fff]',
  // text size, line height, weight, family
  'text-[13px]',
  'md:text-[0.8rem]',
  'text-[length:var(--x)]',
  'text-body/[20px]',
  'text-h3/(--x)',
  'leading-[20px]',
  'font-[500]',
  '[font-size:13px]',
  // radius
  'rounded-[10px]',
  'rounded-t-[8px]',
  'rounded-ss-[8px]',
  'rounded-[min(var(--radius-lg),10px)]',
  // shadow
  'shadow-[0_0_4px_red]',
  'drop-shadow-[0_0_4px_red]',
  'inset-shadow-[0_0_4px_red]',
  'text-shadow-[0_0_4px_red]',
  '[box-shadow:0_0_4px_red]',
  // important at either end, variants, and the (--x) shorthand
  '!text-[13px]',
  'text-[13px]!',
  'md:!bg-[#fff]',
  'data-[state=open]:rounded-[4px]!',
  '[&_svg]:text-[13px]',
  'text-(--x)',
  'bg-(--x)',
  'border-(--x)',
  'rounded-(--x)',
  'shadow-(--x)',
  'leading-(--x)',
  'font-(--x)',
  '!text-(--x)',
  'bg-(--x)!',
  // a /modifier does not make an arbitrary value acceptable
  'bg-[#fff]/50',
  'text-[#D43F0C]/80',
  'hover:bg-[#000]/10',
  'border-[#eee]/40',
  'ring-[red]/30',
  'from-[#000]/60',
  'bg-(--x)/50',
  'text-(--x)/50',
  'bg-[#fff]/50!',
  '!bg-[#fff]/[0.5]',
  'bg-[#fff]/(--x)',
  'text-[13px]/6',
  'text-[13px]/tight',
  'shadow-[0_0_4px_red]/50',
  'text-h3/[20px]',
  'text-body/(--x)',
]

const allowed = [
  'w-[68px]',
  'h-[52px]',
  'max-w-[280px]',
  'grid-cols-[1fr_auto]',
  'aspect-[16/7]',
  'border-[1.5px]',
  'border-s-[1.5px]',
  'ring-[3px]',
  'outline-[2px]',
  'stroke-[1.75]',
  'border-[length:var(--w)]',
  'w-[var(--x)]',
  'w-(--x)',
  'bg-[url(/a.png)]',
  'fill-[url(#grad)]',
  'bg-primary',
  'bg-primary/[0.5]',
  'text-body',
  'text-primary/50',
  'border-2',
  'rounded-t-3xl',
  'shadow-sheet',
  'leading-6',
  'data-[state=open]:bg-primary',
  '[&_svg]:size-4',
  'supports-[color:red]:flex',
  'bg-scrim/80',
  'bg-primary/50',
  'w-1/2',
  'inset-x-1/2',
  'aspect-16/7',
]

describe('restrictedArbitraryClasses', () => {
  test.each(banned)('bans %s', (c) => expect(isArbitrary(c)).toBe(true))
  test.each(allowed)('allows %s', (c) => expect(isArbitrary(c)).toBe(false))

  test('tells the reader to add a token', () => {
    for (const { message } of restrictedArbitraryClasses) expect(message).toContain('Add a token')
  })

  test('does not overlap the physical-direction list on the allowed classes', () => {
    const physical = allowed.filter((c) =>
      restrictedPhysicalClasses.some(({ pattern }) => new RegExp(pattern).test(c)),
    )
    expect(physical).toEqual([])
  })
})
