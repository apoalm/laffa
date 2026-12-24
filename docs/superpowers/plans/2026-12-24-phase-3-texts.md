# المرحلة 3: النصوص الجديدة

الخطة: [2026-12-24-phase-3-admin.md](2026-12-24-phase-3-admin.md). دي النصوص بالحرف، والكود ياخدها من هنا. لو عايز تغيّر جملة، ابعت اسم الـ key والبديل.

الكلمات اللي بين `{{ }}` بتتبدل وقت العرض.

## المشترك (`packages/shared/src/i18n`)

### أخطاء (`errors`)

| key | عربي | English |
|---|---|---|
| `not_allowed` | مش مسموحلك تعمل ده. | You’re not allowed to do this. |
| `application_under_review` | بياناتك عندنا وبنراجعها. | We already have your details and are reviewing them. |
| `application_changed` | الطلب ده اتغيّر أو اتراجع قبل كده. افتحه تاني. | This application has changed or was already reviewed. Open it again. |
| `partner_not_found` | الشريك ده مش موجود. | This partner doesn’t exist. |
| `reason_invalid` | اكتب السبب، من 3 لـ 300 حرف. | Write a reason, 3 to 300 letters. |
| `center_not_available` | اختار المركز من القايمة. | Choose a center from the list. |
| `zone_not_available` | اختار المنطقة من القايمة. | Choose an area from the list. |
| `section_not_available` | اختار قسم شغال في المركز ده. | Choose a section that is open in this center. |
| `trades_missing` | اختار صنعة واحدة على الأقل. | Choose at least one trade. |
| `photos_missing` | ارفع الصور المطلوبة. | Upload the required photos. |
| `photo_uploading` | استنى لما الصور ترفع. | Wait until the photos finish uploading. |
| `store_name_invalid` | اكتب اسم المحل، من حرفين لـ 80 حرف. | Enter the store name, 2 to 80 letters. |
| `store_phone_invalid` | اكتب رقم تليفون صح. | Enter a valid phone number. |
| `store_address_invalid` | اكتب العنوان، من 3 لـ 200 حرف. | Enter the address, 3 to 200 letters. |
| `commission_invalid` | اكتب نسبة من 0 لـ 100. | Enter a percentage from 0 to 100. |
| `date_invalid` | اختار تاريخ صح. | Choose a valid date. |
| `date_order_invalid` | تاريخ النهاية لازم يبقى بعد البداية. | The end date must be after the start date. |
| `center_needs_zone` | المركز الشغال لازم يبقى فيه منطقة مفتوحة على الأقل. | An open center needs at least one open area. |
| `text_required` | الخانة دي مطلوبة، لحد 80 حرف. | This field is required, up to 80 letters. |
| `number_invalid` | اكتب رقم صح. | Enter a valid number. |
| `price_invalid` | اكتب مبلغ صح، زي 15 أو 15.50. | Enter a valid amount, like 15 or 15.50. |
| `choice_required` | اختار من القايمة. | Choose from the list. |
| `both_languages` | اكتب النص باللغتين، أو سيب الاتنين فاضيين. | Fill in both languages, or leave both empty. |

`photo_uploading` و`date_order_invalid` و`text_required` و`number_invalid` و`price_invalid` و`choice_required` و`both_languages` من الفورم بس، ومش بتيجي من الداتابيز.

### عام (`common`)

| key | عربي | English |
|---|---|---|
| `save` | احفظ | Save |
| `saved` | اتحفظ. | Saved. |
| `add` | ضيف | Add |
| `edit` | عدّل | Edit |
| `close` | اقفل | Close |
| `remove` | شيل | Remove |
| `loadMore` | هات كمان | Load more |
| `loadFailed` | مقدرناش نحمّل البيانات. | We couldn’t load this. |
| `moveUp` | طلّع {{name}} | Move {{name}} up |
| `moveDown` | نزّل {{name}} | Move {{name}} down |
| `currency` | ج.م | EGP |
| `role.merchant` | تاجر | Merchant |
| `role.driver` | مندوب | Driver |
| `role.craftsman` | صنايعي | Craftsman |

### رفع الصور (`upload`)

| key | عربي | English |
|---|---|---|
| `pick` | صوّرها أو اختارها من الموبايل | Take a photo or choose one |
| `running` | بنرفع الصورة | Uploading the photo |
| `done` | اترفعت | Uploaded |
| `failed` | الرفع وقف. دوس عشان تجرّب تاني | The upload stopped. Tap to try again |
| `cancel` | وقّف رفع {{name}} | Stop uploading {{name}} |
| `remove` | شيل {{name}} | Remove {{name}} |
| `open` | كبّر {{name}} | Enlarge {{name}} |

