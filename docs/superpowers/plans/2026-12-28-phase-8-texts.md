# المرحلة 8: النصوص الجديدة

التصميم: [2026-12-28-phase-8-pharmacy-design.md](../specs/2026-12-28-phase-8-pharmacy-design.md). اتوافق عليها في 28 ديسمبر 2026. دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد في الملفين، واللي هنا صيغة 3 لـ 10. والكلمات الموجودة (الغي الطلب، رجوع، اختياري، سبب تاني، هيجهز بعد قد إيه، كلّم خدمة العملاء) بتتاخد من مكانها.

## المشترك (`packages/shared/src/i18n`، `errors`)

| key | PR | عربي | English |
|---|---|---|---|
| `prescription_required` | 1 | ارفع صورة الروشتة عشان تكمّل. | Add the prescription photo to continue. |
| `prescription_missing` | 1 | صورة الروشتة مش موجودة. ارفعها تاني. | The prescription photo is gone. Add it again. |
| `too_many_prescriptions` | 2 | عندك 3 روشتات مستنيين رد. استنى الرد أو الغي واحدة. | You have 3 prescriptions waiting. Wait for an answer or cancel one. |
| `prescription_not_found` | 2 | الطلب ده مش موجود. | This request doesn’t exist. |
| `prescription_changed` | 2 | الطلب ده اتغيّر. شوف حالته الجديدة. | This request has changed. Check where it is now. |
| `quote_changed` | 2 | الصيدلية عدّلت العرض. راجعه تاني. | The pharmacy changed the quote. Check it again. |
| `quote_expired` | 2 | العرض خلصت مدته. | The quote has expired. |
| `quote_minutes_invalid` | 3 | اكتب من 10 دقايق لـ 1440 (يوم كامل). | Enter 10 to 1440 minutes (a full day). |
| `quote_invalid` | 2 | راجع الأصناف والأسعار. لازم صنف واحد على الأقل متوفر. | Check the items and prices. At least one item must be available. |

## موقع العميل (`apps/web`)

### السلة (`cart.rx`) · PR 1

| key | عربي | English |
|---|---|---|
| `title` | صورة الروشتة | Prescription photo |
| `required` | مطلوبة | Required |
| `why` | عشان {{items}}. من غيرها الطلب مبيتبعتش. | For {{items}}. The order can’t be sent without it. |
| `guest` | هترفعها بعد ما تسجّل. سلتك هتفضل زي ما هي. | You’ll add it after you sign in. Your cart stays as it is. |
| `add` | صوّر الروشتة أو اختارها | Take or choose a photo |
| `hint` | الاسم والأدوية يبقوا واضحين | Make sure the medicines are easy to read |
| `photo` | الروشتة | Prescription |
| `private` | الصيدلية ولفه بس اللي بيشوفوا الصورة. المندوب لأ. | Only the pharmacy and Laffa see the photo. The courier doesn’t. |
| `againTitle` | ارفع الصورة تاني | Add the photo again |
| `againBody` | عدّى عليها أسبوع فاتمسحت. باقي السلة زي ما هي. | It was deleted after a week. The rest of your cart is unchanged. |

`store.rxTitle` و`store.rxBody` ("مش متاحة أونلاين لسه") بيتشالوا.

### اطلب بالروشتة (`rx`) · PR 2

| key | عربي | English |
|---|---|---|
| `title` | اطلب بالروشتة | Order with a prescription |
| `cardBody` | صوّر روشتتك والصيدلية تبعتلك السعر. | Take a photo of your prescription and the pharmacy sends you the price. |
| `cardButton` | صوّر الروشتة | Photograph prescription |
| `cardPrivate` | صورة الروشتة بتوصل للصيدلية اللي هتختارها بس. | Only the pharmacy you choose sees the photo. |
| `photos` | صور الروشتة | Prescription photos |
| `photosHint` | لحد 3 صور. الأدوية والجرعات يبقوا واضحين. | Up to 3 photos. Make sure medicines and doses are easy to read. |
| `addHint` | من الكاميرا أو من صورك | From your camera or photos |
| `pharmacy` | الصيدلية | Pharmacy |
| `change` | تغيير | Change |
| `openUntil` | مفتوحة لحد {{time}} | Open until {{time}} |
| `noneOpen` | مفيش صيدلية مفتوحة دلوقتي. جرّب بعد شوية. | No pharmacy is open right now. Try again later. |
| `note` | ملاحظة للصيدلية | Note for the pharmacy |
| `noteExample` | مثلًا: عايز علبة واحدة بس | e.g. one box only |
| `noPayYet` | مش هتدفع حاجة دلوقتي. الصيدلية هتبعتلك السعر وانت تقرر. | You pay nothing now. The pharmacy sends you the price, and you decide. |
| `send` | ابعت للصيدلية | Send to the pharmacy |
| `guestTitle` | سجّل عشان ترفع الروشتة | Sign in to add your prescription |
| `guestBody` | الروشتة بيانات خاصة، فلازم تبقى على حسابك. هترجع لنفس الصيدلية. | A prescription is private, so it has to be in your account. You’ll come back to this pharmacy. |
| `signIn` | سجّل أو ادخل | Sign in or sign up |

