# محادثة الروشتة: الخطة

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** العميل والصيدلية يتكلموا جوه طلب الروشتة، والعرض كارت في المحادثة، والأوردر يكمّل بنفس الرقم، والأدمن يراقب ويرجع لكل حاجة.

**Architecture:** الرسايل في جدول، والكتابة من function واحدة للطرفين. كل رسالة بتغيّر صف الطلب، والصفحات بتسمعه أصلًا وبتقرا من جديد. العرض الساري وكل كود الموافقة زي ما هم، والعرض اللي اتغيّر بيتحفظ نسخة. ترتيب المحادثة function واحدة في `packages/api`.

**Tech Stack:** Postgres 17 (RLS, plpgsql, pgTAP)، وTanStack Start/Query، وReact Hook Form، وVitest، وPlaywright.

**Spec:** [2026-12-29-prescription-chat-design.md](../specs/2026-12-29-prescription-chat-design.md)، والنصوص: [2026-12-29-prescription-chat-texts.md](2026-12-29-prescription-chat-texts.md)، والشاشات: `docs/design/screens/{customer,merchant,admin}-chat{,-en}.png`

## Global Constraints

- قواعد `CLAUDE.md` كلها، وبالذات: logical properties، والنصوص في `ar.json` و`en.json` مع بعض، و`dir="auto"` للي المستخدم بيكتبه، و`check_media` وindex لكل FK على `media`.
- الاختبار الأول ويقع، وبعده الكود. الكود والـ commits بالإنجليزي.
- 360 و390 و1280، عربي وإنجليزي. تغيير العرض ميمسحش اللي اتكتب.
- نص 1000 حرف، و3 صور لكل طرف، و200 رسالة ومحاولة للطلب، وأرقام آخر 30 يوم.
- اسأل قبل أول push لكل branch، وفتح أي PR، وأي merge. الـ migration على `laffa-dev` بعد CI أخضر على نفس الـ commit والمراجعة.
- صور روشتات وهمية بس. ومتبدأش المرحلة 9.

## Review Focus

1. العميل دايس "ابعت" والنت قطع ورجع: رسالة واحدة، مش اتنين ولا صفر (Task 2، و6).
2. الصيدلية بعتت عرض جديد والعميل فاتح "أكّد الطلب" على القديم: ميدفعش القديم، والكوبون اللي كتبه يفضل (Task 7).
3. رقم مكتوب بأرقام عربي أو بمسافات: ممنوع. و"1,250.50 جنيه" و"1g, 14 tab" يعدّوا (Task 1).
4. الأوردر اتسلم والعميل كان بيكتب: المحادثة تتقفل، ويتقاله، والنص ميختفيش فجأة (Task 6، و7).
5. الصيدلي بيكتب عرض وجاتله رسالة: الفورم يفضل زي ما هو، والرسالة تظهر، وصوت مرة واحدة (Task 8، و9).

---

# الجزء 1: الداتابيز والقراءة

Branch: `feat/chat-db`. Migration واحدة: `supabase/migrations/20261229120000_prescription_chat.sql`، وملف اختبار `supabase/tests/40_prescription_chat.test.sql`. التاسكات 1 لـ 4 بتزوّد عليهم.

### Task 1: الأرقام واللينكات

**Interfaces, produces:** `private.has_contact(p_text text) returns boolean`، immutable. null = false.

- [ ] **Step 1:** اختبارات، وتقع:

