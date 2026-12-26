# المرحلة 6 (المندوب) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**الحالة:** اتوافق عليها في 26 ديسمبر 2026. التنفيذ في نفس الجلسة، ومراجعة مستقلة قبل كل دمج.

**Goal:** المندوب ياخد أوردر ويوصّله وهو عارف فلوسه، والأدمن يتدخل لما الأوردر يقف.

**Architecture:** القبول والاستلام والتسليم والفشل والإسناد والإلغاء functions في Postgres بتقفل الصفوف. المندوب بيقرا المتاح من `order_offers` بس، وأوردراته من `orders` تحت الـ RLS. Realtime إشارة، ومعاها سؤال كل 15 ثانية. الشاشات بأجزاء `features/dashboard`، والصوت بيتنقل من التاجر للمشترك.

**Tech Stack:** Supabase Postgres 17، وpgTAP، وTanStack Start/Router/Query، وTailwind + Radix، وWeb Audio، وVitest، وPlaywright. **مفيش مكتبات جديدة.**

**Spec:** [2026-12-26-phase-6-driver-design.md](../specs/2026-12-26-phase-6-driver-design.md) (القرارات 1 لـ 23)، و`docs/ARCHITECTURE.md` (أقسام 6 و9 و13 و15)، والنصوص بالحرف في [2026-12-26-phase-6-texts.md](2026-12-26-phase-6-texts.md).

## Global Constraints

- كل شاشة على 360 و390 و1280، عربي وإنجليزي، وكل زرار ومعلومة على العرضين.
- ممنوع Docker أو `supabase start` على الجهاز. pgTAP والـ e2e في GitHub Actions بس. ومفيش `apps/mobile`.
- migration + `pnpm supabase db push --remote` بس. migration اتطبقت متتعدلش.
- 🔒 = اسأل المستخدم واستنى موافقته: أول push وفتح PR، وتطبيق migration على `laffa-dev`، والدمج.
- `security definer`: `set search_path = ''` وتحقق من `auth.uid()` والدور، و`grant execute` صريح لـ `authenticated` بس. أخطاء بأكواد `P0001`، وكل كود في `errors.ts` والملفين.
- ترتيب القفل في أي function: صف `profiles` بتاع المندوب، وبعده صف `orders`.
- المندوب ميشوفش أي بيانات للعميل قبل القبول. `order_offers` ميتضافش فيها غير `ready_at`.
- الفلوس بالقروش، والعرض بـ `formatPrice` و`formatNumber`. ألوان الـ Design System وlogical properties بس. نص المحل والعميل في `<bdi>`.
- `packages/api` و`packages/shared` من غير أي حاجة خاصة بالويب. الكتابة المباشرة بـ `sendOne`.
- قبل كل commit: `pnpm lint && pnpm typecheck && pnpm test`. ومتبدأش المرحلة 7.

## Review Focus

1. **الرد على "اقبل" ضاع والمندوب داس تاني:** ينجح لأن الأوردر معاه، وميقولش "اتاخد" (Task 1).
2. **الأدمن رجّع الأوردر والمندوب فاتح التأكيد وداس "استلمت":** يترفض، ويتقاله إن الأوردر مش معاه، قبل ما يدفع (Task 1، Task 5).
3. **الموبايل اتقفل وهو على الموتوسيكل ورجع:** يا إما الصوت شغال فعلًا، يا إما "شغّل الصوت" ظاهرة (Task 4).
4. **المتاح وصل للحد الأقصى أو الرصيد قل والصفحة مفتوحة:** السبب يظهر من غير إعادة تحميل (Task 4).
5. **أوردر رجع للقايمة بعد نص ساعة:** "المفروض جهز" مش "هيجهز خلال 20 دقيقة"، ومهلة الأدمن تبدأ من الرجوع (Task 1، Task 7).

## خريطة الملفات

