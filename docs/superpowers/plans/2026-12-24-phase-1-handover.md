# المرحلة 1 (الأساس): التسليم

الخطة: [2026-12-24-phase-1-foundation.md](2026-12-24-phase-1-foundation.md). الملف ده للمراجعة: النصوص اللي اتكتبت ومش في التصميم، والقرارات اللي اتاخدت وقت التنفيذ.

## النصوص اللي محتاجة مراجعتك (63)

النصوص اللي جاية من التصميم مش هنا. لو عايز تغيّر جملة، ابعت رقمها والبديل.

### اللي بيظهر في الموقعين

| # | عربي | English | المكان |
|---|---|---|---|
| 1 | لفه | لفه | `common.wordmark` |
| 2 | رجوع | Back | `common.back` |
| 3 | رجوع للرئيسية | Back to home | `common.home` |
| 4 | جرّب تاني | Try again | `common.retry` |
| 5 | بنحمّل | Loading | `common.loading` |
| 6 | اللغة | Language | `common.language` |
| 7 | العربي | English | `common.languageName` |
| 8 | مقدرناش نغيّر اللغة. اتأكد من النت وجرّب تاني. | We couldn’t change the language. Check your connection and try again. | `common.languageFailed` |
| 9 | الإشعارات | Notifications | `common.notifications` |
| 10 | مطلوب | Required | `common.required` |
| 11 | الصفحة دي مش موجودة | This page doesn’t exist | `notFound.title` |
| 12 | ممكن اللينك يكون غلط، أو الصفحة اتشالت. | The link may be wrong, or the page was removed. | `notFound.body` |
| 13 | حصلت مشكلة | Something went wrong | `failure.title` |
| 14 | جرّب تاني كمان شوية. | Try again in a moment. | `failure.body` |
| 15 | كلمة السر ضعيفة. اختار 8 حروف أو أرقام على الأقل. | This password is too weak. Use at least 8 letters or numbers. | `errors.weak_password` |
| 16 | اكتب اسمك، من حرفين لـ 80 حرف. | Enter your name, 2 to 80 letters. | `errors.name_invalid` |
| 17 | جرّبت كتير ورا بعض. استنى شوية وجرّب تاني. | Too many tries. Wait a little and try again. | `errors.too_many_requests` |
| 18 | مينفعش نبعت كود تاني دلوقتي. استنى شوية وجرّب تاني. | We can’t send another code yet. Wait a little and try again. | `errors.too_many_codes` |
| 19 | الرسالة متبعتتش. اتأكد من الرقم وجرّب تاني. | The text message wasn’t sent. Check the number and try again. | `errors.sms_failed` |
| 20 | الرقم ده ليه حساب. ادخل بكلمة السر. | This number already has an account. Sign in with your password. | `errors.already_registered` |
| 21 | اختار شغلك من القايمة. | Choose your work from the list. | `errors.role_not_allowed` |
| 22 | دخولك انتهى. ارجع واكتب رقمك تاني. | Your session has ended. Go back and enter your number again. | `errors.not_authenticated` |
| 23 | مقدرناش نتصل. اتأكد من النت وجرّب تاني. | We couldn’t connect. Check your connection and try again. | `errors.network` |
| 24 | حصلت مشكلة. جرّب تاني كمان شوية. | Something went wrong. Try again in a moment. | `errors.unknown` |
| 25 | حسابي | Account | `account.title` |
| 26 | رقم الموبايل | Mobile number | `account.phone` |
| 27 | كود الدعوة | Invite code | `account.invite.label` |
| 28 | انسخ كود الدعوة | Copy invite code | `account.invite.copy` |
| 29 | الكود اتنسخ. | Code copied. | `account.invite.copied` |
| 30 | مقدرناش ننسخ الكود. انسخه بإيدك. | We couldn’t copy the code. Copy it by hand. | `account.invite.copyFailed` |
| 31 | اخرج | Sign out | `account.signOut` |
| 32 | سجّل دخول عشان تتابع شغلك مع لفه، أو اعمل حساب شريك جديد. | Sign in to manage your work with Laffa, or create a partner account. | `auth.welcome.partnersBody` |
| 33 | اظهر كلمة السر | Show password | `auth.password.show` |
| 34 | اخفي كلمة السر | Hide password | `auth.password.hide` |
| 35 | هتشتغل معانا إيه؟ | What will you do with Laffa? | `auth.profile.role.title` |
| 36 | تاجر | Merchant | `auth.profile.role.merchant` |
| 37 | مندوب توصيل | Delivery driver | `auth.profile.role.driver` |
| 38 | صنايعي | Craftsman | `auth.profile.role.craftsman` |

