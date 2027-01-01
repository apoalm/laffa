/** The page itself, as a place for the focus. */
export function pageToFocus(): HTMLElement | null {
  const main = document.querySelector('main')
  if (!main) return null
  main.tabIndex = -1
  // Nothing in particular is chosen, so nothing is outlined.
  main.style.outline = 'none'
  return main
}

/** For a button that goes away with its answer: otherwise a screen reader starts again from the top. */
export function keepFocus(): void {
  // Once the page has drawn the answer.
  setTimeout(() => {
    if (document.activeElement === document.body) pageToFocus()?.focus({ preventScroll: true })
  }, 50)
}
