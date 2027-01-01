# المرحلة 10 (الإشعارات والاختبارات): الخطة

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** كل دور يوصله الجديد بتاعه والصفحة مقفولة، من غير ما شاشة مقفولة تقول حاجة عن العميل، والرحلات الناقصة تتغطى.

**Architecture:** الـ triggers بتكتب سطر في صف انتظار (`private.push_messages`)، و`pg_net` ينادي Edge Function واحدة (`send-push`). الداتابيز بتقرر **ساعة الإرسال** مين من حقه يشوف، وبترجّع سطر لكل جهاز من غير أي بيانات عميل. الـ Edge Function بتكتب النص بلغة المستخدم وتشفّره وتبعته. والموقعين بيشتركوا في service worker واحد وشاشات واحدة من `packages/web-core`.

**Tech Stack:** Postgres (triggers, pg_net, pg_cron, vault, pgTAP)، وSupabase Edge Functions (Deno, WebCrypto)، وService Worker + Push API، وTanStack Start server routes، وVitest، وPlaywright. **مفيش مكتبة جديدة.**

**Spec:** [2027-01-01-phase-10-notifications-design.md](../specs/2027-01-01-phase-10-notifications-design.md). والنصوص بالحرف: [2027-01-01-phase-10-texts.md](2027-01-01-phase-10-texts.md). والاختبارات الناقصة: [2027-01-01-phase-10-test-coverage.md](2027-01-01-phase-10-test-coverage.md)

## Global Constraints

- قواعد `CLAUDE.md` كلها. وبالذات: `security definer` معاها `set search_path = ''`، و`grant` صريح، وRLS على أي جدول حتى في `private`، وأي function جديدة للأدمن أو `service_role` مقفولة على غيرهم.
- **الإشعار مبيوقفش حاجة:** كل اللي الـ triggers بتعمله جوه `exception when others then raise warning`. والإرسال بعد الـ commit.
- **نفس الحدث مرة واحدة لكل جهاز:** `push_messages.key` unique، و`push_deliveries` مفتاحه (الرسالة، الجهاز).
- **مفيش بيانات عميل** في `push_messages` ولا في اللي `take_push_messages` بترجّعه: لا اسم، ولا رقم، ولا عنوان، ولا دوا، ولا رسالة، ولا وصف، ولا سبب، ولا رد.
- المفتاح السري لـ VAPID في secrets الـ Edge Functions بس. السكريبتات متطبعهوش، ومحدش يكتبه في الشات أو في commit.
- الصوت والـ Realtime الحاليين زي ما هما. الاختبارات القديمة بتاعتهم متتعدلش.
- مفيش كود موبايل ولا Expo. ومفيش منطق بيزنس بره الداتابيز.
- الاختبار الأول ويقع، وبعده الكود. الكود والـ commits بالإنجليزي. كل شاشة على 360 و390 و1280 بالعربي والإنجليزي.

## Review Focus

1. الأدمن بينقل أوردر من مندوب لمندوب: باقي المناديب ميرنّش عندهم "أوردر متاح" (Task 2).
2. حد خرج والنت مقطوع، وحد تاني دخل من نفس الجهاز: الأول ميوصلوش حاجة، والتاني ميستلمش بتاعت الأول (Task 1، و6).
3. التاجر بيكتب صنف ومحفظهوش، وداس على إشعار: بيتسأل الأول، واللي كتبه ميضيعش (Task 5، و6).
4. الـ Edge Function أو `pg_net` واقعين: الأوردر بيكمّل، والمهمة بتبعت اللي مدته لسه مخلصتش بس (Task 1، و3).
5. العميل بعت 10 رسايل ورا بعض والصيدلية مفتحتش: إشعار واحد (Task 2).

## التنفيذ

Branch واحد `feat/phase-10-notifications`، وPR واحد اسمه `Phase 10: notifications and full tests`. الـ CI بيشتغل على الـ PR بس، فهيتفتح draft بعد الجزء 1. **أسأل قبل أول push، وقبل فتح الـ PR، وقبل أي Edge Function أو secret على `laffa-dev`، وقبل الـ merge.**

مراجعة مستقلة بعد كل جزء من الأربعة الأولى، وواحدة على الشغل كله في الآخر، زي المرحلة 9. والـ migrations على `laffa-dev` بعد CI أخضر على نفس الـ commit والمراجعة. pgTAP بيتجرب الأول على PGlite بره المشروع، والحكم للـ CI.

---

# الجزء 1: الداتابيز

### Task 1: الأجهزة وصف الانتظار

**Files:** Create: `supabase/migrations/20270101100000_push.sql`, `supabase/tests/44_push.test.sql`. Modify: `packages/shared/src/errors.ts` و`i18n/{ar,en}.json` (`push_device_invalid`)، و`packages/shared/src/database.types.ts` (من الـ CI).

