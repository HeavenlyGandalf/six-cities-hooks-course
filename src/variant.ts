// Параметры варианта 1 из заголовка JOURNAL.md. Остальные добавляются вместе со своими хуками.

// Задержка поиска по названию после последнего ввода, мс (H1).
export const DEBOUNCE_DELAY_MS = 300;

// Префикс ключей localStorage (H6): черновик отзыва лежит под `${STORAGE_PREFIX}-draft-<offerId>`.
export const STORAGE_PREFIX = 'sc-alpha';

// Дополнительный пакет загрузки предложения (H2), вариант 1.
export const RETRIES = 1;