### المتابعة (`rx.follow`) · PR 2

| key | عربي | English |
|---|---|---|
| `reviewing` | الصيدلية بتراجع روشتتك | The pharmacy is reviewing your prescription |
| `reviewingBody` | هتبعتلك الأصناف وأسعارها، وانت تقرر. | They’ll send you the items and prices, and you decide. |
| `yours` | الروشتة اللي بعتها | Your prescription |
| `yourNote` | ملاحظتك: {{note}} | Your note: {{note}} |
| `cancelBody` | الصيدلية لسه مبعتتش السعر، فمش هتدفع حاجة. | The pharmacy hasn’t sent a price yet, so you pay nothing. |
| `quote` | عرض السعر من الصيدلية | Price quote from the pharmacy |
| `quoteBody` (عدد) | العرض ساري لحد {{time}}. الصيدلية هتجهزه في {{count}} دقايق. | Valid until {{time}}. The pharmacy needs {{count}} minutes to prepare it. |
| `notAvailable` | مش متوفر: {{name}} | Not available: {{name}} |
| `pharmacistNote` | ملاحظة الصيدلي: | Pharmacist’s note: |
| `accept` | موافق، {{price}} | Accept, {{price}} |
| `decline` | مش عايز | No, thanks |
| `declineTitle` | ترفض العرض؟ | Turn the quote down? |
| `declineBody` | الطلب هيتقفل، ومش هتدفع حاجة. | The order closes, and you pay nothing. |
| `declineYes` | أيوه، ارفضه | Yes, turn it down |
| `closed` | الصيدلية قفلت دلوقتي، وبتفتح {{time}}. | The pharmacy is closed now and opens at {{time}}. |
| `pickAddress` | العنوان اللي اخترته اتغيّر. اختار عنوان. | The address you chose has changed. Choose one. |
| `expired` | العرض خلصت مدته | The quote has expired |
| `expiredBody` | كان ساري لحد {{time}}. ابعت الروشتة تاني لو لسه محتاجها. | It was valid until {{time}}. Send the prescription again if you still need it. |
| `rejected` | الصيدلية اعتذرت عن الطلب | The pharmacy couldn’t take your order |
| `reason` | السبب من الصيدلية: | The pharmacy’s reason: |
| `declined` | رفضت عرض السعر | You turned the quote down |
| `declinedBody` | الطلب اتقفل، ومش هتدفع حاجة. | The order is closed, and you pay nothing. |
| `sendAgain` | ابعت الروشتة تاني | Send it again |
| `sendElsewhere` | ابعتها لصيدلية تانية | Send it to another pharmacy |
| `preparing` | الصيدلية بتجهز طلبك | The pharmacy is preparing your order |
| `deliveredBody` | ألف سلامة عليك. | Get well soon. |

المراحل (`rx.step`):

| key | عربي | English |
|---|---|---|
| `sent` | اتبعت للصيدلية | Sent to the pharmacy |
| `reviewing` | الصيدلية بتراجع روشتتك | Pharmacy reviewing your prescription |
| `reviewed` | الصيدلية راجعت روشتتك | The pharmacy checked your prescription |
| `quote` | عرض السعر | Price quote |
| `accepted` | وافقت على السعر | You accepted the price |
| `preparing` | الصيدلية بتجهز | Pharmacy preparing it |
| `courier` | المندوب جايلك | Courier on the way |
| `rejected` | الصيدلية اعتذرت | The pharmacy said no |
| `declined` | رفضت العرض | You said no |
| `expired` | العرض خلصت مدته | The quote expired |

"طلباتي" (`orders.rx`): `line` = طلب بالروشتة / Prescription order. والحالات: بيراجعوا الروشتة / Reviewing prescription، وعرض السعر وصل / Quote is here، والعرض خلص / Quote expired، ورفضته / Turned down.

## موقع الشركاء (`apps/partners`)

### الصيدلية (`merchant.rx`)

