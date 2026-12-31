# المرحلة 9 (الحرف): الخطة

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** العميل يطلب صنايعي ويوافق على سعره، والصنايعي ياخد الطلب وينفذه ويدفع اشتراكه، والأدمن يتابع ويتدخل.

**Architecture:** القواعد كلها في الداتابيز فوق جداول المرحلة 2: القبول والسعر والإغلاق والاشتراك functions، والخصوصية RLS. طلب الصنعة نوع تالت جوه القوايم الموجودة (`kind: 'service'`)، زي الروشتة: نفس صفحة `/orders/$orderId` عند العميل، ونفس "الأوردرات" عند الأدمن. ولوحة الصنايعي على نفس هيكل لوحة المندوب.

**Tech Stack:** Postgres (RLS, plpgsql, pg_cron, pgTAP)، وTanStack Start/Query/Router، وReact Hook Form + Zod، وVitest، وPlaywright. مفيش مكتبة جديدة.

**Spec:** [2026-12-30-phase-9-crafts-design.md](../specs/2026-12-30-phase-9-crafts-design.md). والنصوص بالحرف: [2026-12-30-phase-9-texts.md](2026-12-30-phase-9-texts.md)

## Global Constraints

- قواعد `CLAUDE.md` كلها. وبالذات: `security definer` معاها `set search_path = ''` وفحص الدور، و`grant` صريح، وأي جدول أو function للزائر في `00_guards`، والكتابة المباشرة بـ `sendOne`.
- مفيش كود موبايل، ومفيش منطق بيزنس بره الداتابيز، ومفيش سعر اشتراك مكتوب في الكود.
- طلب الصنعة مبيلمسش محفظة العميل ولا الكوبونات ولا المكافآت.
- أي function بتقفل صف `profiles` بتقفله **قبل** صف الطلب أو الاشتراك.
- الاختبار الأول ويقع، وبعده الكود. الكود والـ commits بالإنجليزي.
- كل شاشة على 360 و390 و1280، عربي وإنجليزي، واللي اتكتب يفضل لما العرض يتغيّر.
- صور وبيانات وهمية بس. ومتبدأش المرحلة 10.

## قرارات طلعت من الخطة

| # | القرار | السبب |
|---|---|---|
| 1 | أول ما الأدمن يحدد السعر، اللي فترته المجانية خلصت أو بتخلص بيبقى قدامه **7 أيام** قبل أول خصم | من غيرها كل اللي كملوا مجانًا هيقفوا نفس الليلة من غير إنذار |
| 2 | وصف المشكلة فيه رقم موبايل أو لينك: **بيترفض**، بنفس فحص محادثة الروشتة | كل صنايعية المركز بيقروا الوصف قبل القبول |
| 3 | الصنايعي بيشوف الصور لحد ما الطلب يخلص بس، زي الاسم والعنوان | ممكن تبان فيها حاجات من بيت العميل |
| 4 | الحساب الموقوف مبيتخصمش منه. بيتجدد لما يرجع | مش بيستقبل طلبات |
| 5 | رجّع التجديد وهو واقف ورصيده كفاية: الشاشة بتسأله الأول، وبعدها بيتخصم على طول | الفلوس متتخصمش بلمسة |

## Review Focus

1. العميل بيدوس "موافق" والصنايعي بيعدّل السعر: مبيوافقش على سعر مشافوش (Task 2، و9).
2. الرد على "اطلب الصنايعي" ضاع، والعميل داس تاني: طلب واحد (Task 2، و8).
3. الشحنة اتقبلت والمهمة اليومية شغالة في نفس اللحظة: خصم واحد (Task 1).
4. الصنايعي فاتح صفحة الطلب والأدمن رجّعه أو العميل لغاه: الاسم والرقم يختفوا، ومفيش زرار قديم شغال (Task 2، و6).
5. زائر كتب المشكلة، وحد غيره دخل من نفس الجهاز: الكلام ميظهرش له (Task 8).

## التنفيذ

Branch واحد `feat/phase-9-crafts`، وPR واحد اسمه `Phase 9: craftsmen`. الـ CI بيشتغل على الـ PR بس، فهيتفتح draft بعد الجزء 1. **أسأل قبل أول push، وقبل فتح الـ PR، وقبل الـ merge.**

مراجعة مستقلة بعد كل جزء (4 مراجعات)، وواحدة على الشغل كله في الآخر. والـ migrations على `laffa-dev` بعد CI أخضر على نفس الـ commit والمراجعة.

pgTAP على الجهاز بيتجرب الأول على Postgres في الذاكرة بره المشروع (PGlite، من غير Docker)، والحكم للـ CI.

---

# الجزء 1: الداتابيز والقراءة

### Task 1: الاشتراك