| المكان | المسؤولية |
|---|---|
| `supabase/migrations/<ts>_driver_orders.sql`، و`tests/31_driver_orders.test.sql` | قواعد المندوب |
| `supabase/migrations/<ts>_admin_orders.sql`، و`tests/32_admin_orders.test.sql` | قواعد الأدمن |
| `packages/api/src/{driving,admin-orders}.ts` | قراءة وكتابة المندوب، والأدمن |
| `packages/shared/src/order-alerts.ts` | إمتى الأوردر محتاج الأدمن |
| `apps/partners/src/features/dashboard/{alarm-sound,use-wake-lock,use-sound}.ts` | الصوت المشترك (الاتنين الأولين متنقلين من `merchant/reception`) |
| `apps/partners/src/features/orders/{item-line,call-link}.tsx` | سطر الصنف ولينك المكالمة، للتلات لوحات |
| `apps/partners/src/features/driver/{shell,shift,offers,orders}/`، و`account.tsx`، و`test-kit.tsx` | لوحة المندوب |
| `apps/partners/src/features/admin/orders/` | أوردرات الأدمن |
| `e2e/driver.spec.ts` | الرحلة بالمندوب والأدمن الحقيقيين |

المسارات: `/driver` ← `/driver/orders?tab=offers|mine|done`، و`/driver/orders/$orderId`، و`/driver/account`. و`/admin/orders?tab=help|active|done&number=`، و`/admin/orders/$orderId`.

**التقسيم:** Tasks 1 لـ 6 في PR أول من `feat/phase-6-driver`، و7 لـ 9 في PR تاني من `feat/phase-6-admin-orders`.

---

## الجزء الأول: المندوب

### Task 1: قواعد المندوب في الداتابيز (القرارات 2، 3، 5)

**Files:** Create: `<ts>_driver_orders.sql`، و`31_driver_orders.test.sql`. Modify: `25_merchant_orders.test.sql` (قايمة Realtime بقت `public.order_offers` و`public.orders`)، و`17_open_offers.test.sql` (عمود `ready_at`)، و`errors.ts` و`errors` في الملفين (**كل** أكواد ملف النصوص)، و`database.types.ts`. ونقل الصور لـ `docs/design/screens` وتحديث الـ README.