**Interfaces, produces:**
- `private.push_devices (id uuid, profile_id uuid → profiles on delete cascade, session_id uuid, endpoint text unique, p256dh text, auth text, created_at, seen_at)`. Index على `profile_id`.
- `private.push_kind` enum: الـ 39 اسم اللي في جدول النصوص، بنفس الحروف.
- `private.push_messages (id bigint identity, kind push_kind, profile_id uuid null, subject_id text null, except_id uuid null, key text unique, send_after timestamptz, expires_at timestamptz, taken_at timestamptz null, created_at)`. `profile_id` فاضي = الجمهور كله (عرض، أو الأدمن).
- `private.push_deliveries (message_id, device_id, created_at, primary key (message_id, device_id))`، والاتنين `on delete cascade`.
- `save_push_device(p_endpoint text, p_p256dh text, p_auth text) → void`، للمستخدم المسجل. `session_id` من الـ JWT. نفس الـ endpoint بيتنقل للمستخدم الجديد. أكتر من 10 أجهزة: الأقدم `seen_at` بيتمسح.
- `forget_push_device(p_endpoint text) → void`: جهازه هو بس، ومن غير خطأ لو مش موجود.
- `private.tell(p_kind, p_profile_id, p_subject_id, p_key, p_valid interval, p_except_id default null, p_send_after default now()) → void`. `on conflict (key) do nothing`، ومبترميش خطأ أبدًا.
- `private.start_push() → void`: تقرا `push_url` و`push_secret` من الـ vault، وتنادي `/functions/v1/send-push` بـ `x-push-secret`. من غيرهم مبتعملش حاجة. Trigger `after insert on private.push_messages for each statement` بينادوها، جوه exception.
- `private.push_people(p_message private.push_messages) → setof uuid`، و`private.push_values(p_message private.push_messages) → jsonb`. في الـ task ده `account_approved` و`account_rejected` بس، والباقي في Task 2 و3.
- `take_push_messages(p_limit integer default 100) → table (device_id uuid, endpoint text, p256dh text, auth text, locale app_locale, role app_role, kind text, subject_id text, "values" jsonb, seconds_left integer)`، لـ `service_role` بس.
- `forget_push_devices(p_ids uuid[])`، و`configure_push(p_url text, p_secret text)`: لـ `service_role` بس، وبنفس فحص `configure_media_cleanup`.

**`take_push_messages`، بالترتيب:** السطور اللي `taken_at is null and send_after <= now() and expires_at > now()`، `for update skip locked`، وبتتعلّم `taken_at`. وبعدها لكل سطر: `push_people`، وأجهزتهم اللي **جلستها لسه موجودة** (`auth.sessions` بنفس الـ id والمستخدم، و`not_after` مخلصش)، و`insert into push_deliveries on conflict do nothing`، واللي اتكتب بس هو اللي بيرجع.

**العناوين المقبولة:** `https://` وhost من: `*.googleapis.com`، و`*.google.com`، و`*.push.services.mozilla.com`، و`*.push.apple.com`، و`*.notify.windows.com`. غيرها، أو مفاتيح طولها غلط: `push_device_invalid`.

| الحالة | المتوقع |
|---|---|
| الزائر يسجّل جهاز | 42501 |
| `https://evil.test/x`، و`http://fcm.googleapis.com/x`، و`https://fcm.googleapis.com.evil.test/x`، ومفتاح ناقص حرف | `push_device_invalid` |
| نفس الجهاز مرتين لنفس المستخدم | سطر واحد، و`seen_at` أحدث |
| مستخدم تاني دخل من نفس الجهاز | السطر بقى بتاعه، والأول ميوصلوش |
| الجهاز الـ 11 | 10 سطور، والأقدم راح |
| `forget_push_device` لجهاز حد تاني | السطر زي ما هو |
| مستخدم، وأدمن، وزائر على `take_push_messages` و`configure_push` و`forget_push_devices`، وقراية الجداول التلاتة | مرفوض |
| جلسة اتمسحت من `auth.sessions`، أو `not_after` فات | الجهاز مبيرجعش |
| `tell` بنفس الـ key مرتين | سطر واحد |
| `take` مرتين ورا بعض | التانية فاضية |
| مستخدم بجهازين | سطرين، واحد لكل جهاز |
| `expires_at` فات، أو `send_after` لسه | مبيرجعش |
| جدول `push_messages` اتمسح جوه الـ transaction، وبعدها `review_partner` | الموافقة بتكمّل |
| من غير أسرار في الـ vault | `start_push` مبتكتبش في `net.http_request_queue` |
| بأسرار | طلب واحد، فيه السر في الـ header، ومفيش أي بيانات في الـ body |
| مستخدم من غير `locale` | لغة `app_settings.default_locale` |

- [ ] **Step 1:** اكتب `44_push.test.sql` بالجدول. شغّله: يقع بـ `function public.save_push_device does not exist`.
- [ ] **Step 2:** الـ migration، لحد ما `44` و`00` يعدّوا.
- [ ] **Commit:** `Keep the devices that want notifications, and a line of what to tell them`

### Task 2: الأحداث لكل دور

**Files:** Create: `supabase/migrations/20270101101000_push_events.sql`, `supabase/tests/45_push_events.test.sql`, `supabase/tests/46_push_privacy.test.sql`.

