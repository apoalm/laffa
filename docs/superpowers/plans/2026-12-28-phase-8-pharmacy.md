# المرحلة 8 (الصيدليات): الخطة

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** العميل يطلب دوا محتاج روشتة من السلة، أو يصوّر روشتته والصيدلية تسعّرها.

**Architecture:** القواعد كلها في الداتابيز: `price_cart` بيقول أنهي سطر محتاج روشتة، و`place_order` بيرفض من غيرها. المندوب بيتمنع بالـ RLS مش بالشاشة. و"اطلب بالروشتة" على الجداول الموجودة، والأوردر بياخد نفس الـ id والرقم.

**Tech Stack:** Postgres (RLS, plpgsql, pgTAP)، وTanStack Start/Query، وZustand، وVitest، وPlaywright.

**Spec:** [2026-12-28-phase-8-pharmacy-design.md](../specs/2026-12-28-phase-8-pharmacy-design.md)، والنصوص: [2026-12-28-phase-8-texts.md](2026-12-28-phase-8-texts.md)

## Global Constraints

- قواعد `CLAUDE.md` كلها، وبالذات: logical properties، والنصوص في `ar.json` و`en.json` مع بعض، و`send`/`sendOne`، وكل FK على `media` معاه `check_media` وindex.
- الاختبار الأول ويقع، وبعده الكود. الكود والـ commits بالإنجليزي.
- 360 و390 و1280، عربي وإنجليزي.
- اسأل قبل أول push لكل branch، وفتح أي PR، وأي merge. الـ migration على `laffa-dev` بعد CI أخضر على نفس الـ commit والمراجعة.
- صور روشتات وهمية بس.

## Review Focus

1. الصيدلية علّمت الصنف "يحتاج روشتة" والسلة مفتوحة: الطلب بيترفض بـ `prescription_required`، والكارت بيظهر (Task 1، و4).
2. الصورة اتمسحت بعد أسبوع: السلة تفضل، والكارت يطلبها تاني (Task 4).
3. حد تاني دخل من نفس الجهاز: صورة اللي قبله مش في سلته (Task 3).
4. العميل شال صنف الروشتة بعد ما رفع الصورة: الطلب يمشي عادي، والصورة متتسجلش على الأوردر (Task 1، و4).
5. العميل داس "أكّد" والصورة لسه بتترفع: يستنى، وميتقالوش إنها ناقصة (Task 4).

---

# الجزء 1: أصناف الروشتة في السلة

Branch: `feat/phase-8-cart`.

### Task 1: الطلب بصورة

**Files:** Create: `supabase/migrations/20261228120000_prescription_items.sql`, `supabase/tests/38_prescription_items.test.sql`. Modify: `28_cart_prices.test.sql`.

**Interfaces, produces:**
- `quote_cart`/`quote_order`: كل سطر فيه `needs_prescription: boolean`. و`problem` مبقاش فيه `prescription`.
- `place_order(..., p_prescription_path text default null)`، آخر parameter. أخطاء جديدة: `prescription_required`، و`prescription_missing`.
- `orders.has_prescription boolean not null default false`.
- `public.order_private_notes (order_id pk → orders, note text)`: ملاحظة الأوردر اللي فيه روشتة، و`orders.note` بيبقى null.

- [ ] **Step 1:** `28_cart_prices`: الصنف 9 `problem` = null، و`needs_prescription` = true، وسعره في المجموع. وصنف عادي = false.
- [ ] **Step 2:** `38_prescription_items`:

| الحالة | المتوقع |
|---|---|
| من غير صورة، ونص فاضي | `prescription_required` |
| مسار مش موجود، وصورة عميل تاني، ونوع `complaint_photo`، ومرفوعة نص نص | `prescription_missing` |
| صورة سليمة | الأوردر `has_prescription`، والمسار على صنف الروشتة بس، والملاحظة في `order_private_notes` و`orders.note` null |
| سلة عادية ومعاها صورة | الأوردر عادي، ومفيش مسار، والملاحظة في `orders.note` |
| الصنف بقى محتاج روشتة بعد السلة | `prescription_required` |
| نفس `request_id` تاني من غير صورة | نفس الأوردر |
| الصيدلية، وصيدلية تانية، والعميل، وعميل تاني، والمندوب، ومندوب تاني، والأدمن، والزائر: الأصناف، والملاحظة، والصورة | العميل والصيدلية والأدمن. المندوب صفر في التلاتة، وبيقرا الأوردر نفسه |
| المندوب وأوردر عادي | بيقرا الأصناف والملاحظة |
| صورة عمرها 8 أيام مش على أوردر / على أوردر | بتتمسح / لأ |

