---
title: Events and errors
slug: events-and-errors
section: developers
order: 6
status: published
changed: 2026-12-01
summary: Listen for changes instead of asking again and again, and know what each error means.
---

The event stream stays open and sends 1 line for each change. It uses server-sent events, which most languages can read.

## Listen for events

:::endpoint GET /v1/events

:::samples Listen for events
```curl
curl -N http://tidewell.local:8080/v1/events \
  -H "Authorization: Bearer $TIDEWELL_KEY"
```

```javascript
const response = await fetch('http://tidewell.local:8080/v1/events', {
  headers: { Authorization: `Bearer ${process.env.TIDEWELL_KEY}` }
});
const decoder = new TextDecoder();
for await (const chunk of response.body) {
  console.log(decoder.decode(chunk));
}
```

```python
import os, requests

with requests.get(
    "http://tidewell.local:8080/v1/events",
    headers={"Authorization": f"Bearer {os.environ['TIDEWELL_KEY']}"},
    stream=True,
) as response:
    for line in response.iter_lines(decode_unicode=True):
        if line:
            print(line)
```
:::

```text Stream
event: water.started
data: {"at": "2026-12-01T18:22:04Z"}

event: water.stopped
data: {"at": "2026-12-01T18:22:31Z", "gallons": 0.6}
```

| Event | When it’s sent |
| --- | --- |
| `water.started` | Cold water starts running |
| `water.stopped` | Cold water stops, with the gallons used |
| `light.changed` | The ring shows something new, with `color` and `blink` |
| `leak.found` | The probe is wet and the shutoff has closed |
| `cartridge.low` | The main cartridge falls below 10% |

A blank comment line comes every 30 seconds to keep the connection open. If nothing arrives for 60 seconds, connect again.

## Errors

Every error has a `code` that never changes and a `message` for people.

```json Error
{
  "error": {
    "code": "probe_wet",
    "message": "Dry the leak probe before you open the shutoff."
  }
}
```

| Status | Code | What to do |
| --- | --- | --- |
| 400 | `invalid_request` | Check the parameter named in `message` |
| 401 | `invalid_key` | Create a new key. A factory reset removes old ones. |
| 403 | `read_only_key` | Use a key with `control` access |
| 409 | `probe_wet` | Dry the leak probe, then try again |
| 429 | `too_many_requests` | Wait for the seconds in the `Retry-After` header |
| 503 | `updating` | Wait up to 10 minutes for the update to finish |

## Rate limits

- 60 requests a minute for each key
- 2 open event streams at a time
- 5 keys for each filter unit
