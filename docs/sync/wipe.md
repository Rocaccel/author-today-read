# Полное удаление данных — вайп (v0.2.6)

Кнопка в options (§8.5) удаляет **всё**: облачные отметки (если доступно), отметки в localStorage этого браузера, кодовую фразу и все статусы расширения. Реализация: `handleDataWipe` (service-worker.js) → `firebase.clearCloud()` → `storage.wipeAll()` + `applyWipePending()` (content).

## Порядок операции (критичен — при сбое ничего не тронуто)

1. `opLabel = 'wipe'` **синхронно до первого await** (общий guard с ротацией): пока поднят, `handleSync` отклоняет новые `atr:sync:sync` (`{ok:false, error:'идёт удаление данных'}`) — текст отличает вайп от ротации. Content такой исход НЕ ретраит как `retry-soon` — уйдёт обычный backoff, что верно: к моменту ответа фраза уже удалена и повтор станет `skip`.
2. **Drain**: `waitForDrain()` ждёт sync, начатых ДО вайпа (10 с → отказ).
3. **Проверка конфига**: нет → `reason: 'no-config'`, облако пропускается (удалять нечего/нет доступа), локальное чистится.
4. **`clearCloud(userId)`** — при готовном конфиге И фразе: один `DELETE users/{uid}/marks.json`; без фразы → `reason: 'no-phrase'` (облако не тронуто — расшифровать/подтвердить путь нечем); сбой → `{ok:false, error}` с `lastError` — **локальное НЕ тронуто**, флаг не ставится, повтор безопасен. Устройство при этом best-effort удаляется из списка (`DELETE users/{uid}/devices.json`, сбой → `console.warn`).
5. Удаление 8 ключей `chrome.storage.local`: `phrase`, `userId`, `lastSync`, `lastError`, `stats`, `snapshot`, `pendingImport`, `deviceId` (после вайпа следующий вход зарегистрирует НОВОЕ устройство).
6. Установка **`atr.sync.wipePending`** (timestamp) — сигнал content.
7. Возврат `{ok, cloudDeleted, reason}`; `finally { opLabel = null }`.

## Применение на страницах (content/sync.js `applyWipePending`)

- Два входа: цепочка `init()` (`applyPendingImport → applyWipePending → syncNow`) — для вкладок, открывшихся ПОСЛЕ вайпа; и ветка `chrome.storage.onChanged` по ключу — для уже открытых.
- `storage.wipeAll()`: жёсткое удаление `atr.v2.marks` + `atr.v1.marks` → событие `'atr:wipe'` `{detail:{wids}}` → dom.js: снять pref `atr.ui.hideMarked`, обновить тумблер, перерисовать (`atr:changed` НЕ шлём — пушить нечего).
- Удаление ключа-флага → `syncNow()`: фразы уже нет → SW ответит `skip` **без сети**, но `handleSync` до проверок запишет нулевую статистику в `atr.sync.stats` — кэш счётчиков обнуляется детерминированно.
- Идемпотентность: in-flight `wipeInFlight` + уже удалённый флаг (повтор из onChanged — no-op).

## Свойства

- Локальное стирается **ВСЕГДА** (даже без конфига/фразы).
- Облако — только когда есть конфиг и фраза.
- Повтор после успеха — `{ok, cloudDeleted:false, reason:'no-phrase'}`.
- Guard ротации работает параллельно (`opLabel` общий: ротация ↔ вайп не пересекаются).

## Принятый риск

Реальный риск — **другие устройства**: их отметки при следующей синхронизации снова уйдут в облако; поэтому UI прямо предупреждает, а итог предлагает открыть сайт.