- [ ] **Step 3:** شغّلها: تقع. **Commit:** `Test ordering items that need a prescription`.
- [ ] **Step 4:** الـ migration. فحص الصورة بـ `for key share` على صف `media` **قبل** مقارنة السعر، عشان المسح الليلي ميسبقش، وعشان الرفض بعد السعر بيكشف الكوبونات. والـ policy: `not o.has_prescription or o.driver_id is distinct from auth.uid()`.
- [ ] **Step 5:** كل اختبارات الداتابيز تعدّي. **Commit:** `Order items that need a prescription`.

### Task 2: القراءة والكتابة

**Files:** Modify: `packages/shared/src/{cart,errors,database.types}.ts`، و`i18n/{ar,en}.json`، و`packages/api/src/{cart,orders,my-orders,driving,admin-orders}.ts`، وكل واحد باختباره.

**Interfaces, produces:**
- `QuoteLine.needsPrescription: boolean`.
- `NonNullable<Cart>.prescriptionPath: string | null` (سلة قديمة محفوظة = null)، و`setPrescription(cart: Cart, path: string | null, newId): Cart`.
- `placeOrder(client, { ..., prescriptionPath: string | null })`.
- `OrderItem.needsPrescription: boolean`. و`Order` و`AdminOrder`: `prescriptionPath: string | null`، و`note` من أي مكان من الاتنين. و`MyOrder.note` زيهم.
- `DriverOrder.hasPrescription: boolean`. والمندوب ميطلبش `prescription_path` ولا `order_private_notes`.

- [ ] اختبارات تقع، وبعدها الكود. **Commit:** `Read and send prescriptions of orders`.

### Task 3: الصورة في السلة المحفوظة

**Files:** Modify: `apps/web/src/features/cart/cart-store.ts` + `cart-store.test.ts`.

**Interfaces, produces:** `cartActions.setPrescription(path: string | null)`.

| الحالة | المتوقع |
|---|---|
| إضافة صورة | `prescriptionPath`، و`requestId` جديد |
| `belongTo` حد تاني، أو خروج | `prescriptionPath` null، والأصناف زي ما هي |
| زائر عمل دخول | السلة زي ما هي |
| `takeOut` وفاضل أصناف | الصورة اتشالت |

- [ ] **Commit:** `Keep the photo of a prescription with its cart`.

### Task 4: السلة عند العميل

**Files:** Create: `apps/web/src/features/cart/{prescription-card.tsx,use-prescription.ts}`. Modify: `checkout.tsx`, `cart-lines.tsx`, `cart-notices.tsx`, `use-place-order.ts`, `store/{item-card,item-sheet,store-page,cart-panel}.tsx`, النصوص، و`test-kit.tsx`.

**Interfaces, produces:** `usePrescription(isNeeded: boolean)` ← `{ upload, state: 'empty' | 'missing' | 'deleted' | 'done' | ..., isUploading, check(): boolean, forget() }`.

| الحالة | المتوقع |
|---|---|
| صنف روشتة في صفحة المحل | زرار + شغال، والعلامة ظاهرة، ومفيش "مش متاحة أونلاين" |
| زائر في السلة | "هترفعها بعد ما تسجّل"، ومفيش رفع |
| عميل داس "أكّد" من غير صورة | مفيش طلب، والخطأ على الكارت |
| رفع وتأكيد | `place_order` بـ `p_prescription_path` |
| الصورة بتترفع | الزرار بيحمّل |
| فتح السلة وصورتها اتمسحت (`media_not_found`) | "ارفع الصورة تاني"، والأصناف زي ما هي |
| `prescription_missing` من الداتابيز | نفس الشاشة |
| شال صنف الروشتة | الكارت بيختفي، والطلب يمشي |

- [ ] اختبارات تقع، وبعدها الكود. **Commit:** `Let customers order items that need a prescription`.

### Task 5: الصيدلية والأدمن والمندوب

**Files:** Create: `apps/partners/src/features/orders/{prescription-box,sealed-bag}.tsx`. Move: `features/admin/partners/photo.tsx` ← `components/photo.tsx` (بقت مشتركة). Modify: `merchant/orders/order-detail.tsx`, `admin/orders/order-detail.tsx`, `driver/orders/order-detail.tsx`, `orders/item-line.tsx`، والنصوص والـ test kits.

