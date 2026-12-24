import type { Direction } from '@laffa/shared'
import { Direction as RadixDirection } from 'radix-ui'
import type { ReactNode } from 'react'

/** Gives Radix components (arrow keys, popper alignment) the page direction. */
export function DirectionProvider({ dir, children }: { dir: Direction; children: ReactNode }) {
  return <RadixDirection.DirectionProvider dir={dir}>{children}</RadixDirection.DirectionProvider>
}
