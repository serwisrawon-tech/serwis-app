// Polish and Russian for the manager/owner panel, Uzbek for technicians.
const pl = {
  nav_board: 'Tablica', nav_new: 'Przyjmij auto', nav_reports: 'Raporty', nav_people: 'Ludzie', nav_prices: 'Katalog usług', nav_payouts: 'Wypłaty',
  logout: 'Wyloguj',
  st_new: 'Przyjęte', st_work: 'W pracy', st_wait: 'Czeka na części', st_issue: 'Wymaga decyzji', st_ready: 'Gotowe do wydania', st_out: 'Wydane dziś',
  all_depts: 'Wszystkie działy', in_service: 'aut w serwisie', waiting_decision: 'czeka na decyzję',
  none: 'Brak', received: 'Przyjęte', issue_badge: 'Usterka', board_title: 'Tablica warsztatu',
  intake_title: 'Przyjęcie auta', make: 'Marka', model: 'Model', color: 'Kolor', plate: 'Numer rejestracyjny', vin: 'VIN',
  mileage: 'Przebieg (km)', client: 'Klient', phone: 'Telefon', complaint: 'Zgłoszenie klienta',
  which_depts: 'Do jakich działów idzie auto?', click_order: 'Kliknij w kolejności pracy', any_tech: 'Dowolny technik',
  photos_in: 'Zdjęcia auta przy przyjęciu', save_intake: 'Zapisz i przekaż do pracy',
  need_make_plate: 'Podaj co najmniej markę i numer rejestracyjny.', need_fields: 'Uzupełnij wymagane pola', optional: 'opcjonalnie',
  what_to_do: 'Co zrobić', what_to_do_ph: 'np. Wymiana oleju i filtra, zdjąć osłonę silnika', need_job_text: 'Opisz, co zrobić w dziale', supplier: 'Skąd (dostawca)',
  client_view: 'Widok dla klienta', parts_to_order: 'Części do zamówienia', parts_to_order_hint: 'Wpisz tylko nazwy. Ceny i dostawcę uzupełnisz w karcie auta, gdy części dotrą.', parts_no_price: 'Części bez ceny',
  templates_title: 'Katalog usług', templates_hint: 'Te usługi wybiera się z listy przy przyjęciu auta i w karcie auta. Nie mają cen: cenę wpisuje się przy każdym aucie. Technik widzi nazwę po uzbecku.', need_dept: 'Wybierz co najmniej jeden dział.',
  add_photo: 'Dodaj zdjęcie', photos: 'Zdjęcia', jobs: 'Prace', service: 'Usługa', dept: 'Dział', tech: 'Technik',
  status: 'Status', time: 'Czas', price_net: 'Cena netto', vat: 'VAT', add_job: 'Dodaj pracę', del: 'Usuń',
  parts: 'Części', part: 'Część', buy_net: 'Zakup netto', buy_gross: 'Zakup brutto', sell_net: 'Sprzedaż netto', qty: 'Ilość',
  add_part: 'Dodaj część', part_name: 'Nazwa części', part_needed: 'Do zamówienia', part_ordered: 'Zamówiona', part_arrived: 'Dotarła', part_installed: 'Zamontowana',
  issues: 'Usterki zgłoszone przez techników', no_note: 'bez opisu', accept_client: 'Klient akceptuje', reject_client: 'Klient odmówił',
  accepted: 'Zaakceptowane', rejected: 'Odrzucone', add_job_after: 'Po akceptacji dodaj naprawę w sekcji Prace.',
  labour_net: 'Robocizna netto', parts_net: 'Części netto', vat_total: 'VAT', gross: 'Do zapłaty brutto', parts_cost: 'Koszt części',
  profit: 'Zysk netto', card: 'Karta', cash: 'Gotówka', transfer: 'Przelew', close_car: 'Wydaj auto i zapisz płatność',
  closed_info: 'Wydane', paid_by: 'płatność', cant_close: 'Auto można wydać, gdy wszystkie prace są zrobione i nie ma otwartych usterek.',
  job_new: 'Czeka', job_work: 'W pracy', job_done: 'Zrobione', no_parts: 'Brak części', saved: 'Zapisano',
  today: 'Dziś', week: '7 dni', month: '30 dni', revenue_gross: 'Przychód brutto', revenue_net: 'Przychód netto',
  cars_out: 'Aut wydanych', cars_in: 'Aut przyjętych', services_done: 'Usług wykonanych', by_dept: 'Robocizna wg działów (netto)',
  payments: 'Płatności', profit_by_car: 'Zyskowność wydanych aut', techs: 'Technicy', jobs_done: 'Zrobione prace',
  work_time: 'Czas pracy', now: 'Teraz', working: 'W pracy', free: 'Wolny', car: 'Auto', by_day: 'Przychód brutto wg dni',
  reports_title: 'Raport', no_closed: 'Brak wydanych aut w tym okresie',
  people_title: 'Ludzie i dostęp', name: 'Imię', username: 'Login', role: 'Rola', role_owner: 'Właściciel',
  role_manager: 'Kierownik', role_tech: 'Technik', pin_or_pass: 'PIN (6 cyfr) lub hasło', create_user: 'Dodaj osobę',
  new_pin: 'Nowy PIN / hasło', login_changed: 'Login zmieniony. Przekaż osobie nowy login, PIN zostaje ten sam.', reset_pin: 'Zmień PIN', deactivate: 'Zablokuj', activate: 'Odblokuj', blocked: 'Zablokowany',
  pin_hint: 'Technik loguje się loginem i PIN-em na swoim telefonie.',
  prices_title: 'Cennik usług i części', services: 'Usługi', parts_catalog: 'Katalog części', add_service: 'Dodaj usługę',
  add_catalog_part: 'Dodaj część do katalogu', name_pl: 'Nazwa PL', name_ru: 'Nazwa RU', name_uz: 'Nazwa UZ', save: 'Zapisz',
  err: 'Coś poszło nie tak. Spróbuj ponownie.', load_err: 'Nie udało się wczytać danych. Sprawdź internet i spróbuj ponownie.', retry: 'Spróbuj ponownie', loading: 'Ładowanie…', back: 'Wróć', open_car: 'Otwórz',
  search_service: 'Szukaj usługi…', no_service_found: 'Nie ma takiej usługi. Wpisz ją ręcznie jako własną pracę.', pick_services: 'Wybierz usługi z listy',
  own_job: 'Własna praca', add_picked: 'Dodaj wybrane', from_catalog: 'Wybierz z katalogu', need_services: 'Wybierz usługę z listy albo dział i wpisz pracę',
  job_wait: 'Czeka na części', parts_todo: 'Do zamówienia', requested_by: 'Prosi', tech_requests: 'Technik prosi o części',
  labour: 'Robocizna', turnover_net: 'Obrót netto', worker_pay: 'Udział pracowników', parts_buy: 'Zakup części', total: 'Razem', source: 'Źródło',
  profit_before: 'Zysk przed udziałem pracowników',
  before_pay: 'Zysk przed udziałem pracowników (udziały widzi tylko właściciel).', report_note: 'Liczone z aut wydanych i opłaconych w tym okresie. Kwoty netto, przed podatkami i kosztami stałymi (czynsz, media).',
  share_unset_warn: 'Bez ustawionego procentu, udział liczony jako 0', share: 'Udział %', share_hint: 'Udział: jaki procent ceny netto robocizny dostaje pracownik. Nowy procent działa dla prac zakończonych od teraz.',
  payouts_title: 'Wypłaty dla pracowników', payouts_hint: 'Praca wchodzi do wypłaty, gdy auto jest wydane i opłacone. Udział liczy się od ceny netto robocizny, bez części.',
  this_week: 'Ten tydzień', last_week: 'Poprzedni tydzień', this_month: 'Ten miesiąc', last_month: 'Poprzedni miesiąc', from: 'Od', to: 'Do',
  labour_sum: 'Suma robocizny', earned: 'Zarobił', paid_out: 'Wypłacono', to_pay: 'Do wypłaty', pay_btn: 'Wypłać', pay_confirm: 'Potwierdź wypłatę', cancel: 'Anuluj',
  pending_cars: 'W autach jeszcze niewydanych', older_unpaid: 'Niewypłacone sprzed okresu', details: 'Szczegóły', hide: 'Ukryj', history: 'Historia wypłat', period: 'Okres', amount: 'Kwota', date: 'Data', share_unset: 'nie ustawiono',
  nav_expenses: 'Wydatki',
  pay_title: 'Płatności klienta', deposit: 'Zaliczka', payment: 'Zapłata przy wydaniu', overpay_return: 'Zwrot nadpłaty', refund: 'Zwrot (reklamacja)',
  add_deposit: 'Dodaj zaliczkę', deposit_amount: 'Kwota zaliczki brutto', deposits_paid: 'Wpłacone zaliczki', left_to_pay: 'Pozostało do zapłaty', give_back: 'Do zwrotu klientowi',
  note: 'Notatka', reason: 'Powód', no_payments: 'Brak wpłat', remove: 'Usuń', bad_amount: 'Wpisz kwotę większą od 0.',
  refund_title: 'Zwrot pieniędzy klientowi (reklamacja)', refund_amount: 'Kwota zwrotu brutto', refund_reason_ph: 'np. Źle dokręcone koło, klient reklamował',
  deduct_share: 'Odlicz od udziału technika', deduct_hint: 'Technik straci swój % z tej części rachunku, którą zwracasz.', do_refund: 'Zapisz zwrot',
  need_reason: 'Wpisz powód zwrotu.', refund_too_big: 'Zwrot nie może być większy niż zapłacona kwota.', refunded: 'Zwrócono', deducted: 'odliczono od technika',
  at_close: 'przy wydaniu',
  refunds: 'Zwroty (reklamacje)', refunds_back: 'odliczone od techników', expenses: 'Wydatki operacyjne', cash_in: 'Wpływy i zwroty (pieniądze w kasie)',
  cash_hint: 'Zaliczki i zapłaty minus zwroty, według dnia wpłaty.', profit_after: 'Zysk netto po wydatkach i zwrotach', exp_hidden: 'Wydatki widzi właściciel.',
  expenses_title: 'Wydatki operacyjne', expenses_hint: 'Paliwo, zakupy, dojazdy i inne koszty warsztatu. Zdjęcie paragonu jest opcjonalne.', add_expense: 'Dodaj wydatek',
  category: 'Kategoria', amount_gross: 'Kwota brutto', receipt: 'Paragon', receipt_photo: 'Zdjęcie paragonu', who: 'Kto', no_expenses: 'Brak wydatków w tym okresie',
  cat_fuel: 'Paliwo', cat_supplies: 'Materiały, chemia', cat_tools: 'Narzędzia', cat_transport: 'Dojazd, transport', cat_office: 'Biuro, media', cat_other: 'Inne',
  my_expenses: 'Moje wydatki (właściciel widzi wszystkie)', sum_net: 'Razem netto', sum_gross: 'Razem brutto', del_24h: 'Własny wydatek możesz usunąć w ciągu 24 godzin.',
  balance: 'Saldo do wypłaty', balance_hint: 'Saldo: wszystko zarobione minus odliczenia minus wypłacone, od początku.', deducted_col: 'Odliczenia',
  pay_amount: 'Kwota wypłaty', pay_any: 'Możesz wypłacić całość, część albo zaliczkę (więcej niż saldo).', overpaid: 'wypłacono z góry', undo: 'Cofnij',
  undo_confirm: 'Na pewno cofnąć tę wypłatę?', earned_period: 'Zarobił w okresie', paid_period: 'Wypłacono w okresie', all_time: 'Od początku',
  role_dept_locked: 'Najpierw technik musi skończyć prace w toku.', no_self_role: 'Nie możesz zmienić własnej roli.',
  edit: 'Edytuj', client_data: 'Dane klienta', events: 'Ostatnie zdarzenia',
};