| ممنوع | مسموح |
|---|---|
| `01012345678`، `٠١٠١٢٣٤٥٦٧٨`، `۰۱۰۱۲۳۴۵۶۷۸` | `Augmentin 1g, 14 tab` |
| `010 1234 5678`، `010-1234-5678`، `0.1.0.1.2.3.4.5.6.7.8` | `500 مجم مرتين في اليوم لمدة 7 أيام` |
| `+20 10 1234 5678`، `0020 1012345678`، `1012345678` | `1,250.50 جنيه` |
| `088 233 1234`، `2331234` | `12/2027`، `29/12/2026` |
| `https://a.b`، `www.a`، `wa.me/20`، `a.com`، `A.COM` | `0.5 ml`، `1.5 بـ 90`، `100 120 150 200`، `0.5 0.25 100 250`، `185\n90\n48` |
| `@mona_ph`، `mona@site.net` | `أوردر #1042`، `نص @ 5`، نص فاضي، null |

- [ ] **Step 2:** الـ function. **Commit:** `Recognise phone numbers and links in a text`.

### Task 2: الرسايل

**Interfaces, produces:**
- `public.chat_author` enum (`customer`, `pharmacy`).
- `prescription_messages (id uuid pk, request_id uuid, author chat_author, body text null, photo_path text null, created_at timestamptz)`. لازم نص أو صورة. Index على `(request_id, created_at)` وعلى `photo_path`. و`check_media('photo_path', 'prescription')`.
- `prescription_blocked_messages (id uuid pk, request_id, author, body, created_at)`. الـ RLS للأدمن بس.
- على `prescription_requests`: `waiting_since`, `first_reply_at`, `last_message_at`, `closes_at` (timestamptz)، و`customer_unread`, `pharmacy_unread` (integer not null default 0).
- `private.chat_is_open(p_request public.prescription_requests) returns boolean`.
- `public.send_prescription_message(p_id uuid, p_message_id uuid, p_body text default null, p_photo text default null) returns text` (`'sent'` | `'blocked'`).
- `public.read_prescription_messages(p_id uuid) returns void`.

- [ ] **Step 1:** اختبارات، وتقع. القراية لكل دور من جدول الـ spec، وبعدها:

| الحالة | المتوقع |
|---|---|
| العميل بيبعت والطلب `pending` | `sent`، `pharmacy_unread` +1، `waiting_since` زي ما كان (أقدم رسالة)، `last_message_at` اتغير، `closes_at` null |
| الصيدلية بترد | `customer_unread` +1، `waiting_since` null، `closes_at` = دلوقتي + `quote_minutes`، `first_reply_at` اتكتب مرة ومبيتغيرش بعدها |
| الصيدلية بترد و`pharmacy_unread` أكبر من 0 | `waiting_since` و`closes_at` زي ما هم |
| العميل كتب بعد العرض | `waiting_since` = وقت الرسالة، والطلب لسه `quoted` |
| بعد الموافقة | الاتنين يبعتوا، و`waiting_since` يفضل null |
| نفس الـ id مرتين | `sent` مرتين، وصف واحد، وعدّاد واحد |
| id مستخدم في طلب تاني | `prescription_changed`، ومفيش كتابة |
| نص فيه رقم | `blocked`، وصف في المحاولات، ومفيش أي تغيير على الطلب. ونفس الـ id تاني = `blocked` من غير صف زيادة |
| فاضي أو مسافات من غير صورة / 1001 حرف | `message_empty` / `text_too_long` |
| الصورة الرابعة لنفس الطرف | `too_many_photos`. والطرف التاني لسه يقدر |
| صورة حد تاني، أو نوع `complaint_photo`، أو مرفوعة نص نص | `prescription_missing` |
| الرسالة رقم 201 | `too_many_messages` |
| `rejected`، `declined`، `cancelled`، `expired`، و`closes_at` عدّى، والأوردر `delivered` أو `failed` أو `cancelled` | `chat_closed` |
| عميل تاني، وصيدلية تانية | `prescription_not_found` |
| الأدمن، والمندوب، والزائر، وحساب موقوف | مرفوض |
| `read_prescription_messages`: العميل، والصيدلية، والأدمن | عدّاده بس بيبقى 0. والأدمن مبيغيّرش حاجة. ولو 0 أصلًا، `updated_at` مبيتغيرش |
| صورة رسالة: `can_read_media` لكل دور | العميل والصيدلية والأدمن |
| صورة رسالة عمرها 8 أيام | مبتتمسحش |