### الوقت (`ago`)

| key | عربي | English |
|---|---|---|
| `now` | دلوقتي | Just now |
| `minutes` | one: من دقيقة · two: من دقيقتين · few: من {{count}} دقايق · many وother وzero: من {{count}} دقيقة | one: 1 minute ago · other: {{count}} minutes ago |
| `hours` | one: من ساعة · two: من ساعتين · few: من {{count}} ساعات · many وother وzero: من {{count}} ساعة | one: 1 hour ago · other: {{count}} hours ago |
| `days` | one: امبارح · two: من يومين · few: من {{count}} أيام · many وother وzero: من {{count}} يوم | one: Yesterday · other: {{count}} days ago |

أكتر من 6 أيام بيتعرض التاريخ نفسه.

## موقع الشركاء (`apps/partners/src/i18n`)

### الفورم (`application`)

| key | عربي | English |
|---|---|---|
| `title` | بيانات شغلك | Your work details |
| `titleStore` | بيانات محلك | Your store details |
| `subtitle` | بنراجعها قبل ما تبدأ | We review them before you start |
| `trades.title` | صنعتك إيه؟ | What’s your trade? |
| `trades.hint` | اختار صنعة أو أكتر | Choose one or more |
| `center.titleDriver` | هتوصّل فين؟ | Where will you deliver? |
| `center.titleCraftsman` | هتشتغل فين؟ | Where will you work? |
| `center.label` | المركز | Center |
| `center.pick` | اختار المركز | Choose a center |
| `center.none` | لسه مفيش مراكز مفتوحة للتسجيل. كلّم خدمة العملاء. | No centers are open for registration yet. Contact customer support. |
| `store.title` | المحل | The store |
| `store.name` | اسم المحل | Store name |
| `store.section` | القسم | Section |
| `store.sectionPick` | اختار القسم | Choose a section |
| `store.phone` | تليفون المحل | Store phone |
| `place.title` | المكان | Location |
| `place.zone` | المنطقة | Area |
| `place.zonePick` | اختار المنطقة | Choose an area |
| `place.address` | العنوان | Address |
| `place.addressHint` | الشارع وعلامة مميزة | The street and a landmark |
| `later` | اللوجو والمواعيد والأصناف هتضيفهم بعد الموافقة. | You’ll add the logo, opening hours and items after approval. |
| `photos.title` | إثبات شخصيتك | Proof of identity |
| `photos.hintDriver` | الصور دي بيشوفها فريق لفه بس. | Only the Laffa team sees these photos. |
| `photos.hintCraftsman` | صور البطاقة بيشوفها فريق لفه بس. | Only the Laffa team sees your ID card. |
| `photos.front` | وش البطاقة | Front of the ID card |
| `photos.back` | ضهر البطاقة | Back of the ID card |
| `photos.selfie` | صورتك الشخصية | Your photo |
| `photos.selfieDriver` | وشك واضح ومن قدام | Face the camera, in good light |
| `photos.selfieCraftsman` | وشك واضح ومن قدام. العميل هيشوفها لما تقبل طلبه. | Face the camera, in good light. Customers see it when you accept their request. |
| `submit` | ابعت للمراجعة | Send for review |
| `submitAgain` | ابعت تاني | Send again |
| `rejected.title` | محتاجين تصلّح حاجة | Something needs fixing |
| `wrongRole.link` | اخترت شغل غلط؟ | Chose the wrong work? |
| `wrongRole.title` | غيّر شغلك | Change your work |
| `wrongRole.hint` | مينفعش يتغيّر بعد ما تبعت بياناتك. | It can’t change after you send your details. |
| `wrongRole.submit` | غيّر | Change |

`pending.*` زي ما هي. و`rejected.title` القديمة تفضل عنوان الصفحة، و`rejected.body` و`rejected.unchanged` يتشالوا، لأن السبب بقى ظاهر في الفورم.

### القايمة (`admin.nav`)

| key | عربي | English |
|---|---|---|
| `partners` | التسجيلات | Registrations |
| `places` | المكان | Places |
| `sections` | الأقسام والصنايع | Sections and trades |
| `sectionsShort` | الأقسام | Sections |
| `banners` | البانرات | Banners |
| `settings` | الإعدادات | Settings |
| `more` | المزيد | More |
| `waiting` | {{count}} مستنيين | {{count}} waiting |

### التسجيلات (`admin.partners`)

