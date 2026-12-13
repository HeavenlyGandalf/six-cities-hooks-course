# Работающая карта и свободная мышь

Реальные записи помощника 13 декабря 2026 по разрешению студентки.
Метод — React Profiler onRender API, условия и выводы в [PERF.md](../../../PERF.md#работающая-карта-и-свободное-наведение-13-декабря-2026).

Для каждого из `original`, `manual`, `compiler`:

- `<mode>-city.json.gz` — один Paris→Amsterdam;
- `<mode>-sort.json.gz` — один price-asc→price-desc;
- `<mode>-hover-{1,2,3}.json.gz` — три входа/выхода свободной мыши;
- `<mode>-hover.jpg` — снимок активной карточки/маркера после записи.

JSON — неизменённое тело локального POST из временной панели записи; gzip только
упаковывает исходные байты. `samples` содержит реальные аргументы React onRender,
`events` — наблюдавшиеся DOM mouse events с isTrusted/buttons, initial/final —
состояние DOM. OnRender вызывается до эффектов карты: поля activePins внутри samples
могут отражать предыдущий commit; итоговое состояние снимается отдельно при Stop.
Это не exports расширения DevTools, их нельзя импортировать в его Profiler.
Снимки JPEG не обрезались и не редактировались. Ключей в данных нет.

`manifest.json` фиксирует базовый commit, SHA-256 распакованных записей, снимков
и временных исходников; `summary.json` — вычисленные суммы. Проверка:

```sh
python3 docs/perf/2026-12-13-live-map/analyze.py
```

Для воспроизведения из корня репозитория с установленными зависимостями и Node24:

```sh
python3 docs/perf/2026-12-13-live-map/prepare.py original /tmp/perf-live-original
node docs/perf/2026-12-13-live-map/server.mjs
```

В новой копии создать `.env.local` со своим `VITE_YANDEX_MAPS_KEY`, разрешённым для
localhost. Не добавлять файл в Git. В другом терминале из новой копии:

```sh
VITE_API_URL=http://localhost:5191 npm start -- --host localhost --port 5174 --strictPort
```

Открыть `http://localhost:5174/?sort=price-asc` при фактическом viewport1280×720,
убедиться в загрузке карты и20 маркеров, повторить протокол из PERF.md.
Панель: Profile scenario = city/sort/hover-1/hover-2/hover-3, Start sample,
действия, Stop and save. Сервер пишет в этот каталог: для своих повторов использовать
отдельную копию репозитория, чтобы не перезаписать опубликованные исходные записи.
Затем остановить Vite; повторить prepare/start для manual и compiler на том же5174.
`prepare.py` проверяет хеши временных исходников, не копирует ключ и не меняет src
рабочего репозитория. Измерения и снимки требуют браузера, скрипт их не фабрикует.

![Original](original-hover.jpg)
![Manual memo](manual-hover.jpg)
![Compiler](compiler-hover.jpg)