**Interfaces, consumes:** `private.tell`، و`take_push_messages`، و`private.driver_state`، و`private.craftsman_state`، و`private.has_now_room`، و`private.is_busy_for`.

**Interfaces, produces:** triggers على `orders` و`prescription_requests` و`service_requests` و`complaints` و`topup_requests` و`reward_grants` و`partner_applications` و`craftsman_subscriptions`. و`push_people` و`push_values` لكل الأنواع ما عدا `stuck_*` و`subscription_ending` و`subscription_short` (Task 3).

**مين (`push_people`).** القاعدة العامة: `profiles.status = 'active'` و`deleted_at is null` والدور صح. الاستثناء الوحيد `account_rejected`: الحالة `rejected`.

| النوع | لازم يكون لسه صح ساعة الإرسال |
|---|---|
| `order_offer` | السطر موجود في `order_offers`. مناديب المركز اللي `driver_state = 'ready'`، ما عدا `except_id` |
| `job_offer` | السطر موجود في `service_request_offers` ومخلصش. صنايعية المركز اللي عندهم الصنعة و`craftsman_state = 'ready'`، و(ميعاد مش متعارض، أو `has_now_room`)، ما عدا `except_id` |
| `order_given`، `job_given` | لسه معاه. **من غير** فحص "متاح" |
| `order_gone`، `job_gone` | مبقاش معاه |
| `order_new`، `rx_new` | لسه `pending` |
| `rx_message`، `rx_reply` | `pharmacy_unread` أو `customer_unread` أكبر من صفر |
| `order_accepted` وباقي حالات العميل | الحالة لسه هي هي. غير كده الأحدث هيوصل بدالها |
| `rx_quote`، `job_price` | لسه `quoted`، ونفس `quoted_at` |
| `subscription_stopped` | لسه `expired` |
| الباقي | صاحب السطر |

**إمتى (triggers).** "الفاعل" = `auth.uid()`:

| الجدول | الشرط | الأنواع |
|---|---|---|
| `orders` insert | `pending`، ومش من روشتة | `order_new` |
| `orders` | بقى `accepted` من `pending` | من روشتة: `rx_accepted` للمحل. غير كده: `order_accepted` للعميل. والاتنين: `order_offer` |
| | بقى `accepted` من `driver_assigned` | `order_offer` (`except_id` = القديم)، و`order_gone` للقديم |
| | بقى `driver_assigned` والفاعل مش المندوب | `order_given` |
| | `rejected` / `picked_up` / `delivered` / `failed` | `order_rejected` / `order_on_way` / `order_delivered` / `order_failed` |
| | `cancelled` والفاعل مش العميل | `order_cancelled`، و`order_called_off`، و`order_gone` لو كان مع مندوب |
| `prescription_requests` | insert / `quoted_at` اتغيّر / بقى `rejected` | `rx_new` / `rx_quote` / `rx_rejected` |
| | `customer_unread` من صفر لأكبر، ومن غير عرض ولا اعتذار / `pharmacy_unread` من صفر لأكبر | `rx_reply` / `rx_message` |
| `service_requests` | insert / بقى `accepted` | `job_offer` / `job_accepted`، و`job_given` لو الفاعل مش الصنايعي |
| | `quoted_at` اتغيّر / `approved` / `rejected_after_quote` | `job_price` / `price_agreed` / `price_declined` |
| | بقى `pending` من `accepted` | `job_gone`، و`job_again`، و`job_offer` (`except_id` = القديم) |
| | `cancelled` | `job_gone` لو كان مع صنايعي، و`job_cancelled` لو الفاعل مش العميل |
| `complaints` | من `open` لـ `resolved` أو `rejected` | `complaint_answered` |
| `topup_requests` | من `pending` | `topup_approved` / `topup_rejected` |
| `reward_grants` insert | | `reward` |
| `partner_applications` | `reviewed_at` اتكتب | `account_approved` / `account_rejected` |
| `craftsman_subscriptions` | بقى `expired` | `subscription_stopped`، و`send_after` = 10 الصبح الجاية بتوقيت القاهرة |

`job_again` بيتبعت لو الطلب لسه `pending` ساعة الإرسال، فالنقل لصنايعي تاني مبيبعتهوش.

**الـ key:** `<kind>:<id>` ومعاه اللي بيفرّق بين مرتين حقيقيتين: وقت العرض للعروض، و`quoted_at` للأسعار، و`last_message_at` للرسايل، والمندوب أو الصنايعي للإسناد.

**المدد (`p_valid`):** `order_offer` 10 دقايق. `job_offer` و`order_new` 30 دقيقة. `rx_new` و`rx_message` و`rx_accepted` و`*_given` و`*_gone` و`order_called_off` ساعتين. حالات العميل والأسعار 4 ساعات، و`rx_quote` لحد `expires_at`. والباقي 3 أيام.

