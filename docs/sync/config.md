# Конфигурация: `.env` → `config.json`

## Процесс

1. Пользователь заполняет `.env` (шаблон в корне): формат `KEY=VALUE` либо вставленный целиком JS-блок `const firebaseConfig = {...}` из Firebase-консоли (Project settings → SDK setup) — скрипт разбирает оба.
2. `npm run config` (`scripts/apply-config.js`) → `extension/background/config.json` — **JSON-объект `{databaseURL}`: ЕДИНСТВЕННОЕ поле** (REST RTDB не требует `apiKey`, доступ определяют правила БД; остальные поля не сохраняются — принцип минимальных привилегий; JS-блок консоли парсер тоже разбирает только `databaseURL`).
3. Оба файла в `.gitignore`. Свежий клон без конфига — рабочее расширение: `loadConfig()` (firebase.js) делает `fetch(chrome.runtime.getURL(...))`, файл отсутствует → catch → пустой конфиг, `ready: false`.
   **Формат JSON, не ES-модуль**: динамический `import()` запрещён в SW.
4. Единственное используемое поле: `FIREBASE_DATABASE_URL` (Realtime Database; готовность = `!!config.databaseURL`).