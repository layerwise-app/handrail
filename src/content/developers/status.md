---
title: Read the status
slug: status
section: developers
order: 3
status: published
changed: 2026-12-01
summary: 1 request returns the filter, the sensor, the light, and the shutoff.
---

Use this for a dashboard or a wall display. If you poll it, once a minute is plenty.

## Get the status

:::endpoint GET /v1/status

This request has no parameters.

:::samples Get the status
```curl
curl http://tidewell.local:8080/v1/status \
  -H "Authorization: Bearer $TIDEWELL_KEY"
```

```javascript
const response = await fetch('http://tidewell.local:8080/v1/status', {
  headers: { Authorization: `Bearer ${process.env.TIDEWELL_KEY}` }
});
const { cartridge, light } = await response.json();
console.log(`${cartridge.percent_left}% left, light is ${light.color}`);
```

```python
import os, requests

status = requests.get(
    "http://tidewell.local:8080/v1/status",
    headers={"Authorization": f"Bearer {os.environ['TIDEWELL_KEY']}"},
).json()
print(status["cartridge"]["percent_left"], "% left")
```
:::

```json Answer
{
  "software": "3.4.1",
  "cartridge": {
    "part": "TW-C1",
    "percent_left": 64,
    "gallons_left": 512,
    "installed_at": "2026-07-22"
  },
  "pre_filter": { "part": "TW-P1", "installed_at": "2026-07-22" },
  "sensor": { "connected": true, "battery_days_left": 310 },
  "light": { "color": "off", "blink": "steady" },
  "valve": "open",
  "water_running": false
}
```

## Fields

| Field | Type | Description |
| --- | --- | --- |
| `cartridge.percent_left` | integer | The lower of time left and gallons left, 0 to 100 |
| `cartridge.gallons_left` | integer | Out of 800 |
| `sensor.battery_days_left` | integer | An estimate. The light blinks amber, fast, at 14. |
| `light.color` | string | `off`, `blue`, `white`, `amber`, or `red` |
| `light.blink` | string | `steady`, `slow`, or `fast` |
| `valve` | string | `open` or `closed`. It’s `closed` after a leak. |
| `water_running` | boolean | Whether cold water is running now |

The values of `light` match the table in [what the light is telling you](/help/light-patterns), so you can show the same advice.
