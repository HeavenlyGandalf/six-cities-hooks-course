# Финальная техническая сверка — 12–13 декабря 2026

База: c9a5babb21af8a4be3506137c6a6abf895577dfd (M8, PR41).
История11.3, ветка stage-11/final-check. Источники: course/PROJECT.md,
course/TASKS.md, course/CRITERIA.md. Файлы курса не менялись.

## Результаты команд

Node24.22.3. В рабочем каталоге: lint/typecheck/build PASS; полный
Vitest coverage с maxWorkers=2 — **96 файлов,684 теста PASS**.
Покрытие hooks: **99.39% строк,96.91% веток**.

Отдельная копия создана через git archive из опубликованных файлов;
в ней отсутствуют course, _bmad, _bmad-output, .agents, JOURNAL.md и
QUESTIONS.md. npm install прошёл; после обновления совместимых транзитивных
зависимостей npm audit сообщает **0 уязвимостей**. В этой копии lint,
typecheck,684 теста и build прошли. npm start запущен на5175, интерфейс
проверен через браузер с локальным mock API на5180. Это отдельная копия,
без ссылки на node_modules рабочего каталога.

Сборка сохраняет прежние предупреждения о runtime-путях SVG и размере
основного JS chunk более500кБ; ошибок сборки нет. npm предупреждает об
неодобренном install script optional fsevents; команда install завершилась
успешно, обход проверок или выдача дополнительных разрешений не применялись.

## Исправления и коммиты

| Сценарий | RED | GREEN |
|---|---|---|
| Старый logout503 после нового login показывает ложный toast | e1fd553 |0952ffc |
| Дробная ширина767.5 не совпадает с phone/tablet правилами |e1fd553 |0952ffc |
| A→B→A во время POST позволяет повторную отправку |e1fd553,98913b4 |0952ffc |
| Старый review error после смены сессии, нет понятного Sending при возврате |d9610bd |7d096a7 |
| Успешный owned POST теряется при пересечении с GET возвращённого A |d9610bd,e908405 |7d096a7 |
| Audit:8 уязвимых транзитивных зависимостей инструментов |bac4f9d |937423b |

Обновлены совместимые версии @typescript-eslint8.72.2→8.75.0,
cross-spawn7.0.6→7.1.2, minimatch11.0.8→11.0.12. package.json и основной
стек не менялись. Исходный и итоговый audit отчёты лежат рядом.
Новый typed lint rule номинально отвергает структурные sibling entities
SDK карт: добавлены4 узких пояснённых исключения на реальные экземпляры
SDK, конструируемые через new. Глобальное правило не отключено. Проверка
наличия правил в lint-harness адаптирована к обновлённому toolchain;10
тестов карты прошли отдельно, затем весь набор прошёл снова.

## Сверка PROJECT.md

| Раздел | Проверенное поведение и доказательство |
|---|---|
|1. Маршруты/доступ |Real API guest main/offer/login/404; route/private/auth tests; guest favorite→login. |
|2. Шапка |Guest/auth email, счётчик,logout; browser mock и connected-header/session-races tests. |
|3. Главная |Шесть городов, пустой Cologne, поиск/сортировка/URL/Back/порции/recent: browser + catalog/router/H1/H4/H7/H10 tests. Карта в этом браузере — fallback. |
|4. Предложение |Real API The Pondhouse: title,6photo,price,type,host,goods,reviews,nearby. Формы success/error/disabled/draft и мутации проверены на mock API, гонки/отмена/retry/ownership — real App tests. |
|5. Вход |Real API guest page, local mock login qa@example.com/password1, password validation tests; на настоящем API login не отправлялся. |
|6. Избранное |Mock server GET, grouping, удаление2→1→0, empty state; optimistic/rollback/rapid-click и session tests. |
|7–8.404/ошибки |Real unknown route404, mock missing offer404 и server error/manual retry; network/online recovery tests. |
|9. API |Read-only GET настоящего /offers получил200; реальные главная/offer загружены браузером. POST/DELETE настоящему API не отправлялись. |
|10. Адаптив |См. матрицу ниже; автоматические breakpoint/hook tests и browser Map/List375. |
|11. Код |lint/typecheck, Redux domains/selectors/thunks, Router data APIs, variant1 constants300/1/sc-alpha/4/3, отсутствие запрещённых библиотек по manifest/source. |

## Браузерная матрица

IAB, высота800px. Для каждой строки проверены320/375/768/1024/1440px;
во всех35 измерениях scrollWidth документа совпал с viewport:

- Настоящий API: главная, предложение, вход,404 —20 измерений.
- Mock API из чистой копии: пустой город, избранное, пустое избранное —15.

Финальный mock: телефон375 List→Map показывал только fallback карты,
Map→List возвращал карточки. Удаление карточек избранного сразу меняло
список и счётчик, после удаления двух стало Nothing yet saved. Снимки
избранного375 и пустого избранного1440 просмотрены в tool output.
Предыдущий M8 прогон дополнительно смотрел main/offer на всех5 ширинах,
Loading fixed-overlay, review error/success,404 и ручной retry; подробности
в router-data-2026-12-12.md. Снимки на диск не сохранялись.

Браузерный инструмент принимает только целые размеры: попытка767.5
отклонена до изменения viewport. Поэтому дробная граница подтверждена
unit-тестом actual useMediaQuery с change events767.5→768→767.5 и чтением
правил3CSS, а не объявлена проверенной через браузерный viewport.
Временные вкладки закрыты, viewport сброшен.

## Незавершённая личная проверка

Эти пункты нельзя отметить по автоматическим тестам:

- JOURNAL.md, QUESTIONS.md и src/hooks/README.md своими словами — О9–О11,
  Д33,Д41,Д42. JOURNAL/QUESTIONS сейчас отсутствуют в опубликованной копии.
- Настоящий телефон, Chrome/Яндекс/Firefox/Safari — Б3, финальный этап11.
- Реальная карта с ключом и её поведение — Б27. В коде/тестах используется
  официальный SDK; в проверенных браузерах ключ отсутствовал, был fallback.
- DevTools PERF: сопоставимые3 режима и panel captures — Д34/H11/M7.
- Сохранённые скриншоты main/offer phone/tablet для финального PR — Д40.
- Личная защита — П1–П7, объяснение ownership, cleanup и используемых API.

Числа PERF и скриншоты не выдумывались; личные документы не редактировались.
Ответы по прямому указанию студентки отложены до конца. Технический PR
можно вмержить; полная приёмка истории11.3 остаётся review до этих пунктов.

## Ревью

Три независимых review выполнены. Подтверждённые замечания исправлены:
владение поздними ответами, видимость принятого отзыва, освобождение pending
после201, следующий POST с новым draft, Sending/aria-busy и live media
переходы. Старые same-session late-failure и редактирование draft сохранены.
Подробные verdict/evidence записаны в BMAD spec. Новых подтверждённых
неисправленных дефектов кода в этом цикле не осталось.
