# AGENTS.md — Author.Today Read Extension

Chrome-расширение (Manifest V3) для author.today: кнопки ✅/❌ рядом с названиями книг в списках, таблицах и на страницах книг. Синхронизация между устройствами через Firebase Realtime Database по кодовой фразе.

**Папка проекта:** `C:\Users\ser\Desktop\GitHub\author-today-read`
**Рабочая папка расширения:** `extension/` (загружается в Chrome как unpacked)

## Quick Reference

- **Stack:** Чистый JavaScript без сборки (нет npm/vite/esbuild/TS), Firebase REST API через fetch
- **Manifest:** MV3, `permissions: ["storage"]`, `host_permissions: ["https://*.firebasedatabase.app/*"]`
- **Content scripts:** 5 файлов в строгом порядке: `storage.js → sync.js → ui.js → dom.js → main.js` (isolated world, `globalThis.ATR`)
- **Background:** ES-модуль (`service-worker.js`), импортирует `firebase.js` и `shared/phrase.js`
- **Options:** ES-модуль (`options.js`), импортирует `shared/phrase.js`
- **Config:** `.env` → `npm run config` → `extension/background/config.json` (только `{databaseURL}`, оба в .gitignore)
- **Icons:** PNG 16/32/48/128 в `extension/icons/` (только по запросу пользователя)
- **Tests:** `npm test` (jsdom, `tests/smoke.test.js`)
- **Release:** `npm run release` (zip/crx + GitHub release)

## Detailed Instructions

### Specification
- [Overview](docs/spec/overview.md) — что делает расширение, семантика кнопок, область применения
- [DOM Map](docs/spec/dom-map.md) — структуры страниц, точки вставки, pjax, страница книги, тумблер
- [Storage](docs/spec/storage.md) — localStorage (схема v2, миграция, томбстоуны, GC), chrome.storage.local, Firebase
- [Architecture](docs/spec/architecture.md) — структура файлов, правила сборки, контракты всех модулей
- [Manifest](docs/spec/manifest.md) — manifest.json v0.2.7, иконки
- [Visual](docs/spec/visual.md) — стили панели, тумблер «Скрыть отмечённые», скрытие строк
- [Testing](docs/spec/testing.md) — автотесты + полный чеклист ручной проверки (26 пунктов)
- [Prohibitions](docs/spec/prohibitions.md) — что НЕ делать при доработках

### Synchronization (Firebase)
- [Sync Architecture](docs/sync/architecture.md) — общая схема, триггеры, ретраи, тихий сброс устройств
- [Data Model](docs/sync/data-model.md) — структура nodes marks/devices, правила БД, REST API
- [GC Tombstones](docs/sync/gc.md) — алгоритм удаления томбстоунов старше 90 дней
- [Crypto](docs/sync/crypto.md) — фраза, userId, PBKDF2/AES-GCM, API шифрования
- [Config](docs/sync/config.md) — `.env` → `config.json` процесс
- [Options Page](docs/sync/options.md) — полное описание UI всех карточек настроек
- [Scenarios](docs/sync/scenarios.md) — первое/второе устройство, потеря фразы, компрометация
- [Rotation](docs/sync/rotation.md) — смена фразы без потери данных (порядок шагов, гарантии)
- [Wipe](docs/sync/wipe.md) — полное удаление данных (порядок, свойства, риски)
- [Devices](docs/sync/devices.md) — регистрация, шифрование имён, тихий сброс, ограничения

### Release
- [Release Process](docs/release.md) — автоматизация, ZIP/CRX, подпись, публикация

<!-- magpie:begin · written by magpie from its Library -->
# author-today-read

Updated: 2026-10-23 · Machines: ser-big · Status: active

## What it is

Расширение для браузера Chrome/Edge/Brave, которое добавляет кнопки ✅/❌ рядом с названиями книг в списках, таблицах и на страницах книг. Синхронизация отметок между устройствами через Firebase Realtime Database.

## Stack & entry points

- repo: `C:/Users/ser/Desktop/GitHub/author-today-read`
- key commands:
- `npm run config` — заполняет `extension/background/config.json` из `.env`
- `npm test` — smoke-тесты
- `npm run release` — сборка zip/crx + GitHub-релиз

## Key functions & APIs

- `ATR.storage.toggle(workId, mark)` — переключает отметку книги (✅/❌/пусто)
- `ATR.sync.push` — отправляет отметки в облако
- `ATR.sync.pull` — загружает отметки из облака

## Decisions

- — Firebase Realtime Database вместо Firestore — проще REST API
- — Шифрование имён устройств кодовой фразой — защита от утечки данных

## Gotchas

- — Конфликт отметок при одновременной синхронизации с нескольких устройств

## Current state / next

- — Работает в Chrome/Edge/Brave, тесты зеленые, релиз v0.2.7
- — Следующий релиз: поддержка Firefox, улучшение UI
<!-- magpie:end -->
