# جرس الإشعارات مكان زرار اللغة: الخطة

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** كل واحد يلاقي اللي حصل في جرس فوق، من غير ما يحتاج إذن المتصفح، واللغة تتغير من "حسابي" بس.

**Architecture:** trigger على صف الانتظار الحالي (`private.push_messages`) بيكتب صف لكل واحد في جدول `public.notifications`، بنفس القيم اللي الإشعار بيتكتب بيها. الموقعين بيقروا الجدول ده بـ RLS، وبيكتبوا النص بنفس الكود بتاع `send-push`. والجرس والقايمة وصف اللغة مرة واحدة في `packages/web-core`.

**Tech Stack:** Postgres (trigger, RLS, pgTAP)، وTanStack Query وRouter، وRadix Popover (من `radix-ui` الموجودة)، وVitest، وPlaywright. **مفيش مكتبة جديدة.**

**Spec:** [2027-01-02-notifications-bell-design.md](../specs/2027-01-02-notifications-bell-design.md). والشاشات: [customer-bell.png](../../design/screens/customer-bell.png) و[partners-bell.png](../../design/screens/partners-bell.png)

## Global Constraints

- قواعد `CLAUDE.md` كلها. وبالذات: `security definer` معاها `set search_path = ''`، و`grant` صريح، وRLS، وlogical properties بس، وأي key في `ar.json` و`en.json` مع بعض.
- **الجرس مبيوقفش حاجة:** الـ trigger جواه `exception when others then raise warning`. لو وقع، الإشعار والأوردر بيكملوا.
- **مفيش بيانات عميل في الجدول:** `details` من `private.push_values` بس.
- مبيدخلش الجرس: `order_offer` و`job_offer` و`account_rejected`. الباقي (36 نوع) بيدخل.
- `supabase/functions/send-push` **مبيتغيرش فيها حرف**، فمفيش رفع.
- مفيش لحظة في الـ commits حد فيها مش عارف يغيّر اللغة: الصف الجديد بيتضاف قبل ما الزرار يتشال.
- الصوت وإشعارات الأجهزة زي ما هما. اختباراتهم متتعدلش، غير الزيادة المكتوبة في Task 1 و4.
- الاختبار الأول ويقع، وبعده الكود. الكود والـ commits بالإنجليزي. كل شاشة على 360 و390 و1280 باللغتين.

## Review Focus

1. العميل واقف على صفحة طلبه والرد على شكوته وصل: بيفضل جديد، والباقي بيتحسب مقروء (Task 4).
2. حد خرج وحد تاني دخل من نفس المتصفح: ميشوفش عدد ولا قايمة الأول، ولا لحظة (Task 4، و5).
3. النت قطع وهو بيفتح القايمة: "جرّب تاني"، والعدد يفضل، ومفيش حاجة تتحسب مقروءة وهو مشافهاش (Task 5).
4. محل عنده مئات الإشعارات: `99+`، وفتح القايمة بيصفّر الكل، و"هات كمان" مبيكررش سطر لو وصل جديد في النص (Task 3، و5).
5. بيكتب صنف ومحفظهوش وفتح الجرس: الكلام يفضل. ولو داس على سطر بيتسأل الأول، ولو الشاشة ضاقت والقايمة مفتوحة الفورم ميتبنيش من جديد (Task 7).

## التنفيذ

على نفس الـ branch `feat/customer-push-in-front` ونفس الـ PR رقم 27. بعد Task 1 أرفع، والـ CI يحكم على الداتابيز.

- **مراجعتين مستقلتين:** واحدة على الداتابيز والخصوصية بعد Task 1، وواحدة على الشغل كله في الآخر.
- **الـ migration على `laffa-dev`:** بعد CI أخضر على نفس الـ commit والمراجعة، من غير سؤال لأنها مبتمسحش حاجة.
- **الـ merge:** بعد CI أخضر والمراجعة ومقارنة الشاشات، وبسؤال.

## الملفات

