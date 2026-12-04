# DOM-карта author.today

## Вид «строки» (list)

```html
<div class="book-row">
  <div class="book-cover-wrapper">...</div>
  <div class="book-row-content">
    <div class="book-title">
      <a data-pjax href="/work/659887">Путь Строителя 18</a>
      <div class="pull-right work-list-actions">
        <library-button params="{workId: 659887, ...}"></library-button>
      </div>
    </div>
    <div class="book-author">...</div>
  </div>
</div>
```

**Точка вставки:** внутрь `.book-title`, сразу после ссылки `<a href="/work/NNN">`.

> **ОПАСНОСТЬ:** на главной существует контейнер `<div class="book-shelf book-row book-row-sm">` с `.bookcard` внутри. Это НЕ элементы списка. Отличие: у списка есть `.book-title` (одиночное) и `.book-row-content`; у плитки — `.bookcard-title`. Проверка «строка списка» = `элемент содержит .book-title`.

## Вид «таблица» (table)

```html
<table class="books-table table table-hover">
  <thead>
    <tr>
      <th>Название</th>
      <th>Автор</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><a data-pjax href="/work/659887">Путь Строителя 18</a></td>
      <td><a href="/u/.../works">Ковтунов Алексей</a></td>
    </tr>
  </tbody>
</table>
```

**Точка вставки:** первая `<td>` строки, сразу после ссылки на книгу.

## Поиск `/search`

- `/search?q=...` (без `category`) — сетка `.bookcard` без переключателя вида; кнопки не ставим.
- `/search?category=works&q=...` — есть переключатель вида (`?view=list|table|tile`), разметка list/table идентична каталогу.

## Особенности сайта, ломающие простые реализации

1. **pjax** — навигация/пагинация заменяют `#pjax-container` без перезагрузки. Событие: `document` → `'pjax:end'` / `'pjax:success'`.
2. **Переключатель вида (каталог)** — client-side Knockout (`switchView`), DOM меняется без pjax. Решение — `MutationObserver`.
3. **Тёмная тема** — класс `dark` на `<html>` + `prefers-color-scheme`. Стили должны работать в обеих темах.
4. **ID книги** — из href регуляркой `/\/work\/(\d+)/`. Ссылки `/work/genre/...`, `/work/series/...` — НЕ книги (нет цифрового id).
5. **`library-button`** рядом с заголовком — наша панель не должна наезжать (margin-left у ссылки, не float-right).

## Страница книги `/work/NNN` (detail)

URL: `https://author.today/work/233831` (`pathname === "/work/" + digits`, `BOOK_PAGE_RE = /^\/work\/(\d+)$/`).

```html
<div class="book-page inner-content">
  <div class="panel book-panel">
    <div class="panel-body">
      <div class="book-meta-panel">
        <h1 class="book-title" itemprop="name">Школа на краю империи</h1>
        <div class="book-authors">...</div>
      </div>
    </div>
  </div>
</div>
```

**Точка вставки:** внутрь `<h1 class="book-title">` в **конец** — панель в одну строку после текста названия. Селектор: `.book-page .book-meta-panel > h1.book-title`. `workId` из `location.pathname` (ссылки в заголовке нет).

Конфликта со списком нет: селектор list-вида `.book-row .book-title` требует предка `.book-row`, у `h1` его нет — `findTargets()` не находит, обработка отдельной функцией `injectBookPage()`.

Стили: `.book-meta-panel > h1.book-title .atr-controls` — кегль 13px, `margin-left: 10px`.

## Шапка списка: переключатель вида и тумблер (v0.2.5)

Якорь для тумблера — `.panel-actions` (общий для каталога и поиска).

**Каталог** `/work/genre/...` — KO-кнопки с `data-bind="click: switchView.bind($data, 'list|tile|table')"`, активная — класс `active`.

**Поиск** `/search?category=works` — pjax-ссылки `a[href*="view="]` в `.panel-actions` внутри `.panel-heading`.

**Правила тумблера:**
- Якорь — `.panel-actions`
- Guard — на странице есть view-контролы: `[data-bind*="switchView"]` ИЛИ `a[href*="view="]`
- Tile-вид — активна KO-кнопка `'tile'` ИЛИ активная ссылка `view=tile` → тумблер получает `hidden`
- `/search` без `category` и главная — guard не проходит, тумблера нет