**Files:** Create: `supabase/migrations/20261231100000_subscriptions.sql`, `supabase/tests/41_subscriptions.test.sql`. Modify: `21_partner_admin.test.sql` (شروط الصنايعي اتنقلت)، و`00_guards.test.sql` لو لزم.

**Interfaces, produces:**
- `craftsman_subscriptions.renews boolean not null default true`
- `subscription_periods (id, craftsman_id, kind: 'free' | 'paid' | 'extended', starts_on, ends_on, amount_cents, created_by, created_at)`. `ends_on` = آخر يوم. الصنايعي يقرا بتاعه، والأدمن الكل. وunique على `(craftsman_id, starts_on)` للمدفوع. `review_partner` بتكتب الفترة المجانية، والموجودين بيتسجلوا في الـ migration.
- `private.subscription_runs(p_craftsman_id uuid) → boolean`: مش `expired`، و(`ends_at > now()` أو مفيش سعر).
- `private.renew_subscription(p_craftsman_id uuid, p_now timestamptz default now()) → subscription_status`. المكان الوحيد اللي بيخصم اشتراك.
- `private.renew_subscriptions(p_now timestamptz default now()) → integer`، وpg_cron باسم `renew-subscriptions` في `7 0,21,22 * * *`.
- `set_subscription_renewal(p_renews boolean, p_price_cents integer default null)` (السعر اللي الصنايعي شافه. لو هيتخصم دلوقتي واتغيّر: `price_changed`)، و`extend_subscription(p_craftsman_id uuid, p_until timestamptz)`
- `subscription_group` enum: `follow`, `running`, `free`, `stopped`. و`list_subscriptions(p_group subscription_group, p_offset integer default 0)` (50 في المرة، وفيها الرصيد)، و`subscription_counts()`
- `set_craftsman_terms(p_profile_id uuid, p_center_id bigint, p_trade_ids bigint[])`. و`set_partner_terms` بترفض الصنايعي بـ `not_allowed`.

**التجديد، بالترتيب:** قفل `profiles` (`for update`)، وبعده الاشتراك. لسه مخلصش أو الحساب مش `active`: مفيش حاجة. مفيش سعر: زي ما هو. `renews` مقفول أو الرصيد ناقص: `expired`. غير كده: حركة `subscription` بالسالب، و`period_starts_on` = النهارده بتوقيت القاهرة، و`ends_at` = بعد شهر، و`active`.

بيتنده من: المهمة اليومية، وأي حركة موجبة في محفظة صنايعي (trigger على `wallet_entries`)، ورجوع الحساب الموقوف، وتشغيل التجديد. وتغيير السعر من فاضي لرقم (trigger على `platform_settings`) بيخلي `ends_at` مش أقل من 7 أيام للي مش `expired`.

| الحالة | المتوقع |
|---|---|
| فترة لسه مخلصتش، ورصيد 200 وسعر 100 | مفيش خصم |
| خلصت، ورصيد 100 بالظبط | −100، و`active`، وآخر يوم = بعد شهر ناقص يوم |
| خلصت، ورصيد 99.99 | `expired`، ومفيش حركة |
| المهمة مرتين، أو شحنة ومهمة مع بعض | حركة واحدة |
| `expired` من 10 أيام وشحنته اتقبلت | يتجدد، والشهر من النهارده |
| شحنة مش مكفية | يفضل `expired` |
| `renews` مقفول ورصيده كفاية | `expired` من غير خصم. ولما يفتحه: يتجدد |
| خلصت والسعر فاضي | لسه `trial`، و`subscription_runs` = true |
| السعر اتحدد وهو خالص من شهر | `ends_at` بعد 7 أيام، ومفيش خصم. واللي قدامه شهر: زي ما هو |
| موقوف وفترته خلصت | مفيش خصم. ولما يرجع: يتجدد |
| السعر بقى 150 في نص الشهر | الخصم الجاي 150 |
| مدّ: تاريخ قبل النهاية، أو فات، أو بعد سنة | `date_invalid` |
| مدّ لواحد `expired` | يشتغل، وفترة `extended` باسم الأدمن، ومفيش حركة |
| الصنايع: فاضية، أو صنعة مقفولة، أو مركز مش موجود | `trades_missing`، و`center_not_available` |
| `follow` | فاضل 3 أيام ورصيده ناقص، ووقف من 7 أيام بالكتير، وفترته بتخلص ومفيش سعر. ومش فيه: رصيده كفاية، ووقف من 8 أيام |
| صنايعي تاني، وعميل، وتاجر، ومندوب، وزائر على كل function وجدول | مرفوض، أو 0 صفوف |

- [ ] **Step 1:** اكتب `41_subscriptions.test.sql`. شغّله: يقع بـ `function private.renew_subscription does not exist`.
- [ ] **Step 2:** الـ migration، لحد ما الاختبار و`00` و`16` و`21` و`33` و`34` يعدّوا.
- [ ] **Commit:** `Renew the subscription of a craftsman from the wallet`