| الحالة | المتوقع |
|---|---|
| الصيدلية، أوردر `pending` فيه روشتة | الصورة بلينك موقّع، و"راجعها قبل ما تقبل"، والعلامة على الصنف |
| بعد القبول | الصورة من غير الجملة |
| الأدمن | الصورة |
| المندوب | "كيس مقفول"، ومفيش عدد أصناف ولا أسماء |
| أوردر عادي عند التلاتة | زي ما كان |

- [ ] اختبارات تقع، وبعدها الكود. **Commit:** `Show prescriptions to the pharmacy and to admins, and a sealed bag to drivers`.

### Task 6: الرحلة والتسليم للمراجعة

**Files:** Create: `e2e/pharmacy.spec.ts`. Modify: `e2e/helpers.ts`، و`docs/ARCHITECTURE.md` (قسم 5 و6 و13).

- [ ] زائر يضيف الصنف، ويدخل، ويرفع، ويطلب. الصيدلية تشوف الروشتة وتقبل. المندوب يشوف "كيس مقفول". على 390 و1280، وصور الشاشات.
- [ ] `lint` و`typecheck` و`test`. وبعدها أسأل قبل الـ push والـ PR.
- [ ] CI أخضر، ومراجعة مستقلة، و`db push` على `laffa-dev`، وأسأل قبل الـ merge.

---

# الجزء 2: "اطلب بالروشتة"

Branch: `feat/phase-8-send`. الشاشات: `customer-prescription-send` و`customer-prescription-follow` و`merchant-prescription`. النصوص: الـ keys اللي جنبها PR 2.

**Review Focus:**
1. الصيدلية عدّلت العرض والعميل بيدوس "موافق": `quote_changed`، والشاشة بتجيب العرض الجديد (Task 7، و10).
2. الرد على الإرسال ضاع والعميل داس تاني: طلب واحد (Task 7، و9).
3. الموافقة بعد المدة وقبل المهمة: `quote_expired` (Task 7).
4. العنوان اتمسح أو منطقته اتقفلت بعد الإرسال: العميل بيختار غيره، والإجمالي بيتحسب عليه (Task 7، و10).
5. الصيدلي نص العرض وفتح أوردر تاني، أو غيّر عرض الشاشة: اللي كتبه يفضل (Task 11).

### Task 7: الداتابيز

**Files:** Create: `supabase/migrations/20261228180000_prescription_expired.sql` (قيمة الـ enum لوحدها)، و`20261228181000_prescription_requests.sql`، و`supabase/tests/39_prescription_requests.test.sql`. Modify: `25_merchant_orders.test.sql` (قايمة الـ Realtime).

**Interfaces, produces:**
- `request_prescription(p_request_id uuid, p_store_id uuid, p_address_id uuid, p_photos text[], p_note text) → uuid`
- `cancel_prescription(p_id uuid)`، و`reject_prescription(p_id uuid, p_reason text)`
- `quote_prescription(p_id uuid, p_items jsonb, p_prep_minutes integer, p_note text, p_quoted_at timestamptz)`. الصنف: `{"name", "pieces", "price_cents"}`، و`price_cents` فاضي = مش متوفر. و`p_quoted_at` = العرض اللي بيتعدّل، أو null.
- `price_prescription(p_id uuid, p_address_id uuid, p_coupon_code text, p_use_wallet boolean) → jsonb`، بنفس شكل `quote_order`، ومعاه `quoted_at`.
- `accept_prescription_quote(p_id uuid, p_quoted_at timestamptz, p_address_id uuid, p_total_cents integer, p_coupon_code text, p_wallet_cents integer) → uuid`، و`decline_prescription_quote(p_id uuid, p_quoted_at timestamptz)`
- أعمدة: `prescription_requests.{request_id, status_reason, expires_at, closed_at}`، و`prescription_images.position`، و`platform_settings.quote_minutes`.
- `private.write_order` لـ `place_order` والموافقة، و`private.take_off` للكوبون والرصيد.

| الحالة | المتوقع |
|---|---|
| إرسال: من غير صور، و4 صور، وصورة حد تاني، ومحل مش صيدلية، ومقفول، وعنوان حد تاني، ومنطقة مقفولة، ورابع طلب | كود لكل واحد |
| نفس `request_id` مرتين | طلب واحد |
| عرض: فاضي، و51 صنف، واسم فاضي، و100 قطعة، وسعر صفر، وكله مش متوفر، وفوق حد المركز، ووقت تجهيز غلط، وصيدلية تانية | مرفوض |
| تعديل العرض | العرض الجديد مكان القديم، والمدة من الأول. ومن جهاز شايف عرض قديم: `prescription_changed` |
| الموافقة | أوردر `accepted` بنفس الـ id والرقم ووقت التجهيز، والكوبون والرصيد والعنوان متسجلين، ومعروض على المناديب، و`has_prescription` |
| الموافقة مرتين | نفس الأوردر |
| على عرض قديم، وبعد المدة، والمحل مقفول، وسعر تاني، وعنوان اتمسح | مرفوض، والطلب زي ما هو |
| المهمة | `quoted` اللي خلصت = `expired`، والباقي زي ما هو |
| كل الانتقالات | المسموح بس |
| الطلب والصور والعرض ولينك الصورة: العميل، وعميل تاني، والصيدلية، وصيدلية تانية، ومندوب الأوردر، ومندوب تاني، والأدمن، والزائر، وصيدلية اتوقفت | العميل والصيدلية والأدمن |
| صورة عمرها 8 أيام في طلب | مبتتمسحش |