| ملف جديد | شغله |
|---|---|
| `supabase/migrations/20270102100000_notifications.sql`، و`supabase/tests/48_notifications.test.sql` | الجدول، والـ trigger، والمقروء، والتنضيف |
| `packages/shared/src/notifications.ts` | الباب الوحيد لنصوص `send-push` وصفحاتها، وشكل كل نوع |
| `packages/api/src/notifications.ts` | القراءة والمقروء |
| `packages/ui/src/components/popover.tsx` | قايمة تحت زرار أو جنبه |
| `packages/web-core/src/notifications/{use-notifications,notification-list,bell}.tsx` | العدد وقواعد المقروء، والقايمة، والجرس |
| `packages/web-core/src/components/{settings-row,language-row}.tsx` | منقولين من `apps/web/src/features/account` |
| `apps/web/src/routes/notifications.tsx`، و`apps/partners/src/routes/_app/{merchant,driver,craftsman,admin}/notifications.tsx`، و`apps/partners/src/features/dashboard/notifications-page.tsx` | الصفحات |
| `e2e/notifications.spec.ts` | الرحلات والصور |

---

### Task 1: الجدول، ومين يقرا إيه

**Files:** Create: الـ migration و`48_notifications.test.sql`. Modify: `supabase/tests/46_push_privacy.test.sql`، و`packages/shared/src/database.types.ts`.

**Interfaces, produces:**
- `public.notifications (id bigint identity primary key, profile_id uuid not null, kind text not null, subject_id text, details jsonb not null default '{}', created_at timestamptz not null default now(), read_at timestamptz)`. **من غير FK**، والسبب في comment. Index على `(profile_id, id desc)`، وواحد على `(profile_id) where read_at is null`.
- Policy واحدة للقراءة: `profile_id = (select auth.uid()) and (select private.is_active())`. و`grant select` لـ `authenticated` بس.
- `private.keep_notification() returns trigger`: `after insert on private.push_messages for each row when (new.kind not in ('order_offer', 'job_offer', 'account_rejected'))`.
- `public.read_notifications(p_until bigint default null, p_ids bigint[] default null) returns void`، `security definer`، لـ `authenticated` بس. من غير الاتنين: `raise exception 'not_allowed' using errcode = 'P0001'` (كود موجود، ومفيش شاشة بتوصله).
- `private.forget_notifications(p_now timestamptz default now())`، ومهمة `forget-notifications` كل ليلة `30 1 * * *`. `daily_pushes` مبتتلمسش (اتغيرت بعد المراجعة الأولى).

**`keep_notification` بالترتيب:** `private.push_values(new)` مرة واحدة. بعدها `insert … select`: لو `new.profile_id` موجود صف ليه، ولو فاضي (أنواع `stuck_*`) صف لكل `profiles` دوره `admin` وحالته `active` و`deleted_at is null`. الكل جوه `exception when others then raise warning`، و`return null`.

- [ ] **Step 1: الاختبارات (تقع الأول).** في `48`:

| الحالة | المتوقع |
|---|---|
| زائر يقرا الجدول أو ينادي `read_notifications` | 42501 |
| عميل، ومحل، ومندوب، وصنايعي، وأدمن | كل واحد صفوفه بس، والأدمن كمان ميشوفش بتاعت غيره |
| الموقوف | ولا صف. ولما يرجع، صفوفه موجودة |
| `insert` و`update` و`delete` مباشر من مستخدم | 42501 |
| `private.tell` لكل نوع من الـ 36 (من `enum_range`) | صف واحد لكل نوع. والتلاتة التانيين: ولا صف |
| `tell` بنفس المفتاح مرتين | صف واحد |
| `stuck_driver` وفيه أدمنين شغالين وواحد موقوف | صفين |
| أوردر جديد بـ 252 جنيه | `details` = `{"number": …, "price_cents": 25200}` |
| `alter table public.notifications add constraint broken check (false) not valid`، وبعدها `accept_order` | الأوردر اتقبل، وسطر `push_messages` اتكتب |
| `read_notifications(p_until)` | الصف ده وكل اللي قبله، واللي بعده جديد |
| `read_notifications(p_ids)` ومعاهم رقم صف حد تاني | بتاعته بس |
| من غير الاتنين | `not_allowed`، ومفيش حاجة اتغيرت |
| `tell` بـ `p_send_after` بكرة الصبح (اشتراك وقف بالليل) | الصف موجود دلوقتي |
| صف اتقرا قبل كده | `read_at` القديم زي ما هو |
| مفيش FK: `pg_constraint` نوع `f` على الجدول | فاضي |

