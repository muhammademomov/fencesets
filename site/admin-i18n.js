/* Russian labels for the admin panel. English is the default; the website itself stays English. */
const HELP_TEXT = `**How it works**
Everything on the website is edited here. Changes show in the live preview at once and are saved to a draft by themselves: you can close the page and finish later. Visitors see them only after you press **Publish** at the top. **Discard draft** goes back to what is on the website.
The draft is shared by the whole team. Prices, requests, contractors and the team are saved at once, without a draft.

**Pages**
Each page (Home, DIY, Contractors, Support) is a list of blocks. Click a block on the left to edit its texts, pictures and buttons.
- ↑ ↓ move a block, ◉ hides or shows it, ⧉ duplicates it, ✕ deletes it.
- "Add a block" puts a new block below the selected one.
- Most blocks are made of elements (title, text, image, buttons, cards). Open an element to edit, hide, duplicate or move it.
- In the preview, drag any text, picture, button or card to a new place: in the same block, the other column or another block. In the Phone view, dragging changes the order on phones only.
- Colors: "Block style" and "Style" of an element change only that part. Colors and fonts of the whole website are in Site settings.
- Text formatting: **bold** with two stars, links as [text](page.html), an empty line starts a new paragraph, lines starting with "- " become a list.

**Pictures and video**
Upload files in Media library, or press **Choose** next to any picture field and upload right there. Photos up to 15 MB, video (MP4) up to 80 MB.

**Products**
Fence styles, sizes, gates, colors and parts. "Hide from the website" removes a product from the site without deleting it. A new SKU shows "Request a Quote" until you enter a price in Prices.

**Prices**
Contractor prices come from the official 2026 price list and are visible only to approved contractors. Homeowners see a price only when you enter a retail price.

**Mistakes**
The arrows ↶ ↷ at the top undo and redo a step. Every published version is kept in History: pick one and press **Restore**, or reset a section to the original content. It opens as a draft, so press **Publish** to put it on the website.

**Team**
The owner adds staff with an email and password, can change their password or turn the account off. Staff can do everything except manage the team.`;

