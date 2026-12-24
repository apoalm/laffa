# @laffa/web-core

What the customer site and the partners site share. This page is the map of the session code: who is
signed in, and what the page knows about them.

## The five files

| File | Its job |
| --- | --- |
| `src/lib/bootstrap-client.ts` | Holds the page data in the browser: language, support phone and profile |
| `src/auth/session.ts` | Signs in and out, and follows what other tabs do (`followSession`) |
| `src/auth/login.ts` | What the sign-in form does, and where it goes after each step |
| `src/auth/login-page.ts` | Rules without state: which step the URL may show, and where to go instead |
| `src/auth/login-store.ts` | What the form remembers, in memory only, such as the phone number. `remembered-code.ts` keeps the number in `sessionStorage` while a code is awaited |

## Who writes the page data

- The server reads it once per page (`src/server/bootstrap.server.ts`), and the browser starts with that.
- After that only `bootstrap-client.ts` writes it. Its header lists the rules for late and partial answers.
- `profileKnown: false` without a profile means "not known yet", never "guest". Ask `isAccountUnknown`.
- The server drops a session only if Supabase refused it for good, not after a rate limit or an outage.

## What each Supabase event does

Supabase repeats `SIGNED_IN` whenever a tab is seen again, so `followSession` compares users, not events.

| Event | Effect |
| --- | --- |
| `INITIAL_SESSION` | Only remembers who the stored user is |
| `SIGNED_IN`, `SIGNED_OUT`, `TOKEN_REFRESHED` from this tab's own call | Nothing: the caller loads or forgets the profile |
| The same three, with another user or none | `takeOver`: forgets the last user at once, then loads the next one |
| The same three, with the same user | `catchUp`: loads a missing profile, or asks for a known one again, at most once a minute (30 seconds on the name step) |
| Any other | Nothing |

## What stops a save to the wrong account

All tabs share one session, so another person can sign in while a form is open.

1. The form passes the id of the user it was opened for. `requireUser` in `packages/api/src/auth.ts` sends
   nothing if the stored session belongs to somebody else.
2. `takeOver` and `signOutThisDevice` call `stopPasswordSaves`, which aborts a password save that is running.
3. `takeOver` also empties the login store. A new form replaces the old one, and none shows until the next
   account has loaded.

## The fragile spot

`src/lib/limited-fetch.ts` knows Supabase requests only by their looks:

- **A password save is any `PUT`.** If we ever call Supabase with `PUT` for something else, a sign-out would
  abort that too. If Supabase changes the method, nothing would stop a password save, and its late answer
  could bring the old session back.
- An upload is a URL that ends with `/functions/v1/upload-media`. It gets 90 seconds, and everything else 20.
- A token refresh is a URL with `grant_type=refresh_token`. Its 429 becomes a 503, so that Supabase tries
  again instead of ending the session.

`src/auth/session.test.ts` runs the real Supabase client. Run it after every update of `@supabase/*`.