**القيم (`push_values`)، ومفيش غيرها:** `number`، `price_cents`، `count`، `store` و`store_en`، `zone_ar` و`zone_en`، `trade_ar` و`trade_en`، `timing`، `on`، `period`، `about` (`order` أو `service`، لشكوى الشريك).

`45_push_events`: **قسم لكل دور**، وكل صف في جدولي "مين" و"إمتى" ليه تأكيد. وفوقهم:

| الحالة | المتوقع |
|---|---|
| المحل قبل: مندوب متاح / مش متاح / معاه الحد الأقصى / رصيده ناقص / موقوف / من مركز تاني | الأول بس |
| الأدمن نقل الأوردر من مندوب لمندوب | `order_gone` للأول، و`order_given` للتاني، و**صفر** `order_offer` |
| الأدمن رجّع الأوردر | كل المتاحين ما عدا اللي كان معاه |
| أوردر اتقبل من مندوب قبل ما الإرسال يشتغل | محدش يوصله العرض |
| الأدمن سند لمندوب مش متاح | بيوصله |
| صنايعي: صنعة تانية / معاه "دلوقتي" والطلب "دلوقتي" / معاه ميعاد في نفس الفترة / اشتراكه واقف | ولا واحد |
| العميل وافق على عرض الروشتة | الصيدلية `rx_accepted`، والمناديب `order_offer`، والعميل مفيش |
| العميل بعت 3 رسايل، وبعدها الصيدلية فتحت، وبعت واحدة | `rx_message` مرتين |
| اتقبل واستلمه المندوب قبل ما الإرسال يشتغل | `order_on_way` بس |
| العميل لغى بنفسه | مفيش حاجة للعميل ولا للمحل |
| محل موقوف، وعميل موقوف، ومندوب موقوف ومعاه أوردر | مفيش |
| شريك اترفض، وبعدها صلّح واتوافق عليه | `account_rejected`، و`account_approved` |

`46_push_privacy`: **لكل دور** بيانات فيها علامات مميزة: اسم العميل، ورقمه، وشارعه، وعلامته المميزة، وملاحظته، واسم الدوا، ونص الرسالة، ووصف المشكلة، وسبب الرفض، وسبب الإلغاء، ورد الشكوى، واسم المندوب والصنايعي. يشغّل كل الأحداث الـ 39، ويتأكد إن ولا علامة موجودة في `push_messages` ولا في نتيجة `take_push_messages`، وإن مفاتيح `values` من القايمة اللي فوق بس.

- [ ] **Step 1:** اكتب `45` و`46`. شغّلهم: يقعوا لأن مفيش سطور في `push_messages`.
- [ ] **Step 2:** الـ migration، لحد ما هما و`25` و`31` و`32` و`37` و`39` و`40` و`42` يعدّوا من غير تعديل في القدام.
- [ ] **Commit:** `Tell each role what happened, and nothing about the customer`

### Task 3: اللي بالوقت

**Files:** Create: `supabase/migrations/20270101102000_push_clock.sql`, `supabase/tests/47_push_clock.test.sql`.

**Interfaces, produces:**
- `private.stuck_work(p_now timestamptz default now()) → table (kind private.push_kind, subject_id text, since timestamptz)`: `stuck_answer` (أوردر `pending`، أو روشتة `waiting_since`، بعد مهلة التاجر)، و`stuck_driver` (من `order_offers.created_at`)، و`stuck_craftsman` (من `service_request_offers.created_at`)، و`stuck_time`.
- `private.watch_pushes(p_now timestamptz default now())`، وpg_cron `watch-pushes` في `* * * * *`: يكتب اللي وقف، لكل الأدمن، مرة لكل `since`. وينادي `start_push` لو فيه سطر مستني من أكتر من 30 ثانية.
- `private.daily_pushes(p_now timestamptz default now())`، وpg_cron `daily-pushes` في `0 8 * * *`: `subscription_ending` و`subscription_short` للي فاضله 3 أيام أو أقل، مرة لكل `ends_at`. ويمسح الرسايل الأقدم من 7 أيام، والأجهزة اللي جلستها مش موجودة.

| الحالة | المتوقع |
|---|---|
| المهلة 10 دقايق: أوردر من 9:59، ومن 10:00 | لأ، وآه. ونفس الحدود في `order-alerts.test.ts` |
| المهمة اشتغلت 5 مرات على نفس الأوردر | سطر واحد |
| المندوب رجع، وعدّت المهلة تاني | سطر تاني |
| روشتة الصيدلية ردت عليها ومستنية العميل | لأ |
| ميعاد عدّى | `stuck_time`، ومش `stuck_craftsman` |
| اتنين أدمن، وتاجر، وموقوف | الاتنين الأدمن بس |
| اشتراك فاضل 3 أيام: رصيد مكفّي / ناقص / التجديد مقفول / السعر لسه متحددش | `ending` / `short` / `short` / مفيش |
| المهمة يومين ورا بعض | مرة واحدة لنفس `ends_at` |
| اشتراك وقف 12:07 بالليل، وصاحبه شحن 9 الصبح | مفيش `subscription_stopped` |
| سطر من 8 أيام، وجهاز جلسته انتهت | اتمسحوا |
| مفيش حاجة مستنية | `watch_pushes` مبتنادّيش الـ Edge Function |