في `46` (الـ `plan` يزيد 3): بعد آخر `listen()`: مفيش صف في `public.notifications` فيه `SECRET` ولا رقم موبايل (نفس الـ regex)، ولا `PHARMACY` في صفوف العميل، والأنواع اللي اتكتبت = أنواع `heard` ناقص التلاتة.
وفي `48`: صف من 31 يوم وصف حسابه `deleted_at` راحوا بعد `forget_notifications`، وصف من 29 يوم فضل.

- [ ] **Step 2:** جرّبهم على PGlite بره المشروع (`pg/run.mjs`). Expected: 48 يقع عند أول سطر بـ `relation "public.notifications" does not exist`.
- [ ] **Step 3:** اكتب الـ migration.
- [ ] **Step 4:** شغّل 00 و44 و45 و46 و47 و48 على PGlite. Expected: كلهم ناجحين، و44 و45 من غير أي تعديل.
- [ ] **Step 5:** زوّد الجدول والـ function في `database.types.ts` بنفس ترتيب المولّد. `pnpm typecheck`. Expected: 0 أخطاء. لو الـ CI قال فيه فرق، خد ملف `database-types` بتاعه.
- [ ] **Step 6:** Commit: `Keep what was told to each person, so that a bell can show it`. وبعده push، والـ CI، والمراجعة الأولى.

---

### Task 2: النص والصفحة والشكل من مكان واحد

**Files:** Create: `packages/shared/src/notifications.ts` و`.test.ts`. Modify: `packages/shared/src/index.ts`، و`turbo.json` (`globalDependencies` يزيد `supabase/functions/send-push/**`، عشان الـ typecheck ميفضلش على نتيجة قديمة لو النصوص اتغيرت).

**Interfaces, produces:**
```ts
export type NotificationDetails = PushDetails // from send-push/render
type Told = { kind: string; subjectId: string | null; details: NotificationDetails }
export const BELL_KINDS: readonly string[] // every kind of ar.json but the three
export function notificationText(told: Pick<Told, 'kind' | 'details'>, locale: Locale, now: number): { title: string; body: string }
export function notificationPath(told: Told, role: AppRole): string
/** The page of this order changes by itself with it. */
export function isNewsOfOrder(told: Pick<Told, 'kind' | 'subjectId'>, orderId: string): boolean // tagOf(...) === `order-${orderId}`
export type NotificationTone = 'good' | 'bad' | 'waiting' | 'plain'
export type NotificationSign = 'receipt' | 'store' | 'bike' | 'check' | 'cross' | 'file' | 'message' | 'wrench' | 'wallet' | 'gift' | 'complaint' | 'clock' | 'bell'
export function notificationLook(kind: string): { tone: NotificationTone; sign: NotificationSign }
```

| tone | kinds ← sign |
|---|---|
| `good` | `order_delivered` و`account_approved` و`rx_accepted` و`price_agreed` ← `check`، و`topup_approved` ← `wallet`، و`reward` ← `gift` |
| `bad` | `order_rejected` و`order_failed` و`order_cancelled` و`order_called_off` و`order_gone` و`rx_rejected` و`job_gone` و`job_cancelled` و`price_declined` و`topup_rejected` و`subscription_stopped` ← `cross` |
| `waiting` | `stuck_answer` و`stuck_driver` و`stuck_craftsman` و`stuck_time` و`subscription_ending` و`subscription_short` ← `clock` |
| `plain` | `order_new` و`order_given` ← `receipt`، و`order_accepted` ← `store`، و`order_on_way` ← `bike`، و`rx_new` و`rx_quote` ← `file`، و`rx_message` و`rx_reply` ← `message`، و`job_given` و`job_accepted` و`job_price` و`job_again` ← `wrench`، و`complaint_answered` ← `complaint` |

