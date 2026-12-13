# Собственные хуки

Справочник текущей реализации, составлен помощником по коду и тестам по просьбе студентки. Это материал для самостоятельного разбора перед защитой. Параметры варианта: delay300мс, retries1, prefix sc-alpha, pageSize4, recentCount3.

Сигнатуры ниже сокращены для чтения; определения типов находятся рядом с реализациями. Тесты лежат в папках хуков, интеграционные сценарии — также рядом с компонентами, страницами и маршрутами.

## H1 useDebouncedValue

`useDebouncedValue<T>(value: T, delay: number): T`

Первое значение возвращается сразу. Новое появляется после delay без следующих изменений. Изменение value/delay и unmount снимают предыдущий таймер. Сам хук не фильтрует предложения: это задача вызывающего кода.

## H1 useDebouncedCallback

`useDebouncedCallback<Args extends unknown[]>(fn: (...args: Args) => void, delay: number)`

Возвращает стабильную вызываемую функцию с методами `cancel(): void` и `flush(): void`. Очередной вызов заменяет аргументы и перезапускает таймер; flush выполняет ожидающий вызов один раз, cancel удаляет его. Callback берётся из актуального ref после commit. При unmount ожидание отменяется. Enter в поиске использует flush, очистка — cancel.

## H2 useOfferLoader

`useOfferLoader(offerId: string | undefined)`

Возвращает `{status, offer, nearby, reviews, error, retry}`. Данные читает из Redux, запускает три thunk. Для network/server разрешена одна автоматическая повторная попытка; 404 не повторяется. retry начинает новый цикл. Смена id, повторный запуск и unmount отменяют запросы, таймер и online-подписку. Пустой id даёт idle; до завершения текущего цикла старое содержимое скрыто. Проверяются A→B→A, поздние ответы, ручной retry и reconnect. После M8 production-загрузка предложения находится в router loader; H2 сохранён как самостоятельная учебная реализация.

## H3 useOutsideClick

`useOutsideClick<T extends HTMLElement>(ref: RefObject<T | null>, handler: (event: MouseEvent) => void, isActive: boolean): void`

При isActive слушает document.mousedown и вызывает handler только вне ref.current. Null ref, клик внутри и target не типа Node игнорируются. useEffectEvent предоставляет актуальный callback без лишних подписок. Деактивация/unmount снимают слушатель; StrictMode не оставляет дубликатов.

## H3 useKeydown

`useKeydown(key: string, handler: (event: KeyboardEvent) => void, isActive: boolean): void`

При активности слушает document.keydown и фильтрует event.key. Возвращаемого значения нет. Смена key/активности меняет подписку, смена handler не требует её пересоздания. Сам хук не ограничивает target: меню отдельно проверяет, что событие пришло из него. Cleanup снимает слушатель.

## H4 useUrlState

`useUrlState<T>(name: string, defaultValue: T, parse: (value: string) => T): readonly [T, setter]`

`setter(value: T, options?: {replace?: boolean}): void` меняет один search-параметр через React Router. Значение читается из URL; отсутствующий параметр даёт defaultValue, остальные значения проходят parse. Пустое/default удаляет параметр, чужие параметры сохраняются. Setter использует String(value), поэтому парсер и вызывающая сторона должны согласовать формат. Отмена ожидающего debounce при Back/Forward реализована вокруг хука, а не внутри него.

## H5 useYandexMap

`useYandexMap(containerRef: RefObject<HTMLElement | null>, city: City, offers: readonly MapOffer[], activeOfferId: string | null): 'loading' | 'error' | 'ready'`

Создаёт карту через официальный JS API3.0, базовые слои и маркеры; activeOfferId меняет оформление маркера. MapOffer содержит id/location, координаты SDK идут в порядке longitude,latitude. Изменение города/списка обновляет карту и маркеры. Cleanup удаляет маркеры и уничтожает экземпляр; позднее разрешение SDK не создаёт карту после отмены. При повторном включении эффектов Activity создаётся живой экземпляр. SDK замокан в тестах; реальная карта с ключом остаётся ручной проверкой.

## H6 usePersistentState

`usePersistentState<T>(key: string, initialValue: T, validate: (value: unknown) => value is T, options?: {storageEvents: 'latest' | 'event'}): PersistentState<T>`

Возвращает `[value, setValue, remove, updateValue]`. setValue принимает готовое T; remove удаляет ключ и восстанавливает initialValue. `updateValue(transform: (current: T) => T): Promise<T>` применяет преобразование к свежей базе, с Web Locks при доступности API. Не следует путать его с setState React: функциональное обновление предоставлено отдельным четвёртым элементом.

JSON читается с проверкой формы; отсутствие ключа, битый JSON и неверная форма дают fallback. При смене key новое значение доступно без кадра со старым. Поддержаны storage-события, очистка и недоступное хранилище; несохранённая база не теряется при отказе записи. Режим latest перечитывает актуальное хранилище вместо доверия старому событию. Без Web Locks строгая атомарность между вкладками не гарантируется. Очистка снимает подписку.

## H7 usePagedList

