// Browsers read a backslash as a slash and drop tabs and newlines inside URLs.
const UNSAFE_CHARACTERS = /[\\\p{Cc}]/u

// "." and ".." segments, also written as %2e. Normalizing them can turn
// "/..//evil.com" into "//evil.com", or "/x/../login" into "/login".
const DOT_SEGMENT = /\/(\.|%2e){1,2}(\/|$)/i

// Going back to the login page after logging in would loop. The router ignores case.
const LOGIN_PATH = /^\/login([/?#]|$)/i

/** Returns the path if it stays on this site, otherwise '/'. */
export function safeRedirect(path: string | undefined): string {
  if (path === undefined || !path.startsWith('/') || path.startsWith('//')) return '/'

  // Dots in the query or hash are ordinary text.
  const pathname = path.split(/[?#]/, 1).join('')
  const unsafe =
    UNSAFE_CHARACTERS.test(path) || DOT_SEGMENT.test(pathname) || LOGIN_PATH.test(path)
  return unsafe ? '/' : path
}
