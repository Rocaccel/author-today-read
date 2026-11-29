/**
 * apply-config.js — читает .env и генерирует extension/background/config.json.
 *
 * Зачем: адрес базы должен попасть внутрь расширения (браузер не умеет
 * читать .env), при этом файлы НЕ должны попадать в git. Решение:
 *   .env (gitignore, вы заполняете) → npm run config → config.json (тоже gitignore)
 *
 * В config.json записывается ТОЛЬКО поле databaseURL — ЕДИНСТВЕННОЕ, которое
 * использует код (REST RTDB не требует apiKey, доступ определяют правила БД,
 * §8.2). Остальные поля Firebase-консоли сюда не попадают — принцип
 * минимальных привилегий (AGENTS.md §8.4/§9).
 *
 * Запуск из корня проекта:  npm run config
 *
 * Это НЕ сборка (bundle) — обычный JSON без зависимостей (только node:fs/path).
 * Формат именно JSON (не ES-модуль): background service worker читает конфиг
 * через fetch(chrome.runtime.getURL(...)) — динамический import() в SW
 * запрещён спецификацией HTML (см. AGENTS.md §8.4).
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const ENV_PATH = path.join(ROOT, '.env');
const OUT_PATH = path.join(ROOT, 'extension', 'background', 'config.json');

/** Разбор простого KEY=VALUE .env (комментии и пустые строки пропускаются). */
function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    // Снимаем парные кавычки, если есть
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith('\'') && value.endsWith('\''))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

/**
 * Фолбэк: пользователь мог вставить JS-блок из Firebase-консоли
 * (const firebaseConfig = { apiKey: "...", databaseURL: "..." }).
 * Вытаскиваем ТОЛЬКО databaseURL — остальные поля консоли кодом
 * не используются и не нужны (§8.4, минимум привилегий).
 */
function parseJsConfigBlock(text) {
  const out = {};
  const m = /\bdatabaseURL\s*:\s*"([^"]*)"/.exec(text);
  if (m) out.FIREBASE_DATABASE_URL = m[1];
  return out;
}

function main() {
  if (!fs.existsSync(ENV_PATH)) {
    console.error('[apply-config] файл .env не найден. Создайте .env (шаблон и инструкция — DEVELOPMENT.md, раздел «Настройка синхронизации из исходников»).');
    process.exit(1);
  }
  const raw = fs.readFileSync(ENV_PATH, 'utf8');
  let env = parseEnv(raw);
  // Если по формату KEY=VALUE ничего нет — пробуем JS-блок из консоли
  if (!Object.keys(env).some((k) => k.startsWith('FIREBASE_'))) {
    env = parseJsConfigBlock(raw);
  }

  // В config.json — ТОЛЬКО databaseURL: код использует только его
  // (firebase.js `isReady`, service-worker.js `configReady` по
  // `config.databaseURL`); apiKey и пр. не нужны — REST RTDB доступ
  // определяют правила БД. Принцип минимальных привилегий — §8.4/§9.
  const config = {
    databaseURL: env.FIREBASE_DATABASE_URL || ''
  };

  // Готовность к синхронизации: для Realtime Database нужен databaseURL.
  // Формат — чистый JSON (без комментариев): его читает res.json() в SW.
  const filled = !!config.databaseURL;
  const body = JSON.stringify(config, null, 2) + '\n';

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, body, 'utf8');
  console.log(`[apply-config] записан ${path.relative(ROOT, OUT_PATH)}`);
  console.log(
    filled
      ? '[apply-config] конфиг заполнен (databaseURL) — синхронизация доступна.'
      : '[apply-config] FIREBASE_DATABASE_URL пустой — синхронизация будет выключена (расширение работает локально).'
  );
}

main();
