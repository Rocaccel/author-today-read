# Спецификация хранения

## Локальный кэш — `window.localStorage` (страница author.today)

Content script в isolated world origin `https://author.today` — доступ к localStorage общий с страницей. Префикс `atr.`, конфликтов с ключом сайта `theme` нет.

**Ключ:** `atr.v2.marks` (v0.2.0; `atr.v1.marks` мигрируется).

**Формат:** объект отметок с метками времени (LWW-слияние с облаком):

```json
{
  "659887": { "m": "read", "t": 1760160000000 },
  "463277": { "m": "skip", "t": 1760160123456 },
  "644707": { "m": null, "t": 1760160234567 }
}
```

- `m ∈ {"read", "skip", null}`: `read`/`skip` — отметка; **`null` — томбстоун** (снятие отметки). Томбстоуны НЕ удаляются: без них удаление «воскресло» бы при следующем pull.
- **GC (v0.2.1):** томбстоуны старше **90 дней** удаляются принудительно — НИКОГДА не самим content: список приходит из background в `res.gc` → `storage.applyGc()`.
- `t` — epoch_ms последнего изменения (проставляется в `set`/`remove`).
- Снятие отметки = запись `{ m: null, t: now }` (в v0.1.0 было `delete`).
- Запись атомарная: прочитал весь объект → изменил одно поле → записал весь объект.
- Повреждённый JSON — не ронять: считать пустым объектом, залогировать в консоль.
- Кросс-табная синхронизация: событие `storage` (window) → перерисовка панелей.

**UI-preference (v0.2.5):** `atr.ui.hideMarked` — `'1'` включён, отсутствует — выключен. Читает/пишет только content (dom.js). Межвкладочная синхронизация — нативное событие `storage`.

## Миграция v1 → v2

Одноразовая, в `getAll()` (content/storage.js): нет ключа v2, но есть v1 → `{workId: mark}` превращается в `{workId: {m: mark, t: Date.now()}}`, значения вне `{read, skip}` отбрасываются; v2 записывается, **v1 удаляется**.

## Фраза и статусы — `chrome.storage.local` (background)

Ключи:
- `atr.sync.phrase` — нормализованная фраза
- `atr.sync.userId` — userId
- `atr.sync.lastSync` — timestamp последней синхронизации
- `atr.sync.lastError` — текст последней ошибки
- `atr.sync.stats` — `{read, skip, total, at}` (кэш счётчиков, v0.2.2)
- `atr.sync.snapshot` — `{entries, at}` (последний срез от content, v0.2.4, для «Экспорт JSON»)
- `atr.sync.pendingImport` — санитизованные entries из файла (v0.2.4)
- `atr.sync.wipePending` — timestamp старта полного вайпа (v0.2.6)
- `atr.sync.deviceId` — uuid устройства (v0.2.6, генерируется `crypto.randomUUID()` при первом sync/запросе списка)

Фраза хранится ТОЛЬКО здесь (читает только расширение); в page localStorage не попадает. Требует `"permissions": ["storage"]` в manifest.

## Облако — Firebase Realtime Database

Путь `users/{userId}/marks/{workId}`, формат узла — см. [sync/data-model.md](sync/data-model.md). Отметки в облаке всегда шифрованные; ключ — только от кодовой фразы.