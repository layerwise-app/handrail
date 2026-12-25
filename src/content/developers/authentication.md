---
title: Authentication
slug: authentication
section: developers
order: 2
status: published
changed: 2026-12-01
summary: Trade the 6-digit pairing code for a key, then send the key with every request.
---

Anyone with a key can turn your water off, so making one takes something only a person in the kitchen has: the pairing code.

## Create a key

:::endpoint POST /v1/keys

The pairing code is on the right side of the head, under the USB-C port. After 5 wrong codes, the filter unit stops answering this request for 15 minutes.

| Parameter | Type | Description |
| --- | --- | --- |
| `code` | string, required | The 6-digit pairing code |
| `name` | string, required | A name you’ll recognize, up to 40 characters |
| `access` | string | `read` or `control`. The default is `read`. |

:::samples Create a key
```curl
curl -X POST http://tidewell.local:8080/v1/keys \
  -H "Content-Type: application/json" \
  -d '{"code": "482913", "name": "Kitchen display", "access": "read"}'
```

```javascript
const response = await fetch('http://tidewell.local:8080/v1/keys', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    code: '482913',
    name: 'Kitchen display',
    access: 'read'
  })
});
const { key } = await response.json();
```

```python
import requests

response = requests.post(
    "http://tidewell.local:8080/v1/keys",
    json={"code": "482913", "name": "Kitchen display", "access": "read"},
)
key = response.json()["key"]
```
:::

```json Answer
{
  "key": "twk_8Qm2vR5nXc7LpK3d",
  "name": "Kitchen display",
  "access": "read",
  "created_at": "2026-12-01T18:20:00Z"
}
```

The key is shown once. Save it somewhere safe.

## Use the key

Send it in the `Authorization` header of every other request, as `Bearer` and then the key.

## Read or control

| Access | Can call |
| --- | --- |
| `read` | `/status`, `/usage`, and `/events` |
| `control` | Everything `read` can, plus `/flush` and `/valve` |

## Remove a key

Open the app and go to **Settings**, then **Local API**. Swipe left on the key’s name. It stops working right away. A filter unit holds up to 5 keys, and a [factory reset](/help/factory-reset) removes them all.