- [ ] **Step 1:** `47`، ويقع. **Step 2:** الـ migration، ويعدّي. **Step 3:** كومنت في `order-alerts.ts` بيشاور على `private.stuck_work` والعكس.
- [ ] **Commit:** `Tell admins who waits too long, and craftsmen whose subscription ends`
- [ ] **مراجعة مستقلة للجزء 1.** وأسأل: أول push، وفتح الـ PR draft.

---

# الجزء 2: الإرسال

### Task 4: التشفير والنصوص

**Files:** Create: `supabase/functions/_shared/web-push.ts` و`.test.ts`, `supabase/functions/send-push/{ar.json,en.json,render.ts,routes.ts}` و`render.test.ts` و`routes.test.ts`.

**Interfaces, produces:**
- `encryptPush(device: { p256dh: string; auth: string }, text: string, keys?: { salt, privateKey }) → Promise<Uint8Array>`: RFC 8291، `aes128gcm`.
- `vapidHeader(endpoint: string, keys: { publicKey: string; privateKey: string; contact: string }, now: number) → Promise<string>`: RFC 8292، ES256، صلاحية 12 ساعة.
- `render(push: { kind, locale, values }) → { title: string; body: string }`، و`pathOf(push: { kind, role, subjectId, values }) → string`، و`tagOf(push) → string`.

الأرقام والأسعار بنفس شكل `formatNumber` و`formatPrice`، والاختبار بيقارنهم ببعض. ورقم الطلب بين `\u2066` و`\u2069`، عشان `#1044` ميتقلبش في نص عربي. اسم المحل الإنجليزي لو موجود، وإلا الأصلي.

| الاختبار | المتوقع |
|---|---|
| مثال RFC 8291 (Appendix A) بمفاتيحه | نفس الـ bytes اللي في المعيار |
| توقيع VAPID | بيتحقق بالمفتاح العام، و`aud` = أصل الـ endpoint |
| كل نوع من الـ 39، بالعربي والإنجليزي | نفس جدول النصوص حرف بحرف، ومفيش `{{` باقية |
| `count` = 1 و2 و3 و11 بالعربي | دقيقة، ودقيقتين، و3 دقايق، و11 دقيقة |
| مفاتيح `ar.json` و`en.json` | متطابقة، وكل الأنواع موجودة |
| كل `pathOf` | route موجود فعلًا في `apps/*/src/routes` |
| نفس الأوردر بحالتين | نفس الـ tag، فالجديد بياخد مكان القديم |

- [ ] **Step 1:** الاختبارات، ويقعوا. **Step 2:** الكود. `pnpm test supabase/functions` أخضر.
- [ ] **Commit:** `Encrypt a notification, and write it in the language of its reader`

### Task 5: `send-push`، والـ service worker

**Files:** Create: `supabase/functions/send-push/{index.ts,handler.ts,handler.test.ts,deno.json}`, `supabase/functions/_shared/secret.ts` (`isSame` من `delete-unused-media`), `scripts/{make-push-keys,setup-push}.mjs`, `packages/web-core/src/push/{worker.js,worker.test.ts,manifest.ts}`, `apps/{web,partners}/src/routes/sw[.]js.ts` و`manifest[.]webmanifest.ts`, `apps/{web,partners}/public/{icon-192,icon-512,badge-96}.png`. Modify: `supabase/config.jsonc` (`send-push`: `verify_jwt: false`)، و`functions/.env.example`، و`package.json` (`push:keys` و`push:setup`)، و`web-core/src/lib/{head,env}.ts`، و`.env.example` للموقعين (`VITE_PUSH_PUBLIC_KEY`)، و`supabase/README.md`.

**Interfaces, produces:**
- `handlePush(request, deps: { secret, take, send, forget, now }) → Response`. بينادي `take` لحد ما ترجع فاضية (10 مرات بالكتير)، و20 إرسال مع بعض، و10 ثواني لكل واحد.
- الحمولة: `{ title, body, tag, path, lang, dir }`. والـ headers: `TTL` = `seconds_left`، و`Urgency: high` لكل الأنواع ما عدا الفلوس والشكوى والاشتراك والحساب (`normal`)، و`Topic` = أول 32 حرف من SHA-256 بتاع الـ tag (المعيار حده 32)، فجهاز كان مقفول يوصله آخر حالة بس.
- الأسرار: `PUSH_PUBLIC_KEY`، `PUSH_PRIVATE_KEY`، `PUSH_CONTACT` (لينك الموقع أو إيميل صاحب المشروع يختاره، لأن خدمات الإشعارات بتشوفه)، `PUSH_SECRET`.
- `pnpm push:keys`: يكتب المفاتيح والسر في `supabase/functions/.env` لو مش موجودين، ويكتب المفتاح العام في `.env.local` للموقعين. **مبيطبعش غير المفتاح العام.** ومبيبدّلش مفتاح موجود.
- `worker.js`: `push`، و`notificationclick`. فيه صفحة لفه قدام المستخدم (`focused`) والمتصفح مش Safari: مبيعرضش. غير كده بيعرض، و`renotify`. الضغطة: تاب مفتوح ← `focus` و`postMessage({ type: 'laffa-open', path })`، وإلا `openWindow(path)`. و`path` لازم يبدأ بـ `/` ومش `//`.