- [ ] الاختبارات تقع، وبعدها الـ migrations. **Commit:** `Test ordering with a prescription`، و`Order with a prescription`.

### Task 8: القراءة والكتابة

**Files:** Create: `packages/api/src/prescriptions.ts`, `packages/shared/src/prescriptions.ts` + اختباراتهم. Modify: `my-orders.ts`, `orders.ts`, `admin-orders.ts`, `errors.ts`, `database.types.ts`, و`i18n`.

**Interfaces, produces:**
- `MyOrderPage = MyOrder | MyPrescription` من `myOrderQuery`، بيتفرقوا بـ `kind`. والقوايم كمان، ومترتبة بالوقت مع بعض.
- عند الصيدلية نفس الفكرة: `openOrdersQuery` و`doneOrdersQuery` و`orderQuery` بيرجعوا `Order | PrescriptionRequest`.
- `prescriptionPath: string | null` في أوردر الصيدلية والأدمن بيبقى `prescriptionPaths: string[]`.
- `quoteFormSchema` (الأصناف، ووقت التجهيز، والملاحظة) و`quoteTotal`.

- [ ] **Commit:** `Read and answer prescriptions`.

### Task 9: الإرسال

**Files:** Create: `apps/web/src/routes/_town/prescription.tsx`, `apps/web/src/features/prescription/{send-page,photos-card,pharmacy-choice,entry-cards}.tsx` و`use-send-prescription.ts`. Modify: `section-page.tsx`, `store-page.tsx`.

`/prescription?store=…&again=…`: `store` صيدلية متحددة، و`again` طلب قديم بناخد صوره وملاحظته.

| الحالة | المتوقع |
|---|---|
| كارت القسم وكارت الصيدلية | بس في قسم مفعّل فيه الروشتة |
| زائر | الدخول، ويرجع لنفس الصيدلية |
| من غير صورة، وصورة بتترفع | الزرار مقفول، وبيحمّل |
| الصيدليات | المفتوحة بس. ولو مفيش: "مفيش صيدلية مفتوحة" |
| إرسال | صفحة الطلب |
| الرد ضاع | الضغطة التانية بنفس `request_id` |

- [ ] **Commit:** `Send a prescription to a pharmacy`.

### Task 10: المتابعة والموافقة

**Files:** Create: `apps/web/src/features/prescription/{follow-page,quote-card,follow-head,follow-timeline}.tsx`. Modify: `order-page.tsx`, `orders-page.tsx`, `order-row.tsx`, `order-timeline.tsx`, `coupon-box.tsx`, `wallet-switch.tsx` (ياخدوا القيمة من بره، والسلة تفضل زي ما هي).

كل حالة في الرسمة ليها اختبار: مراجعة وإلغاء، وعرض بكوبون ورصيد، وموافقة، ورفض، و`quote_changed`، وخلصت مدته، واعتذار، وعنوان لازم يتغير، ومحل مقفول. وبعد الموافقة نفس الصفحة بتبقى الأوردر.

- [ ] **Commit:** `Follow a prescription, and accept its quote`.

### Task 11: الصيدلية

**Files:** Create: `apps/partners/src/features/merchant/prescriptions/{request-detail,quote-form,quote-view}.tsx` و`use-quote-form.ts`. Modify: `reception.tsx`, `orders-page.tsx`, `order-card.tsx`, `order-detail.tsx`, `prescription-box.tsx` (كذا صورة).

- [ ] الصوت، والقايمة، والعرض جنب الروشتة على اللابتوب وفي خطوة لوحدها على الموبايل، والتعديل، والاعتذار، والعرض الأكبر من الحد. **Commit:** `Let pharmacies answer prescriptions`.

### Task 12: الرحلة

**Files:** Modify: `e2e/pharmacy.spec.ts`، و`docs/ARCHITECTURE.md`.