| key | PR | عربي | English |
|---|---|---|---|
| `photo` | 1 | الروشتة | Prescription |
| `check` | 1 | راجعها قبل ما تقبل. | Check it before you accept. |
| `zoom` | 1 | دوس على الصورة عشان تكبّرها. | Press the photo to enlarge it. |
| `request` | 2 | طلب روشتة | Prescription |
| `state.quoted` | 2 | مستني العميل | With customer |
| `state.declined` | 2 | العميل رفض العرض | Customer said no |
| `state.expired` | 2 | العرض خلص | Quote expired |
| `state.rejected` | 2 | اعتذرت عنه | You declined |
| `write` | 2 | اكتب عرض السعر | Write a quote |
| `quote` | 2 | عرض السعر | Quote |
| `photos` | 2 | صورة واحدة، صورتين، {{count}} صور | {{count}} photos |
| `item` | 2 | الصنف | Item |
| `pieces` | 2 | الكمية | Quantity |
| `priceEach` | 2 | سعر الواحدة | Price each |
| `available` | 2 | متوفر | Available |
| `notAvailable` | 2 | مش متوفر | Not available |
| `addItem` | 2 | ضيف صنف | Add an item |
| `removeItem` | 2 | شيل {{name}} | Remove {{name}} |
| `customerNote` | 2 | ملاحظة للعميل | Note for the customer |
| `finalPrice` | 2 | اكتب السعر اللي العميل هيدفعه. عروض محلك مش بتتخصم من طلب الروشتة. | Write the price the customer pays. Your store offers don’t apply to prescription orders. |
| `paysIf` | 2 | كاش وهو بيستلم، لو العميل وافق | In cash at pickup, if the customer accepts |
| `send` | 2 | ابعت العرض، {{price}} | Send quote, {{price}} |
| `sent` | 2 | العرض اتبعت للعميل. | The quote was sent. |
| `waiting` | 2 | العرض اتبعت {{sent}}، وساري لحد {{until}}. متجهزش حاجة قبل ما العميل يوافق. | Sent at {{sent}}, valid until {{until}}. Don’t prepare anything until the customer accepts. |
| `edit` | 2 | عدّل العرض | Edit the quote |
| `tooBig` | 2 | أقصى قيمة للأوردر في {{center}} {{max}}، والعرض {{total}}. قلّل الكمية، واكتب للعميل يطلب الباقي في طلب تاني. | The largest order in {{center}} is {{max}}, and this quote is {{total}}. Lower the quantity, and tell the customer to order the rest separately. |
| `reject` | 2 | اعتذر | Decline |
| `rejectTitle` | 2 | تعتذر ليه؟ | Why can’t you take it? |
| `reasons.none` | 2 | الأدوية مش متوفرة | The medicines aren’t available |
| `reasons.unclear` | 2 | الصورة مش واضحة، صوّرها تاني | The photo isn’t clear, please take it again |
| `reasons.original` | 2 | الدوا ده لازم أصل الروشتة في الصيدلية | This medicine needs the original prescription at the pharmacy |
| `rejectConfirm` | 2 | اعتذر عن الطلب | Decline the request |

### المندوب (`driver.orders`) · PR 1

| key | عربي | English |
|---|---|---|
| `bag` | كيس مقفول من الصيدلية | A sealed bag from the pharmacy |
| `bagHint` | الأصناف خاصة بالعميل. اتأكد إن رقم الأوردر على الكيس. | The items are private. Check that the order number is on the bag. |

### الأدمن (`admin.rx`) · PR 3

| key | عربي | English |
|---|---|---|
| `noAnswer` (عدد) | الصيدلية مردتش من {{count}} دقايق | No reply for {{count}} minutes |
| `noAnswerHint` | كلّمها. العميل يقدر يلغي ويبعت لصيدلية تانية. | Call them. The customer can cancel and try another pharmacy. |
| `customerNote` | ملاحظة العميل: | Customer’s note: |
| `pharmacy` | الصيدلية | Pharmacy |
| `prep` (عدد) | التجهيز بياخد {{count}} دقايق | Takes {{count}} min to prepare |
| `event.sent` | العميل بعت الروشتة | The customer sent the prescription |
| `event.quoted` | الصيدلية بعتت عرض {{price}} | The pharmacy sent a quote of {{price}} |
| `event.accepted` | العميل وافق | The customer accepted |
| `event.declined` | العميل رفض العرض | The customer said no |
| `event.rejected` | الصيدلية اعتذرت | The pharmacy declined |
| `event.cancelled` | العميل لغى | The customer cancelled |
| `event.expired` | العرض خلصت مدته | The quote expired |
| `settings.quoteMinutes` | مدة عرض السعر بالدقايق | How long a quote is valid, in minutes |
| `settings.quoteMinutesHint` | بعدها العميل ميقدرش يوافق. العروض اللي اتبعتت مبتتغيرش. | After that the customer can’t accept. Quotes already sent don’t change. |
