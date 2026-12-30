# المرحلة 9: النصوص الجديدة

الخطة: [2026-12-30-phase-9-crafts.md](2026-12-30-phase-9-crafts.md)، والتصميم: [2026-12-30-phase-9-crafts-design.md](../specs/2026-12-30-phase-9-crafts-design.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد في الملفين، واللي هنا صيغة 3 لـ 10. والكلمات الموجودة (رجوع، اختياري، كمّل، احفظ، كلّم خدمة العملاء، شغّل الصوت، اشحن المحفظة، بتتحدث لوحدها، بنراجعها، رد لفه، النهارده، بكرة) بتتاخد من مكانها. ولو كلمة في اللوحة مختلفة عن الموجودة في الموقع، الموجودة هي اللي بتكسب: "Center" مش "Town"، و"Add money" مش "Top up".

## المشترك (`packages/shared/src/i18n`)

### الأخطاء (`errors`)

| key | عربي | English |
|---|---|---|
| `request_not_found` | الطلب ده مش موجود. | This request doesn’t exist. |
| `request_changed` | الطلب ده اتغيّر. شوف حالته الجديدة. | This request has changed. Check where it is now. |
| `request_taken` | الطلب ده اتاخد. شوف اللي بعده. | This request was taken. See the next one. |
| `too_many_services` | عندك 3 طلبات مستنيين صنايعي. استنى حد يقبل أو الغي واحد. | You have 3 requests waiting for a craftsman. Wait, or cancel one. |
| `trade_not_available` | مفيش صنايعي في الصنعة دي دلوقتي. اختار صنعة تانية. | Nobody offers this trade right now. Choose another one. |
| `time_passed` | الميعاد ده فات. اختار ميعاد تاني. | That time has passed. Choose another one. |
| `craftsman_off` | إنت مش متاح. ابدأ استقبال الطلبات الأول. | You’re not available. Start receiving requests first. |
| `craftsman_busy` | معاك طلب في نفس الوقت. خلّصه الأول. | You already have a request at that time. Finish it first. |
| `subscription_expired` | اشتراكك واقف. اشحن محفظتك عشان تقبل طلبات. | Your subscription has stopped. Add money to take requests. |
| `craftsman_not_available` | الصنايعي ده مش هينفع. اختار غيره. | This craftsman can’t take it. Choose another one. |
| `service_quote_changed` | السعر اتغيّر. راجعه تاني. | The price has changed. Check it again. |
| `work_invalid` | اكتب هتعمل إيه، من 3 لـ 500 حرف. | Say what you’ll do, in 3 to 500 characters. |
| `review_not_found` | التقييم ده مش موجود. | This review doesn’t exist. |
| `reply_invalid` | اكتب ردك، من 3 لـ 1000 حرف. | Write a reply of 3 to 1000 characters. |
| `reply_exists` | رديت على التقييم ده قبل كده. | You’ve already replied to this review. |

### الصنايعية (`craft`)، للموقعين

| key | عربي | English |
|---|---|---|
| `now` | دلوقتي | Now |
| `period.morning` | الصبح | Morning |
| `period.afternoon` | الضهر | Afternoon |
| `period.evening` | بالليل | Evening |
| `hours.morning` | 9 لـ 12 | 9–12 |
| `hours.afternoon` | 12 لـ 5 | 12–5 |
| `hours.evening` | 5 لـ 10 | 5–10 |
| `when` | {{day}} · {{period}} {{hours}} | {{day}} · {{period}} {{hours}} |
| `requestOf` | طلب {{trade}} {{number}} | {{trade}} request {{number}} |
| `isNew` | جديد على لفه | New on Laffa |
| `reviews` (عدد) | {{count}} تقييمات | {{count}} reviews |
| `jobs` (عدد) | {{count}} شغلانات | {{count}} jobs |
| `day.today` | النهارده | today |
| `day.tomorrow` | بكرة | tomorrow |
| `words.morning` | {{day}} الصبح، من 9 لـ 12 | {{day}} in the morning, 9–12 |
| `words.afternoon` | {{day}} الضهر، من 12 لـ 5 | {{day}} in the afternoon, 12–5 |
| `words.evening` | {{day}} بالليل، من 5 لـ 10 | {{day}} in the evening, 5–10 |

`when` للشارات والقوايم، و`words` جوه الجمل. والأيام التانية من `days`.

### حركة الاشتراك (`wallet`)

| key | عربي | English |
|---|---|---|
| `type.subscription` | اشتراك شهر | One month’s subscription |
| `note.subscription` | {{from}} لـ {{to}} | {{from}} to {{to}} |

## موقع العميل (`apps/web`)

### الطلب (`services`)

| key | عربي | English |
|---|---|---|
| `title` | اطلب صنايعي | Book a craftsman |
| `step` | خطوة {{step}} من 4 | Step {{step}} of 4 |
| `trade.title` | محتاج صنايعي إيه؟ | What do you need? |
| `trade.body` | اختار الصنعة، وأول صنايعي فاضي في {{center}} هيقبل طلبك. | Pick a trade. The first available craftsman in {{center}} takes your request. |
| `trade.none` | لسه مفيش صنايعية هنا | No craftsmen here yet |
| `trade.noneBody` | بنضيف صنايعية جداد. جرّب بعد كام يوم. | We’re adding craftsmen. Try again in a few days. |
| `problem.title` | إيه المشكلة؟ | What’s the problem? |
| `problem.label` | اوصف المشكلة | Describe the problem |
| `problem.hint` | كل ما توضح أكتر، الصنايعي يجيب العدة الصح. | The clearer you are, the more likely they bring the right tools. |
| `problem.noContact` | متكتبش رقمك ولا لينك هنا. رقمك بيوصل للي يقبل طلبك بس. | Don’t write your number or a link here. Only the one who accepts sees your number. |
| `photos.title` | صور المشكلة | Photos of the problem |
| `photos.count` | {{count}} من 3 | {{count}} of 3 |
| `guest.title` | الصور والعنوان بعد الدخول | Photos and address after signing in |
| `guest.body` | هترجع لنفس الخطوة، واللي كتبته هيفضل زي ما هو. | You’ll come back to this step, and what you wrote stays. |
| `guest.button` | سجّل دخول وكمّل | Sign in and continue |
| `time.title` | عايزه إمتى؟ | When do you need it? |
| `time.nowHint` | أول صنايعي فاضي ييجي | The first free craftsman comes |
| `time.scheduled` | ميعاد | Schedule |
| `time.scheduledHint` | اختار اليوم والفترة | Pick a day and time of day |
| `time.day` | اليوم | Day |
| `time.period` | الفترة | Time of day |
| `review.title` | راجع طلبك | Review your request |
| `summary.title` | طلبك | Your request |
| `summary.trade` | الصنعة | Trade |
| `summary.problem` | المشكلة | Problem |
| `summary.photos` (عدد) | {{count}} صور | {{count}} photos |
| `summary.when` | الميعاد | When |
| `summary.payment` | الدفع | Payment |
| `summary.cash` | كاش للصنايعي بعد ما يخلص | Cash to the craftsman when the job is done |
| `summary.notYet` | لسه | Not yet |
| `freeVisit` | المعاينة ببلاش. الصنايعي هيكتبلك السعر بعد ما يشوف الشغل، وانت تقرر. | The visit is free. The craftsman writes you a price after seeing the job, and you decide. |
| `send` | اطلب الصنايعي | Request craftsman |

### المتابعة (`service`)

| key | عربي | English |
|---|---|---|
| `head.pending` | بندور على صنايعي | Finding a craftsman |
| `head.pendingBody` | أول صنايعي فاضي قريب منك هيقبل طلبك. | The first free craftsman near you will take your request. |
| `head.slow` | بندور... ممكن ياخد شوية | Still looking... this may take a while |
| `head.slowBody` | لسه محدش قبل. هنفضل ندور، وهتشوفه هنا أول ما حد يقبل. | Nobody has accepted yet. We’ll keep looking, and it shows here as soon as somebody does. |
| `head.again` | بندوّر على صنايعي تاني | Finding another craftsman |
| `head.againBody` | اللي قبل طلبك مش هيقدر ييجي. طلبك زي ما هو، وهتشوف هنا أول ما حد يقبل. | The one who accepted can’t come. Your request stands, and it shows here as soon as somebody accepts. |
| `head.coming` | جاي لك {{when}} | Coming {{when}} |
| `head.comingNow` | جاي لك دلوقتي | Coming now |
| `head.comingBody` | هيتصل بيك قبل ما ييجي. | They’ll call you before they come. |
| `head.completed` | الشغل خلص | The job is done |
| `head.completedBody` | شكرًا إنك طلبت من لفه. | Thanks for using Laffa. |
| `head.declined` | رفضت عرض السعر | You declined the price |
| `head.declinedBody` | الطلب اتقفل، ومش هتدفع حاجة. | The request is closed, and you pay nothing. |
| `head.cancelled` | الطلب اتلغى | Request cancelled |
| `head.cancelledByMe` | لغيت الطلب. تقدر تطلب تاني في أي وقت. | You cancelled the request. You can ask again any time. |
| `head.cancelledByLaffa` | لفه لغت الطلب، ومش هتدفع حاجة. كلّم خدمة العملاء لو محتاج تعرف السبب. | Laffa cancelled the request, and you pay nothing. Contact support to find out why. |
| `step.search` | بندور على صنايعي | Finding a craftsman |
| `step.accepted` | الصنايعي قبل | Craftsman accepted |
| `step.quote` | عرض السعر | Price quote |
| `step.work` | الشغل شغال | Work in progress |
| `step.done` | خلص | Done |
| `quote.title` | عرض السعر | Price quote |
| `quote.wrote` | الصنايعي كتب: | The craftsman wrote: |
| `quote.was` | كان {{price}}، والصنايعي عدّله | Was {{price}}, changed by the craftsman |
| `quote.free` | لو رفضت، مش هتدفع حاجة. | If you say no, you pay nothing. |
| `quote.yes` | موافق، ابدأ | OK, start |
| `quote.no` | لأ، شكرًا | No, thanks |
| `quote.yesTitle` | توافق على {{price}}؟ | Agree to {{price}}? |
| `quote.yesBody` | الصنايعي هيبدأ الشغل، والسعر مش هيتغيّر بعد كده. هتدفعله كاش لما يخلص. | The craftsman starts, and the price no longer changes. You pay cash when the job is done. |
| `quote.yesConfirm` | أيوه، ابدأ | Yes, start |
| `quote.noTitle` | ترفض السعر؟ | Decline the price? |
| `quote.noBody` | الطلب هيتقفل ومش هتدفع حاجة، والمعاينة ببلاش. | The request closes and you pay nothing. The visit is free. |
| `quote.noConfirm` | أيوه، ارفض | Yes, decline |
| `quote.changedTitle` | السعر اتغيّر | The price changed |
| `quote.changedBody` | كان {{before}}، وبقى {{price}}. متوافقش غير لو مناسبك. | It was {{before}} and is now {{price}}. Agree only if it suits you. |
| `quote.changedConfirm` | موافق على {{price}} | Agree to {{price}} |
| `agreed` | السعر المتفق عليه | Agreed price |
| `pay` | ادفع {{price}} كاش للصنايعي | Pay {{price}} cash to the craftsman |
| `details` | تفاصيل الطلب | Request details |
| `call` | اتصل بالصنايعي | Call the craftsman |
| `readReviews` | اقرا التقييمات | Read reviews |
| `cancel` | الغي الطلب | Cancel request |
| `cancelTitle` | تلغي الطلب؟ | Cancel the request? |
| `cancelBody` | هنوقف البحث، ومش هتدفع حاجة. | We’ll stop looking, and you pay nothing. |
| `cancelBodyAccepted` | هنقول للصنايعي إنك لغيت. تقدر تلغي لحد ما يكتب السعر. | We’ll tell the craftsman. You can cancel until they write a price. |
| `cancelled` | الطلب اتلغى. | Request cancelled. |
| `another` | اطلب صنايعي تاني | Request another craftsman |

### "طلباتي" (`orders.craft`)

| key | عربي | English |
|---|---|---|
| `pending` | بندور على حد | Finding someone |
| `accepted` | جاي لك | Coming |
| `quoted` | فيه عرض سعر | Price quote |
| `approved` | الشغل شغال | In progress |
| `completed` | خلص | Done |
| `rejected_after_quote` | رفضت السعر | Declined |
| `cancelled` | اتلغى | Cancelled |

### التقييم والشكوى (`review`، و`complaint`)

| key | عربي | English |
|---|---|---|
| `review.craftTitle` | قيّم الصنايعي | Rate the craftsman |
| `review.craftBody` | رأيك بيساعد غيرك. | Your feedback helps others. |
| `review.craftReply` | رد الصنايعي | Reply from the craftsman |
| `review.craftComment` | اكتب رأيك في الشغل (اختياري) | Tell others about the job (optional) |
| `complaint.craftAsk` | فيه مشكلة في الشغل؟ | Problem with the job? |
| `complaint.overcharged` | طلب فلوس زيادة | Asked for more money |
| `complaint.craftQuality` | جودة الشغل | Quality of the work |
| `complaint.craftPrivacy` | الكلام والصور بيوصلوا للفه بس، مش للصنايعي. | Only Laffa sees this, not the craftsman. |

## موقع الشركاء (`apps/partners`)

### الصنايعي (`craftsman`)

**القايمة ومتاح (`nav`، و`shift`)**

| key | عربي | English |
|---|---|---|
| `nav.requests` | الطلبات | Requests |
| `nav.wallet` | المحفظة | Wallet |
| `nav.reviews` | التقييمات | Reviews |
| `nav.account` | حسابي | Account |
| `nav.mine` (عدد) | معاك {{count}} طلبات | You have {{count}} requests |
| `shift.offHint` | مفيش طلبات هتظهرلك لحد ما تبدأ. وهنشغّل صوت التنبيه معاها. | You won’t see requests until you start. We’ll turn on the alert sound too. |
| `shift.start` | ابدأ استقبال الطلبات | Start receiving requests |
| `shift.onHint` | هتسمع صوت مع كل طلب جديد. سيب الصفحة مفتوحة. | You’ll hear a sound with each new request. Keep this page open. |
| `shift.silent` | بس الصوت مقفول، فممكن طلب يفوتك. | But the sound is off, so you may miss a request. |
| `shift.switch` | متاح للطلبات | Available for requests |
| `shift.live` | متاح، وبتستقبل الطلبات | Available and receiving requests |
| `shift.offline` | ممكن طلب يفوتك. بنحاول نوصل تاني. | You may miss a request. We’re trying to reconnect. |
| `shift.offlineHint` | أول ما النت يرجع هتسمع الجديد. | You’ll hear new requests once you’re connected. |
| `assigned` | لفه سندتلك طلب {{number}} | Laffa gave you request {{number}} |

**المتاحة (`offers`)**

| key | عربي | English |
|---|---|---|
| `tabs.available` | متاحة | Available |
| `tabs.mine` | معايا | Mine |
| `tabs.done` | خلصت | Finished |
| `accept` | اقبل الطلب | Accept request |
| `askTitle` | تاخد الطلب ده؟ | Take this request? |
| `askBody` | هتروح {{zone}} {{when}}. بعد ما تقبل هيظهرلك اسم العميل ورقمه وعنوانه. | You’ll go to {{zone}}, {{when}}. After you accept, you see the customer’s name, phone and address. |
| `askBodyNow` | هتروح {{zone}} دلوقتي. بعد ما تقبل هيظهرلك اسم العميل ورقمه وعنوانه. | You’ll go to {{zone}} now. After you accept, you see the customer’s name, phone and address. |
| `askWarning` | المعاينة ببلاش. ولو مش هتقدر تروح لازم تكلّم خدمة العملاء. | The visit is free. If you can’t go, you have to call customer service. |
| `askConfirm` | أيوه، هاخده | Yes, I’ll take it |
| `accepted` | طلب {{number}} بقى معاك. | Request {{number}} is yours. |
| `onlyScheduled` | معاك طلب "دلوقتي" مفتوح، فبيظهرلك المواعيد بس لحد ما تخلصه. | You have an open “now” request, so only scheduled ones show until you finish it. |
| `empty` | مفيش طلبات متاحة | No requests available |
| `emptyHint` | أول ما حد في {{center}} يطلب {{trades}}، هتسمع الصوت وهيظهر هنا. | When somebody in {{center}} asks for {{trades}}, you’ll hear the sound and see it here. |
| `expired` | اشتراكك واقف | Your subscription has stopped |
| `expiredHint` | الاشتراك {{price}} في الشهر. اشحن محفظتك والطلبات هترجع تظهرلك. | It’s {{price}} a month. Add money and requests show up again. |

**الطلب (`job`)**

| key | عربي | English |
|---|---|---|
| `state.accepted` | روح عاين | Go and see |
| `state.quoted` | مستني العميل | Waiting for the customer |
| `state.approved` | الشغل شغال | In progress |
| `state.completed` | خلص | Done |
| `state.rejected_after_quote` | رفض السعر | Declined |
| `state.cancelledByCustomer` | العميل لغى | Customer cancelled |
| `state.cancelledByLaffa` | لفه لغت | Laffa cancelled |
| `step.visit` | 1. عاين | 1. Visit |
| `step.price` | 2. السعر | 2. Price |
| `step.work` | 3. الشغل | 3. Work |
| `customer` | العميل | Customer |
| `landmark` | علامة مميزة: {{landmark}} | Landmark: {{landmark}} |
| `problem` | المشكلة | The problem |
| `photo` | صورة {{number}} للمشكلة | Photo {{number}} of the problem |
| `zone` | المنطقة | Area |
| `when` | الميعاد | When |
| `price` | السعر | Price |
| `write` | اكتب السعر | Write the price |
| `writeTitle` | السعر كام؟ | What’s the price? |
| `writePrice` | الشغل كله بكام؟ | How much for the whole job? |
| `writeWork` | هتعمل إيه؟ والخامات على مين؟ | What will you do, and who pays for parts? |
| `writeWorkHint` | العميل بيوافق على السعر والكلام ده مع بعض. | The customer agrees to the price and this text together. |
| `send` | ابعت السعر {{price}} | Send {{price}} |
| `sent` | السعر وصل للعميل. | The customer has the price. |
| `waitingTitle` | السعر عند العميل | The customer has the price |
| `waitingBody` | متبدأش الشغل قبل ما يوافق من عنده. هتسمع صوت أول ما يرد. | Don’t start before they agree on their phone. You’ll hear a sound when they answer. |
| `written` | السعر اللي كتبته | The price you wrote |
| `change` | عدّل السعر | Change price |
| `collect` | هتحصّل من العميل | Collect from the customer |
| `collectHint` | كاش بعد ما تخلص | In cash when you finish |
| `collectNow` | حصّل من العميل | Collect from the customer |
| `collectNowHint` | كاش، ولفه مبتاخدش منها حاجة | In cash. Laffa takes nothing from it |
| `collected` | حصّلت | Collected |
| `finish` | خلصت الشغل | I’m finished |
| `finishTitle` | خلصت الشغل؟ | Is the job finished? |
| `finishBody` | العميل هيتقاله يدفعلك {{price}} كاش. ورقمه وعنوانه هيختفوا من عندك. | The customer is told to pay you {{price}} in cash. Their phone and address go away. |
| `finishYes` | أيوه، خلصت | Yes, finished |
| `finishNo` | لسه | Not yet |
| `cant` | مش هقدر أروح | I can’t go |
| `cantTitle` | مش هتقدر تروح؟ | Can’t go? |
| `cantBody` | كلّم خدمة العملاء بدري، وهما يدّوا الطلب لحد تاني. ده ينفع قبل ما تكتب السعر بس. | Call customer service early, and they’ll give the request to somebody else. Only before you write a price. |
| `declinedTitle` | العميل رفض السعر | The customer declined the price |
| `declinedBody` | الطلب اتقفل. المعاينة ببلاش، فمتاخدش منه حاجة. | The request is closed. The visit is free, so don’t charge for it. |
| `cancelledTitle` | العميل لغى الطلب | The customer cancelled |
| `cancelledBody` | متروحش. الفترة دي فضيت عندك. | Don’t go. That time is free again. |
| `cancelledByLaffaTitle` | لفه لغت الطلب | Laffa cancelled the request |
| `cancelledByLaffaBody` | متروحش. كلّم خدمة العملاء لو محتاج تعرف السبب. | Don’t go. Call customer service to find out why. |
| `ended` | اسم العميل ورقمه وعنوانه بيختفوا لما الطلب يخلص. | The customer’s name, phone and address go away when a request ends. |
| `emptyMine` | مفيش طلبات معاك | You have no requests |
| `emptyDone` | لسه مفيش طلبات خلصت | No finished requests yet |
| `gone` | الطلب ده مبقاش معاك. | This request isn’t with you any more. |
| `pick` | اختار طلب من القايمة | Choose a request from the list |

**المشكلة (`report`)**

| key | عربي | English |
|---|---|---|
| `ask` | فيه مشكلة مع العميل؟ | Problem with the customer? |
| `kind` | إيه اللي حصل؟ | What happened? |
| `not_paid` | مدفعش | Didn’t pay |
| `no_show` | مكانش موجود | Wasn’t there |
| `other` | حاجة تانية | Something else |
| `send` | ابعت للفه | Send to Laffa |
| `sent` | وصلتنا. هنرد عليك هنا. | We got it. We’ll answer you here. |

**الاشتراك (`subscription`)**

| key | عربي | English |
|---|---|---|
| `title` | الاشتراك | Subscription |
| `free` | مجاني | Free |
| `running` | شغال | Running |
| `stopped` | واقف | Stopped |
| `freeUntil` | مجاني لحد {{date}}. بعدها {{price}} كل شهر. | Free until {{date}}. Then {{price}} each month. |
| `runningUntil` | شغال لحد {{date}}. بعدها {{price}} كل شهر. | Running until {{date}}. Then {{price}} each month. |
| `endsOn` | شغال لحد {{date}}، وبعدها هيقف. | Running until {{date}}, then it stops. |
| `stoppedSince` | واقف من {{date}}، ومفيش طلبات بتظهرلك. | Stopped since {{date}}. No requests show up. |
| `stoppedHint` | أول ما شحنتك تتقبل هيتجدد لوحده، والشهر يبدأ من يومها. | It renews by itself once your money is approved, and the month starts that day. |
| `noPrice` | مجاني لحد ما لفه تحدد سعر الاشتراك. هيبقى قدامك أسبوع من يومها. | Free until Laffa sets the price. You’ll have a week from that day. |
| `renewal` | التجديد الأوتوماتيك | Automatic renewal |
| `renewalOn` | بيتخصم من محفظتك كل شهر. | Taken from your wallet each month. |
| `renewalOff` | واقف. مش هيتخصم منك حاجة. | Off. Nothing will be taken. |
| `offTitle` | توقّف التجديد؟ | Turn off renewal? |
| `offBody` | اشتراكك هيفضل شغال لحد {{date}}، وبعدها الطلبات مش هتظهرلك. | Your subscription runs until {{date}}. After that, no requests show up. |
| `offConfirm` | أيوه، وقّفه | Yes, turn it off |
| `payTitle` | تجدد اشتراكك دلوقتي؟ | Renew now? |
| `payBody` | هيتخصم {{price}} من محفظتك على طول، والشهر يبدأ من النهارده. | {{price}} is taken from your wallet right away, and the month starts today. |
| `payConfirm` | أيوه، جدده | Yes, renew |
| `priceChanged` | سعر الاشتراك اتغيّر. شوف السعر الجديد. | The subscription price has changed. See the new one. |
| `renewsSoon` (عدد) | اشتراكك هيتجدد بعد {{count}} أيام | Your subscription renews in {{count}} days |
| `renewsSoonBody` | هيتخصم {{price}} من محفظتك يوم {{date}}. | {{price}} is taken from your wallet on {{date}}. |
| `stopsSoon` (عدد) | اشتراكك هيقف بعد {{count}} أيام | Your subscription stops in {{count}} days |
| `stopsSoonBody` | رصيدك ناقص {{amount}}. اشحن قبل {{date}} عشان الطلبات متقفش. | You’re {{amount}} short. Add money before {{date}} to keep getting requests. |
| `covers` (عدد) | يكفي {{count}} شهور. | Enough for {{count}} months. |
| `short` | ناقص {{amount}} عشان الاشتراك يتجدد. | {{amount}} short of one month. |
| `noNeed` | مش محتاج تشحن دلوقتي. | No need to add money now. |

**حسابي (`account`)**

| key | عربي | English |
|---|---|---|
| `photoHint` | دي الصورة والاسم اللي العميل بيشوفهم | The photo and name customers see |
| `trades` | الصنايع | Trades |
| `subscription` | الاشتراك | Subscription |
| `fixed` | لو محتاج تغيّر صنايعك أو المركز أو اسمك، كلّم خدمة العملاء. | To change your trades, center or name, call customer service. |

### التقييمات (`reviews`)، للصنايعي والمحل والأدمن

| key | عربي | English |
|---|---|---|
| `title` | التقييمات | Reviews |
| `empty` | لسه مفيش تقييمات | No reviews yet |
| `emptyBody` | أول ما عميل يقيّمك هتلاقيه هنا. | They show up here once a customer rates you. |
| `reply` | ردّ | Reply |
| `yourReply` | ردك | Your reply |
| `theReply` | الرد | Reply |
| `replyTitle` | ردك على {{name}} | Your reply to {{name}} |
| `replyHint` | العملاء هيقروه تحت التعليق. بترد مرة واحدة ومبيتغيرش. | Customers read it under the comment. You reply once and it can’t be changed. |
| `send` | ابعت الرد | Send reply |
| `sent` | ردك اتبعت. | Reply sent. |
| `hidden` | مخفي | Hidden |
| `hiddenHint` | لفه خفت التعليق ده. النجوم لسه محسوبة. | Laffa hid this comment. Its stars still count. |
| `hide` | اخفي التعليق | Hide comment |
| `hideTitle` | تخفي التعليق ده؟ | Hide this comment? |
| `hideBody` | محدش من العملاء هيشوفه، والنجوم هتفضل محسوبة في المتوسط. وتقدر ترجّعه. | No customer sees it. Its stars still count in the average. You can bring it back. |
| `hideConfirm` | أيوه، اخفيه | Yes, hide it |
| `show` | رجّعه | Show again |

### الأدمن: الطلبات (`admin.craft`)

| key | عربي | English |
|---|---|---|
| `noCraftsman` (عدد) | محدش قبل من {{count}} دقايق | No craftsman for {{count}} min |
| `timePassed` | الميعاد عدّى | Time passed |
| `stillOpen` | مفتوح من {{day}} | Open since {{day}} |
| `noCraftsmanHint` | كلّم صنايعي واسنده ليه. | Call a craftsman and assign it. |
| `timePassedHint` | الميعاد عدّى ومحدش قبل، فمبقاش بيظهر للصنايعية. كلّم العميل، واسنده أو الغيه. | The time passed, so craftsmen no longer see it. Call the customer, then assign or cancel it. |
| `stillOpenHint` | اليوم خلص والطلب لسه مفتوح. كلّم الطرفين، ولو الشغل خلص اقفله إنت. | The day is over and the request is still open. Call both, and close it yourself if the job is done. |
| `quotedHint` | بعد ما السعر اتكتب، الطلب مينفعش يرجع لصنايعي تاني. يا العميل يرد، يا تلغيه. | After a price, it can’t go to another craftsman. The customer answers, or you cancel it. |
| `state.pending` | مستني صنايعي | Waiting for a craftsman |
| `state.accepted` | مع الصنايعي | With a craftsman |
| `state.quoted` | عرض سعر | Price quote |
| `state.approved` | الشغل شغال | In progress |
| `state.completed` | خلص | Done |
| `state.rejected_after_quote` | رفض السعر | Declined |
| `state.cancelled` | اتلغى | Cancelled |
| `craftsman` | الصنايعي | Craftsman |
| `cancelledBefore` (عدد) | لغى بعد القبول {{count}} مرات | Cancelled {{count}} times after accepting |
| `priceWas` | كان {{price}}، واتعدّل {{time}} | Was {{price}}, changed {{time}} |
| `money` | الفلوس | Money |
| `before` | كان قبل التعديل | Before the change |
| `work` | الشغل | The work |
| `event.pending` | العميل طلب | The customer asked |
| `event.claimed` | {{craftsman}} قبل | {{craftsman}} accepted |
| `event.assigned` | لفه سندته لـ {{craftsman}} | Laffa assigned it to {{craftsman}} |
| `event.released` | لفه رجّعته من {{craftsman}} | Laffa took it back from {{craftsman}} |
| `event.quoted` | عرض سعر {{price}} | Price {{price}} |
| `event.requoted` | عدّله لـ {{price}} | Changed to {{price}} |
| `event.approved` | العميل وافق | The customer agreed |
| `event.declined` | العميل رفض السعر | The customer declined |
| `event.completed` | الشغل خلص | Job done |
| `assign` | اسنده لصنايعي | Assign a craftsman |
| `assignBody` | كلّم الصنايعي الأول. الطلب هيظهرله على طول باسم العميل ورقمه. | Call them first. They see the request at once, with the customer’s name and phone. |
| `assignConfirm` | اسند الطلب | Assign request |
| `assigned` | الطلب بقى مع {{craftsman}}. | {{craftsman}} has the request now. |
| `free` | متاح، ومفيش معاه طلبات | Available, no requests |
| `hasNow` | متاح، ومعاه طلب "دلوقتي" | Available, has a “now” request |
| `off` | مش متاح | Not available |
| `assignHint` | اللي اشتراكه خلص، أو معاه ميعاد في نفس الفترة، مش بيظهر هنا. | Those whose subscription stopped, or who have a visit at that time, aren’t listed. |
| `noCraftsmen` | مفيش صنايعي ينفع للطلب ده. | No craftsman can take this request. |
| `release` | رجّعه للصنايعية | Give it back to the craftsmen |
| `releaseTitle` | تاخد الطلب من {{craftsman}}؟ | Take the request from {{craftsman}}? |
| `releaseBody` | هيختفي من عنده، وهيظهر لكل الصنايعية المتاحين. | It disappears for them and shows up for every available craftsman. |
| `released` | الطلب رجع للصنايعية. | The request is back with the craftsmen. |
| `move` | انقله لصنايعي تاني | Move it to another craftsman |
| `finish` | الشغل خلص | The job is done |
| `finishTitle` | الشغل خلص فعلًا؟ | Is the job really done? |
| `finishBody` | العميل هيتقاله يدفع {{price}} كاش ويقدر يقيّم. وهيتسجل إن لفه هي اللي قفلته. | The customer is told to pay {{price}} in cash and can rate. It’s recorded that Laffa closed it. |
| `finishConfirm` | أيوه، خلص | Yes, done |
| `cancelBody` | الطرفين هيتقالهم إن لفه لغت الطلب. السبب بيشوفه الأدمن بس. | Both sides are told that Laffa cancelled. Only admins see the reason. |
| `reasons.noCraftsman` | مفيش صنايعي متاح | No craftsman is available |
| `reasons.noAnswer` | الصنايعي مبيردش | The craftsman doesn’t answer |

`admin.orders.search` بيبقى "دوّر برقم الأوردر أو الطلب" / "Search by order or request number".

### الأدمن: الاشتراكات (`admin.subscriptions`)

| key | عربي | English |
|---|---|---|
| `title` | الاشتراكات | Subscriptions |
| `waiting` (عدد) | {{count}} اشتراكات محتاجة متابعة | {{count}} subscriptions to follow up |
| `tabs.follow` | محتاجة متابعة | Follow up |
| `tabs.running` | شغالة | Running |
| `tabs.free` | مجانية | Free |
| `tabs.stopped` | واقفة | Stopped |
| `endsIn` (عدد) | بيخلص بعد {{count}} أيام | Ends in {{count}} days |
| `stoppedOn` | وقف {{day}} | Stopped {{day}} |
| `noPriceYet` | مجاني، مستني السعر | Free, no price yet |
| `has` | {{trades}} · رصيده {{amount}} | {{trades}} · has {{amount}} |
| `short` | رصيده ناقص {{amount}}، فهيقف يوم {{date}} لو مشحنش. | {{amount}} short, so it stops on {{date}} without more money. |
| `off` | هو اللي وقّف التجديد، فمش هيتخصم منه حاجة لحد ما يرجّعه. | They turned renewal off, so nothing is taken until they turn it on. |
| `until` | شغال لحد | Running until |
| `since` | واقف من | Stopped since |
| `pays` | بيدفع في الشهر | Pays each month |
| `balance` | رصيده | Balance |
| `renewal` | التجديد الأوتوماتيك | Automatic renewal |
| `on` / `isOff` | شغال / مقفول | On / Off |
| `periods` | الفترات | Periods |
| `period.free` | مجاني | Free |
| `period.extended` | مدّها {{name}} | Extended by {{name}} |
| `registration` | صفحته في التسجيلات | Their registration |
| `extend` | مدّ الاشتراك | Extend |
| `extendTitle` | تمدّه لحد إمتى؟ | Extend until when? |
| `extendBody` | مش هيتخصم منه حاجة، والتجديد بيبدأ من بعد التاريخ ده. | Nothing is taken from them, and renewal starts after this date. |
| `lastDay` | آخر يوم | Last day |
| `extendConfirm` | مدّ لحد {{date}} | Extend to {{date}} |
| `extended` | الاشتراك اتمد لحد {{date}}. | Extended to {{date}}. |
| `setPrice` | حدد سعر الاشتراك | Set the subscription price |
| `setPriceBody` (عدد) | فيه {{count}} صنايعية فترتهم المجانية خلصت أو بتخلص. بيكمّلوا مجانًا لحد ما تحدد السعر، وبعدها قدامهم أسبوع. | The free period of {{count}} craftsmen is over or about to end. They go on for free until you set a price, and then have a week. |
| `openSettings` | افتح الإعدادات | Open settings |
| `empty` | مفيش حد هنا | Nobody is here |
| `pick` | اختار اشتراك من القايمة. | Choose a subscription from the list. |

`admin.nav.subscriptions`: الاشتراكات / Subscriptions. و`admin.settings.money.subscriptionHint`: "أول ما تحدده، اللي فترتهم المجانية خلصت قدامهم أسبوع قبل أول خصم. ولو غيّرته، بيمشي من التجديد الجاي." / "Once you set it, those whose free period is over have a week before the first payment. A change counts from the next renewal."

### الأدمن: صفحة الصنايعي والشكاوى والعميل

| key | عربي | English |
|---|---|---|
| `admin.partners.details` | بياناته | Details |
| `admin.partners.terms.trades` | الصنايع | Trades |
| `admin.partners.terms.tradesHint` | الطلب اللي معاه دلوقتي بيكمّل عادي. | A request they already have goes on. |
| `admin.partners.subscription` | الاشتراك | Subscription |
| `admin.partners.complaints` | شكاوى عليه | Complaints about them |
| `admin.partners.jobs` | شغلانات خلصت | Finished jobs |
| `admin.complaints.kind.overcharged` | طلب فلوس زيادة | Asked for more money |
| `admin.complaints.kind.not_paid` | العميل مدفعش | The customer didn’t pay |
| `admin.complaints.kind.no_show` | العميل مكانش موجود | The customer wasn’t there |
| `admin.complaints.answerCraftsman` | الرد، والصنايعي هيقراه | Answer. The craftsman reads it |
| `admin.complaints.noMoney` | الدفع كاش بره لفه، فالرد من غير فلوس. | It was paid in cash outside Laffa, so the answer has no money. |
| `admin.complaints.openRequest` | افتح الطلب | Open request |
| `admin.complaints.before` (عدد) | {{count}} شكاوى قبل كده | {{count}} complaints before |
| `admin.customer.jobs` | طلبات صنايعية خلصت | Finished craft requests |
| `admin.customer.cancelledJobs` | لغى بعد القبول | Cancelled after accepting |

### المحل

| key | عربي | English |
|---|---|---|
| `merchant.store.reviews` | التقييمات | Reviews |
| `merchant.store.rating` | {{rating}} من {{count}} | {{rating}} from {{count}} |
