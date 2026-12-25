---
title: App 5.1.1: pairing on Android 12
slug: app-5-1-1-pairing-on-android-12
date: 2026-06-09
type: Fixed
area: App
status: published
summary: The app could miss the Tap Sensor on phones with Android 12.
---

Android 12 needs location access to look for nearby devices, and the app didn’t ask for it. Now it does, and only while you pair.

If pairing still fails, check the permissions listed in [pair the Tap Sensor](/help/pair-the-tap-sensor).