`usePagedList<T extends {id: string}>(items: T[], pageSize: number)`

Возвращает `{visibleItems, pageCount, hasMore, sentinelRef, setPageCount, reset}`. Sentinel через IntersectionObserver открывает следующую порцию; один callback не открывает несколько порций. Observer отключается при смене sentinel, зависимостей и unmount. Новый порядок/id или pageSize сбрасывают счётчик; изменение остальных полей карточки сохраняет порции. setPageCount ограничивает диапазон, reset возвращает первую порцию. Вызывающий код передаёт положительный pageSize (вариант:4).

## H7 useScrollRestoration

`useScrollRestoration(key: string)`

Возвращает `{snapshot, position, restore, clear, updateCatalog, resetRestore}`. Key — ключ записи навигации. Redux хранит только сериализуемые данные каталога и scrollY; DOM/window остаются в эффектах. Подписка роутера сохраняет снимок перед сменой записи; pagehide/pageshow поддерживают жизненный цикл страницы. В окружении без data router используется layout cleanup.

`updateCatalog` задаёт актуальную базу снимка; `restore(scrollY, hash?)` восстанавливает один раз на key, отдавая приоритет существующему hash-элементу. Битое URI-кодирование не ломает обычный scroll. clear удаляет снимок, resetRestore разрешает повторное восстановление, в том числе после Activity. Подписки снимаются при cleanup.

## H8 useReviewForm

`useReviewForm(offerId: string, transport?: ReviewTransport): ReviewFormControls`

`ReviewTransport = (review: ReviewToSend) => Promise<void>`. Без переданного транспорта используется штатная отправка; production может передать router fetcher transport.

Возвращает rating, text, isValid, isSubmitting, isError, hasTextError и методы changeRating, changeText, blurText, submit, formAction. Черновик хранится через H6 по offerId; текст проверяется с учётом trim, оценка — по разрешённому диапазону. После M2 pending/result управляются useActionState; formAction связывает форму с React Action. Ошибка сохраняет ввод, успех очищает только принадлежащий отправке неизменённый draft. Смена предложения/unmount инвалидируют владельца, чтобы поздний результат не очищал новый ввод. Серверная дедупликация и общий Sending при уходе/возврате дополнительно обеспечиваются Redux/routes. Учебный reviewFormReducer сохранён отдельно с тестами.

## H9 useOptimisticFavorite

`useOptimisticFavorite(offerId: string, isFavorite: boolean, transport?: () => void)`

Возвращает `{isFavorite, isPending, toggle}`. После M5 useOptimistic рисует временный overlay; подтверждённая база, очередь намерений и её владение остаются в Redux. Серия быстрых кликов не создаёт неконтролируемые параллельные POST. Ошибка откатывает на актуальную общую базу, а не на устаревший prop. При выходе/смене сессии чужие операции не меняют текущий UI. Неавторизованное действие ведёт ко входу. Опциональный transport подключает data-router мутацию.

## H10 useRecentlyViewed

`useRecentlyViewed(): void`

Хук-владелец синхронизации, не функция для получения списка. Список читается Redux-селекторами, посещения добавляются действиями Redux после успешной загрузки. Хук применяет очередь посещений к свежему значению H6 под ключом sc-alpha-recently-viewed; результат нормализуется до трёх уникальных id, новые впереди. Claim/ack предотвращают повторную обработку владельцами. Учитываются reload/remount, параллельные вкладки, старые storage events и отказ записи. Для межвкладочной сериализации используется доступный Web Locks; fallback не даёт такой же гарантии атомарности.

## H11 useOnlineStatus

`useOnlineStatus(): boolean`

useSyncExternalStore читает navigator.onLine и подписывается на window.online/offline. Cleanup снимает обе подписки. Также экспортированы subscribeOnlineStatus и getOnlineSnapshot для загрузчиков. true означает состояние браузера, а не доказанную доступность API. Решение о повторной загрузке находится в loader/жизненном цикле H2.

## H12 useMediaQuery

`useMediaQuery(query: string): boolean`

useSyncExternalStore читает window.matchMedia(query).matches уже на первом рендере и слушает change, без resize. При смене query снимается старая подписка и создаётся новая. Boolean-снимок избегает обновлений без изменения значения. Проверяются первый рендер, смена query, cleanup и дробная граница телефона width < 768px. Это клиентский хук: server snapshot здесь не предусмотрен.

## Типизированный доступ к Redux

`useAppDispatch()` возвращает AppDispatch; `useAppSelector(selector)` типизирует state как RootState. Это withTypes-обёртки react-redux; собственного хранилища и подписок поверх Redux они не создают. Модуль находится в use-app-store/use-app-store.ts.

## Проверка и границы документа

Исторический итог полного прогона: 684 теста, hooks 99.39% строк / 96.91% веток; источник — docs/testing/final-check-2026-12-13.md. Заполнение этого файла само по себе не означает новый прогон покрытия. Перед защитой надо самостоятельно объяснить зависимости эффектов, cleanup, владение запросом и различие source of truth Redux/URL/storage. QUESTIONS.md этот справочник не заполняет.