### Task 2: الطلب من أوله لآخره

**Files:** Create: `supabase/migrations/20261231101000_craft_requests.sql`, `supabase/tests/42_craft_requests.test.sql`. Modify: `00_guards` (الزائر ينده `town_trades`)، و`15` و`17` و`18` و`19` (الاسم اتنقل، وعمود العروض الجديد)، و`25` (قايمة الـ Realtime).

**Interfaces, consumes:** `private.subscription_runs`، و`private.has_contact` (المرحلة 8).

**Interfaces, produces:**
- `service_requests`: **`customer_name` اتمسح**، وزاد `attempt_id uuid` (رقم المحاولة، unique مع العميل)، و`accepted_at`، و`quoted_at`، و`closed_at`. و`service_request_contacts.customer_name text not null`.
- `service_quotes (id, request_id, quote_cents, note, created_at)`: كل سعر اتكتب. اللي يقرا الطلب يقراه.
- `service_cancel_reasons (request_id, reason, created_at)`: الأدمن بس.
- `service_request_offers.expires_at`: آخر الفترة للميعاد، وnull لـ "دلوقتي". السياسة بتخفي اللي عدّى، واللي الصنايعي معاه ميعاد في نفس فترته.
- `private.period_start(date, day_period)` و`private.period_end(date, day_period) → timestamptz`، بتوقيت القاهرة: `morning` 9–12، و`afternoon` 12–17، و`evening` 17–22.
- `craftsman_state` enum: `ready`, `off`, `expired`. و`private.craftsman_state(p_craftsman_id uuid)`
- `town_trades(p_center_id bigint) → table (trade_id bigint)`
- `request_service(p_attempt_id uuid, p_trade_id bigint, p_description text, p_photos text[], p_address_id uuid, p_timing service_timing, p_on date, p_period day_period) → uuid`
- `cancel_service(p_id uuid)`
- `approve_service_quote(p_id uuid, p_quoted_at timestamptz)`، و`decline_service_quote(p_id uuid, p_quoted_at timestamptz)`
- `my_crafting() → jsonb`: `state`، و`has_now_room`، و`center`، و`trades`، و`subscription` (`status`, `ends_at`, `renews`, `price_cents`)
- `claim_service(p_id uuid)`، و`quote_service(p_id uuid, p_cents integer, p_note text, p_quoted_at timestamptz)` (`p_quoted_at` = السعر اللي بيتعدّل، أو null)، و`complete_service(p_id uuid)` (الصنايعي أو الأدمن)
- `assign_service(p_id uuid, p_craftsman_id uuid, p_from_craftsman_id uuid default null)`، و`release_service(p_id uuid, p_from_craftsman_id uuid)`، و`admin_cancel_service(p_id uuid, p_reason text, p_from_status service_status, p_from_craftsman_id uuid default null)`
- `supabase_realtime` فيه `service_requests` و`service_request_offers`.
- الصنايعي بيقرا صور الطلب والطلب مفتوح بس (سياسة `service_request_photos` بتتغيّر). و`status_reason` و`history.reason` بيفضلوا فاضيين.

**أكواد جديدة:** `request_not_found`, `request_changed`, `request_taken`, `too_many_services`, `trade_not_available`, `time_passed`, `craftsman_off`, `craftsman_busy`, `subscription_expired`, `craftsman_not_available`, `service_quote_changed`, `work_invalid`.