**Interfaces (Produces):**
```sql
create type public.driver_state as enum ('ready', 'off', 'full', 'low_balance');
private.driver_state(p_driver_id uuid) returns public.driver_state   -- null لو مش مندوب active
private.driver_offer_center()                                        -- نفس الاسم: المركز لما الحالة ready
public.my_driving() returns jsonb
  -- {"state", "open_orders", "max_open_orders", "fee_cents", "free_until", "center": {"id", "name_ar", "name_en"}}
public.claim_order(p_order_id uuid) returns void
public.mark_picked_up(p_order_id uuid) returns void                  -- مندوب الأوردر بس
public.mark_delivered(p_order_id uuid) returns void                  -- مندوب الأوردر، أو الأدمن
public.mark_failed(p_order_id uuid, p_failure public.delivery_failure) returns void   -- زيها
order_offers.ready_at timestamptz not null                           -- accepted_at + prep_minutes
```
- ترتيب الحالات: `off`، وبعدها `full`، وبعدها `low_balance`. وشرط الرصيد زي ما هو: الرصيد ≥ الرسم، أو `free_until > now()`.
- `claim_order`: قفل `profiles` بتاع المتصل، وبعده الأوردر. لو معاه بالفعل (`driver_assigned` أو `picked_up`) ترجع عادي. غير كده تفحص `driver_state`، والمركز، و`status = 'accepted'`. وبتكتب `driver_id` و`driver_name` و`driver_phone` من `profiles`.
- `mark_failed` في أوردر `is_returnable = false` بتكتب `wallet_entries` نوع `failed_order_compensation` بقيمة `items_total_cents` لمندوب الأوردر. ولو القيمة 0 مفيش حركة.
- trigger `private.forget_driver_phone` (before update of `status, returned_at`): `driver_phone = null` في `delivered` و`cancelled`، وفي `failed` لو مش `is_returnable` أو `returned_at` اتكتب. والـ migration بتنضف القديم.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| مندوب جاهز يقبل | `driver_assigned`، واسمه ورقمه من حسابه، والعرض اتمسح، والتاريخ فيه `actor_id` بتاعه |
| نفس المندوب تاني، وهو `driver_assigned` أو `picked_up` | ينجح من غير تغيير |
| مندوب تاني بعده | `order_taken` |
| أوردر `pending` أو `cancelled` / رقم مش موجود / من مركز تاني | `order_taken` / `order_not_found` / `order_not_found` |
| مش متاح / معاه 2 والحد 2 / الحد بقى 3 / الرصيد 299 بعد الفترة المجانية / 300 | `driver_off` / `driver_full` / يتقبل / `driver_low_balance` / يتقبل |
| معاه واحد `failed` لسه مرجعش وواحد مفتوح، والحد 2 | يتقبل |
| موقوف، وتاجر، وعميل، وأدمن ينادوا `claim_order` / `anon` | `not_allowed` / `42501` |
| `mark_picked_up`: المندوب بتاعه / تاني مرة / غيره / بعد ما الأدمن رجّعه | `picked_up` / ينجح / `order_not_found` / `order_not_found` |
| `mark_delivered` من `picked_up` / تاني مرة / من `driver_assigned` | `delivered` و`delivered_at` / نفس `delivered_at` / `order_changed` |
| الأدمن يسلّم أو يفشّل أوردر `picked_up` ومندوبه موقوف | يتقبل، و`actor_id` الأدمن، والتعويض للمندوب |
| `mark_failed` من غير سبب / بسبب، مطعم / تاني مرة / سوبر ماركت | `failure_required` / حركة واحدة 20000 / لسه حركة واحدة / مفيش حركة |
| بعد `delivered` أو `failed`: المندوب يقرا `order_contacts` / `orders` / `order_payments` | 0 / 1 / 1 |
| `driver_phone` بعد `delivered` / `failed` لمطعم / `failed` بيرجع / بعد `confirm_return` | فاضي / فاضي / موجود / فاضي |
| أوردر قبل من 40 دقيقة بتحضير 20، ورجع للقايمة | `ready_at` = وقت القبول الأول + 20 |
| `my_driving` في الأربع حالات / لتاجر | الحالة والأرقام صح / `not_allowed` |

- [ ] **Step 2:** 🔒 Push وdraft PR (فيه التصميم والخطة والنصوص والصور). المتوقع: `31` يقع لأن الـ functions مش موجودة.
- [ ] **Step 3:** اكتب الـ migration، والـ types من artifact `database-types`. المتوقع: الـ CI أخضر.
- [ ] **Step 4:** Commit: `Let drivers take an order and deliver it`.

### Task 2: قراءة وكتابة المندوب

**Files:** Create: `packages/api/src/driving.ts` و`driving.test.ts`. Modify: `packages/api/src/index.ts`، و`orders.ts` (`toOptions` و`OrderItem` يتصدّروا، ومفيش نسخة تانية).

**Interfaces (Produces):**
```ts
type Driving = { state: 'ready' | 'off' | 'full' | 'low_balance'; openOrders: number; maxOpenOrders: number; feeCents: number; freeUntil: string | null; center: Named & { id: number } }
type DriverOffer = { orderId: string; storeName: string; storeNameEn: string | null; storeZone: Named; zone: Named; payCents: number; collectCents: number; earnCents: number; readyAt: string }
type DriverOrderSummary = { id: string; number: number; status: OrderStatus; storeName: string; storeNameEn: string | null; zone: Named; payCents: number; collectCents: number; earnCents: number; isReturnable: boolean; returnedAt: string | null; failure: Enums['delivery_failure'] | null; readyAt: string | null; deliveredAt: string | null; isAssignedByLaffa: boolean }
type DriverOrder = DriverOrderSummary & { store: { phone: string; address: string }; customerName: string; contact: { phone: string; street: string; landmark: string | null; floor: string | null; location: { latitude: number; longitude: number } | null } | null; note: string | null; items: OrderItem[] }
DRIVING_KEY = ['driving']
drivingQuery(client) · driverOffersQuery(client) · driverOrdersQuery(client, userId) · driverDoneOrdersQuery(client, userId) · driverOrderQuery(client, id)
setAvailable(client, userId, isAvailable) · claimOrder(client, id) · markPickedUp(client, id) · markDelivered(client, id) · markFailed(client, id, failure)
watchDriving(client, { userId, centerId }, onChange): () => void
```
- `driverOrdersQuery` = `driver_assigned` و`picked_up` و`failed` اللي لازم يرجع ومرجعش. `isAssignedByLaffa`: آخر `driver_assigned` في التاريخ `actor_id` بتاعه مش المندوب.
- الأربع قوايم المفتوحة `refetchInterval: 15_000` و`refetchIntervalInBackground: true`.
- `watchDriving`: `order_offers` بفلتر `center_id` للـ INSERT ومن غير فلتر للـ DELETE، و`orders` بفلتر `driver_id`. واسم قناة جديد كل مرة، زي `watchMyOrders`.

