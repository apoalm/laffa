// These mirror `auth` in supabase/config.jsonc, and a test compares the two.

/** How long an SMS code stays valid. */
export const OTP_EXPIRY_SECONDS = 300

/** How soon another code can be sent to the same phone. */
export const OTP_RESEND_SECONDS = 45
