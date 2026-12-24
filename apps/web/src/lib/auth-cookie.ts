/** Both Supabase clients use it. Ports of localhost share cookies, so each app has its own name. */
export const AUTH_COOKIE = {
  name: 'laffa-web-auth',
  secure: import.meta.env.PROD,
}
