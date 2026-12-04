# Релизы

## Автоматизация

`npm run release` (`scripts/release.ps1`, PowerShell 5.1) выполняет пункты 1–5 одной командой.

Ключи:
- `-BuildOnly` — только ассеты в `dist/`, без тега/публикации
- `-Title`/`-Notes` — заголовок/ноты релиза (дефолт нот — `git log` с прошлого тега)
- `-Version` — иначе из `manifest.json`
- `-Chrome` — путь к chromium для `--pack-extension`

Требования: авторизованный `gh` CLI, `extension.pem`, `.env` с `FIREBASE_DATABASE_URL`; в режиме публикации — чистое дерево, `main` синхронизирован с `origin/main`, тега ещё нет.

## Процесс

1. Работа в ветке → merge в `main` → тег `vX.Y.Z` на итоговом коммите → `git push origin main vX.Y.Z`.
2. **ZIP**: содержимое `extension/` **путями через `/`** (собирать через .NET `System.IO.Compression` — PowerShell 5.1 даёт `\`) **плюс** `background/config.json` (он уже содержит только `databaseURL`); урезание ассета до одного поля в release.ps1 — страховка. Каталог `dist/` в .gitignore.
3. **CRX**: из временной копии `extension/` (с тем же урезанным `config.json`) упаковать подписанный crx:
   `<chrome|chromium>.exe --pack-extension=<temp\author-today-read> --pack-extension-key=extension.pem` → `dist/author-today-read-X.Y.Z.crx`.
   Файл `.pem` — в `.gitignore` (`*.pem`), НИКОГДА не коммитить; один ключ = стабильный ID расширения на всех машинах.
4. `config.json` в git НЕ попадает; в релизных ассетах (zip/crx) — **обязательно**: `databaseURL` не секрет (доступ определяют правила БД + шифрование фразой, `userId` = SHA-256 не угадать). Без этого поля установка из релиза даёт «синхронизация не настроена» — ассеты обязаны работать «из коробки».
5. Создание: `gh release create vX.Y.Z dist/author-today-read-X.Y.Z.zip dist/author-today-read-X.Y.Z.crx --title "vX.Y.Z — …" --notes "…"`.
   Перезаливка: `gh release upload vX.Y.Z <файлы> --clobber`.
6. Лицензия проекта — 0BSD (файл `LICENSE`, ссылка в конце README).