| الاختبار | المتوقع |
|---|---|
| من غير سر أو بسر غلط | 401، ومفيش `take` |
| 410، و404 | `forget` بالجهازين |
| 429 وبعدها 201 | محاولتين، والجهاز باقي |
| 500 مرتين | محاولتين بس، والجهاز باقي |
| مفيش رد في 10 ثواني | محاولة **واحدة**، لأنه ممكن يكون وصل |
| جهاز وقع وجهاز نفع | التاني بيوصله |
| خطأ فيه الـ endpoint أو المفتاح | الـ log مفيهوش الاتنين |
| Safari والصفحة قدامه | بيعرض |
| الصفحة قدامه / مصغّرة / تاب تاني (Chrome) | لأ / آه / آه |
| `path` = `//evil.test` أو `https://…` | بيفتح `/` |
| حمولة مش JSON | إشعار "لفه" عام، ومن غير خطأ |
| `/sw.js` و`/manifest.webmanifest?lang=en` في الموقعين | 200، والنوع صح، و`no-cache`، والاسم بلغته |

- [ ] **Step 1:** الاختبارات، ويقعوا. **Step 2:** الكود. **Step 3:** `pnpm build` للموقعين، و`/sw.js` شغال من `pnpm preview`.
- [ ] الأيقونات من `docs/design/logo/logo.jpeg`. و`badge-96` (أبيض على شفاف، لشريط أندرويد) من كلمة "لفه"، **وتتعرض على صاحب المشروع قبل الدمج**.
- [ ] **Commit:** `Send notifications, and show them in both sites`
- [ ] **مراجعة مستقلة للجزء 2.**

---

# الجزء 3: الموقعين

### Task 6: حالة الجهاز والخروج

**Files:** Create: `packages/api/src/push.ts` و`.test.ts`, `packages/web-core/src/push/{device.ts,use-push.tsx,device.test.ts,use-push.test.tsx}`. Modify: `packages/web-core/src/auth/session.ts` و`session.test.ts`، و`components/document.tsx`، و`__root.tsx` في الموقعين.

**Interfaces, produces:**
- `savePushDevice(client, device: { endpoint, p256dh, auth }) → Promise<void>`، و`forgetPushDevice(client, endpoint) → Promise<void>`.
- `type PushState = 'loading' | 'on' | 'off' | 'asking' | 'blocked' | 'homeScreen' | 'oldIphone' | 'unsupported'`.
- `usePush() → { state: PushState; hasFailed: boolean; isWide: boolean; turnOn(): Promise<void>; turnOff(): Promise<void>; mayAsk: boolean; later(): void }`. `turnOn` لازم تتنده من ضغطة.
- `PushProvider`، مرة واحدة حوالين كل صفحة في الموقعين. بيسجّل الـ worker، ويحفظ الجهاز من جديد مع كل فتح للموقع (الجلسة بتتغير)، ويسمع `laffa-open` ويمشّيها من الـ router.
- `dropPushDevice() → Promise<void>` في `device.ts`: `unsubscribe()` في المتصفح، ومن غير ما الخروج يستناها أكتر من ثانيتين. بينادوها `signOutThisDevice` و`takeOver`، وأي صفحة زائر لقت اشتراك قديم.

| الاختبار | المتوقع |
|---|---|
| iPhone Safari 17 مش من الشاشة الرئيسية / من الشاشة الرئيسية / iOS 16.3 | `homeScreen` / `off` / `oldIphone` |
| من غير `PushManager` على أندرويد، أو من غير `VITE_PUSH_PUBLIC_KEY` | `unsupported` |
| الإذن مرفوض، وبعدها اتفك والتاب رجع | `blocked`، وبعدها `off` |
| `turnOn` والحفظ في الداتابيز وقع | `off` و`hasFailed`، والاشتراك في المتصفح اتلغى |
| خروج والنت مقطوع | `unsubscribe` اتنده، والخروج كمّل |
| حساب تاني دخل من تاب تاني | الاشتراك القديم اتلغى |
| `later`، وبعدها 6 أيام، و8 أيام | `mayAsk` لأ، وآه |
| فورم فيه كلام متحفظش ووصل `laffa-open` | سؤال "تسيب من غير ما تحفظ؟" بيظهر، والكلام باقي |

- [ ] **Step 1:** الاختبارات، ويقعوا. **Step 2:** الكود. **Commit:** `Know whether this device wants notifications, and forget it on the way out`

### Task 7: شاشات الشركاء