| الحالة | المتوقع |
|---|---|
| طلب: وصف حرفين، وفيه `01012345678`، و4 صور، وصورة حد تاني، وعنوان حد تاني، ومنطقة مقفولة، وصنعة مالهاش حد شغال، ورابع طلب مستني | كود لكل واحد |
| فترة النهارده بدأت، وبعد 7 أيام، وامبارح | `time_passed` |
| نفس `attempt_id` مرتين | طلب واحد |
| `town_trades`: صنايعي متاح، ومش متاح، واشتراكه خلص، وموقوف، ومركز `coming_soon`، والقسم مقفول في المركز | أول اتنين بس بيظهروا |
| القبول: متاح / مش متاح / اشتراكه خلص / معاه "دلوقتي" / معاه ميعاد في نفس الفترة / صنعة تانية / مركز تاني / الميعاد عدّى | يتقبل / `craftsman_off` / `subscription_expired` / `craftsman_busy` / `craftsman_busy` / `request_not_found` / `request_not_found` / `time_passed` |
| معاه ميعاد، وقبل "دلوقتي" | يتقبل |
| اتنين يقبلوا | الأول ياخده، والتاني `request_taken`. ونفس الصنايعي مرتين: نفس النتيجة. وقفل `profiles` قبل الطلب، بنفس اختبار `claim_order` |
| السعر: 0، و50,000.01، ووصف حرفين، ومن غير وصف | `amount_invalid`، و`work_invalid` |
| السعر 3500 وبعدها 350 | صفين في `service_quotes`، والساري 350 |
| تعديل من جهاز شايف سعر قديم، أو بعد ما العميل وافق | `service_quote_changed`، و`request_changed` |
| العميل يوافق على سعر قديم / على الساري / مرتين | `service_quote_changed` / `approved` / نفس النتيجة |
| العميل يلغي من `pending` و`accepted` / `quoted` و`approved` | يتلغي، و`cancelled_from` متسجل / `request_changed` |
| "خلصت": من `approved` / من `quoted` / من صنايعي تاني / من الأدمن | يتقفل، و`completed_jobs` +1 / `request_changed` / `request_not_found` / يتقفل، والفاعل الأدمن |
| بعد "خلص" | رقم الصنايعي لسه عند العميل. وبعد الإلغاء أو رفض السعر: null |
| **ولا حركة محفظة ولا مكافأة ولا كوبون** في الرحلة كلها | `wallet_entries` و`reward_grants` زي ما هم |
| الإسناد: مش متاح أو معاه "دلوقتي" / موقوف، ومركز تاني، وصنعة تانية، واشتراكه خلص، وميعاد في نفس الفترة | يتسند / `craftsman_not_available` |
| الإسناد أو الإرجاع أو الإلغاء والصنايعي اتغيّر | `request_changed` |
| الإرجاع من `accepted` / من `quoted` | يرجع معروض، والصنايعي مبقاش يقراه / `request_changed` |
| إلغاء الأدمن | السبب عند الأدمن بس، ومش في `status_reason` ولا في التاريخ |

**مين يقرا إيه** (كل خانة اختبار لوحدها):

| مين | قبل القبول | بعد القبول، والطلب مفتوح | بعد ما ينتهي |
|---|---|---|---|
| العميل صاحبه | كله | كله، ومعاه الصنايعي | كله |
| الصنايعي اللي خده | العرض بس | كله، ومعاه الاسم والرقم والعنوان والصور | الطلب من غير اسم ولا رقم ولا عنوان ولا صور |
| **صنايعي تاني بنفس الصنعة** | العرض وصوره | **ولا حاجة** | **ولا حاجة** |
| **صنايعي بصنعة أو مركز تاني** | **ولا حاجة** | **ولا حاجة** | **ولا حاجة** |
| **تاجر، ومندوب، وعميل تاني، وزائر** | **ولا حاجة** | **ولا حاجة** | **ولا حاجة** |
| الأدمن | كله | كله | كله، ومعاه سبب الإلغاء |

"كله" = `service_requests`، و`_contacts`، و`_photos`، و`_status_history`، و`service_quotes`، و`can_read_media` للصور.

- [ ] **Step 1:** اكتب `42`، وعدّل الاختبارات القديمة. يقعوا بـ `function public.request_service does not exist`.
- [ ] **Step 2:** الـ migration، لحد ما كل اختبارات الداتابيز تعدّي.
- [ ] **Commit:** `Take a request for a craftsman from asking to done`

### Task 3: التقييم والرد والإخفاء والشكوى

**Files:** Create: `supabase/migrations/20261231102000_craft_kinds.sql` (قيم الـ enum لوحدها: `overcharged`, `not_paid`, `no_show`)، و`20261231103000_craft_feedback.sql`، و`supabase/tests/43_craft_feedback.test.sql`. Modify: `30` و`37`.

**Interfaces, produces:**
- `review_service(p_id uuid, p_stars integer, p_comment text)`
- `reply_to_review(p_id uuid, p_reply text)`: للتاجر `p_id` = الأوردر، وللصنايعي = الطلب
- `review_kind` enum: `store`, `craftsman`. و`set_review_hidden(p_kind review_kind, p_id uuid, p_hidden boolean)`
- `open_service_complaint(p_id uuid, p_kind complaint_kind, p_description text, p_photos text[]) → uuid`
- `service_actions(p_id uuid) → table (can_review boolean, can_complain boolean)`، للعميل والصنايعي
- أكواد: `review_not_found`, `reply_invalid`, `reply_exists`

