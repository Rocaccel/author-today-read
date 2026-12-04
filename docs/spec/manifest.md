# Manifest.json (v0.2.7)

```json
{
  "manifest_version": 3,
  "name": "Author.Today — отметки книг",
  "version": "0.2.7",
  "description": "Отметки ✅/❌ рядом с названиями книг в списках, таблицах и на странице книги. Синхронизация между устройствами через Firebase по кодовой фразе.",
  "icons": {
    "16": "icons/icon-16.png",
    "32": "icons/icon-32.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png"
  },
  "action": {
    "default_icon": {
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png",
      "48": "icons/icon-48.png"
    },
    "default_title": "Author.Today — отметки книг (открыть параметры)"
  },
  "permissions": ["storage"],
  "host_permissions": ["https://*.firebasedatabase.app/*"],
  "content_scripts": [
    {
      "matches": ["https://author.today/*"],
      "js": [
        "content/storage.js",
        "content/sync.js",
        "content/ui.js",
        "content/dom.js",
        "content/main.js"
      ],
      "css": ["content/styles.css"],
      "run_at": "document_idle"
    }
  ],
  "options_ui": { "page": "options/options.html", "open_in_tab": true },
  "background": { "service_worker": "background/service-worker.js", "type": "module" }
}
```

## Иконки (v0.2.3)

PNG 16/32/48/128 в `extension/icons/`. Источник — SVG-мастер «книга с галочкой на зелёном тайле» (`#2E9E5F`, генерировался скиллом logo-design; мастер не в репо — при изменении спросить пользователя).

`action` без попапа: клик → Параметры (`chrome.action.onClicked` в service-worker.js).

**Правило:** бинарные ассеты не пересоздавать и не добавлять новые без запроса пользователя.