**Files:** Create: `packages/web-core/src/push/{ask-card,device-card,help-sheet}.tsx` و`push-parts.test.tsx`. Modify: `merchant/orders/orders-page.tsx`، و`merchant/reception/reception-parts.tsx`، و`dashboard/shift-card.tsx`، و`{driver,craftsman}/shift/shift-parts.tsx`، و`{driver,craftsman}/account.tsx`، و`merchant/store/account.tsx`، و`admin/settings/settings-page.tsx`، و`review-page.tsx`، و`dashboard/frame.tsx`، وملفات الترجمة.

**Interfaces, produces:** `PushAskCard({ title, hint })`، و`PushDeviceCard({ gets, offText? })`، و`PushHelpSheet({ kind: 'unblock' | 'homeScreen', open, onOpenChange })`.

مطابقة لـ `partners-push-start` و`partners-push-account` و`partners-push-pending` و`push-help`.

| الاختبار | المتوقع |
|---|---|
| التاجر قبل ما يبدأ الاستقبال، والمندوب وهو مش متاح | مفيش كارت |
| بعد ما يبدأ، وهي `off` / `on` / `blocked` / `unsupported` | كارت / مفيش / مفيش / مفيش |
| آيفون | الكارت بزرار "وريني إزاي"، وبيفتح خطوات الشاشة الرئيسية |
| المندوب والصوت مقفول والإشعارات شغالة | "الصوت مقفول، والإشعارات شغالة." وزرار الصوت |
| كل حالات `PushDeviceCard` الـ 8 | زي الرسمة |
| `/pending`: قبل، وبعد، ومرفوض من المتصفح | زي الرسمة |
| الأدمن في الإعدادات | الكارت الأول، ومن غير كارت في الأوردرات |
| الصوت: كل اختبارات `reception.test` و`offers.test` القديمة | خضرا من غير تعديل |
| أيقونة "حسابي" وهي مختارة على الموبايل | الشخص باين جوه الدايرة |

- [ ] **Step 1:** الاختبارات، ويقعوا. **Step 2:** الكود. **Commit:** `Let partners turn on notifications`

### Task 8: شاشات العميل

**Files:** Create: `apps/web/src/features/account/push-row.tsx`. Modify: `features/account/account.test.tsx` أو الموجود، و`routes/account.index.tsx`، و`features/orders/order-page.tsx`، و`features/services/follow-page.tsx`، و`features/prescription/{follow-page,chat-page}.tsx` واختباراتهم، وملفات الترجمة.

مطابقة لـ `customer-push`. الكارت على طلب مفتوح بس. في الروشتة بيظهر فوق المحادثة، ومبيغطيش خانة الكتابة على 360.

| الاختبار | المتوقع |
|---|---|
| أوردر `pending` / `delivered` / `cancelled` | كارت / مفيش / مفيش |
| 3 أنواع الطلبات | النص بتاع كل نوع |
| الزائر في "حسابي" | مفيش سطر |
| "مش دلوقتي" في أوردر، وفتح أوردر تاني | مفيش كارت |

- [ ] **Step 1:** الاختبارات، ويقعوا. **Step 2:** الكود. **Commit:** `Let customers turn on notifications`
- [ ] **مراجعة مستقلة للجزء 3.**

---

# الجزء 4: الاختبارات الكاملة

### Task 9: الإشعارات في متصفح حقيقي

**Files:** Create: `e2e/push.spec.ts`. Modify: `e2e/helpers.ts` (`fakePush(page)`: `PushManager.subscribe` بترجّع جهاز وهمي على `fcm.googleapis.com`، و`deliver(page, data)` بـ CDP `ServiceWorker.deliverPushMessage`)، و`e2e/playwright.config.ts` (مفتاح عام للتجربة)، و`.github/workflows/ci.yml` (3 أجزاء بدل 2).

اتجرب على الجهاز في 1 يناير: Chrome المخفي بيعرض الإشعار، وبيحترم "الصفحة قدامه"، والـ tag بيبدّل القديم. والاشتراك الحقيقي مبيشتغلش فيه، عشان كده بيتعمل وهمي.

- [ ] **Step 1:** اتأكد إن `--only-shell chromium` في الـ CI بيعرض إشعار. لو لأ، الملف ده بس يشتغل على `channel: 'chromium'`.
- [ ] **Step 2:** الرحلة: مندوب يشغّل الإشعارات، ومحل يقبل أوردر، و`take_push_messages` بالمفتاح السري بترجّع جهازه ومفيهاش اسم العميل. الحمولة توصل والصفحة مش قدامه، والضغطة تفتح "متاحة". المندوب يخرج: نفس الحدث تاني مبيرجّعش جهازه.
- [ ] **Step 3:** شريك تحت المراجعة يشغّلها، والأدمن يوافق: `account_approved`.
- [ ] **Step 4:** صور كل لوحة على 360 و390 و1280، عربي وإنجليزي، و`layoutProblems` فاضية.
- [ ] **Commit:** `Try the notifications in a browser`

### Task 10: الرحلات الناقصة

القايمة "أ" كلها من [التقرير](2027-01-01-phase-10-test-coverage.md). اتوافق عليها في 1 يناير 2027.