| الحالة | المتوقع |
|---|---|
| تقييم: خلص / لسه شغال / بعد 7 أيام / مرتين / عميل تاني | يتسجل بالاسم الأول، والمتوسط يتحدث / `review_closed` / `review_closed` / `already_reviewed` / `request_not_found` |
| الرد: صاحب المحل، والصنايعي / مرة تانية / حرفين / تقييم حد تاني | يتسجل / `reply_exists` / `reply_invalid` / `review_not_found` |
| الإخفاء | العميل والزائر مش شايفينه، وصاحبه والأدمن شايفينه، والمتوسط زي ما هو. والإظهار بيرجّعه |
| العميل يقرا تعليقات صنايعي قبل طلبه / غيره | آه / 0 صفوف |
| شكوى العميل: `quality`, `delay`, `overcharged`, `other` / `not_paid`, `missing_item` | تتسجل / `choice_required` |
| شكوى الصنايعي: `not_paid`, `no_show`, `other` / `overcharged` | تتسجل / `choice_required` |
| بعد `completed` و`rejected_after_quote` و`cancelled` من صنايعي / لسه مفتوح / اتلغى قبل ما حد يقبل / بعد 24 ساعة | تتسجل / `complaint_closed` في التلاتة |
| الطرف التاني يقرا الشكوى | 0 صفوف |
| `resolve_complaint` من غير فلوس / بـ 100 | تتحل / `refund_too_big` |

- [ ] الاختبار يقع، وبعده الـ migration. **Commit:** `Rate a craftsman, answer reviews, and report a problem with a job`

### Task 4: القواعد المشتركة والـ API

**Files:** Create: `packages/shared/src/{crafts,crafting}.ts`, `packages/shared/src/schemas/crafts.ts`, `packages/api/src/{services,crafting,subscriptions,reviews}.ts`، واختباراتهم. Modify: `packages/shared/src/{errors,order-alerts,index}.ts`, `schemas/admin.ts`, `database.types.ts`, `i18n/*`, و`packages/api/src/{my-orders,admin-orders,complaints,partners,wallet,feedback,index}.ts`.

**Interfaces, produces:**
- `DAY_PERIODS: Record<DayPeriod, { from: number; to: number }>`، و`openPeriods(day: string, now: number): DayPeriod[]`، و`bookableDays(now: number): string[]` (7). نفس حالات اختبار الداتابيز.
- `serviceSteps(status, history): { step: 'search' | 'accepted' | 'quote' | 'work' | 'done'; state: StepState; at: string | null }[]`، وفاضية للطلب الملغي زي اللوحة
- `serviceAlert(work, { craftsmanMinutes }, now): { kind: 'noCraftsman'; minutes: number } | { kind: 'timePassed' | 'stillOpen'; day: string } | null`. `stillOpen` = اليوم بتاع الميعاد (أو القبول لـ "دلوقتي") خلص بتوقيت القاهرة.
- `craftingSchema` و`type Crafting`، من `my_crafting`
- `serviceDraftSchema`, `serviceQuoteSchema` (السعر من 1 لـ 50,000، والوصف من 3 لـ 500)، و`replySchema`، و`craftsmanTermsSchema`
- `MyService` و`MyServiceSummary` (`kind: 'service'`)، وبيدخلوا `MyOrderRow` و`myOrderQuery` في Task 9 مع الشاشات. و`MyService.quote: { cents; note; at; beforeCents: number | null } | null`، و`MyService.craftsman: { name; phone; photoPath; rating; ratingCount; jobs } | null`، و`MyService.wasReleased: boolean`
- `CraftOffer`, `CraftJobSummary`, `CraftJob` (`contact: null` بعد ما يخلص)، و`CRAFTING_KEY`، و`craftingQuery`, `craftOffersQuery`, `craftJobsQuery(client, userId)`, `craftJobQuery(client, id, userId)`, `pastCraftJobsQuery`, `watchCrafting`. نفس مواعيد `driving.ts` (كل 15 ثانية، وفي الخلفية).
- في Task 11 مع الشاشات: `AdminService` و`AdminServiceSummary` (`kind: 'service'`) جوه `AdminWork`، و`centerCraftsmenQuery(client, centerId, tradeId)`
- في Task 13: `ComplaintSummary.about: 'order' | 'service'`. والـ select بيبطّل `orders!inner`، عشان شكوى الصنعة ملهاش أوردر.
- `subscriptionsQuery(client, group)`, `subscriptionQuery(client, id)`, `subscriptionCountsQuery`
- `WalletEntry.period: { from: string; to: string } | null`

- [ ] الأنواع من `pnpm db:types` بتتاخد من `laffa-dev`، والـ migrations مش هتتطبق غير بعد الـ CI. لحد وقتها بتتكتب من الـ migrations بـ `tooling/db-types`، وبتتقارن بعد التطبيق.
- [ ] الاختبارات تقع، وبعدها الكود. `pnpm lint && pnpm typecheck && pnpm test`. **Commit:** `Read and write requests for craftsmen`
- [ ] **مراجعة مستقلة للجزء 1.** وأسأل: أول push، وفتح الـ PR draft.

---

# الجزء 2: الصنايعي

الشاشات: `craftsman-available` و`craftsman-job` و`craftsman-wallet`.

### Task 5: اللوحة، ومتاح، والقبول