- [ ] **Step 1: الاختبار.**
```ts
expect(BELL_KINDS).toHaveLength(36)
it.each(BELL_KINDS)('%s has a look of its own', (kind) => expect(notificationLook(kind).sign).not.toBe('bell'))
expect(notificationLook('a_kind_of_tomorrow')).toEqual({ tone: 'plain', sign: 'bell' })
expect(notificationText({ kind: 'a_kind_of_tomorrow', details: {} }, 'ar', NOW)).toEqual({ title: 'لفه', body: '' })
expect(plain(notificationText({ kind: 'order_new', details: { number: 1044, price_cents: 25200 } }, 'ar', NOW).title)).toBe('أوردر جديد #1044')
expect(notificationPath({ kind: 'order_on_way', subjectId: 'x', details: {} }, 'customer')).toBe('/orders/x')
expect(isNewsOfOrder({ kind: 'order_on_way', subjectId: 'x' }, 'x')).toBe(true)
expect(isNewsOfOrder({ kind: 'complaint_answered', subjectId: 'x' }, 'x')).toBe(false)
```
- [ ] **Step 2:** `pnpm exec vitest run packages/shared/src/notifications.test.ts`. Expected: FAIL، الملف مش موجود.
- [ ] **Step 3:** اكتب الملف. الـ import من `../../../supabase/functions/send-push/{render,routes}` و`ar.json` في الملف ده **بس**.
- [ ] **Step 4:** نفس الأمر، و`pnpm typecheck`، و`pnpm lint`. Expected: PASS، و0، و0.
- [ ] **Step 5:** Commit: `Read the texts of the notifications from one place`.

---

### Task 3: القراءة من الـ api

**Files:** Create: `packages/api/src/notifications.ts` و`.test.ts`. Modify: `packages/api/src/index.ts`.

**Interfaces, consumes:** `NotificationDetails` من Task 2. **Produces:**
```ts
export const NOTIFICATIONS_KEY = ['notifications']
export const UNREAD_LIMIT = 100
export type UnreadItem = { id: number; kind: string; subjectId: string | null }
export type BellItem = UnreadItem & { details: NotificationDetails; at: string; isNew: boolean }
export function unreadNotificationsQuery(getClient: () => LaffaClient, userId: string) // key [...KEY, 'unread', userId]
export function notificationsQuery(client: LaffaClient, userId: string) // infinite, key [...KEY, 'list', userId]
export function readNotifications(client: LaffaClient, userId: string, what: { until: number } | { ids: readonly number[] }): Promise<void>
```
- `unread`: `read_at is null`، الأحدث الأول، لحد 100. `staleTime: 10_000`، و`refetchInterval: 60_000`، ومن غير الخلفية.
- `list`: 30 في المرة، والصفحة اللي بعدها بـ `id < آخر رقم` (زي `walletEntriesQuery`)، مش بالعدد.
- الاتنين بيفلتروا بـ `profile_id = userId` فوق الـ RLS: تاب تاني ممكن يكون دخل بحساب تاني.
- `readNotifications` بتنادي `requireUser` الأول.

- [ ] **Step 1: الاختبار** بـ `createStubClient`: الـ query string لكل واحدة (`read_at=is.null`، و`profile_id=eq.user-1`، و`order=id.desc`، و`limit=100` و`30`)، والصفحة التانية `id=lt.<آخر رقم>`، وصفحة أقل من 30 = مفيش "هات كمان"، و`{ until: 7 }` ← `{ p_until: 7 }`، و`{ ids: [1, 2] }` ← `{ p_ids: [1, 2] }`، وحد تاني دخل ← `not_authenticated` ومفيش نداء.
- [ ] **Step 2:** `pnpm exec vitest run packages/api/src/notifications.test.ts`. Expected: FAIL.
- [ ] **Step 3:** اكتب الملف.
- [ ] **Step 4:** نفس الأمر و`pnpm typecheck`. Expected: PASS، و0.
- [ ] **Step 5:** Commit: `Read the notifications of whoever is signed in`.

---

### Task 4: العدد، وإمتى يتحسب مقروء

**Files:** Create: `packages/web-core/src/notifications/use-notifications.tsx` و`.test.tsx`. Modify: `packages/web-core/src/push/worker.js` و`worker.test.ts`، و`packages/web-core/package.json` (`"./notifications/*": "./src/notifications/*.tsx"`)، و`__root.tsx` في الموقعين.

**Interfaces, consumes:** Task 2 و3، و`getAccessDecision` و`roleHome` من `@laffa/shared`. **Produces:**
```ts
/** The page of the notifications, or null for somebody without a bell. */
export function bellPath(surface: Surface, profile: SessionProfile | null): string | null
export function NotificationsProvider({ children }: { children?: ReactNode })
export function useNotifications(): { path: string | null; userId: string | null; role: AppRole | null; count: number; unread: readonly UnreadItem[]; read(what: { until: number } | { ids: readonly number[] }): Promise<void> }
```
- `bellPath`: غير `ok` ← `null`. عميل ← `/notifications`. شريك أو أدمن ← `${roleHome(role)}/notifications`.
- الـ provider جوه `PushProvider` في الموقعين، **مش جوه الجرس**: صفحة الطلب على الموبايل مفيهاش جرس، ولازم تعلّم المقروء.
- `read` بتشيل من الـ cache على طول، ولو فشلت بتعمل `invalidate` ومن غير رسالة.

