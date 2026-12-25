/** The place after the last one. Numbers may be missing in between. */
export const nextPosition = (items: readonly { position: number }[]) => Math.max(0, ...items.map(({ position }) => position)) + 1
