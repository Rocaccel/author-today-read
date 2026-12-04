# Список устройств и тихий удалённый сброс (v0.2.6)

Каждое устройство с фразой регистрируется в `users/{uid}/devices/{deviceId}`. Устройство видит свой список в options и может **переименовать** любую строку или **удалить чужое** — удалённое устройство при следующей синхронизации **тихо стирает свои локальные данные и выходит из фразы** («как после установки»), без всплывашек и без подтверждений.

## Жизненный цикл `deviceId`

- Ключ **`atr.sync.deviceId`** — uuid (`crypto.randomUUID()`), лениво создаётся `getDeviceId()` при первом sync или запросе списка.
- **Регистрация** — в `handleSync`, best-effort: `putDevice` `{np: encryptJson({name: deviceNameFromUA(), platform}), name: null, platform: null, createdAt, lastSeen}` — имя уходит ТОЛЬКО шифром; heartbeat `lastSeen` не чаще раза в 30 мин (`DEVICE_SEEN_THROTTLE_MS`): свежий `lastSeen` → PATCH пропускается; старше → PATCH `{lastSeen, name:null, platform:null}`.
- **Удаление ключа** — при тихом сбросе и вайпе: следующий вход = новое устройство в списке. Защита от зацикливания: уже сброшенное устройство не увидит свой флаг повторно.
- При **ротации фразы** `deviceId` НЕ меняется — узлы devices переезжают на новый userId (best-effort после успеха marks), `np` перешифровывается новым ключом.

## Шифрование имён

- В узле `devices/{id}` имя и платформа живут только в `np` — в консоли Firebase открыты лишь `createdAt/lastSeen/deleted`. Правило: **каждый новый записываемый `np` — свежий `encryptJson`, `name/platform` в PATCH не пишутся открытыми**; `name: null` в теле — не значение, а скраб legacy-полей.
- **Регистрация/heal:** узел без `np` либо с остатками открытых `name/platform` перезаписывается целиком следующим sync (`syncDeviceActivity`): прежнее открытое имя/платформа **сохраняются** (шифруются как есть), открытым остаётся новое устройство — дефолт из UA; после heal legacy-полей в узле нет. Иначе — throttle-ветка `{lastSeen, name:null, platform:null}`.
- **`atr:devices:list`** расшифровывает `np` перед ответом (ключ из `deviceCtx().phrase`): битый/чужой `np` → пустые строки → фолбэк «Устройство без имени» (список не падает); legacy-узел без `np`, но с открытым именем показывается как есть.
- **`atr:devices:rename`** читает прежний `np` (или legacy-поля), подставляет новое имя и пишет обратно: `{np: encryptJson({name: новое, platform: прежняя}), name: null, platform: null}` — старое открытое имя вычищается, `createdAt/lastSeen/deleted` PATCH не трогает.
- **Ротация:** `np` старого пути расшифровывается старым ключом → зашифровывается новым; сбой одного узла не проваливает перенос.

## Детект и тихий сброс

1. `firebase.sync()` читает marks и devices параллельно (`Promise.all`); список при ошибке → `null` (старые правила без `devices` → 403 → sync работает как раньше).
2. Ранний возврат `{pull:{}, pushed:0, skipped:0, gc:[], devices, reset:true}`, **ЕСЛИ** `devices[deviceId].deleted === 1` — **до push и GC** (чужие не получат наши данные). Повторная регистрация устройства в этом sync пропускается (узел уже помечен).
3. `handleSync` при `result.reset` → `performRemoteReset(client, userId, deviceId, floor=1)` → ответ контенту `{ok:true, reset:true}`.
4. **`performRemoteReset`** (service-worker.js): guard `opLabel='wipe'` (другая операция уже идёт → отказ, ничего не тронуто) → `waitForDrain(10000, floor)` — floor=1 из handleSync, чтобы sync НЕ ждал сам себя (deadlock), floor=0 из list → удаление 8 ключей (включая `deviceId`) → `set({atr.sync.wipePending: Date.now()})` → best-effort `deleteDevice` своего узла (самоочистка списка); `finally { opLabel = prevLabel }`. Возвращает `false`, если drain не дошёл — **ничего не тронуто**, вызывающий отвечает ошибкой («идёт удаление данных»).
5. Контент принимает `{ok:true, reset:true}` как обычный ok: `res.pull` пуст → слияний нет; `res.gc` пуст → GC не выполняется; затем флаг `wipePending` применяется как при вайпе: стирает localStorage, снимает pref, шлёт sync → он уже `skip` (фраза удалена). **Контент НЕ ретраит** — новых сообщений в коде не появилось.

## Одноразовый сброс из options

Детект работает и в `atr:devices:list` (без site-вкладок): свой флаг → `{ok:false, reset:true}` → `performRemoteReset(floor=0)` → options показывает плашку `#wipe-done` особым текстом («Данные удалены другим устройством…», `applyRemoteResetNotice`) и сбрасывает состояние в UI.

## Ограничения (осознанно)

- **Своё устройство удалить нельзя**: кнопки в UI нет, `atr:devices:remove` своего id → отказ **без сетевых запросов**; сброс себе выполняется только тихо через sync.
- Восстановление удалённого устройства не предусмотрено (повторный вход = новое устройство, «Удалено» — не interactive).
- **Правила БД** должны разрешать `devices`: при старых правилах все devices-операции получают 403 — sync мягко деградирует, ротация/вайп не проваливаются, UI показывает подсказку «правила БД»; новые правила публикует пользователь в консоли Firebase.

## Реестр сообщений (9, см. architecture.md)

`atr:devices:list` → `{ok, devices, ownId}` / `{ok:false, reset}` / `{ok:false, error}`;
`atr:devices:rename` `{deviceId, name}` → `{ok}`;
`atr:devices:remove` `{deviceId}` → `{ok}`.
Все три под guard'ом `busyGuard()` (тексты ротации/вайпа) и с текстом «правила» при 403.