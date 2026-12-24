/** The same for the browser and the server. The key is the publishable one. */
export type SupabaseConfig = {
  url: string
  publishableKey: string
  /** Ports of localhost share cookies, so each site has its own name. */
  cookieName: string
}

/** Both Supabase clients use it, so that they find the same session. */
export const authCookie = ({ cookieName }: SupabaseConfig) => ({
  name: cookieName,
  secure: import.meta.env.PROD,
})
