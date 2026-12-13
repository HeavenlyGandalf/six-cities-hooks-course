# Журнал разработки

**Студент:** Парфенова Екатерина
**Вариант:** 1
Параметр	Значение	Где нужен
delay	300 мс	H1, поиск
retries	1	H2, загрузка предложения
prefix	sc-alpha	H6, ключи localStorage
pageSize	4	H7, подгрузка карточек
recentCount	3	H10, «Recently viewed»

Как заполнять: после каждого хука - одна запись. Пишите своими словами и конкретно. Не «были проблемы с эффектом», а «при клике с `/offer/7c1a...` на `/offer/9f2b...` на 1-2 секунды показывался заголовок первого предложения, потому что ответ на первый запрос пришёл позже второго». Скриншоты кладите в `docs/journal/`.

---

## H0 Обновление стека

**PR:** https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/1

**Версии до и после:**
«До» — это шаблон npm create vite (react-ts),

|                        | Шаблон Vite         | После H0                                                              |
|------------------------|---------------------|-----------------------------------------------------------------------|
| React                  | 19.3.1              | 19.3.1                                                                |
| Vite                   | 8.3.6               | 8.3.8                                                                 |
| `@vitejs/plugin-react` | 6.1.2               | 6.3.0                                                                 |
| TypeScript             | `typescript ~7.0.2` | `typescript` → TS6 (`@typescript/typescript6`), `typescript7` → 7.0.2 |
| Линтер                 | oxlint 1.90         | ESLint 10.15, htmlacademy 11, react-hooks 7.1                         |
| Тесты                  | нет                 | Vitest 5.1, jsdom 31, RTL 16.3, jest-dom 7                            |
| Node                   | не указан           | `engines >=24.15`, `.nvmrc` 24                                        |

**Ломающие изменения и как решил:**

- typescript-eslint не работает с TS7. Поставлены два пакета через алиас npm:. Типы проверяет npm run typecheck, npx tsc использовать нельзя.
- Корневой tsconfig.json шаблона ничего не проверял (files: [] и references). Он заменён одной конфигурацией с include: ["src"]. Команда build из шаблона (tsc -b) заменена на npm run typecheck && vite build.
- Пресет htmlacademy требует PascalCase для .tsx, а курс (Б21) требует kebab-case. Правило имён файлов переопределено после пресета.
- Без globals RTL не очищает DOM после тестов. cleanup вызывается вручную в src/setup-tests.ts.
- jsdom 31 не запускается под Node 20. Нужен Node 24. Это проявилось на push: хук перед push упал, пока не выполнили nvm use.

**Что нашёл новый линтер и почему это были ошибки:**
Только @stylistic/object-curly-spacing: пробелы внутри фигурных скобок в импортах, например { JSX } → {JSX}, в src/app.tsx и src/main.tsx (коммит 89c8ae8).
Это не ошибка, а нарушение стиля кода академии. Шаблон Vite пишет со пробелами, а пресет htmlacademy требует без них.

---

> Разделы ниже составлены помощником 13 декабря 2026 по прямой просьбе студентки, по коду, тестам и истории Git. Это техническая реконструкция, а не свидетельство личного обнаружения багов студенткой. Скриншоты и замеры не добавлялись.

## H1 `useDebouncedValue`, `useDebouncedCallback`

**PR:** [9](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/9); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Поиск получает значение через 300 мс; callback поддерживает cancel и flush для очистки и Enter.

**Подтверждённая проблема:** В исходном PR отдельной подтверждённой пары RED/GREEN нет. Позже обнаружена потеря набранного текста при переключении List/Map.

**Как зафиксировано:** регрессионный тест в истории Git: [RED a62790c](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/a62790c). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN af20308](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/af20308). Текст перенесён в MainPage, при переходе к карте ожидающее изменение применяется сразу.

**Границы в тестах:** Последний аргумент, актуальный callback, flush один раз, cancel, снятие таймера при unmount.

---

## H2 `useOfferLoader`

**PR:** [24](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/24); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Жизненный цикл detail/nearby/reviews поверх Redux: одна автоматическая повторная попытка для network/server, ручной retry, отмена.

**Подтверждённая проблема:** После удаления offerId сохранялся результат завершённой загрузки.

**Как зафиксировано:** регрессионный тест в истории Git: [RED daa8778](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/daa8778). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 0976989](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/0976989). При пустом id сбрасываются метаданные запуска; ready проверяет id и текущую попытку. В production после M8 загрузкой управляет router loader.

**Границы в тестах:** 404 без retry, бюджет повторов, unmount, A→B→A, пустой id, восстановление связи.

---

## H3 `useOutsideClick`, `useKeydown`

**PR:** [17](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/17); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Подписки document активны только при открытом меню; обработчики видят актуальные данные.

**Подтверждённая проблема:** Открытая сортировка перехватывала клавиатуру за пределами меню.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 17745a6](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/17745a6). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN ce4b20b](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/ce4b20b). Проверяется принадлежность event.target меню до preventDefault и выбора.

**Границы в тестах:** Неактивность, null ref, inside/outside, актуальный handler, смена key, StrictMode, очистка подписок.

---

## H4 `useUrlState`

**PR:** [18](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/18); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Поиск и сортировка читаются из URL; setter сохраняет чужие параметры и поддерживает replace.

**Подтверждённая проблема:** Ожидающий debounce после Back возвращал старый поисковый текст в восстановленный URL.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 602dd02](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/602dd02). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN c2118f7](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/c2118f7). При восстановлении истории отменяется ожидающий поиск; дополнительно синхронизируется переход по логотипу.

**Границы в тестах:** Некорректные параметры, default, сохранение других параметров, Back/Forward и повторная навигация.

---

## H5 `useYandexMap`