| key | عربي | English |
|---|---|---|
| `tabs.waiting` | مستنية | Waiting |
| `tabs.active` | متوافق عليها | Approved |
| `tabs.rejected` | مرفوضة | Rejected |
| `tabs.suspended` | موقوفة | Suspended |
| `empty.waiting` | مفيش تسجيلات مستنية | No registrations are waiting |
| `empty.waitingBody` | أول ما حد يبعت بياناته هتلاقيه هنا. | New registrations show up here. |
| `empty.other` | مفيش حد هنا | Nobody is here |
| `pick` | اختار تسجيل من القايمة. | Choose a registration from the list. |
| `call` | كلّم {{name}} | Call {{name}} |
| `phone` | الموبايل | Mobile |
| `owner` | صاحب المحل | Store owner |
| `section` | القسم | Section |
| `trades` | الصنعة | Trades |
| `center` | المركز | Center |
| `zone` | المنطقة | Area |
| `address` | العنوان | Address |
| `storePhone` | تليفون المحل | Store phone |
| `submitted` | اتبعت | Sent |
| `freeIfApproved` | لو وافقت، الفترة المجانية لحد | If you approve, free until |
| `photoFront` | وش البطاقة | Front of the ID card |
| `photoBack` | ضهر البطاقة | Back of the ID card |
| `photoSelfie` | الصورة الشخصية | Personal photo |
| `selfiePublic` | العميل هيشوفها بعد الموافقة. | Customers see it after approval. |
| `photoFailed` | الصورة مفتحتش. جرّب تاني | The photo didn’t open. Try again |
| `approve` | وافق | Approve |
| `approved` | وافقت على {{name}}. | You approved {{name}}. |
| `reject` | ارفض | Reject |
| `rejectTitle` | سبب الرفض | Reason for rejecting |
| `rejectHint` | هيظهر لصاحب الحساب، عشان يصلّح ويبعت تاني. | The partner sees it, so they can fix it and send again. |
| `rejectReason` | السبب | Reason |
| `rejectConfirm` | ارفض التسجيل | Reject the registration |
| `rejected` | رفضت {{name}}. | You rejected {{name}}. |
| `rejectedBecause` | سبب الرفض | Rejected because |
| `reasons.idUnclear` | صورة البطاقة مش واضحة. صوّرها تاني في نور كويس. | The ID card photo isn’t clear. Take it again in good light. |
| `reasons.idExpired` | البطاقة منتهية. ابعت صورة بطاقة سارية. | The ID card has expired. Send a valid one. |
| `reasons.selfieUnclear` | الصورة الشخصية مش واضحة. صوّرها تاني ووشك من قدام. | Your photo isn’t clear. Take it again facing the camera. |
| `reasons.addressUnclear` | عنوان المحل مش واضح. اكتب الشارع وعلامة مميزة. | The store address isn’t clear. Add the street and a landmark. |
| `reasons.phoneUnreachable` | رقم المحل مبيردش. اكتب رقم شغال. | Nobody answers the store phone. Enter a working number. |
| `terms.commission` | العمولة الشهرية | Monthly commission |
| `terms.commissionDefault` | الافتراضي، {{percent}}% | Default, {{percent}}% |
| `terms.commissionOwn` | نسبة خاصة بالمحل ده | A rate for this store |
| `terms.commissionValue` | النسبة | Rate |
| `terms.freeUntil` | الفترة المجانية لحد | Free until |
| `terms.freeUntilHint` | لو فاضية، المندوب بيدفع الرسم من أول أوردر. | If empty, the driver pays the fee from the first order. |
| `suspend` | وقّف الحساب | Suspend account |
| `suspendTitle` | توقف {{name}}؟ | Suspend {{name}}? |
| `suspendBody` | مش هيقدر يشتغل، وهيظهرله إن حسابه موقوف ورقم خدمة العملاء. تقدر ترجّعه في أي وقت. | They can’t work, and see that the account is suspended with the support number. You can bring them back at any time. |
| `suspended` | وقّفت {{name}}. | You suspended {{name}}. |
| `restore` | رجّع الحساب | Bring back account |
| `restored` | رجّعت {{name}}. | You brought back {{name}}. |

### المكان (`admin.places`)