- [ ] **Step 2:** الـ function بتقفل صف الطلب `for update` الأول، وبعده فحص الـ id، وبعده `chat_is_open`، وبعده العدد، وبعده الرقم. ووقت الرسالة `clock_timestamp()` بعد القفل، عشان الترتيب يبقى صح. و`may_upload`: التاجر `prescription`. **Commit:** `Let a customer and a pharmacy write to each other`.

### Task 3: العرض والقفل

**Interfaces, produces:** `prescription_past_quotes (request_id, quoted_at, items jsonb, prep_minutes smallint, note text, pk (request_id, quoted_at))`. شكل الصنف `{"name", "pieces", "price_cents"}`، نفس اللي `quote_prescription` بتاخده.

- [ ] **Step 1:** اختبارات، وتقع:

| الحالة | المتوقع |
|---|---|
| أول عرض | مفيش نسخة قديمة. `first_reply_at` لو كان فاضي، و`customer_unread` +1، و`waiting_since` null |
| تعديلين | نسختين بأصنافهم ووقتهم، والساري واحد. ونفس التعديل بعد رد ضاع: مفيش نسخة زيادة |
| اسم صنف فيه رقم، وسبب اعتذار فيه رقم، وملاحظة عميل فيها رقم | `contact_not_allowed`، ومفيش تغيير |
| الموافقة، والرفض، والإلغاء، والاعتذار | `waiting_since` و`closes_at` null. والاعتذار بيكتب `first_reply_at`، ومسموح من `quoted` |
| عرض من غير كلام بعده | `closes_at` = `expires_at`، وبيتقفل `expired` زي دلوقتي |
| الصيدلية آخر واحدة كتبت، قبل العرض أو بعده، و`closes_at` عدّى | `expired`، و`closed_at` = `closes_at` |
| العميل آخر واحد كتب، أو الصيدلية مردتش خالص، حتى لو العرض خلص | مفتوح زي ما هو |
| الموافقة والعرض خلص والمحادثة مفتوحة | `quote_expired`. وعرض جديد بيعدّي، والموافقة عليه بتعدّي |
| عرض والعميل كتب حاجة الصيدلية مقرتهاش | العرض بيتبعت، و`waiting_since` زي ما هو |
| كل الاختبارات في `39` | زي ما هي، غير الانتقالين الجداد: `pending` ← `expired`، و`quoted` ← `rejected` |

- [ ] **Step 2:** الـ functions بـ `create or replace` وبنفس الـ parameters. **Commit:** `Keep every quote, and end chats that nobody goes on with`.

### Task 4: أرقام الصيدلية

**Interfaces, produces:** `public.admin_prescription_stats(p_store_id uuid) returns jsonb` = `{"chats", "orders", "reply_seconds" (null لو مفيش), "attempts"}`. آخر 30 يوم من `created_at`.

- [ ] اختبارات (صفر محادثات، ومحادثة عمرها 31 يوم، ومحاولتين في محادثة واحدة = 1، والتاجر والعميل مرفوضين)، وبعدها الكود. **Commit:** `Count the prescription chats of a pharmacy`.

### Task 5: القراءة والكتابة

**Files:** Create: `packages/api/src/prescription-chat.ts` واختباره. Modify: `packages/api/src/{prescriptions,my-orders,orders,admin-orders,index}.ts` واختباراتهم، و`packages/shared/src/{errors,database.types,prescription-steps}.ts`، و`i18n/{ar,en}.json`.

