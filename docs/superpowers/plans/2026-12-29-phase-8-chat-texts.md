# المرحلة 8، محادثة الروشتة: النصوص الجديدة

التصميم: [2026-12-29-phase-8-chat-design.md](../specs/2026-12-29-phase-8-chat-design.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض. والـ keys اللي جنبها "(عدد)" بتتكتب بكل صيغ العدد، واللي هنا صيغة 3 لـ 10. وأي كلمة موجودة قبل كده (جرّب تاني، رجوع، الأصناف، التوصيل، الإجمالي، مش متوفر، العميل، الصيدلية، المندوب) بتتاخد من مكانها.

## المشترك (`packages/shared/src/i18n`)

### الأخطاء (`errors`)

| key | عربي | English |
|---|---|---|
| `chat_closed` | المحادثة اتقفلت. | This chat is closed. |
| `contact_not_allowed` | مينفعش تبعت أرقام موبايل أو لينكات. | Phone numbers and links can’t be sent. |
| `message_empty` | اكتب رسالة أو ابعت صورة. | Write a message or send a photo. |
| `too_many_messages` | المحادثة وصلت لأقصى عدد رسايل. | This chat has reached its message limit. |

`too_many_photos` موجودة. لو نصها عن 3 صور للروشتة، المحادثة بتستخدم `chat.photosFull`.

### المحادثة عند التلاتة (`chat`)

| key | عربي | English |
|---|---|---|
| `tab` | المحادثة | Chat |
| `details` | التفاصيل | Details |
| `photo` | ابعت صورة | Send a photo |
| `send` | ابعت | Send |
| `photosFull` | بعتّ 3 صور، وده أقصى عدد في المحادثة. | You’ve sent 3 photos, the most a chat allows. |
| `photoOf` | صورة من {{name}} | Photo from {{name}} |
| `blocked` | مينفعش تبعت أرقام موبايل أو لينكات. كمّل هنا، عشان نقدر نساعدك لو حصلت مشكلة. المحاولة اتسجلت عند لفه. | Phone numbers and links can’t be sent. Keep the chat here, so we can help if there’s a problem. Laffa can see this attempt. |
| `closed` | المحادثة اتقفلت. تقدر تقراها في أي وقت. | This chat is closed. You can still read it. |
| `sending` | بتتبعت | Sending |
| `failed` | متبعتتش | Not sent |
| `newMessage` | رسالة جديدة | New message |
| `unread` (عدد) | {{count}} رسايل جديدة | {{count}} new messages |
| `quote` | عرض السعر | Price quote |
| `validUntil` | ساري لحد {{time}} | Valid until {{time}} |
| `ready` (عدد) | بيجهز في {{count}} دقايق. اتبعت {{time}} | Ready in {{count}} minutes. Sent {{time}} |
| `replaced` | اتغيّر | Replaced |
| `oldQuote` | عرض {{time}} | Quote, {{time}} |
| `delivered` | الأوردر اتسلم، {{time}} | Delivered, {{time}} |
| `orderClosed` | الأوردر اتقفل، {{time}} | Order closed, {{time}} |

## موقع العميل (`apps/web`)

### `rx.chat`

| key | عربي | English |
|---|---|---|
| `write` | اكتب للصيدلية | Message the pharmacy |
| `about` | الكلام بينك وبين الصيدلية. لفه تقدر تراجعه لو حصلت مشكلة. | This is between you and the pharmacy. Laffa can review it if there’s a problem. |
| `reviewingBody` | هترد عليك هنا وتبعتلك السعر. | They’ll reply here and send you the price. |
| `talking` | الصيدلية بتكلمك | The pharmacy is talking to you |
| `talkingBody` | السعر النهائي هيجيلك في عرض هنا. | The final price comes in a quote here. |
| `accept` | وافق على العرض | Accept quote |
| `confirm` | أكّد الطلب | Confirm your order |
| `place` | أكّد الطلب، {{price}} | Place order, {{price}} |
| `cash` | هتدفع للمندوب كاش وهو بيسلّمك. | You pay the courier in cash when they deliver. |
| `noTitle` | مش عايز العرض ده؟ | Don’t want this quote? |
| `noBody` | لو عايز تغيّر صنف أو كمية، اكتب للصيدلية وهتبعتلك عرض جديد. لو قفلت الطلب، المحادثة هتتقفل. | To change an item or a quantity, message the pharmacy and they’ll send a new quote. If you close the request, the chat closes too. |
| `noClose` | اقفل الطلب | Close the request |
| `accepted` | وافقت عليه | You accepted |
| `acceptedAt` | وافقت على العرض، {{time}} | You accepted the quote, {{time}} |
| `deliveredBody` | التقييم والمشاكل في "التفاصيل" | Rate it or report a problem in “Details” |
| `abandoned` | المحادثة اتقفلت | The chat was closed |
| `abandonedBody` | المحادثة وقفت من غير عرض سعر. ابعت الروشتة تاني لو لسه محتاجها. | The chat stopped without a quote. Send the prescription again if you still need it. |
| `quoteOver` | خلصت مدته | Expired |
| `quoteOverHint` | اكتب للصيدلية تبعتلك عرض جديد. | Ask the pharmacy for a new quote. |

"مش عايز" (`rx.follow.decline`) موجودة. و`rx.follow.declineTitle` و`declineBody` و`declineYes` بيتشالوا.

### المراحل والقايمة

| key | عربي | English |
|---|---|---|
| `rx.step.quoted` | الصيدلية بعتت عرض السعر | The pharmacy sent a quote |
| `rx.step.waiting` | عرض السعر مستني ردك | The quote is waiting for you |
| `rx.step.abandoned` | المحادثة اتقفلت | The chat was closed |
| `orders.rx.quoted` (بيتغير) | عرض مستني ردك | Quote waiting |
| `orders.rx.abandoned` | المحادثة اتقفلت | Chat closed |

## موقع الشركاء (`apps/partners`)

### الصيدلية (`merchant.rx.chat`)

| key | عربي | English |
|---|---|---|
| `write` | اكتب للعميل | Message the customer |
| `about` | الكلام بينك وبين العميل. لفه تقدر تراجعه. | This is between you and the customer. Laffa can review it. |
| `wait` | متجهزش حاجة قبل ما العميل يوافق. | Don’t prepare anything until the customer accepts. |
| `accepted` | العميل وافق | Accepted |
| `acceptedAt` | العميل وافق على العرض، {{time}} | The customer accepted the quote, {{time}} |
| `sentPhoto` | بعت صورة | Sent a photo |
| `abandoned` | وقفت من غير عرض | Stopped, no quote |
| `whileWriting` | العميل كتب رسالة جديدة | The customer sent a new message |

`merchant.rx.customerNote` بتفضل للعروض القديمة. و`merchant.rx.waiting` بتتشال، مكانها `wait` والوقت على الكارت.

### الأدمن (`admin.rx`)

| key | عربي | English |
|---|---|---|
| `late` (عدد) | العميل مستني رد من {{count}} دقايق | Customer waiting for {{count}} min |
| `lateHint` | كلّم الصيدلية. | Call the pharmacy. |
| `stalled` (عدد) | المحادثة واقفة من {{count}} دقايق من غير عرض | No quote, and quiet for {{count}} min |
| `stalledHint` | شوف آخر رسالة، وكلّم اللي عليه الرد. | Check the last message, and call whoever should reply. |
| `readOnly` | بتقرا بس. لو محتاج تتدخل، كلّم الطرفين بالتليفون. | You can only read. To step in, call either side. |
| `blocked.pharmacy` | الصيدلية حاولت تبعت رقم أو لينك، {{time}} | The pharmacy tried to send a number or link, {{time}} |
| `blocked.customer` | العميل حاول يبعت رقم أو لينك، {{time}} | The customer tried to send a number or link, {{time}} |
| `blocked.note` | الرسالة متبعتتش. | It wasn’t sent. |
| `event.firstReply` | أول رد من الصيدلية | The pharmacy’s first reply |
| `event.quotedAgain` | عرض معدّل، {{price}} | New quote, {{price}} |
| `event.abandoned` | المحادثة وقفت من غير عرض واتقفلت | The chat stopped without a quote, and closed |
| `notOrder` | مبقاش أوردر | No order |

`admin.rx.noAnswer` و`noAnswerHint` بيتشالوا، مكانهم `late` و`lateHint`.

### الأوردر الكامل (`admin.orders.feedback`)

| key | عربي | English |
|---|---|---|
| `title` | التقييم والشكوى | Rating and complaint |
| `complaint` | الشكوى | Complaint |
| `none` | مفيش | None |
| `openComplaint` | افتح الشكوى | Open complaint |

### أرقام الصيدلية (`admin.partners.chats`)

| key | عربي | English |
|---|---|---|
| `details` | بياناته | Details |
| `tab` | محادثات الروشتة | Prescription chats |
| `total` | محادثات | Chats |
| `orders` | بقت أوردر | Became orders |
| `firstReply` | متوسط أول رد | Average first reply |
| `firstReplyValue` (عدد) | {{count}} دقايق | {{count}} min |
| `attempts` | محاولات رقم أو لينك | Number or link attempts |
| `hint` | آخر 30 يوم. النسبة القليلة علامة تراجعها، مش دليل: ممكن الأدوية مش متوفرة. | Last 30 days. A low share is a reason to look, not proof: the medicines may be out of stock. |
| `filter.all` | الكل {{count}} | All {{count}} |
| `filter.orders` | بقت أوردر {{count}} | Orders {{count}} |
| `filter.none` | مبقتش أوردر {{count}} | No order {{count}} |
| `filter.attempts` | فيها محاولة {{count}} | With attempts {{count}} |
| `tried.pharmacy` | الصيدلية حاولت تبعت رقم | Pharmacy tried a number |
| `tried.customer` | العميل حاول يبعت رقم | Customer tried a number |
| `empty` | مفيش محادثات في آخر 30 يوم | No chats in the last 30 days |

## اتزوّدت وقت التنفيذ

| key | عربي | English |
|---|---|---|
| `chat.you` | إنت | You |
| `chat.prescription` | الروشتة | Prescription |
| `chat.photoReady` | صورة | Photo |
| `chat.expired` | خلصت مدته | Expired |
| `chat.notAvailable` | مش متوفر: {{name}} | Not available: {{name}} |
| `rx.chat.changed` | الصيدلية عدّلت العرض. راجعه تاني. | The pharmacy changed the quote. Check it again. |
| `rx.chat.address` و`changeAddress` | التوصيل لـ، وتغيير | Deliver to, Change |
| `nav.ordersUnread` (عدد) | طلباتي، {{count}} رسايل جديدة | My orders, {{count}} new messages |
| `admin.rx.total` | الإجمالي | Total |
| `admin.orders.feedback.stars` (عدد) | {{count}} نجوم | {{count}} stars |

`rx.step.quoted` في الجدول فوق اتحط في `rx.step.reviewed` الموجودة. و`admin.rx.notOrder` متستخدمتش، لأن كل صف بيقول حالته بالظبط (العميل رفض العرض، أو العرض خلص...).