- [ ] **Step 1: اختبارات:** تحويل كل صف، و`contact` الفاضي، وموقع ناقص = `null`، والمتاح الأقدم الأول، و`order_not_found` لأوردر مبقاش معاه، و`setAvailable` بترمي لو رجع 0 صفوف، وفلاتر `watchDriving` ونداها عند `SUBSCRIBED`.
- [ ] **Step 2:** `pnpm vitest run packages/api/src/driving.test.ts` يقع. **Step 3:** الكود. **Step 4:** أخضر. Commit: `Read and change the orders of a driver`.

### Task 3: إطار لوحة المندوب، والأجزاء المشتركة

**Files:** Move: `alarm-sound.ts` و`use-wake-lock.ts` لـ `features/dashboard`. Create: `features/dashboard/use-sound.ts`، و`features/orders/{item-line,call-link}.tsx` (متاخدين من `order-detail.tsx` و`order-card.tsx`)، و`features/driver/shell/driver-shell.tsx`، و`features/driver/account.tsx`، و`features/driver/test-kit.tsx`، و`routes/_app/driver/{route,index,account}.tsx`. Delete: `routes/_app/driver.tsx`. Modify: `reception.tsx`، و`frame.tsx` (عدد أعمدة الشريط = عدد العناصر على الموبايل)، و`driver` في ملفات الترجمة كلها.

**Interfaces (Produces):**
- `createAlarm` + `chime(): void` (نغمة مرة واحدة).
- `useSound(): { isOn: boolean; start(): Promise<boolean>; ring(): void; hush(): void; chime(): void }`، وفيه الفحص بعد رجوع التاب والـ wake lock. و`ReceptionProvider` بيستخدمه.
- `DriverShell({ userId, children })`، و`useDriving(): Driving`.
- `createDriver()` في الـ test kit: مندوب ومركز وعروض وأوردرات في داتابيز وهمية، بنفس شكل `createStore()`.

- [ ] **Step 1: اختبارات:** اختبارات `reception.test.tsx` كلها زي ما هي، و`chime` بتشتغل مرة من غير loop، و`/driver` بيفتح `mine` لو معاه أوردر وإلا `offers`، و"حسابي" بفترة مجانية / خلصت / من غير، ومن غير رقم خدمة عملاء (الزرار بيختفي والجملة تفضل)، والشريط بخانتين.
- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، واختبارات التاجر من غير تغيير غير الـ imports. Commit: `Give drivers their own dashboard`.

### Task 4: المتاح والقبول (القرارات 6 لـ 12)

**Files:** Create: `features/driver/shift/{shift,shift-card}.tsx`، و`features/driver/offers/{offers-list,offer-card,claim-sheet}.tsx`، و`features/driver/orders/orders-page.tsx`، و`routes/_app/driver/orders.tsx`، و`features/driver/offers.test.tsx`. الشكل: `driver-available.png`.

**Interfaces (Produces):** `ShiftProvider` و`useShift(): { state; isHearing; isOffline; offers; orders; start(); stop() }`.