**قاعدة صفحة الأوردر:** رقم الصفحة = أول uuid في الـ pathname. لما يتغير: `enteredAt = Date.now()` و`invalidate` لـ `unread`. أول إجابة بعد `enteredAt` والصفحة ظاهرة: يقرا كل اللي `subjectId` بتاعه هو الرقم. كل إجابة بعدها: اللي `isNewsOfOrder` بس. والصفحة مستخبية: يستنى لما ترجع.

**الـ worker:** أول ما push يوصل، وقبل ما يقرر يعرض: `postMessage({ type: 'laffa-new' })` لكل صفحات لفه المفتوحة، اللي قدامه واللي لأ. والـ provider لما يسمعها يعمل `invalidate` لـ `NOTIFICATIONS_KEY`.

- [ ] **Step 1: الاختبارات.**

| الحالة | المتوقع |
|---|---|
| `bellPath`: زائر، وناقص، وموقوف، وشريك مستني، وشريك في موقع العميل | `null` |
| `bellPath('partners', driver)` | `/driver/notifications` |
| زائر | مفيش أي طلب للداتابيز |
| الطلب فشل | `count` = 0، ومفيش toast |
| دخل على `/orders/x` وعليه قبول ورد على شكوى | الاتنين اتقروا |
| وهو واقف وصل "في الطريق" ورد على شكوى | "في الطريق" اتقرا، والشكوى لسه جديدة |
| وصل والتاب مستخبي | ميتقراش غير لما يرجعله |
| `/merchant/orders/<id>?tab=new` و`/admin/orders/<id>` | نفس القاعدة |
| خرج ودخل حد تاني | `count` = 0 لحد ما إجابة التاني توصل |
| `read` فشلت | العدد يرجع |
| push وصل وصفحتين مفتوحين، واحدة قدامه | الاتنين وصلهم `laffa-new`، والعرض زي ما كان |

- [ ] **Step 2:** `pnpm exec vitest run packages/web-core/src/notifications packages/web-core/src/push`. Expected: الجديد بس يقع.
- [ ] **Step 3:** اكتب الكود. الاختبار الموجود `asks the page in front about this very event, and no other page` بيتعدّل يعدّ رسايل `laffa-known` بس.
- [ ] **Step 4:** نفس الأمر و`pnpm typecheck`. Expected: PASS، و0.
- [ ] **Step 5:** Commit: `Know how many notifications are new, and when they have been read`.

---

### Task 5: القايمة والجرس

**Files:** Create: `packages/ui/src/components/popover.tsx`، و`packages/web-core/src/notifications/{notification-list,bell}.tsx`، واختبار `bell.test.tsx`. Modify: `components.test.tsx` في `packages/ui`، و`packages/shared/src/i18n/{ar,en}.json`.

**Interfaces, consumes:** `useNotifications` من Task 4، و`notificationsQuery`، و`notificationText/Path/Look`. **Produces:**
```ts
export function Popover(props: { open: boolean; onOpenChange(open: boolean): void; trigger: ReactElement; title: string; place: 'below' | 'beside'; children: ReactNode })
export function NotificationList(props: { onLeave?(): void })
export function NotificationBell(props: { place: 'below' | 'beside' })
```