**Interfaces, produces:**
```ts
type ChatAuthor = 'customer' | 'pharmacy'
type ChatEntry = { key: string; at: string } & (
  | { kind: 'sent'; photos: string[]; note: string | null }
  | { kind: 'message'; by: ChatAuthor; body: string | null; photo: string | null }
  | { kind: 'quote'; quotedAt: string; items: PrescriptionItem[]; prepMinutes: number; note: string | null; expiresAt: string | null; state: 'open' | 'expired' | 'replaced' | 'accepted' | 'over' }
  | { kind: 'event'; event: 'accepted' | 'declined' | 'rejected' | 'cancelled' | 'expired' | 'abandoned' | 'delivered' | 'orderClosed'; reason: string | null }
  | { kind: 'blocked'; by: ChatAuthor; body: string }
)
type PrescriptionChat = { id: string; isOpen: boolean; entries: ChatEntry[]; photosLeft: Record<ChatAuthor, number> }
prescriptionChatQuery(client, id: string, withBlocked: boolean) // key ['prescription-chat', id]
sendChatMessage(client, { requestId, messageId, body, photo }: { requestId: string; messageId: string; body: string | null; photo: string | null }): Promise<void> // 'blocked' => AppError('contact_not_allowed')
readChat(client, requestId: string): Promise<void>
watchPrescription(client, requestId: string, onChange: () => void): () => void
pharmacyChatStatsQuery(client, storeId: string) // { chats, orders, replySeconds: number | null, attempts }
pharmacyChatsQuery(client, storeId: string, filter: 'all' | 'orders' | 'none' | 'attempts') // infinite, 20
```
- `MyOrderRow` و`MyPrescription`: `unread: number`. و`StoreWork`: `unread: number`، و`MyPrescription` و`PrescriptionRequest`: `waitingSince`, `closesAt`. و`PrescriptionRequest`: `firstReplyAt`, `lastMessage: { body: string | null; by: ChatAuthor } | null`. و`AdminPrescriptionSummary`: `waitingSince`, `firstReplyAt`, `lastMessageAt`.
- `chatAlert(work, { merchantMinutes }, now): { kind: 'noAnswer' | 'stalled'; minutes: number } | null` في `packages/shared/src/order-alerts.ts`. `STALLED_MINUTES = 30`.
- `watchAllOrders`: القوايم بتتقري مرة كل 3 ثواني بالكتير.
- `workTab`: `new` = `pending`، أو `quoted` و`waitingSince`.
- `AdminOrder`: `ratings: { store: number | null; driver: number | null }`, `complaintId: string | null`.

- [ ] اختبارات تقع: ترتيب الأحداث، ونفس الوقت، والعرض القديم والساري والمتوافق عليه، والمحاولات للأدمن بس، وطلب قديم من غير رسايل. وبعدها الكود. **Commit:** `Read and write the chat of a prescription`.
- [ ] الفحص الكامل، ومراجعة مستقلة، وأسأل قبل الـ push والـ PR. وبعد CI أخضر: الـ migration على `laffa-dev`، و`pnpm db:types` زي الملف.

---

# الجزء 2: العميل والصيدلية

Branch: `feat/chat-screens`.

### Task 6: أجزاء المحادثة

**Files:** Create: `packages/ui/src/components/chat.tsx` واختباره، و`packages/web-core/src/lib/use-chat.ts` واختباره.

**Interfaces, produces:**
- `ChatList({ label, newLabel, children, lastKey })`، و`ChatBubble({ isMine, name?, time, state?: 'sending' | 'failed', onRetry?, children })`، و`ChatLine({ tone: 'sand' | 'teal' | 'red', children })`، و`ChatComposer({ value, onChange, onSend, onPhoto, labels, error?, disabled? })`. من غير i18n جواهم.
- `useChat({ requestId, me, isVisible })` ← `{ chat, pending, draft, setDraft, send, retry, sendPhoto, problem }`. الـ `draft` بيفضل في الذاكرة بالطلب، حتى لو خرج ورجع.

