# Архитектура и состав файлов

## Структура проекта

```
author-today-read/
├── AGENTS.md                    ← корневой файл (этот)
├── README.md                    ← пользовательская инструкция
├── DEVELOPMENT.md               ← для разработчиков
├── LICENSE                      ← 0BSD
├── .env                         ← конфиг Firebase (GITIGNORE)
├── package.json                 ← тесты + npm run config (jsdom devDependency)
├── scripts/
│   ├── apply-config.js          ← .env → extension/background/config.json
│   ├── perf.js                  ← A/B-замер влияния на скорость
│   └── release.ps1              ← релиз одной командой
├── tests/
│   └── smoke.test.js            ← автотесты jsdom
└── extension/                   ← загружается в Chrome
    ├── manifest.json
    ├── icons/                   ← PNG 16/32/48/128
    ├── content/
    │   ├── storage.js           ← localStorage, схема v2 + миграция + mergeRemote
    │   ├── sync.js              ← синхронизация: content ↔ background
    │   ├── ui.js                ← создание/обновление панели [+] [индикатор] [−]
    │   ├── dom.js               ← сканирование DOM, вставка, MutationObserver, pjax, тумблер
    │   ├── main.js              ← точка входа (sync.init + dom.start)
    │   └── styles.css           ← стили панели и тумблера
    ├── shared/
    │   ├── phrase.js            ← ES-модуль: фраза, userId, PBKDF2/AES-GCM
    │   └── backup.js            ← ES-модуль: экспорт/импорт JSON (v0.2.4)
    ├── options/
    │   ├── options.html         ← страница настроек
    │   ├── options.js           ← UI: фраза, статус, синк, бэкап, вайп, устройства
    │   └── options.css
    └── background/
        ├── service-worker.js    ← ES-модуль: роутер сообщений + хранилище фразы
        ├── firebase.js          ← Realtime Database REST-клиент
        └── config.json          ← ГЕНЕРИРУЕТСЯ из .env (GITIGNORE)
```

## Правила сборки/подключения

- **Никакой сборки.** Content script — 5 классических скриптов, подключаются в manifest **строго в порядке**:
  `storage.js → sync.js → ui.js → dom.js → main.js`.
  Все выполняются в одном isolated world, общаются через `globalThis.ATR`:

```js
// каждый файл заворачивается так:
(function () {
  'use strict';
  const ATR = (globalThis.ATR = globalThis.ATR || {});
  // ... свой функционал кладём в ATR
})();
```

- **Background — ES-модуль** (`"type": "module"` в manifest). Импортирует `./firebase.js` и `../shared/phrase.js`. `config.json` читается `fetch(chrome.runtime.getURL('background/config.json'))` — файла может не быть, catch → пустой конфиг, `isReady() === false`. **ЗАПРЕЩЁН динамический `import()`** в SW — спецификация HTML его не разрешает.
- **Options-страница** — `<script type="module">`, импортирует `../shared/phrase.js`.
- `permissions`: `["storage"]`. `host_permissions`: `["https://*.firebasedatabase.app/*"]`.

## Контракты модулей

### `content/storage.js` → `ATR.storage` (схема v2)

| функция | сигнатура | что делает |
|---------|-----------|------------|
| `getAll()` | `() → Object` | весь объект `{wid: {m, t}}` (после миграции v1) |
| `get(workId)` | `(string) → "read"\|"skip"\|null` | текущая отметка |
| `getStamp(workId)` | `(string) → number` | epoch_ms изменения, 0 если нет записи |
| `set(workId, mark)` | `(string, "read"\|"skip") → void` | запись `{m, t: Date.now()}` |
| `remove(workId)` | `(string) → void` | **томбстоун** `{m: null, t}` (не `delete`) |
| `toggle(workId, mark)` | `(string, "read"\|"skip") → "read"\|"skip"\|null` | семантика §1.1; шлёт `document` событие `'atr:changed'` |
| `mergeRemote(remote)` | `(Object) → string[]` | LWW-слияние: принимает, если `t` больше локального; возвращает изменившиеся workId |
| `applyGc(wids)` | `(string[]) → string[]` | **GC:** жёсткое удаление БЕЗ томбстоуна; шлёт `'atr:gc'` |
| `wipeAll()` | `() → string[]` | **Вайп:** удаление `atr.v2.marks` + `atr.v1.marks`; шлёт `'atr:wipe'` |