- [ ] **Step 1: اختبارات** (كلهم بقيمتين `screenSize.isWide`)

| الاختبار | المتوقع |
|---|---|
| "ابدأ استقبال الطلبات" | `is_available` يتكتب، والصوت يشتغل |
| الصوت مرفوض من المتصفح | متاح، و"شغّل الصوت" ظاهرة |
| فتح من جديد وهو متاح / رجوع من قفل الشاشة والصوت واقف | "شغّل الصوت" / نفسها |
| عرض جديد / نفس العرض بعد إعادة قراءة / العروض الموجودة أول ما يبدأ | نغمة مرة / مفيش / مفيش |
| الكارت | المحل والمنطقتين والتلات مبالغ، ومفيش اسم عميل في الصفحة كلها |
| `readyAt` بعد 12 دقيقة / عدّى | "هيجهز خلال 12 دقيقة" / "المفروض جهز" |
| التأكيد ينجح | يفتح الأوردر، ورسالة `accepted` |
| `order_taken` | التأكيد يتقفل، والرسالة، والعرض يختفي |
| `driver_full` من جهاز تاني | الرسالة، والقايمة تقول السبب |
| الحالات `full` و`low_balance` و`off` وفاضي | كل واحدة بنصها |
| القراءة وقعت / رجعت | شريط "مش متصل"، والنص `offlineHint` / يختفي |
| `watchDriving` بعت حاجة | قراءة جديدة لـ `DRIVING_KEY` |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور على 360 و390 و1280. Commit: `Show drivers the orders they can take`.

### Task 5: التوصيل (القرارات 13 لـ 18)

**Files:** Create: `features/driver/orders/{order-row,order-detail,order-state,pick-up-sheet,deliver-sheet,fail-sheet,assigned-bar}.tsx`، و`routes/_app/driver/orders.$orderId.tsx`، و`features/driver/orders.test.tsx`. الشكل: `driver-delivery.png` و`driver-en.png`.

- [ ] **Step 1: اختبارات** (بالعرضين)

| الاختبار | المتوقع |
|---|---|
| `driver_assigned` / `picked_up` | مبلغ المحل و"استلمت" / مبلغ العميل و"سلّمت" و"العميل مستلمش" |
| لينك الخريطة بموقع / من غير | `https://www.google.com/maps/search/?api=1&query=27.44,30.81` في تاب جديد و`noreferrer` / مش موجود |
| أرقام المحل والعميل | `tel:` واسم مسموع لقارئ الشاشة |
| "استلمت" ← تأكيد | `mark_picked_up`، والخطوة التانية |
| "استلمت" والأوردر رجع للقايمة | التأكيد يتقفل، و`gone`، ومفيش كتابة |
| "سلّمت" ← تأكيد | `deliveredToast` بالمكسب، ويروح للأوردر المفتوح اللي بعده أو "معايا" |
| "العميل مستلمش" من غير اختيار / قسم بيرجع / مبيرجعش | الزرار مقفول / `failReturns` / `failKept` |
| أوردر راجع / بعد ما المحل أكد | الإشعار ورقم المحل، ومفيش رقم عميل / بيتنقل لـ "خلصت" بـ `storeRepaid` |
| "مش هقدر أكمل" برقم خدمة عملاء / من غير | زرار مكالمة / النص بس |
| أوردر من الأدمن وهو في "حسابي" | نغمة وشريط، و"افتح" بيوديه ليه، والشريط يختفي |
| أوردر معاه اتلغى / اتنقل | نغمة، و`cancelledToast` / `goneToast`. ومش بتظهر لما هو اللي قفله |
| "خلصت" | الأحدث الأول، و"هات كمان"، والمبلغ حسب الحالة |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور، RTL وLTR. Commit: `Walk a driver through a delivery`.

### Task 6: الرحلة في متصفح حقيقي، ومراجعة الجزء الأول

**Files:** Create: `e2e/driver.spec.ts`. Modify: `e2e/helpers.ts` (`seedDriver({ phone, name, center? })`)، و`admin.spec.ts` و`partners.spec.ts` لو عنوان لوحة المندوب اتغيّر.