| الحالة | المتوقع |
|---|---|
| إرسال | تظهر باهتة على طول، والخانة تفضى، وبعد الرد تبقى عادية من غير ما تتكرر |
| الشبكة وقعت | "متبعتتش" و"جرّب تاني" بنفس الـ id |
| `contact_not_allowed` | النص يرجع للخانة ومعاه `chat.blocked` |
| `chat_closed` | النص يفضل في الخانة مقفولة، والمحادثة بتتقري من جديد |
| Enter على اللابتوب / على الموبايل | بيبعت / سطر جديد. وShift+Enter سطر جديد |
| رسالة جديدة وهو تحت / وهو طالع فوق | ينزل لها / "رسالة جديدة" |
| `isVisible` false، أو التاب مستخبي | `readChat` متتنادهش |
| قارئ شاشة | القايمة `role="log"`، والزراير بأسمائها |

- [ ] **Commit:** `Add the parts of a chat`.

### Task 7: العميل

**Files:** Create: `apps/web/src/features/prescription/{chat-panel,quote-card,confirm-order}.tsx`. Modify: `follow-page.tsx`, `request-cards.tsx`, `use-quote.ts`, `orders/{order-page,order-row,orders-page}.tsx`, `shell/menu-links.tsx`, `routes/orders.$orderId.tsx` (`view: 'chat' | 'details'`)، واختباراتهم.

- [ ] كل خانة في لوحة `customer-chat` ليها اختبار على العرضين، ومعاها:

| الحالة | المتوقع |
|---|---|
| "وافق على العرض" على الموبايل | Sheet فيها العنوان والكوبون والرصيد والإجمالي. واللابتوب في العمود الجانبي على طول |
| العرض اتغيّر والـ Sheet مفتوحة | `quote_changed`، والسعر الجديد، والكوبون زي ما هو |
| "مش عايز" ← "اكتب للصيدلية" | بيقفل السؤال والمؤشر في خانة الكتابة |
| "مش عايز" ← "اقفل الطلب" | `declineQuote` |
| `pending` | "الغي الطلب" في التفاصيل |
| بعد الموافقة | نفس الصفحة، والمحادثة مفتوحة، والكروت من غير زراير |
| اتقفلت من غير عرض | `rx.chat.abandoned` و"ابعت الروشتة تاني" |
| العرض خلصت مدته والعميل مستني رد | الكارت "خلصت مدته" من غير زراير، والكتابة شغالة |
| الصيدلية قفلت | بيتقاله بتفتح إمتى، والكتابة شغالة |
| أوردر سلة | من غير تابات ولا تغيير |
| "طلباتي" | عدّاد على الصف، ومجموعه على زرار "طلباتي" للعميل المسجل |

- [ ] لو قرار 22 اتوافق عليه: `store/info-sheet.tsx` بيخفي الرقم وزرار الاتصال لما `section.allowsPrescription`. مطعم = زي ما هو. والاختبار للاتنين.
- [ ] **Commit:** `Talk to the pharmacy about a prescription`.

### Task 8: الصيدلية

**Files:** Create: `apps/partners/src/features/orders/{chat-panel,chat-quote}.tsx` (مشتركين مع الأدمن). Modify: `merchant/prescriptions/{request-panel,quote-form}.tsx`, `use-quote-form.ts`, `merchant/orders/{order-detail,order-card,order-state}.ts*`, `routes/_app/merchant/orders.tsx` (`view`)، واختباراتهم.

- [ ] كل خانة في `merchant-chat` ليها اختبار على العرضين. الفورم من غير ملاحظة. وبعد إرسال العرض أو الاعتذار **بيفضل على نفس الطلب** عشان المحادثة، مش بينقل للي بعده. وأوردر من روشتة بيوري المحادثة جنب تفاصيله. و"اعتذر" موجودة قبل العرض وبعده. وعلى الموبايل، رسالة جاتله وهو بيكتب العرض بتظهر في سطر فوق الفورم. **Commit:** `Talk to a customer about their prescription`.

### Task 9: الصوت