**Files:** Create: `apps/partners/src/routes/_app/craftsman/{route,index,requests,requests.$requestId}.tsx`, `apps/partners/src/features/craftsman/{shell/craftsman-shell,shift/shift,shift/shift-parts,offers/offer-card,offers/offers-list,test-kit,offers.test}.tsx`, و`features/dashboard/shift-card.tsx` (الشكل المشترك مع المندوب). Delete: `routes/_app/craftsman.tsx`، و`area-page.tsx` لو محدش بقى بيستخدمه. Modify: `driver/shift/shift-parts.tsx`.

**Interfaces, produces:** `useCraftShift(): { userId; crafting; jobs; offers; isHearing; isOffline; start(); stop(); hear() }`، و`CraftsmanShell`.

| الحالة | المتوقع |
|---|---|
| مش متاح، ودوسة "ابدأ" | `is_available`، والصوت اشتغل |
| طلب جديد وهو متاح | صوت مرة واحدة |
| العرض | الصنعة والمنطقة والوصف والصور والميعاد. **مفيش اسم ولا رقم ولا عنوان** |
| قبول | صفحة الطلب. و`request_taken`: "الطلب ده اتاخد"، والقايمة تتحدث. والرد ضاع: نفس الطلب |
| معاه "دلوقتي" | الملاحظة، والمواعيد بس |
| الاشتراك خلص | "اشتراكك واقف" وزرار الشحن. ومن غير سعر: مبيظهرش |
| الأدمن سنده وهو في صفحة تانية | الشريط البرتقالي والصوت |
| النت قطع، والصوت مقفول | الشريطين |
| اتوقف والصفحة مفتوحة | صفحة "موقوف" |

- [ ] اختبارات تقع، وبعدها الكود. واختبارات المندوب زي ما هي. **Commit:** `Let craftsmen receive and take requests`

### Task 6: الطلب معاه

**Files:** Create: `features/craftsman/jobs/{job-detail,job-row,jobs-page,job-state,quote-sheet,report-sheet}.tsx` و`jobs.test.tsx`.

| الحالة | المتوقع |
|---|---|
| `accepted` | العميل برقمه وعنوانه وخريطته، و"اكتب السعر"، و"مش هقدر أروح" |
| السعر من غير وصف، وصفر، و60,000 | الخطأ على الخانة، ومفيش إرسال |
| النص اتكتب نصه والعرض اتغيّر من 390 لـ 1280 | اللي اتكتب موجود |
| `quoted` | "مستني العميل"، و"عدّل السعر". وتعديل بعد ما العميل رد: الحالة الجديدة |
| `approved` | "هتحصّل"، و"خلصت الشغل" بتأكيد |
| `completed`, `rejected_after_quote`, `cancelled` (من العميل أو لفه) | رسالة كل واحد. **مفيش اسم ولا رقم ولا عنوان ولا صور** |
| اترجع أو اتلغى والصفحة مفتوحة | الصفحة تتقفل أو تتغيّر خلال 15 ثانية، والنافذة المفتوحة تتقفل |
| "فيه مشكلة مع العميل؟" | بيظهر لما `can_complain`. وبعد الإرسال: الحالة والرد |

- [ ] **Commit:** `Price a job, finish it, and report a problem`

### Task 7: المحفظة والاشتراك والتقييمات

**Files:** Create: `routes/_app/craftsman/{wallet.index,wallet.add,reviews,account}.tsx`, `features/craftsman/{wallet-page,subscription-card,subscription-notice,account}.tsx`, `features/reviews/{review-list,reply-sheet}.tsx` (مشتركة مع التاجر والأدمن)، و`wallet.test.tsx`, `reviews.test.tsx`. Modify: `wallet-parts.tsx` (`addTo`)، و`packages/web-core/src/components/wallet-entries.tsx` (نص الاشتراك بفترته).

| الحالة | المتوقع |
|---|---|
| مجاني، وشغال، وواقف، ومن غير سعر | نص كل واحد من اللوحة. السعر من الداتابيز |
| فاضل 3 أيام، ورصيده كفاية / ناقص 60 | "هيتجدد" / "هيقف، وناقص 60"، فوق **كل** صفحة. وفاضل 4 أيام: مفيش |
| وقّف التجديد | سؤال، وبعده "وبعدها هيقف" |
| شغّل التجديد وهو واقف ورصيده كفاية | سؤال فيه المبلغ، وبعده الخصم |
| الرد على تقييم | مرة واحدة، وبعدها الزرار يختفي |

- [ ] **Commit:** `Show craftsmen their subscription, wallet and reviews`
- [ ] **مراجعة مستقلة للجزء 2**، ومقارنة الشاشات باللوحات على 360 و390 و1280.

---

# الجزء 3: العميل

الشاشات: `customer-craft-request` و`customer-craft-laptop` و`customer-craft-states`.