| key | عربي | English |
|---|---|---|
| `addGovernorate` | ضيف محافظة | Add governorate |
| `addCenter` | ضيف مركز | Add center |
| `addCenterIn` | ضيف مركز في {{name}} | Add a center in {{name}} |
| `addZone` | ضيف منطقة | Add area |
| `governorate` | محافظة {{name}} | {{name}} governorate |
| `newGovernorate` | محافظة جديدة | New governorate |
| `newCenter` | مركز جديد | New center |
| `newZone` | منطقة جديدة | New area |
| `editGovernorate` | تعديل المحافظة | Edit governorate |
| `editCenter` | تعديل المركز | Edit center |
| `editZone` | تعديل المنطقة | Edit area |
| `nameAr` | الاسم بالعربي | Arabic name |
| `nameEn` | الاسم بالإنجليزي | English name |
| `status.label` | حالة المركز | Center status |
| `status.hidden` | مخفي | Hidden |
| `status.coming_soon` | قريبًا | Coming soon |
| `status.active` | شغال | Open |
| `zones` | المناطق | Areas |
| `sections` | الأقسام | Sections |
| `limits` | الحدود | Limits |
| `zoneCount` | المناطق المفتوحة: {{count}} | Open areas: {{count}} |
| `noZones` | من غير مناطق مفتوحة | No open areas |
| `noZonesWarning` | من غير مناطق مفتوحة، التجار مش هيقدروا يسجلوا هنا. | Without open areas, merchants can’t register here. |
| `zonesEmpty` | لسه مفيش مناطق | No areas yet |
| `zonesEmptyBody` | ضيف المناطق وسعر توصيل كل واحدة. | Add the areas and the delivery fee of each one. |
| `zoneClosed` | مقفولة | Closed |
| `zoneOpen` | {{name}} مفتوحة | {{name}} is open |
| `about` | حوالي {{minutes}} دقيقة | About {{minutes}} min |
| `fee` | سعر التوصيل | Delivery fee |
| `minutes` | مدة التوصيل | Delivery time |
| `minutesHint` | المدة اختيارية. لو فاضية، الوقت مش هيظهر للعميل. | Optional. If empty, customers don’t see a time. |
| `minuteUnit` | دقيقة | min |
| `maxOrder` | أقصى قيمة للأوردر | Largest order value |
| `maxOrderHint` | قيمة الأصناف بس. المندوب بيدفعها من جيبه. | Items only. The driver pays it out of pocket. |
| `maxOpenOrders` | أوردرات مفتوحة لكل مندوب | Open orders for each driver |
| `maxNowJobs` | طلبات "دلوقتي" لكل صنايعي | “Now” requests for each craftsman |
| `sectionOpen` | {{name}} شغال هنا | {{name}} is open here |
| `openTitle` | تفتح {{name}} للعملاء؟ | Open {{name}} to customers? |
| `openBody` | العملاء هيقدروا يتصفحوا ويطلبوا على طول. مناطق مفتوحة: {{zones}}، وأقسام شغالة: {{sections}}. | Customers can browse and order right away. Open areas: {{zones}}. Open sections: {{sections}}. |
| `openConfirm` | افتح المركز | Open center |
| `closeTitle` | تقفل {{name}} للعملاء؟ | Close {{name}} to customers? |
| `closeBody` | العملاء مش هيقدروا يطلبوا منه لحد ما تفتحه تاني. | Customers can’t order here until you open it again. |
| `closeConfirm` | اقفل المركز | Close center |
| `pick` | اختار مركز من القايمة. | Choose a center from the list. |

### الأقسام والصنايع (`admin.sections`)

| key | عربي | English |
|---|---|---|
| `sections` | الأقسام | Sections |
| `trades` | الصنايع | Trades |
| `addSection` | ضيف قسم | Add section |
| `addTrade` | ضيف صنعة | Add trade |
| `newSection` | قسم جديد | New section |
| `newTrade` | صنعة جديدة | New trade |
| `preview` | كده هيظهر في الرئيسية | How it looks on the home page |
| `kind.label` | نوع القسم | Section type |
| `kind.hint` | مبيتغيرش بعد الحفظ. | It can’t change after you save. |
| `kind.products` | منتجات | Products |
| `kind.service` | خدمة | Service |
| `color` | اللون | Color |
| `colors.yellow` / `orange` / `purple` / `teal` / `navy` | أصفر / برتقالي / بنفسجي / تركواز / كحلي | Yellow / Orange / Purple / Teal / Navy |
| `icon` | الأيقونة | Icon |
| `returnable` | المنتجات بترجع للتاجر لو التوصيل فشل | Items go back to the store if delivery fails |
| `returnableHint` | لو مقفول، لفه هي اللي بتعوض المندوب. | If off, Laffa compensates the driver. |
| `visible` | القسم ظاهر | Section is visible |
| `visibleHint` | لو مقفول، بيختفي من كل المراكز. | If off, it disappears from every center. |
| `tradeVisible` | الصنعة ظاهرة | Trade is visible |
| `hidden` | مخفي | Hidden |
| `pick` | اختار من القايمة عشان تعدّل. | Choose from the list to edit. |

