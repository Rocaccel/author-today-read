# Модель данных Firebase и правила

## Структура узлов

### Отметки (`marks`)

```
users/{userId}/marks/{workId} → {
  updatedAt: integer,   // ОТКРЫТО — по нему LWW-слияние на клиенте
  v: "1", iv: string,   // ОТКРЫТО — версия схемы и nonce (base64)
  ct:  string           // шифротекст JSON {m: "read"|"skip"|null} (base64)
}
```

### Устройства (`devices`) — v0.2.6

```
users/{userId}/devices/{deviceId} → {
  np: {v: "1",            // ОТКРЫТО — версия схемы (base64)
       iv: string,        // ОТКРЫТО — nonce (base64)
       ct:  string},      // шифротекст JSON {name, platform} (base64) — AES-GCM, ключ от фразы; в консоли Firebase имена НЕ читаются
  createdAt: integer,     // ОТКРЫТО — время первой регистрации
  lastSeen:  integer,     // ОТКРЫТО — heartbeat (не чаще раза в 30 мин)
  deleted?: 1             // ОТКРЫТО — ПОМЕТКА удаления (нет поля = активно)
}
// legacy-узел (открытые name/platform без np) авто-лечится первым sync: имя сохраняется, уходит в np
```

- `userId = hex(SHA-256(нормализованной фразы))` — детерминирован, одинаков на всех устройствах с одной фразой.

## Правила Realtime Database

Пользователь настраивает в консоли (Realtime Database → Rules):

```json
{
  "rules": {
    "users": {
      "$userId": {
        "marks": {
          ".read": true,
          ".write": true
        },
        "devices": {
          ".read": true,
          ".write": true
        }
      }
    }
  }
}
```

## REST API (без SDK, без сборки; API key не нужен — доступ определяют правила)

| Операция | Запрос | Примечание |
|----------|--------|------------|
| Pull | `GET {db}/users/{uid}/marks.json` | Пустое дерево → `200 + null` = «данных нет» |
| Push | `PATCH {db}/users/{uid}/marks.json` с `{workId: {updatedAt, v, iv, ct}, ...}` | RTDB мержит ветки, чужие workId не затрагивает |
| Delete (GC) | `PATCH` с `{workId: null, ...}` | В RTDB REST `null` удаляет узел |
| Delete узла (ротация) | `DELETE {db}/users/{uid}/marks.json` | Только на подузел `marks` (права только на него, на родителе был бы 403) |
| Devices GET | `GET {db}/users/{uid}/devices.json` | |
| Devices GET one | `GET {db}/users/{uid}/devices/{deviceId}.json` | |
| Devices PATCH | `PATCH {db}/users/{uid}/devices/{deviceId}.json` с телом `{np, name:null, platform:null, createdAt, lastSeen}` или `{deleted:1}` | Мёржит поля, `null` удаляет поле (вычищает legacy). PATCH вложенным объектом затёр бы узел. |
| Devices DELETE | `DELETE {db}/users/{uid}/devices/{deviceId}.json` | Удаляет узел устройства целиком |
| Devices DELETE all | `DELETE {db}/users/{uid}/devices.json` | Best-effort при вайпе/ротации |

При старых правилах (без `devices`) запросы получают 403: sync деградирует мягко, ротация/вайп не проваливаются.