### موقع العميل

| # | عربي | English | المكان |
|---|---|---|---|
| 39 | لفه | Laffa | `meta.title` |
| 40 | كل اللي محتاجه من محلات بلدك، لحد باب البيت. | Everything from your town’s shops, right to your door. | `meta.description` |
| 41 | {{page}} \| لفه | {{page}} \| Laffa | `meta.pageTitle` |
| 42 | الرقم ده بتاع حساب شريك | This number belongs to a partner account | `wrongApp.title` |
| 43 | الموقع ده للعملاء بس. عشان تتابع شغلك، ادخل من موقع الشركاء. | This site is for customers only. To manage your work, sign in on the partners site. | `wrongApp.body` |
| 44 | روح لموقع الشركاء | Go to the partners site | `wrongApp.openPartners` |
| 45 | اتصفح كزائر | Browse as guest | `wrongApp.guest` |

### موقع الشركاء

| # | عربي | English | المكان |
|---|---|---|---|
| 46 | شركاء لفه | Laffa Partners | `meta.title` |
| 47 | موقع شركاء لفه: التجار والمندوبين والصنايعية. | The site for Laffa’s merchants, delivery drivers and craftsmen. | `meta.description` |
| 48 | {{page}} \| شركاء لفه | {{page}} \| Laffa Partners | `meta.pageTitle` |
| 49 | لوحة التاجر | Merchant dashboard | `areas.merchant` |
| 50 | لوحة المندوب | Driver dashboard | `areas.driver` |
| 51 | لوحة الصنايعي | Craftsman dashboard | `areas.craftsman` |
| 52 | لوحة الأدمن | Admin dashboard | `areas.admin` |
| 53 | شوف الحالة تاني | Check again | `review.checkAgain` |
| 54 | حسابك تحت المراجعة | Your account is under review | `pending.title` |
| 55 | بنراجع حسابك دلوقتي، وهتقدر تبدأ الشغل أول ما نوافق عليه. | We’re reviewing your account now. You can start working as soon as we approve it. | `pending.body` |
| 56 | لسه بنراجع حسابك. | We’re still reviewing your account. | `pending.unchanged` |
| 57 | حسابك متوافقش عليه | Your account wasn’t approved | `rejected.title` |
| 58 | عشان تعرف السبب، كلّم خدمة العملاء. | To find out why, contact customer support. | `rejected.body` |
| 59 | لسه مفيش جديد. | Nothing has changed yet. | `rejected.unchanged` |
| 60 | الرقم ده بتاع حساب عميل | This number belongs to a customer account | `wrongApp.title` |
| 61 | الموقع ده لشركاء لفه بس. عشان تطلب، ادخل من موقع العملاء. | This site is for Laffa’s partners only. To place an order, use the customer site. | `wrongApp.body` |
| 62 | روح لموقع لفه | Go to the Laffa site | `wrongApp.openWeb` |
| 63 | ادخل برقم تاني | Use another number | `wrongApp.otherNumber` |

## كل القرارات وقت التنفيذ (68)

من سجل التنفيذ زي ما هو. آخر كل سطر: التكلفة لو القرار طلع غلط.