| # | الملف | اللي بيتأكد منه |
|---|---|---|
| 1 | `tooling/http-tests/races.mjs`، في job الـ `database` | 20 `claim_order` مع بعض: واحد نجح و19 `order_taken`. رصيد 100 في أوردرين مع بعض: مجموع الحركات ≥ 0. كوبون باقيله مرة: واحد بس. 10 `claim_service` مع بعض: واحد |
| 2 | `e2e/coupons.spec.ts` | المحل يرفض: العميل يشوف السبب، و"رصيدك والكوبون رجعولك"، والرصيد زي الأول |
| 3 | `e2e/admin-orders.spec.ts` | مندوب اتوقف ومعاه أوردر: يظهر في "محتاجة تدخل"، ويتنقل لغيره. ومحل اتوقف: يظهر، ويتلغي |
| 4 | `e2e/pharmacy.spec.ts` | اعتذار من الزرار، والعميل يبعت لصيدلية تانية، ونفس الصور توصلها |
| 5 | `e2e/crafts.spec.ts` | العميل يرفض السعر: الطلب يتقفل عند الاتنين، والصنايعي يقدر ياخد غيره |
| 6 | `e2e/customer.spec.ts` | المحل يقفل من زراره والسلة مليانة: مفيش طلب. يفتح: الطلب بيعدّي |
| 7 | `e2e/shop.spec.ts` | صنف من محل تاني: "لأ" السلة زي ما هي، و"أيوه" فيها الجديد بس |
| 8 | `e2e/merchant.spec.ts` و`driver.spec.ts` | `setOffline(true)`: التنبيه يظهر. أوردر يتعمل. `setOffline(false)`: يظهر من غير reload |
| 9 | project `iphone` (WebKit, iPhone 14) في `playwright.config.ts`، على الاختبارات اللي عليها `@iphone` | زائر يطلب لحد المتابعة، وتاجر يقبل، ومندوب يوصّل. وكارت الإشعارات بيقول "ضيف لفه للشاشة الرئيسية" |
| 10 | `e2e/customer.spec.ts` | عنوان جديد، وتعديل، ومسح من "حسابي"، والسلة تشوف التغيير |

- [ ] كل واحد commit لوحده. لو اختبار كشف غلطة: يتصلّح باختبار وقع الأول، ويتكتب في التسليم.
- [ ] **مراجعة مستقلة للجزء 4.**

---

# الجزء 5: التجربة والتسليم

### Task 11: على `laffa-dev`

- [ ] CI أخضر على نفس الـ commit، والمراجعات خلصت، ومقارنة صور الـ CI باللوحات: `pnpm supabase db push --remote` (3 migrations، من غير مسح بيانات). و`pnpm db:types` من غير فرق.
- [ ] **صاحب المشروع يشغّل** `pnpm push:keys`، ويكتب `PUSH_CONTACT` بنفسه.
- [ ] **بعد موافقته:** `pnpm supabase secrets set --env-file supabase/functions/.env`، و`pnpm supabase functions deploy send-push --use-api`، و`pnpm push:setup`.
- [ ] أجرّب بنفسي على كروم اللابتوب بحسابات التجربة: إشعار حقيقي لكل دور، وخروج، وإيقاف حساب، والمتصفح مصغّر. ووقت الوصول بيتكتب.
- [ ] **اللي الاختبار الآلي بيقلّده ولازم يتجرب بالإيد:** ضغطة حقيقية على إشعار (وتاب لفه مفتوحة، وهي مقفولة). والدخول على Safari بـ `https`، لأن الاختبار بيشيل `Secure` من الـ cookies. وصورة من آيفون حقيقي، لأنه بيبعت JPEG والاختبار بيبعت WebP.
- [ ] مع صاحب المشروع: أندرويد بكابل USB (المتصفح مقفول، والشاشة مقفولة، وتوفير البطارية). وآيفون بلينك مؤقت لو فيه جهاز. وأسماء أزرار النظام بتتراجع هنا.

### Task 12: التوثيق

- [ ] `ARCHITECTURE.md`: قسم 10 (أندرويد مقابل اللابتوب، والآيفون، والأنواع، والقواعد)، وقسم 11 (الأدمن)، وقسم 13 (Push، والهيكل، و"PWA")، وقسم 15 (الجداول والـ vault). و`CLAUDE.md`: قاعدة الخصوصية في الإشعار، و`private.tell` المكان الوحيد، وأوامر `push:*`.
- [ ] `docs/design/screens/README.md` باللوحات الخمسة.
- [ ] `2027-01-…-phase-10-handover.md`: القرارات، والنصوص اللي اتغيّرت، والمراجعات، وخطوات تجربة بالأرقام والصفحات.
- [ ] **قايمة قبل الإطلاق** من ARCHITECTURE وكل ملفات التسليم: البند، ومين يعمله (أنا، أو صاحب المشروع)، وبيوقف الإطلاق ولا لأ. **قايمة بس، من غير تنفيذ.**
- [ ] مراجعة مستقلة على الـ branch كله. وأسأل قبل الـ merge.
