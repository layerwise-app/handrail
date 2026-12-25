---
title: Software 3.4: event stream in the local API
slug: software-3-4-event-stream-in-the-local-api
date: 2026-12-01
type: Added
area: Software
status: published
summary: Your own code can now listen for water, lights, and leaks.
---

The new `/v1/events` request stays open and sends 1 line for each change. You no longer need to ask for the status every minute.

- 5 kinds of event, including `leak.found` and `cartridge.low`
- Up to 2 open streams at a time

Read [events and errors](/developers/events-and-errors) for samples.