أسماء الأيقونات لقارئ الشاشة بتبقى اسمها في lucide، زي `shopping-cart`.

### البانرات (`admin.banners`)

| key | عربي | English |
|---|---|---|
| `add` | ضيف بانر | Add banner |
| `new` | بانر جديد | New banner |
| `one` | بانر | Banner |
| `empty` | لسه مفيش بانرات | No banners yet |
| `emptyBody` | السلايدر مش بيظهر للعميل لحد ما تضيف أول بانر. | Customers don’t see the slider until you add the first banner. |
| `state.running` | شغال | Running |
| `state.scheduled` | يبدأ {{date}} | Starts {{date}} |
| `state.ended` | خلص | Ended |
| `state.off` | واقف | Off |
| `until` | لحد {{date}} | Until {{date}} |
| `everywhere` | كل المراكز | Every center |
| `active` | شغال | On |
| `activeHint` | بيظهر في مواعيده | Shows during its dates |
| `order` | الترتيب | Order |
| `arabic` / `english` | النص العربي / النص الإنجليزي | Arabic text / English text |
| `titleField` | العنوان | Title |
| `subtitle` | السطر اللي تحته | Line under it |
| `badge` | العلامة | Badge |
| `button` | الزرار | Button |
| `inside` | جوه الدايرة | Inside the circle |
| `insideIcon` / `insideImage` | أيقونة / صورة | Icon / Photo |
| `image` | صورة البانر | Banner photo |
| `opens` | بيفتح | Opens |
| `opensStore` / `opensSection` | محل / قسم | A store / A section |
| `store` / `section` | المحل / القسم | Store / Section |
| `noStores` | لسه مفيش محلات متوافق عليها. | No approved stores yet. |
| `where` | يظهر في | Shows in |
| `from` | من | From |
| `to` | لحد | Until |
| `delete` | امسح البانر | Delete banner |
| `deleteTitle` | تمسح البانر ده؟ | Delete this banner? |
| `deleteBody` | مينفعش ترجّعه. لو عايز توقفه بس، اقفل زرار "شغال". | You can’t undo this. To only pause it, turn it off. |
| `deleted` | البانر اتمسح. | Banner deleted. |
| `pick` | اختار بانر من القايمة. | Choose a banner from the list. |

### الإعدادات (`admin.settings`)

| key | عربي | English |
|---|---|---|
| `general.title` | عام | General |
| `general.hint` | بيأثر على الموقعين. | Affects both sites. |
| `general.locale` | اللغة الافتراضية للزائر الجديد | Default language for new visitors |
| `general.support` | رقم خدمة العملاء | Customer support number |
| `general.supportHint` | لو فاضي، زرار خدمة العملاء مش هيظهر. | If empty, the support button is hidden. |
| `money.title` | الفلوس | Money |
| `money.hint` | العمولة ممكن تتغيّر لتاجر معين من صفحته. | You can change the commission for one merchant on their page. |
| `money.commission` | عمولة التاجر الشهرية | Monthly merchant commission |
| `money.driverFee` | رسم المندوب على كل أوردر | Driver fee for each order |
| `money.subscription` | اشتراك الصنايعي الشهري | Monthly craftsman subscription |
| `money.subscriptionEmpty` | لسه متحددش | Not set yet |
| `money.freeMonths` | الفترة المجانية للمندوب والصنايعي | Free period for drivers and craftsmen |
| `money.freeMonthsHint` | للموافقات الجديدة بس. | For new approvals only. |
| `limits.title` | المهل | Time limits |
| `limits.hint` | بعدها الأدمن ياخد تنبيه. | After these, the admin gets an alert. |
| `limits.merchant` | رد التاجر على الأوردر | Merchant answers the order |
| `limits.driver` | مندوب يقبل الأوردر | A driver accepts the order |
| `limits.craftsman` | صنايعي يقبل الطلب | A craftsman accepts the request |
| `after.title` | بعد الطلب | After the order |
| `after.hint` | للشكاوى والتقييم والأوردرات الفاشلة. | For complaints, reviews and failed orders. |
| `after.complaint` | مدة تقديم الشكوى | Time to report a problem |
| `after.review` | مدة التقييم | Time to review |
| `after.failed` | تنبيه بعد أوردرات فاشلة | Alert after failed orders |
| `units.month` / `minute` / `hour` / `day` / `order` | شهر / دقيقة / ساعة / يوم / أوردر | months / min / hours / days / orders |
