---
title: Flush and shut off
slug: control
section: developers
order: 5
status: published
changed: 2026-10-20
summary: Start a flush, or open and close the leak shutoff. Both need a key with control access.
---

These requests change what comes out of the tap. Make sure somebody is home when you test them.

## Start a flush

:::endpoint POST /v1/flush

| Parameter | Type | Description |
| --- | --- | --- |
| `minutes` | integer | 2 or 5. The default is 5. |
| `new_cartridge` | boolean | Set to `true` only after you replace TW-C1. It sets the filter count to 100%. |

The flush counts down only while cold water runs, so open the tap. The ring blinks white, slowly, until it’s done.

:::samples Start a flush
```curl
curl -X POST http://tidewell.local:8080/v1/flush \
  -H "Authorization: Bearer $TIDEWELL_KEY" \
  -H "Content-Type: application/json" \
  -d '{"minutes": 5, "new_cartridge": true}'
```

```javascript
await fetch('http://tidewell.local:8080/v1/flush', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${process.env.TIDEWELL_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ minutes: 5, new_cartridge: true })
});
```

```python
import os, requests

requests.post(
    "http://tidewell.local:8080/v1/flush",
    json={"minutes": 5, "new_cartridge": True},
    headers={"Authorization": f"Bearer {os.environ['TIDEWELL_KEY']}"},
)
```
:::

## Open or close the shutoff

:::endpoint POST /v1/valve

| Parameter | Type | Description |
| --- | --- | --- |
| `state` | string, required | `open` or `closed` |

The valve moves within 5 seconds. While the leak probe is wet, `open` is refused with the error `probe_wet`.

:::samples Close the shutoff
```curl
curl -X POST http://tidewell.local:8080/v1/valve \
  -H "Authorization: Bearer $TIDEWELL_KEY" \
  -H "Content-Type: application/json" \
  -d '{"state": "closed"}'
```

```javascript
await fetch('http://tidewell.local:8080/v1/valve', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${process.env.TIDEWELL_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ state: 'closed' })
});
```

```python
import os, requests

requests.post(
    "http://tidewell.local:8080/v1/valve",
    json={"state": "closed"},
    headers={"Authorization": f"Bearer {os.environ['TIDEWELL_KEY']}"},
)
```
:::

:::warning Not a replacement for the valve on the wall
The shutoff protects everything after the filter unit. For repairs, always close the cold water valve by hand.
:::