- [ ] **Step 1: e2e على 390 و1280:**
  - عميل يطلب، والتاجر يقبل، ومندوبين فاتحين، والاتنين يشوفوا العرض من غير إعادة تحميل. الأول يقبل، والتاني العرض يختفي من عنده. الأول يستلم ويسلّم، والعميل يشوف كل مرحلة، والتاجر كمان.
  - العميل مستلمش من محل بيرجّع، والتاجر يأكد، والأوردر ينتقل لـ "خلصت".
  - كل شاشات المندوب على 360 و390 و1280، عربي وإنجليزي: مبتسكرولش بالعرض، ومفيش تحذير hydration، والصور في artifact `screens`.
- [ ] **Step 2:** CI أخضر. **Step 3:** مراجعة مستقلة للفرع (الداتابيز والواجهة)، وكل مشكلة مهمة باختبار وقع الأول.
- [ ] **Step 4:** 🔒 طبّق `<ts>_driver_orders.sql` على `laffa-dev`، و`pnpm db:types` من غير فرق. 🔒 ادمج.

---

## الجزء التاني: أوردرات الأدمن (القرار 1)

### Task 7: قواعد الأدمن والمهل (القرارات 4، 20، 22، 23)

**Files:** Create: `<ts>_admin_orders.sql`، و`32_admin_orders.test.sql`، و`packages/shared/src/order-alerts.ts` باختباره.

**Interfaces (Produces):**
```sql
public.assign_order(p_order_id uuid, p_driver_id uuid) returns void     -- من accepted أو driver_assigned
public.release_order(p_order_id uuid) returns void                      -- من driver_assigned
public.admin_cancel_order(p_order_id uuid, p_reason text) returns void  -- من pending أو accepted أو driver_assigned، والسبب 3 لـ 300
```
```ts
orderAlert(order: { status: OrderStatus; createdAt: string; offeredAt: string | null }, limits: { merchantMinutes: number; driverMinutes: number }, now: number): { kind: 'noAnswer' | 'noDriver'; minutes: number } | null
```
- `assign_order` من `driver_assigned`: تحديثين (`accepted` وبعدها `driver_assigned`)، عشان التاريخ يسجّل الاتنين.

- [ ] **Step 1: اكتب الاختبارات**

| الحالة | المتوقع |
|---|---|
| إسناد لمندوب مش متاح، أو معاه الحد الأقصى | يتقبل |
| لمندوب موقوف، أو من مركز تاني، أو لتاجر | `driver_not_available` |
| نقل من مندوب لمندوب | سطرين في التاريخ، والقديم يقرا `orders` و`order_contacts`: 0، والعرض مش موجود |
| إسناد لنفس المندوب / أوردر `picked_up` | ينجح من غير تغيير / `order_changed` |
| `release_order` / تاني مرة / `picked_up` | `accepted` والمندوب فاضي والعرض رجع بنفس `ready_at` / ينجح / `order_changed` |
| إلغاء من التلات حالات / `picked_up` / نفس السبب تاني / سبب حرفين | `cancelled` / `order_changed` / ينجح / `reason_invalid` |
| بعد الإلغاء: مندوبه يقرا الأوردر / `order_contacts` | 1 / 0 |
| تاجر، وعميل، ومندوب، وأدمن موقوف في التلاتة / `anon` | `not_allowed` / `42501` |
| `orderAlert`: `pending` 9 / 10 / 11 دقيقة والمهلة 10 | null / `noAnswer` 10 / `noAnswer` 11 |
| `accepted` قبل من ساعة ورجع للقايمة من 3 دقايق / `driver_assigned` | null / null |

- [ ] **Step 2:** Push، يقع. **Step 3:** الـ migration والكود والـ types. المتوقع: أخضر. Commit: `Let admins step in when an order is stuck`.

### Task 8: شاشة الأوردرات عند الأدمن (القرارات 3، 19، 21)