**Files:** Modify: `merchant/reception/reception.tsx`, `dashboard/use-sound.ts` لو لازم، واختباراتهم.

| الحالة | المتوقع |
|---|---|
| طلب جديد | بيرن متكرر |
| الصيدلية ردت برسالة | بيقف، والطلب لسه في "جديدة" |
| رسالة بعدها | مرة واحدة |
| المحادثة دي مفتوحة وظاهرة | من غير صوت |
| أول تحميل وفيه رسايل قديمة مش مقرية | من غير صوت |
| أوردر جديد بيرن ومعاه رسالة | الرنة المتكررة بس |

- [ ] **Commit:** `Ring once for a message`.

### Task 10: الرحلة

**Files:** Modify: `e2e/pharmacy.spec.ts`، و`e2e/helpers.ts`.

- [ ] روشتة، وسؤال بصورة، ورد، وعرض، وطلب تعديل، وعرض جديد، وموافقة، وكلام بعد الموافقة، وتسليم، وقراية بس. ورقم موبايل بيترفض عند الاتنين. والمندوب مبيشوفش حاجة. والصور على 360 و390 و1280 باللغتين. **Commit:** `Walk through a prescription chat`.
- [ ] مقارنة صور الـ CI بالرسمة، والفحص الكامل، ومراجعة مستقلة، وأسأل قبل الـ push والـ PR.

---

# الجزء 3: الأدمن والتسليم

Branch: `feat/chat-admin`. من غير migration.

### Task 11: مراقبة المحادثة

**Files:** Modify: `admin/orders/{prescription-detail,order-badge,order-row,order-history,use-open-orders,test-kit}`، و`routes/_app/admin/orders.tsx` (`view`)، واختباراتهم.

- [ ] المحادثة قراية بس ومعاها المحاولات، وبتتحدث لوحدها (`watchPrescription`، وسؤال كل 15 ثانية عشان المحاولات). و"محتاجة تدخل" من `chatAlert` لحد الموافقة: أول رسالة، ورسالة بعد رد، ورسالة بعد عرض، ومحادثة واقفة 30 دقيقة من غير عرض. **Commit:** `Watch prescription chats as an admin`.

### Task 12: الأوردر الكامل

**Files:** Modify: `admin/orders/{order-detail,order-history}.tsx`.

- [ ] المحادثة بكل العروض جنب التفاصيل، و"اللي حصل" فيه أول رد وكل عرض، وصندوق التقييم والشكوى بلينك للشكوى. أوردر السلة: الصندوق بس. وزراير الأدمن زي ما هي. **Commit:** `Show everything about an order in one place`.

### Task 13: أرقام الصيدلية

**Files:** Create: `admin/partners/pharmacy-chats.tsx`. Modify: `partner-terms.tsx`, `partner-detail.tsx`, `routes/_app/admin/partners.tsx` (`view`, `chats`).

- [ ] التاب بيظهر لمحل قسمه `allows_prescription` بس. والأرقام والفلاتر من نفس الـ 30 يوم، والسطر بيفتح الأوردر أو الطلب. وفورم الشروط ميضيعش لما يغيّر التاب. وصفر محادثات. **Commit:** `Show how the chats of a pharmacy end`.

### Task 14: التسليم

- [ ] الأدمن في `e2e/pharmacy.spec.ts` بالصور. و`docs/ARCHITECTURE.md` (اطلب بالروشتة، والمراحل، والأدمن، وRealtime، والخصوصية)، وسطر في `CLAUDE.md` تحت الخصوصية: المحادثة للعميل وصيدليته والأدمن، ومفيهاش أرقام. و`docs/superpowers/plans/2026-12-29-prescription-chat-handover.md` بخطوات التجربة. **Commit:** `Hand the prescription chat over`.
- [ ] الفحص الكامل، ومراجعة مستقلة، وأسأل قبل الـ push والـ PR.
