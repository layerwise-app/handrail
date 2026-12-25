---
title: Read water use
slug: water-use
section: developers
order: 4
status: published
changed: 2026-10-20
summary: Gallons by hour or by day, for up to 30 days at a time.
---

The filter unit keeps the last 30 days. For older numbers, use **Share** in the app. See [read your water use](/help/read-your-water-use).

## Get water use

:::endpoint GET /v1/usage

| Parameter | Type | Description |
| --- | --- | --- |
| `from` | date, required | First day, such as `2026-12-01` |
| `to` | date | Last day. The default is today. |
| `by` | string | `day` or `hour`. The default is `day`. |

:::samples Get water use by day
```curl
curl "http://tidewell.local:8080/v1/usage?from=2026-12-01&to=2026-12-03" \
  -H "Authorization: Bearer $TIDEWELL_KEY"
```

```javascript
const query = new URLSearchParams({ from: '2026-12-01', to: '2026-12-03' });
const response = await fetch(
  `http://tidewell.local:8080/v1/usage?${query}`,
  { headers: { Authorization: `Bearer ${process.env.TIDEWELL_KEY}` } }
);
const { rows } = await response.json();
const total = rows.reduce((sum, row) => sum + row.gallons, 0);
```

```python
import os, requests

usage = requests.get(
    "http://tidewell.local:8080/v1/usage",
    params={"from": "2026-12-01", "to": "2026-12-03"},
    headers={"Authorization": f"Bearer {os.environ['TIDEWELL_KEY']}"},
).json()
total = sum(row["gallons"] for row in usage["rows"])
```
:::

```json Answer
{
  "by": "day",
  "timezone": "America/Chicago",
  "rows": [
    { "start": "2026-12-01", "gallons": 3.1 },
    { "start": "2026-12-02", "gallons": 2.7 },
    { "start": "2026-12-03", "gallons": 3.4 }
  ]
}
```

## Good to know

- Days start at midnight in the time zone set in the app.
- Gallons are rounded to 1 decimal. The count is accurate to within 5%.
- An hour with no water is left out when `by` is `hour`.
- With `by=hour`, ask for 7 days or fewer.