- **`Popover`:** Radix، مش modal. العنوان فوق ثابت، واللي تحته بينزل. `w-104`، و`rounded-2xl`، و`shadow-md`، و`max-h` = `--radix-popover-content-available-height`. `below` = `side="bottom"` و`align="end"`. `beside` = الناحية التانية من بداية السطر: `left` في العربي و`right` في الإنجليزي (Radix مبيعرفش start وend)، و`align="start"`.
- **`NotificationBell`:** `path` فاضي ← ميرسمش حاجة. `useIsWide()` ← زرار وPopover، وإلا `Link` لـ `path`. نفس الشكل في الاتنين: `size-12`، وحد `navy-200`، و`size-5`. العدد بنفس classes عداد السلة، و`count >= UNREAD_LIMIT` ← `99+`.
- **`NotificationList`:** `useInfiniteQuery`. أول ما الإجابة توصل ينادي `read({ until: أعلى رقم })`. اللي كان `isNew` ساعتها بيفضل ملوّن لحد ما القايمة تتقفل، حتى بعد ما تتقرا من جديد. لو `unread` فيه رقم أعلى من أول سطر، القايمة بتتجاب تاني وبتتقرا. السطر `button`، وبينادي `onLeave` وبعدها `router.navigate({ href })`.
- ألوان الدايرة: `good` = `bg-teal-50 text-teal-700`، و`bad` = `bg-red-50 text-red-700`، و`waiting` = `bg-yellow-100 text-yellow-800`، و`plain` = `bg-navy-50 text-navy-600`. والسطر الجديد `bg-orange-50` وعنوانه `font-extrabold`.
- الوقت: `timeAgo` و`ago.*`، وبعد أسبوع `formatDate`، زي `review-item.tsx`.

**نصوص جديدة في shared (`notifications`):** `empty` "مفيش إشعارات لسه" / "No notifications yet"، و`emptyHint` "أول ما يحصل جديد، هتلاقيه هنا." / "When something happens, you’ll find it here."، و`bell` "الإشعارات، {{number}} جديد" / "Notifications, {{number}} new"، و`new` "جديد" / "New". والباقي موجود: `common.notifications` و`common.loadMore`.

- [ ] **Step 1: الاختبارات.**

| الحالة | المتوقع |
|---|---|
| قبل أول إجابة | الجرس موجود بنفس مقاسه ومن غير عدد |
| 0، و2، و100 جديد | اسم الجرس "الإشعارات"، و"الإشعارات، 2 جديد"، و"الإشعارات، 99+ جديد" |
| شاشة ضيقة، وواسعة | لينك لـ `/notifications`، وزرار بيفتح dialog اسمه "الإشعارات" |
| فتح وفيه جديدين وقديم | `read({ until: أعلى رقم })` مرة واحدة، والاتنين لسه عليهم "جديد" |
| قفل وفتح تاني | مفيش "جديد" |
| وصل واحد والقايمة مفتوحة | ظهر فوق بـ "جديد"، واتقرا |
| الإجابة فشلت | "جرّب تاني"، و`read` متنادتش، والعدد زي ما هو |
| مفيش حاجة | "مفيش إشعارات لسه"، و`read` متنادتش |
| "هات كمان" بعد ما وصل جديد | مفيش رقم مكرر |
| دوسة على سطر محل | القايمة قفلت، و`/merchant/orders/<id>?tab=new` |
| Esc | قفلت، والـ focus رجع للجرس |
| حد تاني دخل والقايمة في الـ cache | ولا سطر من بتوع الأول |
| الشاشة ضاقت وهي مفتوحة | القايمة راحت، واللينك مكانها |

- [ ] **Step 2:** `pnpm exec vitest run packages/web-core/src/notifications packages/ui`. Expected: الجديد بس يقع.
- [ ] **Step 3:** اكتب الـ components والنصوص.
- [ ] **Step 4:** نفس الأمر، و`pnpm typecheck`، و`pnpm lint`. Expected: PASS، و0، و0.
- [ ] **Step 5:** Commit: `Show what happened under a bell`.

---

### Task 6: صف اللغة عند الشركاء

الزرار القديم لسه موجود في الـ task ده.

**Files:** Move (`git mv`): `settings-row.tsx` و`language-row.tsx` لـ `packages/web-core/src/components`. Modify: اللي بيستوردوهم في `apps/web`، و`driver/account.tsx`، و`craftsman/account.tsx`، و`merchant/store/account.tsx`، و`admin/settings/settings-page.tsx`، و`apps/partners/src/i18n/{ar,en}.json`. Test: `packages/web-core/src/components/language-row.test.tsx`، و`store.test.tsx` في المحل.

**Interfaces, produces:** `LanguageRow({ hint }: { hint?: string })`. عند الشركاء جوه `<Card className="shrink-0 p-0">` بعد `PushDeviceCard` على طول، وعند المندوب والصنايعي بنفس `lg:border lg:shadow-none` بتاعة جاره.