### Task 8: الخطوات الأربعة

**Files:** Create: `apps/web/src/routes/_town/services.tsx`, `apps/web/src/features/services/{request-page,trade-step,problem-step,time-step,review-step,request-summary}.tsx`, و`{service-draft,use-request}.ts`، و`request.test.tsx`. Modify: `browse/section-links.tsx`, `browse/use-town-shop.ts` (`isShown`)، و`home/home-page.tsx`, `home/banners.tsx` (بانر القسم)، و`routes/_town/sections.$slug.tsx` (قسم خدمة = تحويل).

**Interfaces, produces:** `/services?step=1..4&trade=<id>`. و`readServiceDraft(userId)`, `saveServiceDraft`, `clearServiceDraft` في `sessionStorage`، بنفس قاعدة `address-draft.ts`.

| الحالة | المتوقع |
|---|---|
| مربع "صنايعية" | بيظهر لو `town_trades` فيها حاجة. ومركز من غير صنايعية: مش موجود |
| مركز كل اللي فيه صنايعية ومفيش محلات | الرئيسية بتعرض المربع، مش "مفيش محلات" بس |
| الصنايع | اللي في `town_trades` بس |
| رجوع المتصفح من خطوة 3 | خطوة 2 باللي اتكتب |
| `?step=4` من غير ما يكمّل اللي قبلها | أول خطوة ناقصة |
| زائر في خطوة 2 | مفيش صور ولا عنوان. "سجّل دخول وكمّل"، ويرجع لخطوة 2 باللي كتبه |
| حد تاني دخل من نفس الجهاز | الفورم فاضي |
| وصف فيه رقم | الخطأ على الخانة |
| الفترة بدأت والصفحة مفتوحة | بتختفي. و`time_passed` من الداتابيز: يرجع لخطوة 3 |
| عنوانه في مركز تاني | نفس رسالة السلة |
| الصورة بتترفع | الزرار بيحمّل |
| إرسال | صفحة الطلب، والمسودة اتمسحت. والرد ضاع: نفس `request_id` |

- [ ] **Commit:** `Ask for a craftsman`

### Task 9: المتابعة والسعر

**Files:** Create: `features/services/{follow-page,service-head,service-timeline,quote-card,craftsman-card,quote-dialogs}.tsx` و`follow.test.tsx`. Modify: `orders/order-page.tsx`, `orders/orders-page.tsx`, `orders/order-row.tsx`, `orders/use-live-orders.ts`.

| الحالة | المتوقع |
|---|---|
| كل حالة في اللوحتين | نصها، وأزرارها، والخطوة الحالية |
| `pending` أكتر من 15 دقيقة (ثابت في الشاشة، لأن العميل مبيقراش الإعدادات) | "بندور... ممكن ياخد شوية" |
| اترجع بعد القبول | "بندوّر على سباك تاني" |
| السعر اتعدّل والصفحة مفتوحة | "كان 3,500 ج.م" |
| اتعدّل لحظة الموافقة | "السعر اتغيّر"، ومفيش موافقة غير بضغطة جديدة |
| الإلغاء | لحد `accepted` بس. والسعر اتكتب وهو بيلغي: الحالة الجديدة |
| "خلص" / "اتلغى" | زرار الاتصال موجود / مش موجود |
| صنايعي من غير تقييمات | "جديد على لفه" |

- [ ] **Commit:** `Follow a craftsman, and answer their price`

### Task 10: التقييم والشكوى

**Files:** Create: `features/services/{service-review,craftsman-reviews}.tsx` و`service-feedback.test.tsx`. Modify: `feedback/{complaint-form,complaint-page,complaint-card,use-complaint}.tsx` (الأنواع بتيجي من بره)، و`routes/orders.$orderId.problem.tsx`.

- [ ] النجوم وبعدها التعليق، والرد تحته، وصفحة تقييمات الصنايعي، والشكوى بأنواعها وصورها على صفحة ونافذة. وشكوى الأوردر العادي زي ما هي. **Commit:** `Rate a craftsman, and report a problem with the job`
- [ ] **مراجعة مستقلة للجزء 3**، ومقارنة الشاشات.

---

# الجزء 4: الأدمن والمحل

الشاشات: `admin-crafts` و`admin-subscriptions` و`craft-feedback`.

### Task 11: الطلبات جوه "الأوردرات"

**Files:** Create: `features/admin/orders/{service-detail,service-history,craftsman-sheet}.tsx` و`services.test.tsx`. Modify: `admin/orders/{orders-page,order-row,order-badge,order-state,use-open-orders,cancel-sheet,test-kit}`, و`admin/customers/customer-page.tsx` ("لغى بعد القبول").

