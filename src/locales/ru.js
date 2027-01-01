/**
 * Uzbek source text -> Russian. {0}, {1}… are the values of the t`…` template, in the order of the Uzbek text.
 * After changing an Uzbek text in the code, change its key here too; tests/i18n.test.js tells which ones are off.
 */
export const RU = new Map([
  // --- Main menu
  [
    `👋 <b>Xush kelibsiz{0}!</b>

<b>FUZZY PAY</b> — Donat Servis sizga o‘z xizmatlarini taqdim etadi!

💎 Brawl Stars Gems
💰 PUBG Mobile UC
👾 Roblox Robux
🔫 Standoff 2 Gold
🎮 Steam
⭐ Telegram Stars va Premium

Arzon narxlar, sifatli va ishonchli xizmat.

⚡ Bir nechta mahsulotni bitta savatda buyurtma qiling
⚡ Buyurtma holatini botda kuzatib boring
⚡ Login ma’lumotlari shifrlanadi va buyurtma tugagach o‘chiriladi

🛍 Pastdagi tugmani bosing va boshlang 👇`,
    `👋 <b>Добро пожаловать{0}!</b>

<b>FUZZY PAY</b> — сервис донатов для ваших любимых игр!

💎 Brawl Stars Gems
💰 PUBG Mobile UC
👾 Roblox Robux
🔫 Standoff 2 Gold
🎮 Steam
⭐ Telegram Stars и Premium

Низкие цены, качественный и надёжный сервис.

⚡ Заказывайте несколько товаров в одной корзине
⚡ Следите за статусом заказа прямо в боте
⚡ Данные для входа шифруются и удаляются после выполнения заказа

🛍 Нажмите кнопку ниже, чтобы начать 👇`,
  ],
  ['FUZZY PAY — o‘yin donatlari, Telegram Stars va Premium do‘koni', 'FUZZY PAY — магазин игровых донатов, Telegram Stars и Premium'],
  ['🛍 Do‘kon', '🛍 Магазин'],
  ['🛍 Do‘konni ochish (ilova)', '🛍 Открыть магазин (приложение)'],
  ['🛍 Xaridni boshlash', '🛍 Начать покупки'],
  ['👤 Profil', '👤 Профиль'],
  ['📦 Buyurtmalarim', '📦 Мои заказы'],
  ['📦 Mening buyurtmalarim', '📦 Мои заказы'],
  ['🎁 Do‘stga ulashish', '🎁 Поделиться'],
  ['📢 Kanallarimiz', '📢 Наши каналы'],
  ['⭐ Mijozlar fikri', '⭐ Отзывы'],
  ['📜 Qoidalar', '📜 Правила'],
  ['ℹ️ Biz haqimizda', 'ℹ️ О нас'],
  ['💬 Qo‘llab-quvvatlash', '💬 Поддержка'],
  ['Admin', 'Админ'],
  ['💬 Adminga yozish', '💬 Написать админу'],
  ['🏠 Asosiy menyu', '🏠 Главное меню'],
  ['Asosiy menyu', 'Главное меню'],
  ['Joriy amalni bekor qilish', 'Отменить текущее действие'],
  ['❌ Amal bekor qilindi.', '❌ Действие отменено.'],
  [
    `👤 <b>Profil</b>

🙋 Ism: <b>{0}</b>{1}
🆔 Telegram ID: <code>{2}</code>
📅 Ro‘yxatdan o‘tgan: {3}

📦 Jami buyurtmalar: <b>{4}</b>
⏳ Jarayonda: <b>{5}</b>
🎉 Bajarilgan: <b>{6}</b>`,
    `👤 <b>Профиль</b>

🙋 Имя: <b>{0}</b>{1}
🆔 Telegram ID: <code>{2}</code>
📅 Дата регистрации: {3}

📦 Всего заказов: <b>{4}</b>
⏳ В работе: <b>{5}</b>
🎉 Выполнено: <b>{6}</b>`,
  ],
  [
    `📞 <b>Admin bilan aloqa</b>

Savol yoki muammo bo‘lsa, adminga yozing. Buyurtma bo‘yicha yozayotganda buyurtma raqamini ham yuboring (masalan, FZ-000001).{0}

🔒 Parol yoki kodni faqat buyurtma ichida, shu bot so‘raganda kiriting. Chatda so‘ragan odamga, o‘zini admin desa ham, yubormang.`,
    `📞 <b>Связь с админом</b>

Если есть вопрос или проблема, напишите админу. Если вопрос о заказе, укажите его номер (например, FZ-000001).{0}

🔒 Вводите пароль или код только внутри заказа, когда их просит этот бот. Не отправляйте их никому в чате, даже если человек называет себя админом.`,
  ],
  ['📢 <b>Kanallarimiz</b>\n\nYangiliklar va aksiyalarni o‘tkazib yubormaslik uchun obuna bo‘ling 👇', '📢 <b>Наши каналы</b>\n\nПодпишитесь, чтобы не пропустить новости и акции 👇'],
  ['ℹ️ <b>Biz haqimizda</b>', 'ℹ️ <b>О нас</b>'],
  ['FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.', 'FUZZY PAY — магазин игровых донатов и цифровых товаров.'],
  [
    'FUZZY PAY — o‘yinlar uchun donat va raqamli mahsulotlar do‘koni.\n\nBrawl Stars, PUBG Mobile, Standoff 2, Roblox, Steam, Telegram Stars va Telegram Premium xizmatlari bir joyda.',
    'FUZZY PAY — магазин игровых донатов и цифровых товаров.\n\nBrawl Stars, PUBG Mobile, Standoff 2, Roblox, Steam, Telegram Stars и Telegram Premium в одном месте.',
  ],

  // --- Rules, one line each
  ['📜 <b>Qoidalar. O‘qishingiz shart!</b>', '📜 <b>Правила. Обязательно прочитайте!</b>'],
  ['Hali kiritilmagan.', 'Пока не добавлены.'],
  ['🟢 Pul hech qanday yo‘l bilan qaytarilmaydi. Mahsulot yetkazib berilmagan buyurtmalar bundan mustasno.', '🟢 Деньги не возвращаются ни при каких условиях. Исключение — заказы, по которым товар не был доставлен.'],
  ['🟢 Shubhali ko‘ringan pullar uchun admin qo‘shimcha ma’lumot so‘rashi mumkin.', '🟢 Если платёж выглядит подозрительно, админ может запросить дополнительную информацию.'],
  ['🟢 Pul tashlab, chek tashlamasangiz, mahsulot u yoqda tursin, javob ham ololmaysiz.', '🟢 Если вы перевели деньги, но не отправили чек, вы не получите ни товар, ни ответ.'],
  ['🟢 Pul tashlagandan keyin chekni darhol yuboring. Chekni 2 kundan keyin yuborsangiz, mahsulot berilmaydi.', '🟢 Отправляйте чек сразу после перевода. Если отправить чек позже чем через 2 дня, товар не выдаётся.'],
  ['🟢 Bizni hech qanday feyk cheklar bilan alday olmaysiz. Buning oxiri — BLOK.', '🟢 Обмануть нас поддельными чеками не получится. Итог один — БЛОК.'],
  ['🟢 Agar sizga adashib ko‘proq UC (yoki boshqa mahsulot) tashlab yuborilsa, keyingi to‘lovingizda o‘shaning puli olib qolinadi.', '🟢 Если вам по ошибке отправили больше UC (или другого товара), их стоимость будет удержана из вашего следующего платежа.'],
  ['⏺ Mahsulot tushgan bo‘lsa ham "tushmadi" deb shantaj qilsangiz, blok bo‘lasiz.', '⏺ Если товар пришёл, а вы шантажируете нас словами «не пришло», вы получите блок.'],

  // --- Catalog and cart
  ['🎮 Donat xizmatlari', '🎮 Каталог донатов'],
  ['🎮 <b>Donat xizmatlari</b>\n\n{0}', '🎮 <b>Каталог донатов</b>\n\n{0}'],
  ['Kategoriyani tanlang 👇', 'Выберите категорию 👇'],
  ['Hozircha kategoriyalar yo‘q. Keyinroq qaytib keling.', 'Категорий пока нет. Загляните позже.'],
  ['Mahsulotni tanlang 👇', 'Выберите товар 👇'],
  ['Hozircha mahsulotlar yo‘q.', 'Товаров пока нет.'],
  ['Gems va Brawl Pass', 'Gems и Brawl Pass'],
  ['UC Player ID orqali', 'UC по Player ID'],
  ['Gold va Gold Pass', 'Gold и Gold Pass'],
  ['Robux', 'Robux'],
  ['Steam hisobini USD’da to‘ldirish', 'Пополнение Steam в USD'],
  ['Telegram Stars username orqali', 'Telegram Stars по username'],
  ['Telegram Premium obunasi username orqali', 'Подписка Telegram Premium по username'],
  ['💎 Paket', '💎 Пакет'],
  ['🎟 Pass', '🎟 Пропуск'],
  ['🌟 Obuna', '🌟 Подписка'],
  ['so‘m', 'сум'],
  ['📦 Mahsulot: <b>{0}</b>\n💰 Narx: <b>{1}</b>', '📦 Товар: <b>{0}</b>\n💰 Цена: <b>{1}</b>'],
  ['🧺 Savatda: <b>{0} ta</b>', '🧺 В корзине: <b>{0} шт.</b>'],
  ['🧺 Savat', '🧺 Корзина'],
  ['🧺 <b>Savat</b>', '🧺 <b>Корзина</b>'],
  ['🧺 <b>Savat bo‘sh</b>\n\nMahsulot tanlang va savatga qo‘shing.', '🧺 <b>Корзина пуста</b>\n\nВыберите товар и добавьте его в корзину.'],
  ['⚠️ Sotuvdan olingan mahsulotlar savatdan chiqarildi.\n\n', '⚠️ Товары, снятые с продажи, убраны из корзины.\n\n'],
  ['✅ Savatga qo‘shildi ({0} ta)', '✅ Добавлено в корзину ({0} шт.)'],
  ['➕ Savatga qo‘shish', '➕ В корзину'],
  ['🧺 Savatga o‘tish', '🧺 Перейти в корзину'],
  ['🔙 Kategoriyalar', '🔙 Категории'],
  ['🔙 Yana tanlash', '🔙 Другие товары'],
  ['🎮 Yana tanlash', '🎮 Выбрать ещё'],
  ['🗑 Tozalash', '🗑 Очистить'],
  ['✅ Buyurtma berish', '✅ Оформить заказ'],
  ['Savatga ko‘pi bilan {0} xil mahsulot sig‘adi.', 'Максимум разных товаров в корзине: {0}.'],
  ['Bitta mahsulotdan ko‘pi bilan {0} ta olish mumkin.', 'Максимум одного товара в заказе: {0} шт.'],
  ['Bu kategoriya hozircha mavjud emas.', 'Эта категория сейчас недоступна.'],
  ['Bu mahsulot hozircha sotuvda yo‘q.', 'Этого товара сейчас нет в продаже.'],

  // --- Placing an order
  [
    `🛒 <b>Buyurtma</b>

{0}

{1}
Namuna: <code>{2}</code>

🔒 Bu yerga parol yoki kod yozmang, faqat so‘ralgan ma’lumotni yuboring.`,
    `🛒 <b>Заказ</b>

{0}

{1}
Пример: <code>{2}</code>

🔒 Не пишите здесь пароль или код, отправьте только то, что запрошено.`,
  ],
  [
    '📝 <b>Buyurtmani tasdiqlang</b>\n\n{0}\n\n{1}\n\nMa’lumotlar to‘g‘riligini tekshiring. Tasdiqlash orqali 📜 <b>Qoidalar</b>ga rozilik bildirasiz.',
    '📝 <b>Подтвердите заказ</b>\n\n{0}\n\n{1}\n\nПроверьте, всё ли указано верно. Подтверждая заказ, вы соглашаетесь с 📜 <b>Правилами</b>.',
  ],
  ['🧪 <b>DEMO rejim:</b> hozircha bot orqali to‘lov qabul qilinmaydi.', '🧪 <b>ДЕМО-режим:</b> бот пока не принимает оплату.'],
  ['💳 Tasdiqlaganingizdan so‘ng to‘lov ma’lumotlari ko‘rsatiladi.', '💳 После подтверждения вы увидите данные для оплаты.'],
  ['👤 O‘zimga: @{0}', '👤 Для себя: @{0}'],
  ['✅ Tasdiqlash', '✅ Подтвердить'],
  ['✏️ Ma’lumotni o‘zgartirish', '✏️ Изменить данные'],
  ['❌ Bekor qilish', '❌ Отмена'],
  ['❌ Bekor qilindi. Mahsulotlar savatda qoldi.', '❌ Отменено. Товары остались в корзине.'],
  ['⚠️ <b>Narx o‘zgardi!</b> Yangi narxni tekshiring.\n\n', '⚠️ <b>Цена изменилась!</b> Проверьте новую цену.\n\n'],
  ['✅ <b>Buyurtma yaratildi.</b>\n\n', '✅ <b>Заказ создан.</b>\n\n'],
  ['✅ <b>Buyurtmangiz qabul qilindi!</b> Oxirgi qadam:\n\n', '✅ <b>Ваш заказ принят!</b> Последний шаг:\n\n'],
  ['✅ <b>Buyurtmangiz qabul qilindi!</b>\nHolat o‘zgarganda xabar beramiz.', '✅ <b>Ваш заказ принят!</b>\nМы сообщим, когда статус изменится.'],
  ['ℹ️ Bu buyurtma avval qabul qilingan.', 'ℹ️ Этот заказ уже принят.'],
  ['Savat bo‘sh. Avval mahsulot tanlang.', 'Корзина пуста. Сначала выберите товар.'],
  ['Yuqoridagi tugmalar orqali buyurtmani tasdiqlang yoki bekor qiling.', 'Подтвердите или отмените заказ кнопками выше.'],
  ['Bu tugma eskirgan. Buyurtmani qaytadan boshlang.', 'Эта кнопка устарела. Начните оформление заново.'],
  ['Profilingizda username yo‘q. Username’ni qo‘lda yozing.', 'В вашем профиле нет username. Введите его вручную.'],
  ['Bu buyurtma muddati tugagan. Qaytadan boshlang.', 'Время этого заказа истекло. Начните заново.'],
  ['Tanlangan mahsulotlardan biri endi sotuvda yo‘q. 🧺 Savatni qaytadan oching.', 'Одного из выбранных товаров больше нет в продаже. Откройте 🧺 корзину заново.'],
  ['Sizda {0} ta yakunlanmagan buyurtma bor. Avval ularni yakunlang yoki bekor qiling.', 'У вас незавершённых заказов: {0}. Сначала завершите или отмените их.'],
  ['Mahsulot sozlamasi o‘zgargan. Buyurtmani qaytadan boshlang.', 'Настройки товара изменились. Начните оформление заново.'],
  ['{0} noto‘g‘ri kiritildi. Namuna: {1}', 'Неверно указано: {0}. Пример: {1}'],
  ['🔒 Parol yoki maxfiy kodlarni bu yerga yozmang!', '🔒 Не пишите здесь пароли и секретные коды!'],

  // --- What the customer has to provide
  ['Player ID', 'Player ID'],
  ['PUBG Mobile <b>Player ID</b> raqamingizni yuboring.', 'Отправьте ваш <b>Player ID</b> в PUBG Mobile.'],
  ['Player Tag', 'Player Tag'],
  ['Brawl Stars <b>Player Tag</b>ingizni yuboring (profilingizda, ismingiz ostida yozilgan).', 'Отправьте ваш <b>Player Tag</b> в Brawl Stars (указан в профиле под именем).'],
  ['Supercell ID (Gmail)', 'Supercell ID (Gmail)'],
  [
    'Brawl Stars akkauntingiz ulangan <b>Supercell ID email</b> (Gmail) manzilini yuboring.\n\nℹ️ Kirish kodi shu Gmail’ga keladi, admin uni kerakli paytda shu bot orqali so‘raydi. Gmail parolingiz kerak emas.',
    'Отправьте <b>email Supercell ID</b> (Gmail), к которому привязан ваш аккаунт Brawl Stars.\n\nℹ️ Код для входа придёт на этот Gmail, админ запросит его через этого бота, когда он понадобится. Пароль от Gmail не нужен.',
  ],
  ['Standoff 2 ID', 'ID в Standoff 2'],
  ['Standoff 2 <b>ID</b> raqamingizni yuboring (o‘yindagi profilingizda ko‘rsatilgan).', 'Отправьте ваш <b>ID</b> в Standoff 2 (указан в игровом профиле).'],
  ['Roblox username', 'Имя пользователя Roblox'],
  ['Roblox <b>username</b>ingizni yuboring (display name emas).', 'Отправьте ваш <b>username</b> в Roblox (не display name).'],
  ['Steam akkaunt', 'Аккаунт Steam'],
  ['Steam <b>login</b>ingizni yoki profil havolangizni yuboring.', 'Отправьте ваш <b>логин</b> Steam или ссылку на профиль.'],
  ['Qabul qiluvchi', 'Получатель'],
  ['Qabul qiluvchining Telegram <b>username</b>ini yuboring.', 'Отправьте <b>username</b> получателя в Telegram.'],
  ['Telegram raqam', 'Номер Telegram'],
  [
    '⚠️ <b>Diqqat:</b> Stars/Premium akkauntingizga <b>kirib</b> to‘ldiriladi. Shuning uchun keyin <b>kirish kodi</b> va (akkauntingizda bo‘lsa) <b>2-bosqichli parol</b> ham so‘raladi. Faqat o‘zingizning akkauntingiz uchun davom eting.\n\nTelegram akkauntingiz <b>telefon raqamini</b> xalqaro ko‘rinishda yuboring, masalan: <code>+998901234567</code>.',
    '⚠️ <b>Внимание:</b> для пополнения Stars/Premium админ <b>входит</b> в ваш аккаунт. Поэтому позже понадобятся <b>код для входа</b> и (если он у вас есть) <b>облачный пароль</b>. Продолжайте только со своим собственным аккаунтом.\n\nОтправьте <b>номер телефона</b> вашего аккаунта Telegram в международном формате, например: <code>+998901234567</code>.',
  ],
  ['O‘yin ID', 'ID в игре'],
  ['O‘yindagi <b>ID</b>ingizni yuboring.', 'Отправьте ваш <b>ID</b> в игре.'],
  ['Yetkazish ma’lumoti', 'Данные для доставки'],
  ['Buyurtmani yetkazish uchun kerakli ma’lumotni yuboring (ID, username yoki telefon raqam).', 'Отправьте данные, нужные для доставки заказа (ID, username или номер телефона).'],

  // --- Payment
  [
    `💳 <b>Buyurtma {0}: to‘lov</b>

Summa: <b>{1}</b>

To‘lov ma’lumotlari:
{2}

1. Aynan shu summani o‘tkazing.
2. To‘lov cheki rasmini (skrinshot) shu yerga yuboring.

🔒 Karta PIN-kodi, CVV yoki SMS-kodni hech kimga yubormang.`,
    `💳 <b>Заказ {0}: оплата</b>

Сумма: <b>{1}</b>

Данные для оплаты:
{2}

1. Переведите ровно эту сумму.
2. Отправьте сюда фото чека (скриншот).

🔒 Никому не отправляйте PIN-код карты, CVV или код из SMS.`,
  ],
  ['💳 To‘lov qilish / chek yuborish', '💳 Оплатить / отправить чек'],
  ['❌ Buyurtmani bekor qilish', '❌ Отменить заказ'],
  ['❌ Ha, bekor qilish', '❌ Да, отменить'],
  ['💳 Yo‘q, to‘lovga qaytish', '💳 Нет, вернуться к оплате'],
  ['❓ <b>{0}</b> bekor qilinsinmi?\n\n⚠️ Pul o‘tkazgan bo‘lsangiz, bekor qilmang, chekni yuboring.', '❓ Отменить заказ <b>{0}</b>?\n\n⚠️ Если вы уже перевели деньги, не отменяйте заказ, а отправьте чек.'],
  ['✅ <b>Chek qabul qilindi!</b> Oxirgi qadam:\n\n', '✅ <b>Чек принят!</b> Последний шаг:\n\n'],
  ['✅ <b>Chek qabul qilindi!</b>\n\n{0}', '✅ <b>Чек принят!</b>\n\n{0}'],
  ['🧾 Chek: {0}', '🧾 Чек: {0}'],
  ['🧾 Bu chek qaysi buyurtma uchun? Buyurtmani tanlang va chekni qayta yuboring.', '🧾 К какому заказу относится этот чек? Выберите заказ и отправьте чек ещё раз.'],
  ['To‘lov ma’lumotlari hozircha yo‘q. Adminga yozing.', 'Данных для оплаты пока нет. Напишите админу.'],
  ['Bu buyurtma uchun to‘lov kutilmayapti.', 'Этот заказ не ожидает оплаты.'],
  ['To‘lov chekining rasmini yuboring (skrinshot yoki PDF).', 'Отправьте фото чека об оплате (скриншот или PDF).'],
  ['Bu buyurtmani endi bekor qilib bo‘lmaydi. Adminga yozing.', 'Этот заказ уже нельзя отменить. Напишите админу.'],
  ['Bu buyurtma uchun chek kutilmayapti. 📦 Mening buyurtmalarim bo‘limini tekshiring.', 'Для этого заказа чек не нужен. Проверьте раздел 📦 Мои заказы.'],
  ['Faqat rasm (JPG/PNG) yoki PDF yuboring.', 'Отправьте только изображение (JPG/PNG) или PDF.'],
  ['Chek fayli bo‘sh.', 'Файл чека пустой.'],
  ['Chekni yuklab bo‘lmadi. Botni oching va chekni chatga yuboring.', 'Не удалось загрузить чек. Откройте бота и отправьте чек в чат.'],
  [
    '⏰ <b>Buyurtmangiz to‘lovni kutmoqda</b>\n\nTo‘lagan bo‘lsangiz, chek rasmini yuboring. Fikringizdan qaytgan bo‘lsangiz, bekor qiling.\n\n{0}',
    '⏰ <b>Ваш заказ ожидает оплаты</b>\n\nЕсли вы уже оплатили, отправьте фото чека. Если передумали, отмените заказ.\n\n{0}',
  ],

  // --- Orders
  ['📦 <b>Mening buyurtmalarim</b>\n\nSizda hali buyurtma yo‘q.', '📦 <b>Мои заказы</b>\n\nУ вас пока нет заказов.'],
  ['📦 <b>Mening buyurtmalarim</b>\n\nJami: {0}\nBatafsil ko‘rish uchun buyurtmani tanlang 👇', '📦 <b>Мои заказы</b>\n\nВсего: {0}\nВыберите заказ, чтобы посмотреть подробности 👇'],
  ['🧾 <b>Buyurtma {0}</b>', '🧾 <b>Заказ {0}</b>'],
  ['💰 Jami: <b>{0}</b>', '💰 Итого: <b>{0}</b>'],
  ['🗑 Akkaunt ma’lumotlari o‘chirilgan', '🗑 Данные аккаунта удалены'],
  ['📌 Holat: <b>{0}</b>', '📌 Статус: <b>{0}</b>'],
  ['💳 To‘lov: {0}', '💳 Оплата: {0}'],
  ['🕒 Sana: {0}', '🕒 Дата: {0}'],
  ['⏳ Kutilmoqda', '⏳ Ожидает'],
  ['✅ Tasdiqlangan', '✅ Подтверждён'],
  ['⚙️ Bajarilmoqda', '⚙️ Выполняется'],
  ['🎉 Bajarilgan', '🎉 Выполнен'],
  ['❌ Bekor qilingan', '❌ Отменён'],
  ['🧪 DEMO (to‘lov olinmagan)', '🧪 ДЕМО (без оплаты)'],
  ['⏳ To‘lov kutilmoqda', '⏳ Ожидается оплата'],
  ['🧾 Chek tekshirilmoqda', '🧾 Чек проверяется'],
  ['✅ To‘lov tasdiqlangan', '✅ Оплата подтверждена'],
  ['⚠️ To‘lov topilmadi', '⚠️ Оплата не найдена'],
  ['↩️ Qaytarilgan', '↩️ Возвращено'],
  ['⌛️ To‘lov cheki o‘z vaqtida kelmagani uchun buyurtma bekor bo‘ldi. Pul o‘tkazgan bo‘lsangiz, adminga yozing.', '⌛️ Заказ отменён, потому что чек об оплате не пришёл вовремя. Если вы перевели деньги, напишите админу.'],
  ['💬 To‘lovingiz bo‘yicha adminga yozing.', '💬 По поводу вашей оплаты напишите админу.'],
  ['🔐 Parol bergan bo‘lsangiz, uni endi almashtirib qo‘ying.', '🔐 Если вы давали пароль, смените его сейчас.'],
  ['👉 To‘lovni amalga oshirib, chek rasmini yuboring. 2 kun ichida to‘lanmasa, buyurtma o‘zi bekor bo‘ladi.', '👉 Оплатите заказ и отправьте фото чека. Без оплаты в течение 2 дней заказ отменится автоматически.'],
  ['Admin to‘lovni tekshirmoqda. Natija haqida xabar beramiz.', 'Админ проверяет оплату. Мы сообщим о результате.'],
  ['👉 Admin to‘lovni topa olmadi. To‘lovni tekshirib, to‘g‘ri chekni yuboring yoki adminga yozing.', '👉 Админ не нашёл вашу оплату. Проверьте перевод и отправьте правильный чек или напишите админу.'],
  ['🔄 Holatni yangilash', '🔄 Обновить статус'],
  ['Buyurtma topilmadi.', 'Заказ не найден.'],
  ['🎉 <b>Buyurtmangiz bajarildi!</b>\n\n✅ Iltimos, akkauntingizni yoki mahsulotni tekshirib ko‘ring.', '🎉 <b>Ваш заказ выполнен!</b>\n\n✅ Пожалуйста, проверьте ваш аккаунт или товар.'],
  ['🔔 <b>Buyurtmangiz holati o‘zgardi</b>', '🔔 <b>Статус вашего заказа изменился</b>'],

  // --- Login data
  [
    `🔑 <b>Buyurtma {0}</b>

{1}

🔐 Ma’lumot shifrlab saqlanadi, uni faqat admin ko‘radi. Buyurtma tugashi bilan o‘chiriladi, yuborgan xabaringiz ham chatdan o‘chadi.
⚠️ Buyurtma bajarilgach, parolingizni almashtirib qo‘ying.`,
    `🔑 <b>Заказ {0}</b>

{1}

🔐 Данные хранятся в зашифрованном виде, их видит только админ. После выполнения заказа они удаляются, ваше сообщение тоже исчезнет из чата.
⚠️ Когда заказ будет выполнен, смените пароль.`,
  ],
  ['🔑 <b>Buyurtma {0}</b>', '🔑 <b>Заказ {0}</b>'],
  ['{0}ni kiritish', 'Ввести: {0}'],
  ['⏭ Keyinroq', '⏭ Позже'],
  ['❓ Kod kelmadi / menda yo‘q', '❓ Код не пришёл / у меня его нет'],
  ['❌ Menda bunday parol yo‘q', '❌ У меня нет такого пароля'],
  ['⚠️ Oldin yuborgan ma’lumotingiz to‘g‘ri kelmadi yoki eskirdi. ', '⚠️ Данные, которые вы отправили раньше, не подошли или устарели. '],
  ['{0}\n\nKodni shu yerga yozing 👇', '{0}\n\nНапишите код сюда 👇'],
  ['Admin buyurtmangizni bajarmoqda va sizdan {0}<b>{1}</b> kerak. Tugmani bosib kiriting 👇', 'Админ выполняет ваш заказ. Пожалуйста, отправьте {0}<b>{1}</b>, нажав кнопку ниже 👇'],
  ['yangi ', 'заново '],
  ['✅ <b>Qabul qilindi va shifrlandi.</b> Xabaringiz chatdan o‘chirildi.\n\n', '✅ <b>Принято и зашифровано.</b> Ваше сообщение удалено из чата.\n\n'],
  ['Bu buyurtma uchun ma’lumot endi kerak emas.', 'Для этого заказа данные больше не нужны.'],
  ['🔑 Bu qaysi buyurtma uchun? Tanlang va qayta yuboring. Xabaringiz chatdan o‘chirildi.', '🔑 К какому заказу это относится? Выберите заказ и отправьте ещё раз. Ваше сообщение удалено из чата.'],
  ['📨 <b>Adminga xabar berdik.</b>\n\nU boshqa usulni tanlaydi yoki qayta so‘raydi. Shu orada kodni topsangiz, shu yerga yozing.', '📨 <b>Мы сообщили админу.</b>\n\nОн выберет другой способ или запросит ещё раз. Если тем временем найдёте код, напишите его сюда.'],
  ['Roblox parol', 'пароль Roblox'],
  [
    'Roblox akkauntingiz <b>parolini</b> yuboring.\n\nℹ️ Roblox kirishda kod yoki telefoningizda tasdiqlash (Approve) so‘rasa, shu bot orqali xabar beramiz. Xabarlarni kuzatib turing.',
    'Отправьте <b>пароль</b> от вашего аккаунта Roblox.\n\nℹ️ Если при входе Roblox попросит код или подтверждение на телефоне (Approve), мы сообщим через этого бота. Следите за сообщениями.',
  ],
  ['Parol 6–100 ta belgidan iborat bo‘lishi kerak.', 'Пароль должен содержать от 6 до 100 символов.'],
  ['Roblox email kod', 'код Roblox из email'],
  [
    'Admin hozir akkauntingizga kiryapti va Roblox <b>emailingizga</b> 6 xonali kod yubordi. Emailni oching (kelmasa, <b>Spam</b> papkasini ham ko‘ring) va <b>Roblox kodini</b> darhol yuboring. Kod tez eskiradi.',
    'Админ сейчас входит в ваш аккаунт, и Roblox отправил на ваш <b>email</b> 6-значный код. Откройте почту (если письма нет, проверьте папку <b>Спам</b>) и сразу отправьте <b>код Roblox</b>. Код быстро устаревает.',
  ],
  ['Kod 6 ta raqamdan iborat bo‘lishi kerak, masalan: 123456', 'Код должен состоять из 6 цифр, например: 123456'],
  ['Roblox authenticator kod', 'код Roblox из приложения-аутентификатора'],
  [
    'Admin hozir akkauntingizga kiryapti. <b>Autentifikator ilovangizni</b> (masalan, Google Authenticator) oching va Roblox qatoridagi 6 xonali <b>kodni</b> darhol yuboring. Kod har 30 soniyada almashadi, shuning uchun endigina yangilangan kodni yuboring.',
    'Админ сейчас входит в ваш аккаунт. Откройте <b>приложение-аутентификатор</b> (например, Google Authenticator) и сразу отправьте 6-значный <b>код</b> из строки Roblox. Код меняется каждые 30 секунд, поэтому отправьте только что обновившийся.',
  ],
  ['Roblox zaxira kod', 'резервный код Roblox'],
  [
    'Admin hozir akkauntingizga kiryapti. Roblox’da saqlab qo‘ygan zaxira kodlaringizdan (<b>Backup Codes</b>) faqat <b>bittasini</b> yuboring. U bir marta ishlaydi.\n\n⚠️ Qolgan kodlarni hech kimga, shu botga ham yubormang.',
    'Админ сейчас входит в ваш аккаунт. Отправьте только <b>один</b> из резервных кодов (<b>Backup Codes</b>), которые вы сохранили в Roblox. Он действует один раз.\n\n⚠️ Остальные коды никому не отправляйте, даже этому боту.',
  ],
  ['Faqat bitta zaxira kodni yuboring (8–12 ta harf va raqam).', 'Отправьте только один резервный код (8–12 букв и цифр).'],
  ['Telegram kod', 'код Telegram'],
  [
    'Admin hozir akkauntingizga kirmoqda. Telegram <b>ilovangizga</b> (yoki SMS orqali) 5 xonali <b>kod</b> keldi. Uni <b>darhol</b> yuboring, kod tez eskiradi.\n\n⚠️ Telegram kodini odatda hech kimga bermaysiz. Buni faqat hozir, biz yetkazishni boshlaganimiz uchun yuboryapsiz. Buyurtma tugagach, Telegram → Sozlamalar → Qurilmalar bo‘limidan boshqa sessiyalarni yopib qo‘ying.',
    'Админ сейчас входит в ваш аккаунт. В <b>приложение</b> Telegram (или по SMS) пришёл 5-значный <b>код</b>. Отправьте его <b>сразу</b>, он быстро устаревает.\n\n⚠️ Обычно код Telegram нельзя давать никому. Вы отправляете его только сейчас, потому что мы начали выполнять заказ. Когда заказ будет выполнен, завершите другие сеансы: Telegram → Настройки → Устройства.',
  ],
  ['Kod 5 ta raqamdan iborat bo‘lishi kerak, masalan: 12345', 'Код должен состоять из 5 цифр, например: 12345'],
  ['Telegram 2-bosqich parol', 'облачный пароль Telegram'],
  [
    'Akkauntingizda <b>2-bosqichli tasdiqlash (cloud password)</b> yoqilgan bo‘lsa, Telegram hozir shu <b>parolni</b> so‘rayapti. Uni yuboring.\n\nAgar bunday parolingiz bo‘lmasa, pastdagi tugmani bosing.\n\n⚠️ Bu — Telegramdagi 2-bosqich parolingiz, akkauntingiz PIN-kodi emas. Buyurtma tugagach, uni almashtirib qo‘yishingizni tavsiya qilamiz.',
    'Если у вас включена <b>двухэтапная аутентификация (облачный пароль)</b>, Telegram сейчас запрашивает этот <b>пароль</b>. Отправьте его.\n\nЕсли такого пароля у вас нет, нажмите кнопку ниже.\n\n⚠️ Это облачный пароль Telegram, а не PIN-код приложения. Когда заказ будет выполнен, советуем его сменить.',
  ],
  ['Parolni bitta qatorda yuboring (1–256 belgi).', 'Отправьте пароль одной строкой (1–256 символов).'],
  ['Supercell kod', 'код Supercell'],
  ['Emailingizga kelgan 6 xonali <b>Supercell ID kodini</b> darhol yuboring. Kod tez eskiradi.', 'Сразу отправьте 6-значный <b>код Supercell ID</b>, который пришёл на ваш email. Код быстро устаревает.'],
  [
    `🔐 <b>Buyurtma {0}</b>

Admin akkauntingizga kirmoqda. Yetkazish uchun 2 narsa kerak:

1️⃣ <b>Kirish kodi</b> — Telegram ilovangizga (yoki SMS orqali) kelgan 5 xonali kod. Uni shu yerga yozsangiz ham bo‘ladi.
2️⃣ <b>2-bosqichli parol</b> — akkauntingizda shunday parol bo‘lsa, tugma orqali yuboring. Bo‘lmasa, «Menda bunday parol yo‘q» tugmasini bosing.

🔐 Hammasi shifrlanadi, faqat admin ko‘radi va buyurtma tugashi bilan o‘chadi.`,
    `🔐 <b>Заказ {0}</b>

Админ входит в ваш аккаунт. Для выполнения заказа нужны 2 вещи:

1️⃣ <b>Код для входа</b> — 5-значный код, который пришёл в приложение Telegram (или по SMS). Можно просто написать его сюда.
2️⃣ <b>Облачный пароль</b> — если он у вас есть, отправьте его через кнопку. Если нет, нажмите «У меня нет такого пароля».

🔐 Всё шифруется, видит только админ, и удаляется сразу после выполнения заказа.`,
  ],
  ['Bu so‘rov eskirgan.', 'Этот запрос устарел.'],
  ['Bu so‘rov eskirgan. Kerak bo‘lsa, admin qayta so‘raydi.', 'Этот запрос устарел. Если понадобится, админ запросит ещё раз.'],

  // --- Roblox: approving the login, picking the games
  ['Roblox kirishini tasdiqlash', 'Подтвердить вход в Roblox'],
  [
    `📲 <b>Buyurtma {0}: kirishni tasdiqlang</b>

Admin hozir buyurtmangizni bajarish uchun Roblox akkauntingizga kiryapti. Telefoningizda <b>Roblox ilovasini oching</b>: «Are you trying to log in to a new device?» degan oyna chiqadi.

1. <b>Approve</b> tugmasini bosing.
2. Shu yerga qaytib, pastdagi yashil tugmani bosing.

🔒 Faqat shu xabardan keyin, hozir chiqqan bitta oynani tasdiqlang. Bot so‘ramagan paytda chiqsa, <b>Deny</b> bosing va parolingizni almashtiring.`,
    `📲 <b>Заказ {0}: подтвердите вход</b>

Админ сейчас входит в ваш аккаунт Roblox, чтобы выполнить заказ. <b>Откройте приложение Roblox</b> на телефоне: появится окно «Are you trying to log in to a new device?».

1. Нажмите <b>Approve</b>.
2. Вернитесь сюда и нажмите зелёную кнопку ниже.

🔒 Подтверждайте только одно окно, которое появилось сейчас, после этого сообщения. Если оно появится, когда бот не просил, нажмите <b>Deny</b> и смените пароль.`,
  ],
  ['✅ «Approve»ni bosdim', '✅ Я нажал(а) «Approve»'],
  ['❓ Bunday oyna chiqmadi', '❓ Такое окно не появилось'],
  ['✅ <b>Rahmat! Adminga xabar berdik.</b>\n\n{0}', '✅ <b>Спасибо! Мы сообщили админу.</b>\n\n{0}'],
  [
    `❓ <b>Oyna chiqmadimi?</b>

1. Roblox ilovasini to‘liq yopib, qayta oching.
2. Unda <b>shu buyurtmadagi akkauntga</b> kirganingizni tekshiring.
3. Oyna chiqsa, <b>Approve</b> tugmasini bosing va bu yerga qaytib tasdiqlang.

Adminga ham xabar berdik. U qayta kirib ko‘radi yoki sizdan kod so‘raydi.`,
    `❓ <b>Окно не появилось?</b>

1. Полностью закройте приложение Roblox и откройте его снова.
2. Проверьте, что вы вошли в <b>аккаунт из этого заказа</b>.
3. Когда окно появится, нажмите <b>Approve</b>, вернитесь сюда и подтвердите.

Мы сообщили и админу. Он попробует войти ещё раз или запросит у вас код.`,
  ],
  ['Roblox: 6 o‘yindan 3 tasini tanlash', 'Roblox: выбрать 3 игры из 6'],
  ['🎮 <b>Buyurtma {0}: qaysi o‘yinlarni o‘ynagansiz?</b>\n\nRoblox xavfsizlik uchun so‘rayapti. Rasmda 6 ta o‘yin bor (1–6).', '🎮 <b>Заказ {0}: в какие игры вы играли?</b>\n\nRoblox спрашивает это для безопасности. На картинке 6 игр (1–6).'],
  ['👇 Rasmdagi o‘yinlardan oxirgi 7 kunda <b>o‘zingiz o‘ynagan 3 tasini</b> tanlang:', '👇 Выберите <b>3 игры</b> с картинки, в которые вы играли за последние 7 дней:'],
  ['Faqat 3 ta tanlang. Avval bittasini olib tashlang.', 'Можно выбрать только 3. Сначала снимите одну из выбранных.'],
  ['Avval aynan 3 ta o‘yinni tanlang.', 'Сначала выберите ровно 3 игры.'],
  ['✅ <b>Rahmat!</b> Tanlovingiz ({0}) adminga yuborildi.\n\n{1}', '✅ <b>Спасибо!</b> Ваш выбор ({0}) отправлен админу.\n\n{1}'],

  // --- Reviews
  ['⭐ <b>Mijozlar fikri</b>', '⭐ <b>Отзывы клиентов</b>'],
  ['Hali fikrlar yo‘q. Birinchi bo‘lib siz yozing!', 'Отзывов пока нет. Станьте первым!'],
  ['📊 O‘rtacha baho: <b>{0}</b> / 5 ({1} ta)', '📊 Средняя оценка: <b>{0}</b> / 5 (оценок: {1})'],
  ['📊 Hali baho yo‘q', '📊 Оценок пока нет'],
  ['Mijoz', 'Клиент'],
  ['⭐ <b>Xizmatimiz yoqdimi?</b>\n\n{0} buyurtmasini baholang 👇', '⭐ <b>Вам понравился наш сервис?</b>\n\nОцените заказ {0} 👇'],
  ['⭐ <b>Buyurtma {0}</b>\n\nXizmatimizni baholang 👇', '⭐ <b>Заказ {0}</b>\n\nОцените наш сервис 👇'],
  ['⭐ Baholash', '⭐ Оценить'],
  ['✍️ Fikr yozish', '✍️ Написать отзыв'],
  [
    `{0}
<b>Rahmat, bahoingiz saqlandi!</b>

✍️ Endi ikki og‘iz fikr yozing (500 belgigacha). Yozmasangiz ham bo‘ladi.

📢 Admin tasdiqlasa, fikringiz botda va @{1} kanalida <b>{2}</b> chiqadi. Parol, telefon yoki karta raqamini yozmang.`,
    `{0}
<b>Спасибо, ваша оценка сохранена!</b>

✍️ Теперь напишите пару слов (до 500 символов). Это необязательно.

📢 После проверки админом отзыв появится в боте и в канале @{1} <b>{2}</b>. Не пишите пароль, номер телефона или карты.`,
  ],
  ['ismingizsiz', 'без вашего имени'],
  ['ismingiz bilan', 'с вашим именем'],
  ['👤 Ismim ko‘rinsin', '👤 Показывать моё имя'],
  ['🙈 Ismim ko‘rinmasin', '🙈 Скрыть моё имя'],
  ['⏭ Fikrsiz tugatish', '⏭ Закончить без отзыва'],
  ['Fikr', 'Отзыв'],
  ['{0} {1}–{2} ta belgidan iborat bo‘lishi kerak.', '{0}: нужно от {1} до {2} символов.'],
  ['✅ <b>Fikringiz uchun rahmat!</b>\n\n{0}', '✅ <b>Спасибо за ваш отзыв!</b>\n\n{0}'],
  ['Buyurtma bajarilgach baholaysiz.', 'Оценить можно после выполнения заказа.'],
  ['Bu buyurtma allaqachon baholangan yoki hali bajarilmagan.', 'Этот заказ уже оценён или ещё не выполнен.'],
  ['Bu buyurtma uchun fikr allaqachon yuborilgan.', 'Отзыв на этот заказ уже отправлен.'],

  // --- Problems
  ['Bu tugma eskirgan.', 'Эта кнопка устарела.'],
  ['Bu tugma eskirgan. /start buyrug‘ini yuboring.', 'Эта кнопка устарела. Отправьте команду /start.'],
  ['⌛️ Oldingi amal muddati tugagan. Qaytadan boshlang.', '⌛️ Время прошлого действия истекло. Начните заново.'],
  ['Avval joriy amalni yakunlang yoki /cancel yuboring.', 'Сначала завершите текущее действие или отправьте /cancel.'],
  ['Iltimos, matn yuboring.', 'Пожалуйста, отправьте текст.'],
  ['😔 Kutilmagan xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.', '😔 Произошла непредвиденная ошибка. Попробуйте ещё раз чуть позже.'],
  ['Kutilmagan xatolik. Birozdan so‘ng urinib ko‘ring.', 'Непредвиденная ошибка. Попробуйте чуть позже.'],
  ['🐢 Juda tez! Bir necha soniya kuting.', '🐢 Слишком быстро! Подождите несколько секунд.'],
  ['Juda tez-tez buyurtma qilyapsiz. Biroz kuting.', 'Вы оформляете заказы слишком часто. Немного подождите.'],
  ['Juda ko‘p urinish. Biroz kuting.', 'Слишком много попыток. Немного подождите.'],
  ['⛔️ Ruxsat yo‘q.', '⛔️ Нет доступа.'],
  ['⛔️ Sizda bu bo‘limga kirish huquqi yo‘q.', '⛔️ У вас нет доступа к этому разделу.'],
  ['🚫 Siz bloklangansiz. Sababini admindan so‘rang.', '🚫 Вы заблокированы. Причину уточните у админа.'],
  ['🚫 <b>Siz bloklangansiz</b> va botdan foydalana olmaysiz.\n\nXato deb hisoblasangiz, <a href="tg://user?id={0}">adminga</a> yozing.', '🚫 <b>Вы заблокированы</b> и не можете пользоваться ботом.\n\nЕсли считаете, что это ошибка, напишите <a href="tg://user?id={0}">админу</a>.'],
  ['Akkauntingiz bloklangan. Admin bilan bog‘laning.', 'Ваш аккаунт заблокирован. Свяжитесь с админом.'],
  ['✅ Siz blokdan chiqarildingiz. Botdan yana foydalanishingiz mumkin: /start', '✅ Вы разблокированы. Ботом снова можно пользоваться: /start'],
  ['Ma’lumot noto‘g‘ri yuborildi.', 'Данные отправлены неверно.'],
  ['Buyurtmani qaytadan boshlang.', 'Начните оформление заказа заново.'],
  ['Savat bo‘sh yoki juda katta.', 'Корзина пуста или слишком большая.'],
  ['Savat ma’lumotlari noto‘g‘ri. Savatni qaytadan oching.', 'Ошибка в данных корзины. Откройте корзину заново.'],
  ['Narx yoki mahsulot o‘zgardi. Savatni qaytadan oching.', 'Цена или товар изменились. Откройте корзину заново.'],
  ['Rasm topilmadi.', 'Изображение не найдено.'],
  ['Rasmni yuklab bo‘lmadi.', 'Не удалось загрузить изображение.'],
]);
