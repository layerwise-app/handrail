---
title: Local API overview
slug: overview
section: developers
order: 1
status: published
changed: 2026-12-01
summary: Read the filter, the water use, and the light from your own network. No cloud account is needed.
---

The filter unit runs a small HTTP server on your home network. Your code talks straight to it, so it works even when the internet is down.

## Base address

Every address starts with the same base. Requests and answers are JSON, in UTF-8.

```text Base address
http://tidewell.local:8080/v1
```

If your network doesn’t support `.local` names, use the filter unit’s IP address. The app shows it under **Settings**, then **Wi-Fi**.

## Turn it on

The local API is off until you turn it on.

:::steps
1. **Update the filter unit.** You need software 3.2 or later. See [update the software](/help/update-the-software).
2. **Open the app.** Go to **Settings**, then **Local API**, and turn it on.
3. **Create a key.** Follow [authentication](/developers/authentication).
:::

## Your first request

Ask for the status. If you get an answer, everything is set up.

:::samples Get the status
```curl
curl http://tidewell.local:8080/v1/status \
  -H "Authorization: Bearer $TIDEWELL_KEY"
```

```javascript
const response = await fetch('http://tidewell.local:8080/v1/status', {
  headers: { Authorization: `Bearer ${process.env.TIDEWELL_KEY}` }
});
console.log(await response.json());
```

```python
import os, requests

response = requests.get(
    "http://tidewell.local:8080/v1/status",
    headers={"Authorization": f"Bearer {os.environ['TIDEWELL_KEY']}"},
)
print(response.json())
```
:::

## What you can do

| Method and path | What it does |
| --- | --- |
| `POST /v1/keys` | Creates an access key |
| `GET /v1/status` | Returns the filter, sensor, and light |
| `GET /v1/usage` | Returns gallons by hour or by day |
| `POST /v1/flush` | Starts a flush |
| `POST /v1/valve` | Opens or closes the leak shutoff |
| `GET /v1/events` | Streams changes as they happen |

:::warning Keep it at home
The API has no encryption, because it never leaves your network. Don’t forward port 8080 on your router.
:::