const ru = {
  nav_board: 'Доска', nav_new: 'Принять авто', nav_reports: 'Отчёты', nav_people: 'Сотрудники', nav_prices: 'Каталог услуг', nav_payouts: 'Выплаты',
  logout: 'Выйти',
  st_new: 'Принято', st_work: 'В работе', st_wait: 'Ждёт запчасти', st_issue: 'Нужно решение', st_ready: 'Готово к выдаче', st_out: 'Выдано сегодня',
  all_depts: 'Все отделы', in_service: 'авто в сервисе', waiting_decision: 'ждут решения',
  none: 'Нет', received: 'Принято', issue_badge: 'Неисправность', board_title: 'Доска мастерской',
  intake_title: 'Приём автомобиля', make: 'Марка', model: 'Модель', color: 'Цвет', plate: 'Госномер', vin: 'VIN',
  mileage: 'Пробег (км)', client: 'Клиент', phone: 'Телефон', complaint: 'Жалоба клиента',
  which_depts: 'В какие отделы идёт авто?', click_order: 'Нажимайте в порядке работы', any_tech: 'Любой мастер',
  photos_in: 'Фото авто при приёме', save_intake: 'Сохранить и передать в работу',
  need_make_plate: 'Укажите хотя бы марку и госномер.', need_fields: 'Заполните обязательные поля', optional: 'необязательно',
  what_to_do: 'Что сделать', what_to_do_ph: 'напр. Замена масла и фильтра, снять защиту двигателя', need_job_text: 'Опишите, что сделать в отделе', supplier: 'Где купили (поставщик)',
  client_view: 'Вид для клиента', parts_to_order: 'Запчасти к заказу', parts_to_order_hint: 'Впишите только названия. Цены и поставщика заполните в карточке авто, когда запчасти придут.', parts_no_price: 'Запчасти без цены',
  templates_title: 'Каталог услуг', templates_hint: 'Эти услуги выбирают из списка при приёме и в карточке авто. Цен у них нет: цену вписывают для каждого авто. Мастер видит название на узбекском.', need_dept: 'Выберите хотя бы один отдел.',
  add_photo: 'Добавить фото', photos: 'Фото', jobs: 'Работы', service: 'Услуга', dept: 'Отдел', tech: 'Мастер',
  status: 'Статус', time: 'Время', price_net: 'Цена нетто', vat: 'НДС', add_job: 'Добавить работу', del: 'Удалить',
  parts: 'Запчасти', part: 'Запчасть', buy_net: 'Закупка нетто', buy_gross: 'Закупка брутто', sell_net: 'Продажа нетто', qty: 'Кол-во',
  add_part: 'Добавить запчасть', part_name: 'Название запчасти', part_needed: 'Нужно заказать', part_ordered: 'Заказана', part_arrived: 'Пришла', part_installed: 'Установлена',
  issues: 'Неисправности от мастеров', no_note: 'без описания', accept_client: 'Клиент согласен', reject_client: 'Клиент отказался',
  accepted: 'Согласовано', rejected: 'Отказ', add_job_after: 'После согласия добавьте ремонт в разделе Работы.',
  labour_net: 'Работа нетто', parts_net: 'Запчасти нетто', vat_total: 'НДС', gross: 'К оплате брутто', parts_cost: 'Себестоимость запчастей',
  profit: 'Прибыль нетто', card: 'Карта', cash: 'Наличные', transfer: 'Перевод', close_car: 'Выдать авто и записать оплату',
  closed_info: 'Выдано', paid_by: 'оплата', cant_close: 'Авто можно выдать, когда все работы сделаны и нет открытых неисправностей.',
  job_new: 'Ждёт', job_work: 'В работе', job_done: 'Сделано', no_parts: 'Нет запчастей', saved: 'Сохранено',
  today: 'Сегодня', week: '7 дней', month: '30 дней', revenue_gross: 'Выручка брутто', revenue_net: 'Выручка нетто',
  cars_out: 'Выдано авто', cars_in: 'Принято авто', services_done: 'Сделано услуг', by_dept: 'Работа по отделам (нетто)',
  payments: 'Оплаты', profit_by_car: 'Прибыль по выданным авто', techs: 'Мастера', jobs_done: 'Сделано работ',
  work_time: 'Время работы', now: 'Сейчас', working: 'В работе', free: 'Свободен', car: 'Авто', by_day: 'Выручка брутто по дням',
  reports_title: 'Отчёт', no_closed: 'Нет выданных авто за этот период',
  people_title: 'Сотрудники и доступ', name: 'Имя', username: 'Логин', role: 'Роль', role_owner: 'Владелец',
  role_manager: 'Менеджер', role_tech: 'Мастер', pin_or_pass: 'PIN (6 цифр) или пароль', create_user: 'Добавить сотрудника',
  new_pin: 'Новый PIN / пароль', login_changed: 'Логин изменён. Сообщите человеку новый логин, PIN прежний.', reset_pin: 'Сменить PIN', deactivate: 'Заблокировать', activate: 'Разблокировать', blocked: 'Заблокирован',
  pin_hint: 'Мастер входит по логину и PIN-коду со своего телефона.',
  prices_title: 'Прайс услуг и запчастей', services: 'Услуги', parts_catalog: 'Каталог запчастей', add_service: 'Добавить услугу',
  add_catalog_part: 'Добавить запчасть в каталог', name_pl: 'Название PL', name_ru: 'Название RU', name_uz: 'Название UZ', save: 'Сохранить',
  err: 'Что-то пошло не так. Попробуйте ещё раз.', load_err: 'Не удалось загрузить данные. Проверьте интернет и попробуйте снова.', retry: 'Повторить', loading: 'Загрузка…', back: 'Назад', open_car: 'Открыть',
  search_service: 'Поиск услуги…', no_service_found: 'Такой услуги нет. Впишите её вручную как свою работу.', pick_services: 'Выберите услуги из списка',
  own_job: 'Своя работа', add_picked: 'Добавить выбранное', from_catalog: 'Выбрать из каталога', need_services: 'Выберите услугу из списка или отдел и впишите работу',
  job_wait: 'Ждёт запчасти', parts_todo: 'Нужно заказать', requested_by: 'Просит', tech_requests: 'Мастер просит запчасти',
  labour: 'Работа', turnover_net: 'Оборот нетто', worker_pay: 'Доля работников', parts_buy: 'Закупка запчастей', total: 'Итого', source: 'Источник',
  profit_before: 'Прибыль до доли работников',
  before_pay: 'Прибыль до вычета доли работников (доли видит только владелец).', report_note: 'Считается по авто, выданным и оплаченным за этот период. Суммы нетто, до налогов и постоянных расходов (аренда, коммунальные).',
  share_unset_warn: 'Не задан процент, доля считается как 0', share: 'Доля %', share_hint: 'Доля: какой процент от цены работы нетто получает работник. Новый процент действует для работ, законченных с этого момента.',
  payouts_title: 'Выплаты работникам', payouts_hint: 'Работа попадает в выплату, когда авто выдано и оплачено. Доля считается от цены работы нетто, без запчастей.',
  this_week: 'Эта неделя', last_week: 'Прошлая неделя', this_month: 'Этот месяц', last_month: 'Прошлый месяц', from: 'С', to: 'По',
  labour_sum: 'Сумма работ', earned: 'Заработал', paid_out: 'Выплачено', to_pay: 'К выплате', pay_btn: 'Выплатить', pay_confirm: 'Подтвердить выплату', cancel: 'Отмена',
  pending_cars: 'В ещё не выданных авто', older_unpaid: 'Не выплачено до этого периода', details: 'Подробно', hide: 'Скрыть', history: 'История выплат', period: 'Период', amount: 'Сумма', date: 'Дата', share_unset: 'не задана',
  nav_expenses: 'Расходы',
  pay_title: 'Оплаты клиента', deposit: 'Предоплата', payment: 'Оплата при выдаче', overpay_return: 'Возврат переплаты', refund: 'Возврат (рекламация)',
  add_deposit: 'Добавить предоплату', deposit_amount: 'Сумма предоплаты брутто', deposits_paid: 'Внесено предоплат', left_to_pay: 'Осталось оплатить', give_back: 'Вернуть клиенту',
  note: 'Заметка', reason: 'Причина', no_payments: 'Оплат нет', remove: 'Удалить', bad_amount: 'Введите сумму больше 0.',
  refund_title: 'Возврат денег клиенту (рекламация)', refund_amount: 'Сумма возврата брутто', refund_reason_ph: 'напр. Плохо затянуто колесо, клиент пожаловался',
  deduct_share: 'Вычесть из доли мастера', deduct_hint: 'Мастер потеряет свой % с возвращаемой части счёта.', do_refund: 'Записать возврат',
  need_reason: 'Укажите причину возврата.', refund_too_big: 'Возврат не может быть больше оплаченной суммы.', refunded: 'Возвращено', deducted: 'вычтено у мастера',
  at_close: 'при выдаче',
  refunds: 'Возвраты (рекламации)', refunds_back: 'вычтено у мастеров', expenses: 'Операционные расходы', cash_in: 'Поступления и возвраты (деньги в кассе)',
  cash_hint: 'Предоплаты и оплаты минус возвраты, по дню оплаты.', profit_after: 'Чистая прибыль после расходов и возвратов', exp_hidden: 'Расходы видит владелец.',
  expenses_title: 'Операционные расходы', expenses_hint: 'Бензин, покупки, поездки и другие расходы мастерской. Фото чека по желанию.', add_expense: 'Добавить расход',
  category: 'Категория', amount_gross: 'Сумма брутто', receipt: 'Чек', receipt_photo: 'Фото чека', who: 'Кто', no_expenses: 'Нет расходов за период',
  cat_fuel: 'Бензин', cat_supplies: 'Материалы, химия', cat_tools: 'Инструменты', cat_transport: 'Поездки, транспорт', cat_office: 'Офис, коммунальные', cat_other: 'Другое',
  my_expenses: 'Мои расходы (владелец видит все)', sum_net: 'Итого нетто', sum_gross: 'Итого брутто', del_24h: 'Свой расход можно удалить в течение 24 часов.',
  balance: 'Остаток к выплате', balance_hint: 'Остаток: всё заработанное минус вычеты минус выплаченное, с самого начала.', deducted_col: 'Вычеты',
  pay_amount: 'Сумма выплаты', pay_any: 'Можно выплатить всё, часть или аванс (больше остатка).', overpaid: 'выплачено авансом', undo: 'Отменить',
  undo_confirm: 'Точно отменить эту выплату?', earned_period: 'Заработал за период', paid_period: 'Выплачено за период', all_time: 'С начала',
  role_dept_locked: 'Сначала мастер должен закончить текущие работы.', no_self_role: 'Нельзя менять свою роль.',
  edit: 'Изменить', client_data: 'Данные клиента', events: 'Последние события',
};

