const ORDER = /^\/orders\/([^/]+)$/

/**
 * Whether this page already shows what a notification with this tag says. Only the page of an order changes by itself,
 * with everything about that order, prescription or craftsman. The answer to a complaint has a tag of its own, because
 * the page does not read it again. This site has no sound, so everywhere else the notification has to tell.
 */
export function isShownOn(pathname: string, tag: unknown): boolean {
  const id = ORDER.exec(pathname)?.[1]
  return id !== undefined && tag === `order-${id}`
}