**نص جديد:** `admin.settings.ownLanguage` "للوحة عندك إنت بس." / "Only for your own dashboard."

- [ ] **Step 1: الاختبارات:** الصف بيغيّر للغة التانية مرة واحدة حتى لو اتداس مرتين، والـ `hint` بيظهر، وكل صفحة من الأربعة فيها زرار اسمه يبدأ بـ "اللغة". واسم المحل مكتوب ومتحفظش ← اللغة اتغيرت ← الكلام لسه موجود.
- [ ] **Step 2:** `pnpm exec vitest run packages/web-core/src/components apps/partners/src/features/merchant/store`. Expected: الجديد يقع.
- [ ] **Step 3:** انقل وضيف.
- [ ] **Step 4:** نفس الأمر و`pnpm typecheck`. Expected: PASS، و0.
- [ ] **Step 5:** Commit: `Offer the language in the account of every partner`.

---

### Task 7: الجرس مكان الزرار في الموقعين

**Files:** Modify: `apps/web/src/features/shell/shop-shell.tsx`، و`apps/web/src/routes/account.index.tsx`، و`apps/web/src/features/dev/ui-gallery.tsx`، و`apps/partners/src/features/dashboard/{frame,page}.tsx` و`dashboard.test.tsx`، و`packages/web-core/src/components/{status-page,fallback-pages,connection-problem}.tsx`. Create: الصفحات الخمسة و`notifications-page.tsx`.

**Interfaces, consumes:** `NotificationBell`، و`NotificationList`. **Produces:** `DashboardPage` بتاخد `hasBell?: boolean` (الافتراضي `true`)، و`StatusPage` بتاخد `hasLanguage?: boolean` (الافتراضي `true`).

- **العميل:** `<NotificationBell place="below" />` في مكان `LanguageButton` بالظبط في الملفين.
- **الشركاء:** على الموبايل مكان الزرار في `DashboardPage`. وعلى اللابتوب `place="beside"` في سطر واحد مع "لفه"، والزرار بيتشال من جنب الاسم.
- **`/notifications` عند العميل:** `ssr: 'data-only'` و`customerRedirect`، زي `account.wallet.tsx`. `TitleBar hasBack`، و`hasNav={false}`، و`hasCart={false}`. على اللابتوب `lg:max-w-3xl`.
- **صفحة الشركاء:** `DashboardPage` بـ `hasBell={false}` و`onBack`: لو `useCanGoBack()` يرجعلها، وإلا `roleHome`، زي `back-button.tsx` بتاع العميل. و`DashboardFrame` بتعتبر أي pathname آخره `/notifications` زي `isDetail`، مرة واحدة للأدوار كلها.
- **`hasLanguage={false}`:** `NotFoundPage` و`ErrorPage` و`ConnectionProblem` بس.
- بعدها `LanguageButton` مستخدم في: `login-page`، و`status-page`، و`town-page`، و`coming-soon-page`، و`application-page`، و`ui-gallery`. أي مكان تاني غلط.

- [ ] **Step 1: الاختبارات.**

| الحالة | المتوقع |
|---|---|
| لوحة شريك على 1280 و390 | جرس واحد ظاهر، ومفيش زرار "English" |
| اسم صنف مكتوب، والجرس اتفتح واتقفل | الكلام موجود |
| نفس الحالة، والشاشة ضاقت والقايمة مفتوحة | الكلام موجود |
| نفس الحالة، وداس على سطر | "تسيب من غير ما تحفظ؟" بتظهر. "كمّل تعديل" ← نفس الصفحة والكلام |
| صفحة الإشعارات | مفيش جرس في الهيدر، ومفيش شريط تحت على الموبايل |
| موقوف، ومستني، وموقع غلط | زرار اللغة موجود |
| 404، ومشكلة، والنت قطع | مفيش زرار لغة |

- [ ] **Step 2:** `pnpm exec vitest run apps/partners/src/features/dashboard packages/web-core/src/components apps/web`. Expected: الجديد يقع.
- [ ] **Step 3:** اكتب الكود، وشيل أي import أو class مبقاش مستخدم.
- [ ] **Step 4:** `grep -rln LanguageButton apps packages --include=*.tsx`. Expected: الستة اللي فوق و`language-button.tsx` بس. وبعده الـ suite كلها (`apps/partners` لوحده، وبعده الباقي)، و`pnpm typecheck`، و`pnpm lint`. Expected: PASS، و0، و0.
- [ ] **Step 5:** افتح الموقعين على الجهاز على 360 و390 و1280 باللغتين، وقارن باللوحات.
- [ ] **Step 6:** Commit: `Put the bell in the place of the language button`.