- [ ] روشتة من الإرسال للتسليم، على 390 و1280، بالصور. وبعدها lint وtypecheck وtests، ومراجعة مستقلة، وأسأل قبل الـ push والـ PR.

---

# الجزء 3

Branch: `feat/phase-8-admin`. الشاشة: `admin-prescription`. النصوص: `admin.rx`. **من غير migration:** قراءة الأدمن وصلاحية `quote_minutes` من الجزء 2، ومتختبرين في `39`.

**Review Focus:**
1. الطلب بيتقبل والأدمن فاتحه: نفس الصفحة بتبقى الأوردر، ومفيش صف مكرر في القايمة ولا في البحث (Task 13، و14).
2. الصيدلية ردت: الطلب يخرج من "محتاجة تدخل"، حتى لو العميل لسه مردش (Task 14).
3. طلب اتقفل وصفحة "خلصت" فيها أكتر من 30: مفيش حاجة تضيع بين الصفحات (Task 13).
4. مدة أقل من 10 دقايق أو أكتر من يوم: بتترفض في الشاشة قبل الداتابيز (Task 15).
5. الصيدلي بيكتب الصنف العاشر على اللابتوب: صورة الروشتة لسه قدامه (Task 15).

### Task 13: القراءة

**Files:** Modify: `packages/api/src/{admin-orders,prescriptions,settings}.ts` واختباراتهم، و`packages/shared/src/schemas/admin.ts`، و`errors.ts`.

**Interfaces, produces:**
- `AdminPrescriptionSummary` و`AdminPrescription` (`kind: 'prescription'`)، و`AdminOrderSummary.kind: 'order'`، و`AdminWork` = واحد من الاتنين.
- `adminOpenOrdersQuery` و`adminDoneOrdersQuery` و`adminOrderByNumberQuery` بيرجعوا `AdminWork[]`، و`adminOrderQuery` بيرجع `AdminOrder | AdminPrescription`. الطلب المقبول مبيرجعش: أوردره موجود.
- `PrescriptionEvent = { kind: 'sent' | 'quoted' | 'accepted' | 'declined' | 'rejected' | 'cancelled' | 'expired'; at; cents; reason }`. في الطلب `events`، وفي الأوردر اللي جه من عرض `prescriptionEvents` مكان "العميل طلب" و"المحل قبل".
- `watchAllOrders` بيسمع الجدولين. و`PlatformSettings.quote_minutes`.

- [ ] **Commit:** `Read prescriptions as an admin`.

### Task 14: "الأوردرات" عند الأدمن

**Files:** Create: `admin/orders/prescription-detail.tsx`. Move: عرض السعر من `merchant/prescriptions/request-panel.tsx` لـ `orders/sent-quote.tsx` (بقى مشترك). Modify: `admin/orders/{orders-page,order-row,order-badge,order-history,order-detail,use-open-orders,test-kit}`.

| الحالة | المتوقع |
|---|---|
| `pending` عدّى مهلة رد المحل | "محتاجة تدخل"، و"الصيدلية مردتش من …"، ومعدود في القايمة الجانبية |
| `pending` جديد، و`quoted` مهما طوّل | "شغالة" |
| اتقفل | "خلصت"، بحالته |
| البحث بالرقم | الطلب أو أوردره، واحد بس |
| التفاصيل | الصيدلية والعميل برقم كل واحد، والصور بتكبر، والملاحظة، والعرض، واللي حصل. **من غير أي زرار بيغيّر الطلب** |
| اتقبل والصفحة مفتوحة | بتبقى الأوردر |

- [ ] على العرضين. **Commit:** `Show prescriptions to admins`.

### Task 15: مدة العرض، وصورة ثابتة للصيدلي

- [ ] `quoteMinutes` في كارت "المهل"، من 10 لـ 1440. **Commit:** `Let admins choose how long a quote is valid`.
- [ ] الصورة ثابتة فوق وهو بينزل في الفورم، على اللابتوب بس. **Commit:** `Keep the prescription in sight while its quote is written`.

### Task 16: الرحلة والتسليم

- [ ] الأدمن في رحلة الروشتة في `e2e/pharmacy.spec.ts`، وصوره على 360 و390 و1280 في اللغتين. و`ARCHITECTURE.md`، و`2026-12-28-phase-8-handover.md`. وبعدها الفحص الكامل، ومراجعة مستقلة، وأسأل قبل الـ push والـ PR.
- [x] رقمين التجربة: اتعرض الفرق في `config.jsonc`، واتوافق عليه، واتطبّق على `laffa-dev`.
