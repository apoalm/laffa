// Browsers read a backslash as a slash and drop tabs and newlines inside URLs.
const UNSAFE_CHARACTERS = /[\\\p{Cc}]/u

// Going back to the login page after logging in would loop.
const LOGIN_PATH = /^\/login([/?#]|$)/

/** Returns the path if it stays on this site, otherwise '/'. */
export function safeRedirect(path: string | undefined): string {
  const safe =
    path !== undefined &&
    path.startsWith('/') &&
    !path.startsWith('//') &&
    !UNSAFE_CHARACTERS.test(path) &&
    !LOGIN_PATH.test(path)
  return safe ? path : '/'
}
