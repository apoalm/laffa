import { useSyncExternalStore } from 'react'

// Where the classes that start with "lg:" begin.
const query = () => window.matchMedia('(min-width: 64rem)')

function subscribe(onChange: () => void) {
  const wide = query()
  wide.addEventListener('change', onChange)
  return () => wide.removeEventListener('change', onChange)
}

/** True if a list and what is open in it fit next to each other. */
export const useIsWide = () => useSyncExternalStore(subscribe, () => query().matches, () => false)
