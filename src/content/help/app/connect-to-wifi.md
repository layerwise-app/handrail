---
title: Connect to Wi-Fi
slug: connect-to-wifi
section: app
order: 3
status: published
changed: 2026-11-24
summary: Put the filter unit on a 2.4 GHz network, or move it to a new one.
---

Only the filter unit uses Wi-Fi. The Tap Sensor talks to the filter unit by Bluetooth.

## Connect or change networks

:::steps
1. **Stand near the filter unit.** Your phone talks to it by Bluetooth during this step, so stay within 30 feet.
2. **Open the app.** Go to **Settings**, then **Wi-Fi**, then **Change network**.
3. **Pick a 2.4 GHz network.** Networks that are only 5 GHz don’t show up in the list.
4. **Enter the password.** It’s sent straight to the filter unit and isn’t saved in your account.
5. **Wait for the check mark.** This takes up to 30 seconds. If the light was blinking red, slowly, it goes off.
:::

## What Tidewell needs from your router

| Setting | What works |
| --- | --- |
| Band | 2.4 GHz |
| Security | WPA2 or WPA3 |
| Signal | At least 2 of 4 bars in the app |
| Sign-in page | None. Hotel and office networks with a sign-in page don’t work. |

:::details My router has 1 name for 2.4 GHz and 5 GHz
That works. The filter unit finds the 2.4 GHz side by itself. If it doesn’t, open your router’s app, turn off 5 GHz for 10 minutes, connect Tidewell, and turn 5 GHz back on.
:::

:::details I use a guest network
Guest networks work for messages and water use. The [local API](/developers/overview) doesn’t work there, because guest devices can’t see each other.
:::

## Without Wi-Fi

Your water is still filtered, and the leak shutoff still works. You just don’t get messages when you’re away. The filter unit saves up to 30 days of water use and sends it when Wi-Fi comes back.

If the connection keeps dropping, see [Wi-Fi keeps dropping](/help/wifi-keeps-dropping).