| الحالة | المتوقع |
|---|---|
| 30 دقيقة ومحدش قبل، والميعاد عدّى، واليوم خلص وهو مفتوح | "محتاجة تدخل"، ومعدود في السايد بار |
| البحث برقم طلب صنعة | بيلاقيه |
| `pending` / `accepted` / `quoted` / `approved` | إسناد وإلغاء / إرجاع ونقل وإلغاء / إلغاء / "الشغل خلص" وإلغاء |
| صنايعي قبل والأدمن بيسند | `request_changed`، والشاشة تتحدث |
| بعد ما يخلص | المشكلة والصور، والأسعار كلها، واللي حصل بأوقاته، والطرفين، والتقييم، والشكوى، وسبب الإلغاء |

- [ ] **Commit:** `Show requests for craftsmen to admins, and let them step in`

### Task 12: الاشتراكات

**Files:** Create: `routes/_app/admin/{subscriptions,subscriptions.$craftsmanId}.tsx`, `features/admin/subscriptions/{subscriptions-page,subscription-detail,extend-sheet}.tsx` و`subscriptions.test.tsx`. Modify: `admin/shell/{admin-shell,more-page}.tsx`, `admin/partners/{partner-terms,partner-panel,partner-detail}.tsx`, و`admin/settings/money-card.tsx` (تلميح الـ 7 أيام).

| الحالة | المتوقع |
|---|---|
| السايد بار | "الاشتراكات" **تحت "الأقسام والصنايع" على طول**، وعليها عدد "محتاجة متابعة" |
| الموبايل | جوه "المزيد"، بعد "الأقسام والصنايع"، والعدد على "المزيد" مع الشكاوى |
| "الفلوس" | مفيهاش اشتراكات |
| مفيش سعر وفيه فترات بتخلص | "حدد سعر الاشتراك"، ولينك الإعدادات |
| مدّ | التاريخ الجديد، والفترة في القايمة، والرصيد زي ما هو |
| صفحة الصنايعي في "التسجيلات" | المركز والصنايع بيتعدّلوا، والاشتراك لينك |

- [ ] **Commit:** `Give subscriptions a page of their own`

### Task 13: الشكاوى والتقييمات

**Files:** Create: `routes/_app/merchant/store.reviews.tsx`, `features/admin/partners/partner-reviews.tsx`, و`reviews.test.tsx`. Modify: `admin/complaints/{complaint-detail,complaints-page,complaint-look}`, `merchant/store/store-page.tsx`, `merchant/shell/merchant-shell.tsx` (`WHOLE_PAGES`).

- [ ] شكوى الصنعة: الطرفين والسعر والشغل، والرد **من غير أي خانة فلوس**. وشكوى الأوردر زي ما هي.
- [ ] الأدمن يخفي ويرجّع تعليق المحل والصنايعي من تاب "التقييمات". والمحل يرد مرة واحدة.
- [ ] **Commit:** `Answer complaints about jobs, and reviews of stores and craftsmen`
- [ ] **مراجعة مستقلة للجزء 4**، ومقارنة الشاشات.

---

# الجزء 5: الرحلة والتسليم

### Task 14

**Files:** Create: `e2e/crafts.spec.ts`, `supabase/test-crafts.sql`, `docs/superpowers/plans/2026-12-31-phase-9-handover.md`. Modify: `e2e/helpers.ts`, `scripts/test-order.mjs`, `supabase/config.jsonc` (`01000000013`، والـ seed الجديد)، و`docs/ARCHITECTURE.md` (7 و8 و9 و11 و13 و15)، و`CLAUDE.md`.

- [ ] رحلة واحدة على 390 و1280: زائر يوصف ويدخل ويطلب، وصنايعيين يشوفوا العرض، وواحد ياخده والتاني "اتاخد"، والسعر يتعدّل، والعميل يوافق، و"خلصت"، والتقييم والرد، والشكوى والرد. والأدمن يشوف الطلب كامل. وصورها في اللغتين على 360 و390 و1280.
- [ ] `pnpm order:test subscription <صنايعي> <أيام>`: بيخلي الاشتراك يخلص بعد كام يوم وبيشغّل التجديد، للتجربة على `laffa-dev` بس.
- [ ] `ARCHITECTURE.md`: القرارات الـ 25 والاختيارات الخمسة وقرارات الخطة. و`CLAUDE.md`: "خصم الاشتراك في `private.renew_subscription` بس"، و"السبب في إلغاء لفه للأدمن بس".
- [ ] رقم التجربة: أعرض الفرق في `config.jsonc` قبل ما أطبّقه على `laffa-dev`.
- [ ] CI أخضر، ومراجعة على الشغل كله، والـ migrations على `laffa-dev`، و`pnpm db:types` من غير فرق، وتجربة هناك.
- [ ] ملف التسليم بخطوات تجربة بالأرقام والصفحات. وأسأل قبل الـ merge.