const uz = {
  my_jobs: 'Mening ishlarim', hello: 'Salom', no_jobs: 'Hozircha ish yo‘q', st_new: 'Yangi', st_work: 'Ishda',
  accept: 'Qabul qildim', problem: 'Muammo topildi', finish: 'Tugatdim', back: 'Orqaga', logout: 'Chiqish',
  take_photo: 'Rasm olish', photo_state: 'Mashina holatini suratga oling', what_broken: 'Nima singan?',
  note_opt: 'Izoh (ixtiyoriy)', send_mgr: 'Menejerga yuborish', job_done_title: 'Ish tugadi',
  photo_after: 'Tayyor ish suratini oling', parts_used: 'Ishlatilgan ehtiyot qismlar', time_spent: 'Sarflangan vaqt',
  confirm: 'Tasdiqlash', time_auto: 'Vaqt avtomatik hisoblanadi: «Qabul qildim»dan «Tugatdim»gacha, kutish vaqtisiz.', complaint: 'Shikoyat', job: 'Ish', photos: 'Rasmlar', sent: 'Menejerga yuborildi',
  started: 'Ish boshlandi', finished: 'Ish yakunlandi', waiting_other: 'Oldingi bo‘lim hali ishni tugatmagan',
  saving: 'Saqlanmoqda…', err: 'Xatolik. Qayta urinib ko‘ring', loading: 'Yuklanmoqda…', next_dept: 'Keyingi bo‘lim',
  close: 'Yopish',
  waiting: 'Kutmoqdaman (qism yo‘q)', resume: 'Davom etaman', st_wait: 'Ehtiyot qism kutilmoqda', wait_on: 'Kutish belgilandi',
  need_parts: 'Ehtiyot qism kerak', parts: 'Ehtiyot qismlar', part_name: 'Qism nomi', qty: 'Soni', add_more: 'Yana qo‘shish',
  part_needed: 'Hali buyurtma qilinmagan', part_ordered: 'Buyurtma qilindi, yo‘lda', part_arrived: 'Keldi', part_installed: 'O‘rnatildi',
  all_arrived: 'Hamma qismlar keldi', no_parts: 'Qismlar yo‘q', arrived_of: 'keldi',
};