**PR:** [15](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/15); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Загрузка JS API3.0, маркеры, центр города, активная карточка; координаты преобразуются в longitude/latitude.

**Подтверждённая проблема:** После скрытия и возврата Activity обновлялся уже уничтоженный экземпляр карты.

**Как зафиксировано:** регрессионный тест в истории Git: [RED f464e8e](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/f464e8e). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 31f185a](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/31f185a). Живой экземпляр отслеживается отдельно; при восстановлении эффекта карта создаётся заново.

**Границы в тестах:** Ошибка SDK, поздняя загрузка после unmount, destroy, удаление маркеров, изменение города/active, повторное раскрытие Activity. Реальная карта без ключа не проверена.

---

## H6 `usePersistentState`

**PR:** [10](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/10); поздние исправления могут находиться в последующих PR.

**Что реализовано:** JSON-состояние с validate, удалением ключа, синхронизацией storage; позднее добавлен функциональный updateValue.

**Подтверждённая проблема:** При отказе записи терялось несохранённое значение; отложенное обновление могло захватить настройки другого ключа.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 1432dd3](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/1432dd3). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 7e33e2c](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/7e33e2c). Сохраняется несохранённая база; ключ и конфигурация фиксируются для поставленной операции.

**Границы в тестах:** Битый JSON, неверная форма, исключения чтения/записи, смена key, storage clear, конкурентные updates и недоступное хранилище.

---

## H7 `usePagedList`, `useScrollRestoration`

**PR:** [32](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/32); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Порции по 4 карточки через IntersectionObserver; Redux хранит сериализуемый снимок каталога и scroll.

**Подтверждённая проблема:** После переключения телефонного списка на карту и обратно терялось число открытых порций.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 9315165](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/9315165). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 2a0465c](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/2a0465c). Состояние порций сохраняется на уровне, переживающем скрытие телефонного списка.

**Границы в тестах:** Один callback observer, disconnect, новые id/порядок, изменение полей без сброса, POP/PUSH, hash, pagehide/pageshow.

---

## H8 `useReviewForm`

**PR:** [11](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/11); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Черновик отзыва по offerId, валидация, отправка, ошибка и очистка после успеха; после M2 pending/result через useActionState.

**Подтверждённая проблема:** Поздний успешный POST после ухода и возврата удалял уже новый черновик.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 16548a9](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/16548a9). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 2c283df](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/2c283df). Очистка привязана к владельцу отправки и отправленному черновику; чужой или изменённый draft сохраняется.

**Границы в тестах:** Двойной Submit, невалидные данные, ошибка с сохранением ввода, смена id, правка draft во время отправки. Финальные гонки POST/GET описаны ниже.

---

## H9 `useOptimisticFavorite`

**PR:** [28](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/28); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Намерения переключения сериализуются в Redux; UI меняется сразу, ошибка возвращает подтверждённую базу.

**Подтверждённая проблема:** Очередь отправляла следующий запрос, когда logout уже начался.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 77092bb](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/77092bb). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 8fd33ba](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/8fd33ba). Очередь приостанавливается при выходе; после неудачного logout может продолжить работу в действующей сессии.

**Границы в тестах:** Быстрые повторные клики, rollback, обновление общей базы, смена сессии, подтверждение сервера с отличающимся флагом.

---

## H10 `useRecentlyViewed`

**PR:** [39](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/39); поздние исправления могут находиться в последующих PR.

**Что реализовано:** История трёх уникальных предложений в Redux и localStorage; отдельный владелец синхронизирует операции посещения.

**Подтверждённая проблема:** Конкурентные вкладки затирали посещения, позднее событие storage откатывало историю.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 1aa7f77](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/1aa7f77). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN c0ba52c](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/c0ba52c). Применяются операции к свежему сохранённому состоянию; Web Locks сериализует запись при наличии API. Дополнительные случаи исправлены в PR40.

**Границы в тестах:** Дубликаты, лимит, очистка, reload, remount, одинаковый старый head, конкурентные вкладки, отказ записи. Без Web Locks межвкладочная атомарность не гарантируется.

---

## H11 `useOnlineStatus` и производительность

**PR:** [33](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/33); поздние исправления могут находиться в последующих PR.

**Что реализовано:** Статус navigator.onLine через useSyncExternalStore; offline banner и повторная загрузка после восстановления связи.

**Подтверждённая проблема:** Offline banner оказался вне общей раскладки страницы.

**Как зафиксировано:** регрессионный тест в истории Git: [RED 8bb43cb](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/8bb43cb). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 5e4a4a0](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/5e4a4a0). Статус включён в общий viewport layout. Отдельный сценарий восстановления загрузки закреплён 77ae852 → 84ac5ad.

**Границы в тестах:** online/offline, отписка, reconnect во время retry, терминальные результаты. Реальные ранее снятые данные лежат в PERF.md; недостающие DevTools captures не выдумывались.

---

## H12 `useMediaQuery`

**PR:** [14](https://github.com/HeavenlyGandalf/six-cities-hooks-course/pull/14); поздние исправления могут находиться в последующих PR.

**Что реализовано:** matchMedia даёт правильное значение уже при первом рендере; подписка меняется вместе с query.

**Подтверждённая проблема:** На дробной ширине 767.5 CSS и логика телефона расходились.

**Как зафиксировано:** регрессионный тест в истории Git: [RED e1fd553](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/e1fd553). Это не утверждение о личной ручной проверке.

**Исправление:** [GREEN 0952ffc](https://github.com/HeavenlyGandalf/six-cities-hooks-course/commit/0952ffc). Граница телефона выражена непрерывным условием width < 768px; живые переходы дополнительно проверены 86a72d9.

**Границы в тестах:** Первый рендер, change, смена query, unmount, граница 767.5→768→767.5; скрытая карта не монтируется.

---