const ADMIN_RU = {
  "ZIP code": "ZIP-код", "When": "Когда", "Fence length": "Длина забора", "Project": "Проект", "Yard photo": "Фото двора", "I install it myself (DIY)": "Ставит сам (DIY)", "Needs an installer": "Нужен монтажник", "As soon as possible": "Как можно скорее", "Within a month": "В течение месяца", "In 1–3 months": "Через 1–3 месяца", "Just researching": "Пока просто смотрит",
  "Everything on one page": "Всё на одной странице", "Details": "Подробно", "What you sell now: colors, fences, gates and videos. Show, hide or add in one place.": "Что вы продаёте сейчас: цвета, заборы, калитки и видео. Показать, скрыть или добавить — в одном месте.", "Click ✓ to hide what you do not have now, click ✕ to show it again. \"+\" adds a new size, infill, color or product. ✏️ opens the name, photo and prices.": "Нажмите ✓, чтобы скрыть то, чего сейчас нет. Нажмите ✕, чтобы вернуть. «+» добавляет новый размер, вариант, цвет или товар. ✏️ открывает название, фото и цены.", "New color": "Новый цвет", "Fences": "Заборы", "New height": "Новая высота", "New fence": "Новый забор", "Fence": "Забор", "Gate": "Калитка", "New infill": "Новый вариант", "New gate": "Новая калитка", "Our Work videos": "Видео «Наши работы»", "Captions and order": "Подписи и порядок", "no price": "нет цены", "Hidden. Click to show": "Скрыто. Нажмите, чтобы показать", "Click to hide": "Нажмите, чтобы скрыть", "Add this size": "Добавить этот размер", "Add this infill": "Добавить этот вариант", "Edit": "Изменить", "Saving to the website…": "Сохраняю на сайт…", "There are changes that are not on the website yet": "Есть изменения, которых ещё нет на сайте", "Save to the website": "Сохранить на сайте", "Everything is on the website": "Всё сохранено на сайте", "Invalid price.": "Неверная цена.", "The price will be saved with \"Save to the website\".": "Цена сохранится, когда нажмёте «Сохранить на сайте».", "Price saved. It is on the website now.": "Цена сохранена и уже на сайте.", "Shown. Press \"Save to the website\" at the bottom.": "Показано. Нажмите «Сохранить на сайте» внизу.", "Hidden. Press \"Save to the website\" at the bottom.": "Скрыто. Нажмите «Сохранить на сайте» внизу.", "At least one color must stay on the website.": "Хотя бы один цвет должен остаться на сайте.", "New height in feet (for example 8):": "Новая высота в футах (например 8):", "A new column is added. Click \"+\" for the fences that have this height.": "Добавлена новая колонка. Нажмите «+» у заборов, у которых есть эта высота.", "Name of the new gate infill:": "Название нового варианта калитки:", "A new column is added. Click \"+\" for the gates that have it.": "Добавлена новая колонка. Нажмите «+» у калиток, у которых он есть.", "Name of the new fence:": "Название нового забора:", "The new fence is hidden for now. Add a photo and prices, then switch it on.": "Новый забор пока скрыт. Добавьте фото и цены, потом включите его.", "Name of the new gate (for example 5' Single Gate):": "Название новой калитки (например 5' Single Gate):", "The new gate is hidden for now. Add a photo and prices, then switch it on.": "Новая калитка пока скрыта. Добавьте фото и цены, потом включите её.", "Video added. Add a caption and a cover in \"Captions and order\".": "Видео добавлено. Подпись и обложку можно задать в «Подписи и порядок».", "Sizes and prices": "Размеры и цены", "No sizes yet.": "Размеров пока нет.", "Size (for example 48\" W × 72\" H)": "Размер (например 48\" W × 72\" H)", "Short description": "Короткое описание", "Infills and prices": "Варианты и цены", "Name (as customers see it)": "Название (как видят покупатели)", "Sample photo of the board": "Фото образца доски", "Changes go to the website with \"Save to the website\".": "Изменения попадут на сайт после «Сохранить на сайте».", "Change photo": "Сменить фото", "Choose photo": "Выбрать фото", "price": "цена", "Price": "Цена", "Delete this size? To keep it for later, switch it off instead.": "Удалить этот размер? Чтобы оставить на потом, лучше просто выключите его.", "Delete this infill from the gate? To keep it for later, switch it off instead.": "Удалить этот вариант у калитки? Чтобы оставить на потом, лучше просто выключите его.", "Delete it completely? To keep it for later, switch it off instead.": "Удалить совсем? Чтобы оставить на потом, лучше просто выключите.",
  "Whole gate": "Вся калитка", "Whole gate hidden": "Вся калитка скрыта", "Click an infill to hide it for this gate. Click again to show it.": "Нажмите на заполнение, чтобы скрыть его у этой калитки. Нажмите ещё раз, чтобы вернуть.",
  "Our Work": "Наши работы", "Videos": "Видео", "Add video": "Добавить видео", "Caption": "Подпись", "Video (MP4)": "Видео (MP4)", "Wide (landscape) video": "Широкое (горизонтальное) видео", "No videos yet.": "Видео пока нет.", "Videos and texts of the Our Work page. Hide a video you do not like, change the order or add a new one from the Media library.": "Видео и тексты страницы «Наши работы». Скройте то, что не нравится, поменяйте порядок или добавьте новое из Медиатеки.", "On the website": "На сайте", "Sizes on the website": "Размеры на сайте", "tall": "выс.", "Show on the website": "Показать на сайте", "All sizes hidden": "Все размеры скрыты", "Hidden. Click to show on the website": "Скрыто. Нажмите, чтобы показать на сайте", "On the website. Click to hide": "На сайте. Нажмите, чтобы скрыть", "Hidden from the website. Press \"Publish\" at the top.": "Скрыто с сайта. Нажмите «Опубликовать» вверху.", "Shown on the website again. Press \"Publish\" at the top.": "Снова на сайте. Нажмите «Опубликовать» вверху.", "Out of stock or do not like it? Press \"Hide from the website\" under the product. It stays here, and you can show it again at any time.": "Нет в наличии или не нравится? Нажмите «Скрыть на сайте» под товаром. Он останется здесь, и его можно снова показать в любой момент.",
  [HELP_TEXT]: `**Как это работает**
Здесь редактируется всё на сайте. Изменения сразу видны в живом просмотре и сами сохраняются в черновик: можно закрыть страницу и закончить позже. Посетители увидят их только после кнопки **Опубликовать** вверху. **Сбросить черновик** возвращает то, что сейчас на сайте.
Черновик общий для всей команды. Цены, заявки, подрядчики и команда сохраняются сразу, без черновика.

**Страницы**
Каждая страница (Главная, DIY, Подрядчики, Поддержка) — это список блоков. Нажмите на блок слева, чтобы изменить тексты, картинки и кнопки.
- ↑ ↓ — переместить блок, ◉ — скрыть или показать, ⧉ — дублировать, ✕ — удалить.
- «Добавить блок» вставляет новый блок под выбранным.
- Большинство блоков состоит из элементов (заголовок, текст, картинка, кнопки, карточки). Откройте элемент, чтобы изменить, скрыть, дублировать или переместить его.
- В просмотре тяните мышью любой текст, картинку, кнопку или карточку на новое место: внутри блока, в другую колонку или в другой блок. В режиме «Телефон» порядок меняется только для телефона.
- Цвета: «Стиль блока» и «Вид» элемента меняют только эту часть. Цвета и шрифты всего сайта — в «Настройках сайта».
- Оформление текста: **жирный** — двумя звёздочками, ссылка — [текст](page.html), пустая строка — новый абзац, строки с «- » — список.

**Фото и видео**
Загружайте файлы в «Медиатеке» или нажмите **Выбрать** рядом с любым полем картинки и загрузите прямо там. Фото до 15 МБ, видео (MP4) до 80 МБ.

**Товары**
Стили заборов, размеры, калитки, цвета и детали. «Скрыть на сайте» убирает товар с сайта, не удаляя его. Новый артикул (SKU) показывает «Request a Quote», пока вы не укажете цену в разделе «Цены».

**Цены**
Цены для подрядчиков взяты из официального прайса 2026 и видны только одобренным подрядчикам. Частные покупатели видят цену, только если вы укажете розничную цену.

**Ошибки**
Стрелки ↶ ↷ вверху отменяют и повторяют шаг. Каждая опубликованная версия хранится в «Истории»: выберите её и нажмите **Вернуть**, или сбросьте раздел к исходному варианту. Версия откроется как черновик — чтобы она появилась на сайте, нажмите **Опубликовать**.

**Команда**
Владелец добавляет сотрудников (email и пароль), может сменить им пароль или отключить доступ. Сотрудники могут всё, кроме управления командой.`,
  'Sales': 'Продажи', 'Website': 'Сайт', 'Account': 'Аккаунт',
  'The server is not reachable. The admin panel needs the FenceSets server running.': 'Сервер недоступен. Админке нужен запущенный сервер FenceSets.',
  'Team sign in': 'Вход для команды', 'This account has no admin access.': 'У этого аккаунта нет доступа к админке.', 'Email': 'Email', 'Password': 'Пароль', 'Sign in': 'Войти',
  'Owner': 'Владелец', 'Staff': 'Сотрудник', 'Open website': 'Открыть сайт', 'Sign out': 'Выйти', 'You have unsaved changes. Sign out anyway?': 'Есть несохранённые изменения. Всё равно выйти?',
  'Draft': 'Черновик', 'saved': 'сохранён', 'Discard draft': 'Сбросить черновик', 'Publish': 'Опубликовать', 'Publishing…': 'Публикую…', 'Keep mine': 'Оставить мою', 'Open the other version': 'Открыть другую версию',
  'Section width must be between 0 and 50 ft.': 'ширина секции должна быть от 0 до 50 футов', 'Extra must be 0–100%.': 'запас должен быть 0–100%', 'Each FAQ item needs a question and an answer.': 'у каждого пункта FAQ нужны вопрос и ответ', 'Phone, email and menu are required.': 'нужны телефон, email и меню',
  'A text is too long (max 20,000 characters).': 'слишком длинный текст (максимум 20 000 знаков)', 'A list is too long.': 'слишком длинный список', 'Each color needs a name.': 'у каждого цвета должно быть название', 'Please sign in.': 'войдите заново', 'Admin access only.': 'войдите заново', 'This section was changed in another window.': 'Этот раздел изменили в другом окне.',
  'changed in another window': 'изменено в другом окне', 'The draft is not saved': 'Черновик не сохранён', 'Another person changed the draft. Check it and press Publish again.': 'Черновик изменили в другом окне. Проверьте его и нажмите «Опубликовать» ещё раз.', 'Failed to fetch': 'нет связи с сервером',
  'All changes are published': 'Все изменения опубликованы',
  'Discard the draft and go back to what is on the website?': 'Сбросить черновик и вернуть то, что сейчас на сайте?', 'Saving…': 'сохраняю…', 'Published. The website is updated.': 'Опубликовано. Сайт обновлён.',
  'Live preview': 'Живой просмотр', 'Desktop': 'Компьютер', 'Phone': 'Телефон', 'Open': 'Открыть', 'Show preview': 'Показать просмотр', 'Hide preview': 'Скрыть просмотр',
  'Formatting: **bold**, [link text](page.html), empty line = new paragraph, "- " = list': 'Оформление: **жирный**, [текст ссылки](page.html), пустая строка = новый абзац, «- » = список',
  'Choose': 'Выбрать', 'Add': 'Добавить', 'Item': 'Пункт', 'Move up': 'Выше', 'Move down': 'Ниже', 'Delete': 'Удалить', 'Delete this item?': 'Удалить этот пункт?', 'Add item': 'Добавить пункт',
  'Choose an image': 'Выберите картинку', 'Choose a video': 'Выберите видео', 'Choose a file': 'Выберите файл', 'Upload new': 'Загрузить новый', 'Close': 'Закрыть',
  'Uploaded files': 'Загруженные файлы', 'Nothing uploaded yet.': 'Пока ничего не загружено.', 'Files already on the site': 'Файлы, которые уже есть на сайте', 'Uploading…': 'Загружаю…', 'Uploaded': 'Загружено',
  'Duplicate': 'Дублировать', 'Hide': 'Скрыть', 'Show': 'Показать', 'Add a block': 'Добавить блок', 'Add below the selected block': 'Добавить под выбранным блоком',
  'Page in Google': 'Страница в Google', 'This page has no blocks. Add one on the left.': 'На странице нет блоков. Добавьте блок слева.', 'Hidden': 'Скрыт', 'Spacing and anchor': 'Отступы и якорь',
  'Delete this block?': 'Удалить этот блок?', 'Video': 'Видео', 'Steps': 'Шаги', 'Concrete mount (Support page)': 'Монтаж на бетон (страница Поддержка)', 'Calculation method': 'Метод расчёта',
  'Formula': 'Формула', 'kits': 'комплектов', 'length': 'длина', 'Example': 'Пример', 'Texts': 'Тексты', 'Open the calculator': 'Открыть калькулятор', '(shows the published version)': '(показывает опубликованную версию)',
  'All Fence Kits': 'Все заборы', 'Fence Gates': 'Ворота', 'Fence Calculator': 'Калькулятор', 'Get a Quote': 'Форма заявки', 'Fence FAQ': 'FAQ о заборах', 'Buying Guide': 'Как выбрать забор', 'Composite Fence Cost': 'Стоимость забора', 'Composite vs. Vinyl': 'Композит или винил', 'Fence Louisville, KY': 'Louisville, KY', 'Fence Kits: New York': 'Штат: Нью-Йорк', 'Fence Kits: Washington': 'Штат: Вашингтон', 'Fence Kits: Alabama': 'Штат: Алабама', 'Fence Kits: Virginia': 'Штат: Вирджиния', 'Fence Kits: Florida': 'Штат: Флорида', 'Fence Kits: Indiana': 'Штат: Индиана', 'Fence Kits: Ohio': 'Штат: Огайо', 'Fence Kits: Tennessee': 'Штат: Теннесси', 'Fence Kits: Texas': 'Штат: Техас', 'Fence Kits: North Carolina': 'Штат: Северная Каролина', 'Privacy Policy': 'Политика конфиденциальности', 'Fence Delivery by State': 'Доставка по штатам',
  'Other pages': 'Другие страницы', 'Heading': 'Подзаголовок', 'List item': 'Пункт списка', 'Table cell': 'Ячейка таблицы', 'Original text': 'Вернуть исходный текст', 'Texts of the page': 'Тексты страницы', 'Videos of this page': 'Видео этой страницы', 'Texts of this page. The preview updates as you type.': 'Тексты этой страницы. Просмотр обновляется, пока вы пишете.',
  'Click a text in the preview to find it here. An empty field hides the text. Prices, products and tables with prices are filled in automatically.': 'Нажмите на текст в просмотре, и он откроется здесь. Пустое поле скрывает текст. Цены, товары и таблицы с ценами заполняются сами.', 'Formatting: **bold**, [link text](page.html)': 'Оформление: **жирный**, [текст ссылки](page.html)',
  'Contacts': 'Контакты', 'Brand': 'Бренд', 'Top menu': 'Верхнее меню', 'Footer': 'Подвал сайта', 'Short page texts': 'Короткие тексты страниц', 'Page texts': 'Тексты страниц',
  'sizes': 'размера', 'Add style': 'Добавить стиль', 'Move': 'Сдвинуть', 'no SKU': 'нет артикула',
  'Customers choose one of these colors in a request. Only change them if the official color list changes.': 'Покупатели выбирают один из этих цветов в заявке. Меняйте их, только если изменится официальный список цветов.',
  'New style added as hidden. Fill in the SKU and photo, then untick "Hide".': 'Новый стиль добавлен скрытым. Заполните артикул и фото, затем снимите галочку «Скрыть».',
  'Delete this style and all its sizes? Tip: "Hide from the website" keeps it for later.': 'Удалить этот стиль и все его размеры? Совет: «Скрыть на сайте» сохранит его на потом.',
  'Reference': 'Номер', 'Received': 'Получено', 'Customer': 'Клиент', 'Type': 'Тип', 'Items': 'Товары', 'Subtotal': 'Сумма', 'Status': 'Статус', 'Contractor': 'Подрядчик', 'To quote': 'Расчёт',
  'No order requests here.': 'Здесь нет заявок.', 'Order updated.': 'Заявка обновлена.', 'Company': 'Компания', 'Contact': 'Контакт', 'Business': 'Бизнес', 'Applied': 'Подана', 'Approve': 'Одобрить', 'Reject': 'Отклонить',
  'Approve this contractor?': 'Одобрить этого подрядчика?', 'Reject this contractor?': 'Отклонить этого подрядчика?',
  'Check the EIN and business details before approving.': 'Перед одобрением проверьте EIN и данные компании.', 'No applications yet.': 'Заявок пока нет.', 'Saved.': 'Сохранено.',
  'Without a retail price the website shows "Request a Quote". Contractor prices are visible only to approved contractors.': 'Без розничной цены сайт показывает «Request a Quote». Цены подрядчиков видят только одобренные подрядчики.',
  'Search by name or SKU': 'Поиск по названию или артикулу', 'Product': 'Товар', 'Price list': 'По прайсу', 'Contractor price': 'Цена подрядчика', 'Retail price (public)': 'Розничная цена (на сайте)', 'Quote': 'Расчёт', 'Save': 'Сохранить', 'Price saved': 'Цена сохранена',
  'Drop files here or click to upload': 'Перетащите файлы сюда или нажмите, чтобы загрузить', 'Photos up to 15 MB, videos up to 80 MB, PDF up to 30 MB': 'Фото до 15 МБ, видео до 80 МБ, PDF до 30 МБ',
  'Copy link': 'Копировать ссылку', 'Link copied. Paste it into any image field.': 'Ссылка скопирована. Вставьте её в любое поле картинки.', 'This file is used on the website. Delete anyway?': 'Этот файл используется на сайте. Всё равно удалить?', 'Delete this file?': 'Удалить этот файл?',
  'Team members': 'Участники команды', 'Name': 'Имя', 'Role': 'Роль', 'Turned off': 'Отключён', 'Active': 'Активен', 'New password': 'Новый пароль', 'Turn on': 'Включить', 'Turn off': 'Отключить',
  'Add a staff member': 'Добавить сотрудника', 'Password (min 8 characters)': 'Пароль (мин. 8 символов)',
  'Staff can do everything except manage the team. Every change is recorded in History with their email.': 'Сотрудники могут всё, кроме управления командой. Каждое изменение записывается в «Историю» с их email.',
  'Only the owner can add or remove team members.': 'Добавлять и удалять сотрудников может только владелец.', 'My password': 'Мой пароль', 'Current password': 'Текущий пароль', 'New password (min 8 characters)': 'Новый пароль (мин. 8 символов)', 'Change password': 'Сменить пароль',
  'Staff member added. Give them the email and password.': 'Сотрудник добавлен. Передайте ему email и пароль.', 'Password changed.': 'Пароль изменён.', 'Remove this staff member?': 'Удалить этого сотрудника?',
  'Saved versions': 'Сохранённые версии', 'All sections': 'Все разделы', 'Restore': 'Вернуть', 'No saved versions yet. The site uses the original content.': 'Сохранённых версий пока нет. На сайте исходный вариант.',
  'Reset this section to the original': 'Сбросить раздел к исходному', 'Activity': 'Действия', 'Nothing yet.': 'Пока ничего.',
  'This section has a draft. The version will replace it. Continue?': 'В этом разделе есть черновик. Версия заменит его. Продолжить?', 'This version is already on the website.': 'Эта версия уже на сайте.',
  'Bring back this version? It opens as a draft, the website changes after "Publish".': 'Вернуть эту версию? Она откроется как черновик, сайт изменится после «Опубликовать».', 'The version is in the draft. Check it and press Publish.': 'Версия в черновике. Проверьте и нажмите «Опубликовать».',
  'Reset this section to the original content? It opens as a draft, the website changes after "Publish".': 'Сбросить раздел к исходному варианту? Он откроется как черновик, сайт изменится после «Опубликовать».', 'The original is in the draft. Check it and press Publish.': 'Исходный вариант в черновике. Проверьте и нажмите «Опубликовать».',
  "All 30 kit totals match their component lists. These items need the owner's review:": 'Суммы всех 30 комплектов совпадают со списками деталей. Эти пункты должен проверить владелец:',
  'Message': 'Сообщение', 'No product selected — see the message.': 'Товар не выбран — см. сообщение.', 'Check availability, final price, delivery and tax before confirming.': 'Перед подтверждением проверьте наличие, итоговую цену, доставку и налог.',
  'Update status': 'Изменить статус', 'Internal note (e.g. called customer, stock checked)': 'Внутренняя заметка (например: позвонили клиенту, проверили склад)', 'History': 'История',
  'Buttons': 'Кнопки', 'Add button': 'Добавить кнопку', 'Button text': 'Текст кнопки', 'Link': 'Ссылка', 'Style': 'Вид', 'Green (main)': 'Зелёная (основная)', 'White with border': 'Белая с рамкой', 'White': 'Белая', 'Green tint': 'Светло-зелёная',
  'Small label above the title': 'Маленькая надпись над заголовком', 'Title': 'Заголовок', 'Text under the title': 'Текст под заголовком', 'Link on the right: text': 'Ссылка справа: текст', 'Link on the right: address': 'Ссылка справа: адрес',
  'Anchor': 'Якорь', '(for links like page.html#anchor)': '(для ссылок вида page.html#якорь)', 'Extra space above': 'Дополнительный отступ сверху', 'White background band': 'Белая полоса фона',
  'Top banner': 'Главный баннер', 'Title, green part': 'Заголовок, зелёная часть', 'Subtitle': 'Подзаголовок', 'Text': 'Текст', 'Image': 'Картинка', 'Image description (for Google and screen readers)': 'Описание картинки (для Google и незрячих)',
  'Choice cards (DIY / Contractor)': 'Карточки выбора (DIY / Подрядчик)', 'Add card': 'Добавить карточку', 'Small label': 'Маленькая надпись', 'Link text': 'Текст ссылки', 'Badges': 'Значки',
  'Style tiles': 'Плитки стилей', 'Shows one tile per product category from Products.': 'Показывает по одной плитке на каждую категорию из раздела «Товары».', 'Cards': 'Карточки', 'Card look': 'Вид карточек', 'Columns': 'Колонки',
  'Benefits': 'Преимущества', 'Info blocks': 'Инфо-блоки', 'Dark band': 'Тёмная полоса', 'Button': 'Кнопка', 'List on the right': 'Список справа', 'FAQ': 'Вопросы (FAQ)',
  'Questions are edited in the FAQ section.': 'Вопросы редактируются в разделе «Вопросы (FAQ)».', 'How many questions to show (empty = all)': 'Сколько вопросов показать (пусто = все)',
  'Contact bar': 'Полоса контактов', 'Phone, email and address come from Site settings.': 'Телефон, email и адрес берутся из «Настроек сайта».', 'Show address': 'Показать адрес',
  'Price list': 'Список цен', 'Prices come from the Prices section. A click opens the product with all sizes.': 'Цены берутся из раздела «Цены». По клику открывается товар со всеми размерами.', 'Small text under the list': 'Мелкий текст под списком',
  'Short calculator': 'Короткий калькулятор', 'Prices and styles come from the Prices and Products sections. The button opens the full calculator.': 'Цены и стили берутся из разделов «Цены» и «Товары». Кнопка открывает полный калькулятор.', 'Message for corners, gates and several sides': 'Сообщение, если есть углы, ворота или несколько сторон', 'Text after this message': 'Текст после этого сообщения',
  'Comparison': 'Сравнение', 'Left side: title': 'Левая сторона: заголовок', 'Left side: photo (empty = drawing)': 'Левая сторона: фото (пусто = рисунок)', 'Left side: points': 'Левая сторона: пункты', 'Right side: title': 'Правая сторона: заголовок', 'Right side: photo': 'Правая сторона: фото', 'Right side: points': 'Правая сторона: пункты',
  'Small print under the answer': 'Мелкий шрифт под ответом',
  'Product grid': 'Сетка товаров', 'Products come from the Products section.': 'Товары берутся из раздела «Товары».', 'Category filter buttons': 'Кнопки-фильтры по категориям', 'Show price or "Request a Quote"': 'Показывать цену или «Request a Quote»',
  'Show SKUs instead of heights': 'Показывать артикулы вместо высот', 'Show the gates card below': 'Показать карточку калиток ниже', 'Installation': 'Установка',
  'The video and steps are edited in the Installation section.': 'Видео и шаги редактируются в разделе «Установка».', 'Show video': 'Показать видео', 'Show steps': 'Показать шаги', 'Show concrete-mount steps': 'Показать шаги монтажа на бетон',
  'Image + text': 'Картинка + текст', 'Image on the right': 'Картинка справа', 'In a white card': 'В белой карточке', 'Narrow column': 'Узкая колонка',
  'Contractor application form': 'Форма заявки подрядчика', 'Applications arrive in Contractors.': 'Заявки приходят в раздел «Подрядчики».', 'Message after sending': 'Сообщение после отправки', 'Business types': 'Виды бизнеса',
  'Pages': 'Страницы', 'Change texts, images and buttons, move blocks, hide or add them. The preview updates as you type.': 'Меняйте тексты, картинки и кнопки, двигайте, скрывайте и добавляйте блоки. Просмотр обновляется сразу.',
  'Home': 'Главная', 'DIY': 'DIY', 'Contractors': 'Подрядчики', 'Support': 'Поддержка',
  'Browser tab title': 'Заголовок вкладки', 'Google description': 'Описание для Google', 'Questions and answers. They show on Support and (first few) on Home.': 'Вопросы и ответы. Показываются на «Поддержке» и (первые несколько) на «Главной».',
  'Questions': 'Вопросы', 'Add question': 'Добавить вопрос', 'Question': 'Вопрос', 'Answer': 'Ответ',
  'Installation video and step-by-step instructions (DIY and Support pages).': 'Видео установки и пошаговая инструкция (страницы DIY и Поддержка).', 'Add step': 'Добавить шаг', 'Picture': 'Картинка',
  'Video file (MP4)': 'Видеофайл (MP4)', 'Cover picture': 'Обложка видео', 'Warning under the steps': 'Предупреждение под шагами',
  'Calculator': 'Калькулятор', 'How the fence calculator counts kits, and its texts.': 'Как калькулятор считает комплекты, и его тексты.', 'Section width, feet': 'Ширина секции, футы', 'Extra for cuts and spares, %': 'Запас на подрезку, %',
  'Intro': 'Вступление', 'Option 1: name': 'Вариант 1: название', 'Option 1: hint': 'Вариант 1: подсказка', 'Option 2: name': 'Вариант 2: название', 'Option 2: hint': 'Вариант 2: подсказка', 'Option 2: message': 'Вариант 2: сообщение', 'Option 2: help text': 'Вариант 2: пояснение', 'Note about end posts': 'Заметка о концевых столбах',
  'Site settings': 'Настройки сайта', 'Contacts, menu, footer and short page texts.': 'Контакты, меню, подвал и короткие тексты страниц.', 'Address': 'Адрес', 'Company name': 'Название компании', 'Logo': 'Логотип', 'Catalog PDF': 'Каталог PDF', 'Note about colors': 'Заметка о цветах',
  'Add menu link': 'Добавить пункт меню', 'Page': 'Страница', 'Button on the right': 'Кнопка справа', 'About text': 'Текст «О компании»', 'Company name after ©': 'Название после ©', 'Link columns': 'Колонки ссылок', 'Add column': 'Добавить колонку', 'Column': 'Колонка', 'Column title': 'Заголовок колонки', 'Links': 'Ссылки', 'Add link': 'Добавить ссылку',
  'Shop page: title': 'Магазин: заголовок', 'Shop page: intro': 'Магазин: вступление', 'Gates page: title': 'Калитки: заголовок', 'Gates page: intro': 'Калитки: вступление', 'Gates page: posts warning': 'Калитки: предупреждение о столбах',
  'Quote form: title': 'Форма заявки: заголовок', 'Quote form: intro': 'Форма заявки: вступление', 'Quote form: note': 'Форма заявки: примечание', 'Quote form: after sending': 'Форма заявки: после отправки', 'Price label when no price': 'Надпись, когда нет цены', 'Hint under that label': 'Подсказка под надписью',
  'Products': 'Товары', 'Fence styles, sizes, photos, gates, colors and parts. New SKUs show "Request a Quote" until you set a price in Prices.': 'Стили заборов, размеры, фото, калитки, цвета и детали. Новые артикулы показывают «Request a Quote», пока вы не укажете цену в «Ценах».',
  'Category': 'Категория', 'Hide from the website': 'Скрыть на сайте', 'Web address name': 'Имя в адресе', '(product.html?style=…)': '(product.html?style=…)', 'Code': 'Код', 'Color in the main photo': 'Цвет на главном фото', 'Main photo': 'Главное фото', 'Description': 'Описание',
  "Sizes (one kit = one 6' section)": 'Размеры (один комплект = одна секция 6 футов)', 'Add size': 'Добавить размер', 'SKU': 'Артикул (SKU)', 'Height, ft': 'Высота, футы', 'Width, ft': 'Ширина, футы', 'Boards in kit': 'Досок в комплекте', 'Photo': 'Фото', 'Hide this size': 'Скрыть этот размер',
  'What is in the kit': 'Что в комплекте', 'Add part': 'Добавить деталь', 'Part': 'Деталь', 'Quantity': 'Количество', 'Gate kits': 'Комплекты калиток', 'Add gate kit': 'Добавить калитку', 'Size': 'Размер', 'Use': 'Назначение',
  'Infill options': 'Варианты заполнения', 'Add option': 'Добавить вариант', 'Infill type': 'Тип заполнения', 'Frame-only kits': 'Только рамы', 'Add frame kit': 'Добавить раму',
  'Board colors': 'Цвета досок', 'Add color': 'Добавить цвет', 'Color': 'Цвет', 'Sample photo': 'Фото образца', 'Categories': 'Категории', 'Add category': 'Добавить категорию', '(shop.html?cat=…)': '(shop.html?cat=…)',
  'Tile photo': 'Фото плитки', '(empty = first style photo)': '(пусто = фото первого стиля)', 'Parts sold separately': 'Детали отдельно', 'Unit': 'Единица',
  'Fence styles': 'Стили заборов', 'Gates': 'Калитки', 'Colors': 'Цвета', 'Parts': 'Детали',
  'Order requests': 'Заявки', 'Quote requests from the website. Nothing is charged online.': 'Заявки с сайта. Онлайн ничего не списывается.',
  'Contractor applications. Approved contractors see contractor prices.': 'Заявки подрядчиков. Одобренные подрядчики видят свои цены.', 'Prices': 'Цены',
  'Contractor prices come from the official 2026 price list. Homeowners see a price only if you enter a retail price.': 'Цены подрядчиков — из официального прайса 2026. Частные покупатели видят цену, только если вы укажете розничную.',
  'Media library': 'Медиатека', 'Upload photos (JPG, PNG, WEBP), videos (MP4) and PDFs, then choose them in any image field.': 'Загружайте фото (JPG, PNG, WEBP), видео (MP4) и PDF, а потом выбирайте их в любом поле картинки.',
  'Team': 'Команда', 'Who can sign in to this admin panel.': 'Кто может входить в админку.', 'Who changed what, and earlier versions you can bring back.': 'Кто что менял, и прошлые версии, которые можно вернуть.',
  'Help': 'Помощь', 'How the admin panel works.': 'Как работает админка.', 'Data checks': 'Проверка данных', 'Notes from checking the official PDFs.': 'Заметки по проверке официальных PDF.',
  'Open requests': 'Открытые', 'All': 'Все',
  'New Request': 'Новая заявка', 'Pending Manual Review': 'На проверке', 'Confirmed': 'Подтверждена', 'Awaiting Payment': 'Ждёт оплаты', 'Paid': 'Оплачена', 'Processing': 'В работе', 'Shipped': 'Отправлена', 'Completed': 'Выполнена', 'Cancelled': 'Отменена',
  'pending': 'ожидает', 'approved': 'одобрен', 'rejected': 'отклонён',
  'Official price list loaded': 'Официальный прайс загружен', 'prices': 'цен', 'The official price list is not loaded.': 'Официальный прайс не загружен.',
  'Contractor prices are empty until the owner uploads the file catalog.json.': 'Цены подрядчиков пустые, пока владелец не загрузит файл catalog.json.',
  'Replace price list': 'Заменить прайс', 'Upload price list (catalog.json)': 'Загрузить прайс (catalog.json)', 'Price list uploaded': 'Прайс загружен',
  'This file is not the FenceSets price list (catalog.json).': 'Это не прайс FenceSets (catalog.json).', 'price.list_uploaded': 'загрузил(а) прайс',
  'Done': 'Готово', 'Changes show on the website after "Publish" at the top.': 'Изменения появятся на сайте после «Опубликовать» вверху.',
  'This part is built automatically. Click its text or picture.': 'Эта часть строится автоматически. Нажмите на её текст или картинку.', 'Click any text or picture to edit it': 'Нажмите на любой текст или картинку, чтобы изменить',
  'Image size': 'Размер картинки', 'Small': 'Маленькая', 'Medium': 'Средняя', 'Large': 'Большая', 'Image side': 'Сторона картинки', 'Right': 'Справа', 'Left': 'Слева',
  'This text is edited on the Pages tab.': 'Этот текст редактируется на вкладке «Страницы».', 'Open Pages': 'Открыть «Страницы»',
  'Nothing needs the owner\'s review right now.': 'Сейчас владельцу нечего проверять.',
  'Loading…': 'Загрузка…',
  'Undo': 'Отменить', 'Redo': 'Повторить', 'Nothing to undo': 'Нечего отменять', 'Nothing to redo': 'Нечего повторять', 'Drag to move': 'Перетащите, чтобы переместить',
  'Drop the block here': 'Отпустите, чтобы вставить блок сюда', 'Block added': 'Блок добавлен',
  'Drag into the list or the preview, or click to add below the selected block.': 'Перетащите в список или в просмотр, либо нажмите, чтобы добавить под выбранным блоком.',
  'Automatic': 'Авто', 'Own color': 'Свой цвет', 'Reset': 'Сброс', 'Main color': 'Основной цвет', 'Accent': 'Акцент', 'Secondary text': 'Второстепенный текст', 'Page background': 'Фон страницы', 'Cards and header': 'Карточки и шапка',
  'Block style': 'Стиль блока', 'Remove own style': 'Убрать свой стиль', 'Background': 'Фон', 'Background picture': 'Картинка на фоне', 'Darken the picture, %': 'Затемнить картинку, %', 'Text color': 'Цвет текста',
  'Space above': 'Отступ сверху', 'Space below': 'Отступ снизу', 'Alignment': 'Выравнивание', 'Center': 'По центру', 'None': 'Нет', 'Extra large': 'Очень большой', 'Full width of the screen': 'На всю ширину экрана',
  'Text size, px': 'Размер текста, px', '(large text gets smaller on phones)': '(крупный текст на телефоне уменьшается)', 'Thickness': 'Толщина', 'Normal': 'Обычная', 'Semi-bold': 'Полужирная', 'Bold': 'Жирная', 'Extra bold': 'Очень жирная',
  'Button color': 'Цвет кнопок', 'Button size': 'Размер кнопки', 'Button shape': 'Форма кнопок', 'Rounded corners, px': 'Скругление углов, px', 'Width, % of the column': 'Ширина, % колонки', 'Shape': 'Форма', 'As in the file': 'Как в файле', 'Square': 'Квадрат', '3:4 (tall)': '3:4 (высокая)',
  'Color of the green part': 'Цвет зелёной части', 'Colors and fonts': 'Цвета и шрифты', 'These apply to the whole website. Empty = the original look.': 'Действуют на весь сайт. Пусто — исходный вид.', 'Back to the original colors and fonts': 'Вернуть исходные цвета и шрифты',
  'Rounded (original)': 'Скруглённая (исходная)', 'Square corners': 'Прямые углы', 'Slightly rounded': 'Чуть скруглённая', 'Pill': 'Овальная', 'Text font': 'Шрифт текста', 'Heading font': 'Шрифт заголовков',
  'Colors and fonts, contacts, menu, footer and short page texts.': 'Цвета и шрифты, контакты, меню, подвал и короткие тексты страниц.',
  'Wide': 'Шире', 'More room for the preview': 'Больше места для просмотра', 'Click to edit, drag to move': 'Нажмите, чтобы изменить. Тяните, чтобы переместить',
  'Dragging here changes the order on phones only': 'Здесь порядок меняется только для телефона', 'Group': 'Группа', 'Drag the whole group': 'Перетащить всю группу',
  'cannot be placed here': 'сюда нельзя', 'on the phone: only inside its own block': 'на телефоне: только внутри своего блока',
  'This block has its own order on phones.': 'У этого блока свой порядок на телефоне.', 'Same order as on the computer': 'Вернуть порядок как на компьютере',
  'Hidden. To show it again, open it in the list of elements.': 'Скрыто. Чтобы вернуть, откройте элемент в списке.', 'Deleted. ↶ brings it back.': 'Удалено. Вернуть — ↶.',
  'Column widths': 'Ширина колонок', 'Equal': 'Одинаковые', 'Left wider': 'Левая шире', 'Right wider': 'Правая шире', 'Cards in a row': 'Карточек в ряд',
  'Text link': 'Ссылка текстом', 'Choice card': 'Карточка выбора', 'Card': 'Карточка', 'List': 'Список', 'Phone button': 'Кнопка «Позвонить»', 'Email button': 'Кнопка «Написать»',
  'The address comes from Site settings.': 'Адрес берётся из «Настроек сайта».', 'The phone number comes from Site settings.': 'Номер телефона берётся из «Настроек сайта».', 'The email comes from Site settings.': 'Email берётся из «Настроек сайта».',
  'Text before the number': 'Текст перед номером', 'Elements': 'Элементы', 'Left column': 'Левая колонка', 'Right column': 'Правая колонка', 'Empty column': 'Колонка пустая', 'Add an element': 'Добавить элемент',
  'Swap the columns': 'Поменять колонки местами', 'Move to the right column': 'В правую колонку', 'Move to the left column': 'В левую колонку',
  'Saved': 'Сохранено', 'Published': 'Опубликовано', 'content.published': 'опубликовал(а)', 'content.discarded': 'сбросил(а) черновик', 'Reset to original': 'Сброшено к исходному',
  'content.restored': 'вернул(а) версию', 'content.saved': 'сохранил(а)', 'content.reset': 'сбросил(а)', 'media.upload': 'загрузил(а) файл', 'media.delete': 'удалил(а) файл', 'team.add': 'добавил(а) сотрудника', 'team.update': 'изменил(а) сотрудника', 'team.remove': 'удалил(а) сотрудника',
  'order.update': 'обновил(а) заявку', 'order.contact': 'связался(-ась) с клиентом', 'order.invoice': 'сделал(а) инвойс', 'crm.settings': 'изменил(а) настройки инвойсов и email', 'contractor.approved': 'одобрил(а) подрядчика', 'contractor.rejected': 'отклонил(а) подрядчика', 'contractor.pending': 'вернул(а) подрядчика на проверку', 'price.update': 'изменил(а) цену', 'password.changed': 'сменил(а) пароль',
  'order.email': 'исправил(а) email в заявке', 'crm.text': 'изменил(а) текст сообщения', 'stats.connected': 'подключил(а) Google', 'stats.settings': 'изменил(а) настройки статистики', 'price.list_uploaded': 'загрузил(а) прайс', 'update': 'обновление сайта',
  'of': 'из', 'Nothing found.': 'Ничего не найдено.', 'Menu': 'Меню', 'Files': 'Файлы', 'Section': 'Раздел',
};
const ACTION_EN = { 'content.saved': 'saved', 'content.published': 'published', 'content.discarded': 'discarded the draft of', 'content.restored': 'restored a version of', 'content.reset': 'reset', 'media.upload': 'uploaded', 'media.delete': 'deleted file', 'team.add': 'added staff member', 'team.update': 'changed staff member', 'team.remove': 'removed staff member',
  'order.update': 'updated order', 'order.contact': 'contacted the customer', 'order.invoice': 'made an invoice', 'crm.settings': 'changed invoice and email settings', 'contractor.approved': 'approved contractor', 'contractor.rejected': 'rejected contractor', 'contractor.pending': 'set contractor to pending', 'price.update': 'changed price', 'price.list_uploaded': 'uploaded the price list', 'password.changed': 'changed password',
  'order.email': 'corrected the email in request', 'crm.text': 'changed a message text', 'stats.connected': 'connected Google', 'stats.settings': 'changed statistics settings', 'update': 'website update' };
