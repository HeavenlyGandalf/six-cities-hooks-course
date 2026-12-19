# Шесть городов

Учебное React-приложение для поиска жилья в аренду.

## Требования

- Node.js 24.15 или новее (версия указана в `.nvmrc`: `nvm use`).

## Запуск

```bash
npm install
cp .env.example .env.local   # сюда же ключ VITE_YANDEX_MAPS_KEY
npm start
```

## Скрипты

| Команда | Что делает |
|---------|------------|
| `npm start`, `npm run dev` | dev-сервер Vite |
| `npm run build` | проверка типов, затем production-сборка в `dist/` |
| `npm run preview` | раздаёт собранный `dist/` |
| `npm run lint` | ESLint по `src` (пресет htmlacademy и react-hooks) |
| `npm run typecheck` | проверка типов TypeScript 7 (`npx tsc` запускает версию 6, им типы не проверять) |
| `npm test` | тесты Vitest один раз |

## Переменные окружения

`.env.local` не коммитится. Пример — в `.env.example`:

- `VITE_YANDEX_MAPS_KEY` — ключ JS API 3.0 Яндекс Карт;
- `VITE_API_URL` — базовый адрес API. Пустое значение выбирает сервер Академии.
- `VITE_API_JITTER` — случайная задержка успешных ответов на стороне фронтенда (`false` по умолчанию).

### Локальный сервер курса

Клонируйте [six-cities-server](https://github.com/AndreyOsipuk/six-cities-server) в отдельный каталог. В каталоге сервера под Node.js 24 выполните `npm ci` и `HOST=127.0.0.1 npm start`. Сервер создаст SQLite с учебными данными при первом запуске.

Во фронтенде добавьте в `.env.local` и перезапустите Vite:

```dotenv
VITE_API_URL=http://localhost:3000/six-cities
VITE_API_JITTER=false
```

Войдите заново с тестовым email. Избранное и отзывы хранятся в базе выбранного сервера. Для проверки повторов, отмены запросов и отката избранного используйте [режим разработки сервера](https://github.com/AndreyOsipuk/six-cities-server#режим-разработки-задержки-и-ошибки). Чтобы вернуться к API Академии, удалите `VITE_API_URL` и перезапустите Vite.


## Проверки в CI

GitHub Actions запускает `npm ci`, линтер, проверку типов, тесты с покрытием и сборку для каждого PR и для main. Версия Node берётся из `.nvmrc`.

Локально покрытие проверяется командой `npm run test:coverage`. Для хуков установлены пороги 90% по строкам и веткам. Тестовые переменные Vite заданы в `vite.config.ts`, поэтому настройки локального API и ключ карты не влияют на тесты.