const DICT = { pl, ru, uz };
export const t = (lang, key) => DICT[lang]?.[key] ?? pl[key] ?? key;

// 'paint' was merged into 'body' (Blacharka i lakiernia); the name stays only for old records
export const DEPTS = ['mech', 'tire', 'body', 'elec'];
const DEPT_NAMES = {
  pl: { mech: 'Mechanika', tire: 'Wulkanizacja', body: 'Blacharka i lakiernia', paint: 'Blacharka i lakiernia', elec: 'Elektryka' },
  ru: { mech: 'Механика', tire: 'Шиномонтаж', body: 'Кузов и покраска', paint: 'Кузов и покраска', elec: 'Электрика' },
  uz: { mech: 'Mexanika', tire: 'Shinomontaj', body: 'Kuzov va bo‘yoq', paint: 'Kuzov va bo‘yoq', elec: 'Elektrika' },
};
export const deptName = (lang, d) => DEPT_NAMES[lang]?.[d] ?? DEPT_NAMES.pl[d] ?? d;

export const svcName = (lang, s) => (s ? s[`name_${lang}`] || s.name_pl : '');

// a job picked from the catalog shows in the reader's language; typed text stays as written
export const jobTitle = (lang, j) => {
  const s = j?.services;
  if (s && [s.name_pl, s.name_ru, s.name_uz].includes(j.title)) return svcName(lang, s);
  return j?.title || svcName(lang, s) || '';
};

export const minutesText = (lang, m) => {
  m = Math.max(0, Math.round(m || 0));
  const h = Math.floor(m / 60), r = m % 60;
  const u = { pl: ['h', 'min'], ru: ['ч', 'мин'], uz: ['soat', 'daq'] }[lang] || ['h', 'min'];
  return h ? `${h} ${u[0]} ${r} ${u[1]}` : `${r} ${u[1]}`;
};

export const locale = (lang) => ({ pl: 'pl-PL', ru: 'ru-RU', uz: 'uz-UZ' }[lang] || 'pl-PL');