---

### Task 8: الرحلات في المتصفح

**Files:** Create: `e2e/notifications.spec.ts`. Modify: `e2e/locale.spec.ts`، و`e2e/admin.spec.ts` (سطر 262 لـ 265)، و`e2e/push.spec.ts`.

أرقام جديدة: من `+201100000520` لـ `+201100000529`.

- [ ] **Step 1: الرحلات.**

| الرحلة | بتتأكد من |
|---|---|
| عميل من غير إشعارات جهاز، والمحل قبل طلبه | العدد 1 في الرئيسية. فتح القايمة ← العدد راح والسطر "المحل قبل طلبك". دوسة ← `/orders/<id>`. على 390 نفس الكلام في الصفحة |
| محل على 1280، واسم صنف مكتوب | القايمة فتحت وفيها الأوردر الجديد، والكلام موجود. دوسة ← بيسأل |
| عميل وعميل تاني على نفس المتصفح | التاني ميشوفش حاجة من الأول |
| محل، ومندوب، وصنايعي، وأدمن | كل واحد غيّر لغته من صفحته و`dir` اتغير، وفضلت بعد reload |
| `push.spec`: رحلة العميل الموجودة | العدد ظهر في الرئيسية أول ما الـ push وصل، من غير reload |
| الصور: `notifications-{locale}-{width}-{name}.png` | القايمة، والفاضية، و"حسابي"، لكل دور، وصفحة `/notifications` مفتوحة بلينك على 1280، على 360 و390 و1280 باللغتين، و`layoutProblems` فاضية |

- [ ] **Step 2: `locale.spec`.** `expectNoSidewaysScroll` بتغيّر اللغة بـ cookie `laffa_locale` و`reload` بدل الزرار، لأن `/account` و`/nowhere` مبقاش فيهم زرار. واختبار `stays in English after a reload` بيفضل على زرار `/login` زي ما هو. `admin.spec` بيغيّر من صف "اللغة" في الإعدادات.
- [ ] **Step 3:** `tsc -p e2e/tsconfig.json` و`pnpm lint`. Expected: 0 و0. التشغيل نفسه في الـ CI.
- [ ] **Step 4:** Commit: `Follow the bell and the language through a browser`. وبعده push.

---

### Task 9: المستندات

**Files:** Modify: `docs/ARCHITECTURE.md`، و`CLAUDE.md`، و`docs/superpowers/plans/2027-01-02-phase-10-handover.md`.

- [ ] **قسم 10:** الجرس: إيه بيدخله، وإمتى بيتحسب مقروء، و30 يوم، وإنه مش محتاج إذن. **قسم 14:** "بزرار في الهيدر" بتبقى "من حسابي (والأدمن من الإعدادات)، والزرار في الصفحات اللي من غير حساب بس".
- [ ] **`CLAUDE.md`:** سطر "نوع جديد محتاج" يزيد: شكله في `packages/shared/src/notifications.ts`. وفي "اللغات والاتجاه": زرار اللغة في الصفحات اللي من غير حساب بس.
- [ ] **ملف التسليم:** اللي اتعمل، والمعروف إنه ناقص.
- [ ] Commit: `Write down the bell and where the language changes`.

---

## القفلة

- [ ] `pnpm lint`، و`pnpm typecheck`، والـ suite كلها. Expected: 0، و0، وكله ناجح.
- [ ] الـ CI أخضر على آخر commit: الداتابيز، والأنواع، والرحلات.
- [ ] صور الـ CI مقارنة باللوحتين على 360 و390 و1280 باللغتين.
- [ ] المراجعة المستقلة على الشغل كله. المهم بيتصلّح باختبار يقع الأول، والصغير بيتكتب في التسليم.
- [ ] `pnpm supabase db push --remote`، وبعدها تجربة حقيقية على `laffa-dev` بالمتصفحات الموجودة: أوردر من أوله لآخره، والجرس عند العميل والمحل والمندوب والأدمن.
- [ ] عنوان الـ PR وكلامه يتحدّثوا، وبعدها السؤال على الـ merge.