- R1: profile_not_found stays script-only, not in AppErrorCode — no UI calls grant_admin — cost: one line.
- R2: Task 8 creates routes/login.tsx with validateSearch and a minimal placeholder; Task 9 fills it — cost: none.
- R3: Task 8 adds the account.* rows of Task 9's table verbatim; Task 9 adds the rest — cost: none.
- R4: duplicated thin server lib in both apps stands — user approved it in the plan; CLAUDE.md fixes the package list — cost: later extraction.
- R5: work in the main checkout on a feature branch, no worktree — plan step 1 names the branch; the Supabase link state is git-ignored and local — cost: none.
- R6: implementers may push feat/phase-1-foundation for tasks 5, 6, 11 — plan steps say so and pgTAP only runs in CI — cost: none.
- R7: class patterns also accept a leading or trailing `!` — CLAUDE.md bans physical classes outright, the plan regex missed the important modifier — cost: none. Goes in Task 1's fix round.
- R8: commit trailer names the model that wrote the commit — accurate attribution — cost: none.
- R9: Zod issue messages are AppErrorCode values (invalid_phone, weak_password, code_invalid, name_invalid), phoneSchema outputs E.164, empty invite code becomes undefined — one error vocabulary for UI, db and mobile — cost: small rewrite of messages.
- R10: normalizeEgyptPhone also accepts 201XXXXXXXXX without + (12 digits, unambiguous; the shape Supabase returns and people paste) — cost: none. Task 2 fix round.
- R11: safeRedirect rejects /login case-insensitively, since the router matches that way — avoids a loop — cost: none. Task 2 fix round.
- R12: inviteCodeSchema also converts Arabic-Indic digits — same keyboard case as phone and OTP — cost: none.
- R13: semantic names: design `accent`->--primary, `accent-hover`->--primary-hover, `danger`->--danger and shadcn --destructive, shadcn --accent = navy-50 — stated in design-tokens.md section 9 — cost: none.
- R14: load Cairo from the per-weight files that carry unicode-range (@fontsource/cairo/400.css etc.) instead of the arabic/latin subset files — without ranges every page downloads both scripts — cost: a latin-ext file that loads only when needed. Task 3 fix round.
- R15: lint also bans arbitrary values for color, text size, radius and shadow (text-[13px], bg-[#fff]) — CLAUDE.md forbids values outside the design system; layout sizes stay allowed — cost: add a token when a design value is missing. Task 3 fix round.
- R16: --muted = sand-200 — the design's skeleton and neutral fills use it — cost: one variable.
- R17: PasswordInput takes showLabel/hideLabel, OtpInput takes aria-label, EmptyState takes shape 'tile'|'circle' — packages/ui holds no UI strings, and the guest account icon is a circle in the design — cost: small prop change.
- R18: tile shape 26/26/12/12 becomes token --radius-tile (26px) used with rounded-b-xl — the value is in design-tokens.md section 4 — cost: none.
- R19: Field gets hideLabel (visually hidden label) — the OTP screens show no label but need a name — cost: one prop.
- R20: EmptyState gets size 'default'|'page'; page renders an h1 with text-h1 and text-body — the suspended screen's look — cost: one prop.
- R21: expired OTP = disabled boxes, no red border, error below (customer-login-phone.png). The wrong-code color stays red until the user answers.
- R22: controller pushes the branch and opens a draft PR before Task 5 (plan Task 5 step 4) — ci.yml runs on pull_request, so pgTAP needs the PR first, and it proves the quality job — cost: none.
- R23: when a new auth user takes a phone still held by an orphaned profile (its auth user is gone), the trigger clears the old profile's phone — otherwise deleting a user would block that number forever — cost: none, history rows keep their id.
- R24: 00_guards also asserts anon has no write privilege on any public table — cheap, protects later phases.
- R25: service_role updates only role, status, full_name, locale on profiles — phone and invite_code are owned by the trigger, a drifted phone could block a sign-up — cost: one grant later if needed.
- R26: a registered account must keep a name: check (status = 'incomplete' or full_name is not null) — cost: the account-deletion phase must relax it when it scrubs names. Task 6: grant_admin on an incomplete account raises registration_incomplete.
- R27: phone_status limit counts IPv6 by /64 — one client owns a whole /64 — cost: none.
- R28: grant_admin raises invalid_phone, profile_not_found or registration_incomplete (follows R26) — script-only codes.
- R29: .gitignore gets !.env*.example, since .env.* would hide .env.admin.example — cost: none.
- R30: complete_registration requires a phone on the profile (raises invalid_phone), and config pins enable_anonymous_sign_ins false — every account is a phone account — cost: none.
- R31: phone_status deletes expired rows of every IP, not just the caller's — keeps the table small and does not retain visitors' IPs, no cron needed — cost: one index.
- R32: phone_status returns enum public.phone_state ('new','registered'), not text as in the brief — closes the cast leak, JSON values unchanged — cost: none.
- R33: keep 60 per 10 minutes for now (brief value); before launch revisit it with the other limits because Egyptian carriers share IPv4 — cost: one migration.
- R34 (replaces R32): phone_status returns void and answers through response.status: 200 registered, 202 new, anything else is an error — a client can cast or filter a returned value and roll the count back, but it cannot read the status without the call committing. Chosen over an Edge Function (more parts, a deploy, cold starts) and over accepting the gap. Must be proven over HTTP against the PostgREST in CI's local stack — cost if wrong: one small migration and Task 7's checkPhone.
- R35: completeRegistration resolves on already_registered — a lost reply must not trap the user; the caller reloads the profile, which decides where to go — cost: none.
- R36: OTP_EXPIRY_SECONDS (300) and OTP_RESEND_SECONDS (45) live in packages/shared with a test that compares them to supabase/config.jsonc — UI and config must not drift — cost: none.
- R37: toAppError also maps weak_password -> weak_password, and a missing or expired session (AuthSessionMissingError, session_not_found, session_expired, bad_jwt, no_authorization) -> not_authenticated — the codes exist and the UI needs them — cost: none. Task 7 fix round.
- R38: getSettings in loadBootstrap has a 2 second limit, getProfile 5 seconds — Review Focus 5 says a slow Supabase must not block the page — cost: a slow visitor may see the default language once.
- R39: session cookies are Secure in production builds; bootstrap responses are private, no-store — a shared cache must never serve one user's page to another — cost: none.
- R40: .claude/launch.json with web 3000 and partners 3001 is committed — both the user and the agent preview from it — cost: none.
- R41: page title of EmptyState is 24px as measured in the design (replaces the text-h1 in R20); login titles are 24px too — screens win over my estimate — cost: none.
- R42: pin @tanstack/react-start 1.170.1 and @tanstack/react-router 1.171.0 (5 Dec) instead of 1.170.3 and 1.172.1 (23 Dec) — pnpm's 24-hour release age refuses the newer ones and would fail CI; ARCHITECTURE only needs 1.169+; never exclude packages from the age check — cost: a later routine update. Task 8 fix round.
- R43: Bootstrap gains `incomplete: boolean`; the browser refetches once after hydration and on the next navigation while it is true — a short outage must not turn a signed-in customer into a guest for the visit — cost: one extra request after a failure.
- R44: other-tab sign-out (review minor 5) goes to Task 9: listen for SIGNED_OUT / SIGNED_IN and refresh the bootstrap.
- R45: sign-out writes profile null into the cached bootstrap itself, without depending on a refetch — simplest state that cannot be cancelled or overtaken — cost: none.
- R46: LoginFlow gets onVerified(next: 'profile' | 'new-password') — after a code is verified the app must refresh the bootstrap before the step changes, because resolveLoginStep needs the profile — cost: one prop.
- R47: back from profile or new-password signs out locally and returns to the phone step — a verified but unfinished session would otherwise send the user straight back — cost: none.
- R48: the code is submitted by the button only, as drawn; no auto-submit — cost: none.
- R49: welcome title is 28px (text-h1) as measured; other login titles 24px — the screen wins — cost: none.
- R50: LoginFlow's headerEnd slot for the language button stands — the button needs app state — cost: none.
- R51: while signIn or verifyCode runs, leaving is allowed, but a success that lands after leaving is signed out on this device before anything else happens — blocking the back arrow on a slow network would trap people — cost: none.
- R52: minor 4 (two tabs on the name step) — check the registration state right before setPassword only if it needs no extra request in the normal path; otherwise defer.
- R53: +201000000005 is allowed for one live sign-up on the final sign-up code — inside the user's approval of the plan's laffa-dev trial with test numbers — cost: one more test account.
- R54: a sign-in or verify request that takes over 20 seconds ends as a network error, and a success after that is signed out — bounds the queue so slow networks never trap anyone (R51) — cost: a very slow success must be retried.
- R55: focus rechecks of an unfinished account only on the name step and at most once per 30 seconds — cost: none.
- R56: one 20 second limit, in the browser client's fetch; drop the form's own timer and the late-success undo machinery — the fetch really stops the request, so the guards protect against nothing — cost: apps must pass the limited fetch (Task 10 does; mobile later too).
- R57: the wrong-account risk is settled where the save happens: setPassword and completeRegistration refuse (not_authenticated) when the stored session's user is not the one this form verified, read locally; and a takeover clears the page's profile and returns the form to its start — one invariant beats many UI guards — cost: none.
- R58 (replaces R4): the code both apps need (session following, page-data cache, request clients, limited fetch, locale, head, sign-in controller, status pages) moves from apps/web to a new web-only package packages/web-core (@laffa/web-core); createServerFn wrappers, routes, env and app config stay in each app — the plan accepted duplication for about 100 thin lines, and it is now about 900 lines of subtle session code that took four review rounds; two copies would drift — cost: one package in the structure (docs updated in Task 11), easy to fold back.
- R59: /pending and /rejected offer "check again" and sign out; the support button shows only when a support phone is set — a pending partner must see an approval without reinstalling anything — cost: none.
- R60: keep the noindex tag and header, and let robots.txt allow crawling on the partners site — a crawler that may not read the page never sees noindex; my dispatch asked for both — cost: none.
- R61: the page data says separately whether the profile is known, so a settings failure alone never blocks a guest from the login page — cost: one field.
- R62: when a tab becomes visible, a signed-in visitor's profile is refreshed in the background at most once a minute — approvals, suspensions and role changes must reach an open page; RLS already protects the data — cost: a small request per return to the tab.
- R63: a session the auth server refuses counts as a guest and its cookie is cleared; only real outages show the connection problem — cost: none.
- R64: waiting for another account to load shows a skeleton, not the error page — the Skeleton component exists in the design — cost: none.
- R65: Task 11 docs also record packages/web-core, exact TanStack pins, and the pre-launch list. Step 6 (first admin on laffa-dev) is the controller's with the user, not the implementer's.
- R66: a customer with an unfinished account may browse `/` like a guest; only /account (and ordering, in phase 5) leads to the name step — guests may browse everything by design — cost: none.
- R67: the uploaded e2e report may hold values of the throwaway CI stack (test password, publishable key, session tokens); the secret key stays out — a trace on retry needs them and they die with the stack — cost: none.
- R68: the one fix wave takes Important 1-2, Minor 1, 3, 4, 7, 8 and T11 (1), (2), (4), (5). Minor 5 (packages/api convention) is decided at the start of phase 2; Minor 2 (sessionStorage for the phone) and 6 (GraphQL) go to the user — cost: none.

## ملاحظات صغيرة متأجلة

راجعتها المراجعة الأخيرة. اللي كان لازم يتصلّح قبل الدمج اتصلّح (429، وحد الوقت لبيانات الصفحة، وبنود Task 11 رقم 1 و2 و4 و5)، والباقي ينفع يستنى.

- Task 1: minor (deferred): no-restricted-globals misses globalThis.x; no-restricted-imports misses dynamic import()
- Task 2: minor (deferred): money.ts NUMBER_TAGS maps both locales to en-EG; negative amounts untested (needed by phase 7 wallet); passwordSchema has no 72-char max; \p{Cc} needs a Hermes check before the mobile phase
- Task 2: minor (deferred): safeRedirect keeps '/login ' (trailing space) and '/%6Cogin' — same-site, possible loop only; check in Task 9 against the router
- Task 3: minor (deferred): allowed list in token-classes.test.ts lacks group/item, peer/input and bracket-variant cases; var() inside a border shorthand and inline style props are not linted
- Task 4: minor (deferred): phone/password inner input should use focus:outline-hidden (stray line in forced colors); loading button takes hover color; asChild child with its own onClickCapture bypasses the guard
- Task 5: minor (deferred): view guard does not list materialized views
- Task 5: minor (deferred): normalize.js drops a property named __InternalSupabase at any depth (theoretical)
- Task 6: minor (deferred to Task 11): phone-status.mjs line 107 should assert the expected status per attack; no tests for skip locked, soft-deleted logins
- Task 6: minor (deferred): profiles.full_name check uses plain btrim, so an update can set a name of only no-break spaces; fix in a phase 2 migration
- Task 7: minor (deferred): updateProfileLocale succeeds on zero rows; sms_send_failed may arrive as network once a real provider is set (check with the provider)
- Task 8: minor (deferred): offline sign-out with an expired access token waits about 25 s inside auth-js; a token the server refuses without clearing the cookie costs one extra request per navigation until it expires
- Task 8: minor (deferred): support phone stays missing until reload if settings failed before a sign-out
- Task 9: minor (deferred): the takeover shows the connection-problem page while the next account loads (no design for waiting); a few-millisecond window in (c) accepted
- Task 9: minor (deferred): the new-password step does not show whose account it is; showing the phone there would close the last rare two-person case
- Task 10: minor (for the final review): (a) a 429 or a non-JSON 4xx on a server-side token refresh signs the visitor out, confirmed — candidate for the final fix wave; (b) bad_jwt for an expired token with a lagging server clock deletes a refreshable session (HS256 only); (c) a takeover during a background refresh shows the error page instead of the skeleton; (d) the browser's page-data request has no time limit, so a hanging one delays "Check again"
- Task 11: minor (for the final fix wave): (1) freePhone should accept 404; (2) hide `supabase start` output; (3) test that grant-admin refuses remote http; (4) ARCHITECTURE line 436 exception for suspended/unfinished; (5) say in CLAUDE.md that test:e2e runs only in CI; (6) comment on __reactProps; (7) chunk-size warning noise; (8) sideways-scroll check on role areas
- Final: minor (deferred): an account the server could not identify whose session turns out dead keeps the connection-problem page until one press; an HTML 4xx on a refresh in the browser still ends an expired session; README line 31 omits the first-event exception; a failing `supabase start` in CI is untested
