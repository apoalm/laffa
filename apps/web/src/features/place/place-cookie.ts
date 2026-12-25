import { createIsomorphicFn } from '@tanstack/react-start'
import { getCookie } from '@tanstack/react-start/server'

import { formatPlace, parsePlace, type Place } from './place'

const NAME = 'laffa_place'
const ONE_YEAR = 60 * 60 * 24 * 365

/** Nothing in the browser, where the compiler takes the import away with it. */
const readFromRequest = createIsomorphicFn().server(() => parsePlace(getCookie(NAME)))

/** For a browser that keeps no cookies. It lasts until the page is loaded again. */
let remembered: Place | null = null

function readFromDocument(): Place | null {
  const value = document.cookie.split('; ').find((cookie) => cookie.startsWith(`${NAME}=`))?.slice(NAME.length + 1)
  return value === undefined ? remembered : parsePlace(value)
}

/** What the visitor chose on this device, so that the server renders the right town at once. */
export const readPlace = (): Place | null => (typeof document === 'undefined' ? (readFromRequest() ?? null) : readFromDocument())

/** In the browser only. */
export function savePlace(place: Place) {
  const secure = location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${NAME}=${formatPlace(place)}; Path=/; Max-Age=${ONE_YEAR}; SameSite=Lax${secure}`
  remembered = navigator.cookieEnabled ? null : place
}