Константы: `KEY_V2`, `KEY_V1`, `MARK_READ`, `MARK_SKIP`.

### `content/sync.js` → `ATR.sync`

| функция | что делает |
|---------|------------|
| `isSupported()` | есть ли `chrome.runtime.sendMessage` |
| `init()` | подписка на `'atr:changed'` (debounce push 1.5с), `focus` (pull ≤30с), `online` (немедленный повтор), первый `syncNow()` (после import → wipe), слушатель `chrome.storage.onChanged`: `pendingImport`, `phrase` (вход/ротация → немедленный sync), `wipePending` |
| `syncNow()` | round-trip: шлёт `{type:'atr:sync:sync', entries}` → `mergeRemote` → `ui.renderAll` (без `atr:changed`) + `applyGc`; один запрос одновременно; исходы: ok/skip/fail/retry-soon |
| `applyPendingImport()` | читает `pendingImport` → `mergeRemote` (LWW) → рендер → удаление ключа → `syncNow()` |
| `applyWipePending()` | читает `wipePending` → `wipeAll()` → удаление ключа → `syncNow()` (skip, но обнуляет stats) |
| `scheduleRetry()` / `resetRetry()` | backoff `5с → 15с → 1м → 5м → 15м` (потолок); один таймер; успех обнуляет |

### `shared/phrase.js` (ES-модуль, options + background)

Экспорты: `WORDLIST`, `PHRASE_WORDS=15`, `MIN_WORDS=12`, `MAX_WORDS=30`, `generatePhrase(n?)`, `normalizePhrase(s)`, `validatePhrase(s)`, `deriveUserId(phrase)`, `deriveKey(phrase)`, `encryptMark(key, mark)`, `decryptMark(key, payload)`, `encryptJson/decryptJson` (для devices).

### `background/firebase.js` (ES-модуль, REST-клиент)

Функции: `loadConfig()`, `__setConfigForTest(config)`, `initFirebase(config)` → клиент (`isReady()`, `pullDocs()`, `sync()`, `deleteDocs()`, `rotate()`, `clearCloud()`, `getDevices()`, `putDevice()`, `deleteDevice()`). Экспорт `GC_TOMBSTONE_MS = 90*24*60*60*1000`.

### `background/service-worker.js` — роутер сообщений

Сообщения: `atr:status`, `atr:phrase:set`, `atr:phrase:clear`, `atr:phrase:rotate`, `atr:sync:sync`, `atr:data:wipe`, `atr:devices:list`, `atr:devices:rename`, `atr:devices:remove`. Подробности — в [sync/](../sync/).

### `shared/backup.js` (ES-модуль, только options; v0.2.4)

Экспорты: `BACKUP_FORMAT`, `BACKUP_VERSION`, `serializeMarks(entries)`, `parseBackup(text)`.

### `content/ui.js` → `ATR.ui`

`create(workId)` → `HTMLElement` (панель с кнопками), `render(root)`, `renderAll(workId)` (обновляет все панели workId + `applyHideFilter`).

### `content/dom.js` → `ATR.dom`

`isEnabledPage()`, `isBookPage()`, `findWorkLink(target)`, `findTargets()`, `inject(target)`, `injectBookPage()`, `isPrefOn()`, `hasViewControls()`, `isTileView()`, `injectHideToggle()`, `tagTileCards()`, `applyHideFilter(wid?)`, `scan()`, `start()` (scan + MutationObserver + pjax + storage listeners).