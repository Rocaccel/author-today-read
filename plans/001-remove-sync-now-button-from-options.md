# Plan 001: Remove «Синхронизировать сейчас» button from options page

> **Executor instructions**: Follow this plan step by step. Run every
> verification command and confirm the expected result before moving to the
> next step. If anything in the "STOP conditions" section occurs, stop and
> report — do not improvise. When done, update the status row for this plan
> in `plans/README.md` — unless a reviewer dispatched you and told you they
> maintain the index.

> **Drift check (run first)**: `git diff --stat c7c0af0..HEAD -- extension/options/`
> If any in-scope file changed since this plan was written, compare the
> "Current state" excerpts against the live code before proceeding; on a
> mismatch, treat it as a STOP condition.

## Status

- **Priority**: P2
- **Effort**: S
- **Risk**: LOW
- **Depends on**: none
- **Category**: dx
- **Planned at**: commit `c7c0af0`, 2026-11-29
- **Issue**: none

## Why this matters

The options page (`extension/options/options.html`) contains a manual button
«Синхронизировать сейчас» (`id="btn-sync"`). It calls `onSyncNow` in
`extension/options/options.js`, which sends `{ type: 'atr:sync:sync', entries: {} }`
to the background service worker.

Such sync is already triggered automatically by the content script: on page
load, after a mark change (debounced push), on window focus (debounced), on
network recovery (`online`), and on phrase set/rotate via `chrome.storage.onChanged`.

The manual button therefore duplicates an existing automatic path and adds no
new capability. Removing it keeps the user-facing options page simpler and
reduces dead code, without changing synchronization behavior.

## Current state

The facts the executor needs, inlined.

- `extension/options/options.html` — markup of options page. Relevant excerpt
  (live lines around 100–103):
  ```html
  <div class="row">
    <button id="btn-sync" type="button" class="primary">Синхронизировать сейчас</button>
    <button id="btn-logout" type="button" class="danger">Выйти (удалить фразу)</button>
  </div>
  ```
- `extension/options/options.js` — logic of options page.
  - Live excerpt around lines 255–273 contains `async function onSyncNow() { ... }`.
  - Live line around 693 contains:
    ```js
    $('btn-sync').addEventListener('click', onSyncNow);
    ```

- The sync message protocol itself and its handlers stay untouched:
  `extension/content/sync.js`, `extension/background/service-worker.js`,
  `extension/background/firebase.js`.

## Commands you will need

| Purpose   | Command                  | Expected on success |
|-----------|--------------------------|---------------------|
| Tests     | `npm test`               | exit 0, final line `ВСЕ ТЕСТЫ ПРОЙДЕНЫ` |
| Static check | `grep -rn "btn-sync" extension/options/` | no matches |

## Suggested executor toolkit

- None beyond repo tooling (Node + npm scripts; ESLint/Prettier configs exist).

## Scope

**In scope** (the only files you should modify):
- `extension/options/options.html`
- `extension/options/options.js`
- `tests/smoke.test.js` (only if adding regression coverage; otherwise skip)

**Out of scope** (do NOT touch, even though they look related):
- `extension/content/sync.js` — automatic sync triggers must remain.
- `extension/background/service-worker.js`, `extension/background/firebase.js` — sync protocol and cloud logic stay.
- `extension/manifest.json` — no changes.
- `extension/options/options.css` — no changes required (generic `.row`/button styles already exist).

## Git workflow

- Branch: `advisor/001-remove-sync-now-button` (or use repo default branch `main` if instructed).
- Commit per step or per logical unit; follow existing history style (`git log --oneline -5`).
- Do NOT push or open a PR unless the operator instructed it.

## Steps

### Step 1: Remove the button from options HTML

Edit `extension/options/options.html` to delete the line:

```html
        <button id="btn-sync" type="button" class="primary">Синхронизировать сейчас</button>
```

Keep the logout button and the surrounding `.row` structure (or simplify it — the minimal change is to remove only this button).

**Verify**: Read the file; the string `id="btn-sync"` must not appear.

### Step 2: Remove handler and listener from options JS

Edit `extension/options/options.js`:

1. Remove the `async function onSyncNow() { ... }` block (formerly lines ~255–273).
2. Remove the listener line:
   ```js
   $('btn-sync').addEventListener('click', onSyncNow);
   ```

Leave all other handlers intact (login, logout, rotate, wipe, devices, backup, export/import).

**Verify**: Read the file; the strings `onSyncNow` and `btn-sync` must not appear.

### Step 3: Run tests

Run `npm test`.

**Verify**: exit code 0; final output line is `ВСЕ ТЕСТЫ ПРОЙДЕНЫ`.

### Step 4 (optional): Add regression coverage

If adding regression coverage:
- Add a static check in `tests/smoke.test.js` (or a new `tests/options.test.js`) that reads `extension/options/options.html` via `fs` and asserts the file does not contain `id="btn-sync"`.
- Add a check that `extension/options/options.js` does not contain `onSyncNow` / `btn-sync`.

**Verify**: `npm test` passes with the new assertions.

## Test plan

- Existing suite: `npm test` (`tests/smoke.test.js`) must pass.
- Regression: after removal, static assertions should confirm no leftover references to the button/handler.

## Done criteria

- [ ] `npm test` exits 0 and prints `ВСЕ ТЕСТЫ ПРОЙДЕНЫ`.
- [ ] No occurrences of `btn-sync` remain in `extension/options/` (HTML/JS/CSS).
- [ ] No occurrences of `onSyncNow` remain in `extension/options/options.js`.
- [ ] The logout button remains in the same card (if kept).

## STOP conditions

- Stop and report if the "Current state" excerpts do not match the live files.
- Stop if `npm test` fails twice after a reasonable fix attempt.
- Stop if the change requires touching out-of-scope files.

## Maintenance notes

- Future sync triggers (initial load, push debounce, focus, online, phrase change) must not re-add a manual button unless requested.
- If the manual sync is ever reintroduced, it should be implemented via a different flow (e.g., a dedicated message), not by reusing the removed handler.