**Files:** Create: `packages/api/src/admin-orders.ts` باختباره، و`features/admin/orders/{orders-page,order-row,order-detail,order-history,assign-sheet,cancel-sheet,close-sheet}.tsx`، و`orders.test.tsx`، و`routes/_app/admin/orders.tsx` و`orders.$orderId.tsx`. Modify: `admin-shell.tsx`، و`more-page.tsx`، و`routes/_app/admin/index.tsx` (بيحوّل على `/admin/orders`)، و`admin/test-kit.tsx`. الشكل: `admin-orders.png`.

**Interfaces (Produces):** `ADMIN_ORDERS_KEY = ['admin-orders']`، و`adminOpenOrdersQuery(client)` (كل 15 ثانية، ومعاها `order_offers.created_at`)، و`adminDoneOrdersQuery(client)`، و`adminOrderByNumberQuery(client, number)`، و`adminOrderQuery(client, id)` (ومعاها عدد `failed` للعميل)، و`centerDriversQuery(client, centerId)` (الـ `active` بس، المتاح الأول، وبعده الأقل أوردرات)، و`assignOrder`، و`releaseOrder`، و`adminCancelOrder`، و`watchAllOrders(client, onChange)`. والتسليم والفشل من `driving.ts`.

- [ ] **Step 1: اختبارات** (بالعرضين)

| الاختبار | المتوقع |
|---|---|
| أوردر عدّى المهلة والصفحة مفتوحة | يظهر في "محتاجة تدخل" والعداد يزيد، من غير إعادة تحميل |
| بحث برقم موجود / مش موجود / حروف | الأوردر من أي تاب / `noResults` / الحروف مبتتكتبش |
| الزراير لكل حالة | `pending`: إلغاء. `accepted`: إسناد وإلغاء. `driver_assigned`: إرجاع ونقل وإلغاء. `picked_up`: اتسلم ومستلمش. وغيرهم: مفيش |
| الإسناد | المناديب بحالتهم وزرار مكالمة، و`driver_not_available` بيحدّث القايمة. ومن غير مناديب: `noDrivers` |
| الإلغاء بسبب جاهز / مكتوب من حرفين | `admin_cancel_order` بالنص / رسالة الخطأ |
| `order_changed` | التأكيد يتقفل، والأوردر يتحدّث |
| التاريخ: قبول، وإسناد، وإرجاع، وتسليم من الأدمن | النصوص بالمندوب، و`byLaffa` |
| عميل عليه `failed_orders_alert` فشل / أقل | badge أحمر / مفيش |

- [ ] **Step 2:** يقعوا. **Step 3:** الكود. **Step 4:** أخضر، وقارن بالصور. Commit: `Show admins every order`.

### Task 9: الرحلة، والمراجعة، والتسليم

**Files:** Modify: `e2e/driver.spec.ts`، و`docs/ARCHITECTURE.md` (أقسام 6 و9 و11 و13 و15: القرارات الجديدة، و`order_offers` في Realtime)، و`CLAUDE.md` (سطر `order:test`). Create: `docs/superpowers/plans/2026-12-26-phase-6-handover.md`.

- [ ] **Step 1: e2e:** الأدمن يسند أوردر لمندوب، وبعدها ينقله، والأول يختفي من عنده والتاني يوصّله. والأدمن يلغي أوردر معاه مندوب، والعميل والتاجر والمندوب يشوفوا الإلغاء. وشاشات الأدمن على التلات عروض بالعربي والإنجليزي.
- [ ] **Step 2:** CI أخضر، ومراجعة مستقلة، وتصليح المهم باختبار وقع الأول.
- [ ] **Step 3:** حدّث المستندات، واكتب التسليم.
- [ ] **Step 4:** 🔒 طبّق الـ migration على `laffa-dev`. 🔒 ادمج.
- [ ] **Step 5:** التجربة على `laffa-dev`: عميل وتاجر ومندوب وأدمن حقيقيين. الصوت على موبايل حقيقي متأجل مع صوت التاجر في "قبل الإطلاق".
