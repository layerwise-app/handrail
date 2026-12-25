<a href="https://layerwise.app"><img src="https://layerwise.app/powered-by.png" alt="Powered by Layerwise" width="174" height="28" /></a>

# Handrail

A help center and product documentation site that a small team writes in the browser, and where people find the answer before they finish typing.

It comes with a sample: Tidewell, a made-up home water filter, with 42 articles, a developer guide with 6 pages, and a changelog with 12 entries.

- **Readers** search from the first letter and land on the exact step or table row, with the words marked. No account.
- **The team** signs in at `/dashboard` to write, see which searches found nothing, and answer messages.
- **Anyone** can look around the studio at `/demo`. It runs in the browser with sample data and saves nothing.

## Make it yours

Almost everything is in 1 file, [`src/handrail.config.ts`](src/handrail.config.ts): the name, colors, fonts, links, limits, and which parts are on (developer guide, changelog, contact form, demo).

1. **Set the owner's email first.** Replace `owner@example.com` in `ownerEmails` at the bottom of the file. Only that address can sign in to a new site.
2. Open `/sign-in`, enter the address, and type the code from the email. In the local preview, codes and all other email land in **Email → Local** in Layerwise.
3. Invite writers under **People**. A link works once, for 7 days.
4. Replace the sample (next part), and the photos and drawings it uses.
5. When you have your own domain, put it in `url`.

There are 2 roles. Writers work on articles, search words, the changelog, and feedback. Owners also manage people and see the settings. The server checks the role on every studio call.

## Replace the sample

The files in `src/content` fill an empty database once. After that, the database is what counts, and you edit in the studio. So there are 2 ways:

**In the studio.** Edit, publish, or delete articles one at a time. Or go to **Import and export**, download everything as a ZIP of Markdown files, change them, and import them again. You see what would change first, and nothing is published until you publish it.

**In the files**, before you start for real:

1. Change the files in `src/content` (the table below).
2. Run `pnpm sample:reset`. It empties the articles, changelog, searches, and feedback in your local database only, and keeps the accounts.
3. Open the site. It fills itself again from the files. If the old text is still there, restart the preview.
4. Run `pnpm test`. It checks that no link is broken and that prices, part numbers, and filter life agree everywhere. For your own product, change the facts in `tests/facts.test.ts` and the questions in `tests/search.test.ts`.

| What | Where |
| --- | --- |
| Articles | `src/content/help/<section>/*.md` |
| Developer guide | `src/content/developers/*.md` |
| Changelog | `src/content/changelog/*.md` |
| Sections, and words that mean the same | `src/content/sections.ts` |
| Light patterns (the finder, the table, and search) | `src/content/lights.ts` |
| Interactive checks | `src/content/checks.ts` |
| Line drawings | `src/content/drawings.ts` |
| The drawing on the home page, and where its numbers lead | `src/content/home.ts` |
| Photos | `src/content/photos.ts` and `public/photos` |

## Write in Markdown

You never need this in the studio, where `/` lists every block. It's what the files, the `.md` addresses, and the export use.

An article starts with its details:

```
---
title: Fit the Tap Sensor
slug: fit-the-tap-sensor
section: installation
order: 3
status: published
changed: 2026-10-06
summary: Clip the sensor to the neck of your tap.
---
```

After that, it's Markdown, plus these blocks:

```
:::steps
![What the drawing shows](drawing:tap-sensor "A caption.")
@1 neck Neck of the tap
@2 42.5,60 A spot on a photo, in percent from the left and top

1. **Dry the neck.** Use a dry cloth. {parts=1}
2. **Choose the liner.** {parts=1,2}
:::

:::note A title        (also :::warning and :::side, for the margin)
:::details A question that opens
:::tabs                (then == iPhone and == Android)
:::lights              (the table of light patterns)
:::check which-tap     (an interactive check)
:::samples A title     (then ```curl, ```javascript, and ```python)
```

`@1 neck` puts number 1 on the part called `neck` in a drawing. `{parts=1}` links a step to it. Readers see the step's number on the drawing.

Pictures are `drawing:name`, `photo:name`, or `media:id` for an upload.

## Commands

```bash
pnpm check          # lint, tests, types, and build
pnpm lint
pnpm test
pnpm check-types
pnpm build
pnpm sample:reset   # fill the local database from src/content again
pnpm db:generate --name <what_changed>
pnpm db:migrate
```

Layerwise runs the preview and applies the migrations when you publish.

If you change the heading or text font, run `node scripts/make-share-glyphs.mjs` too. It redraws the letters used in share images.

## How it works

- **Drafts stay private.** Public pages read only published versions (`src/server/public.ts`). A draft opens for its team, or with a preview link that you can turn off.
- **Search** runs in the browser (`src/search`). The index loads after the page, and is rebuilt when you publish. Without JavaScript, `/search` answers from the server.
- **Searches are saved** without cookies or IP addresses. Anything that looks like an email address or order number is thrown away. If your order numbers look different, change `orderNumber` in the config file.
- **Uploads** are resized in the browser and stay private in Layerwise Storage until an article that uses them is published. SVG files are rebuilt from safe parts only.
- **Email** stops at 100 a day, counted in the database. Messages are saved even when an email fails.
- **For other tools**: every article has a Markdown version at its address plus `.md`, listed in `/llms.txt`. The changelog has a feed at `/changelog/feed.xml`.

## Fonts

All 3 are under the SIL Open Font License 1.1, and the license files are beside them in `src/assets/fonts`.

| Font | Used for | Source |
| --- | --- | --- |
| Besley, by Owen Earl | Headings | <https://github.com/indestructible-type/Besley> |
| Atkinson Hyperlegible Next, by the Braille Institute | Text | <https://github.com/googlefonts/atkinson-hyperlegible-next> |
| Atkinson Hyperlegible Mono, by the Braille Institute | Code | <https://github.com/googlefonts/atkinson-hyperlegible-next-mono> |

## Photos

From Wikimedia Commons. We cropped, resized, and lightly toned each one. The versions of the CC BY-SA photos in this project are under the same license as the original.

| File | Source | Author | License |
| --- | --- | --- | --- |
| `tap-single` | [Bulthaup faucet](https://commons.wikimedia.org/wiki/File:Bulthaup_faucet.png) | Bulthaup GmbH & Co. KG | [CC BY-SA 3.0 de](https://creativecommons.org/licenses/by-sa/3.0/de/) |
| `tap-pull-down` | [IKEA East Palo Alto - July 2021 - 03](https://commons.wikimedia.org/wiki/File:IKEA_East_Palo_Alto_-_July_2021_-_03.jpg) | Stilfehler | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `tap-two-handle` | [My Faucet (333383989)](https://commons.wikimedia.org/wiki/File:My_Faucet_(333383989).jpg) | Marcus Quigmire from Florida, USA | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `tap-wall` | [Rubinetto in ottone](https://commons.wikimedia.org/wiki/File:Rubinetto_in_ottone.jpg) | Bramfab | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `fill-glass` | [Person fills a glass with water at a kitchen sink closeup](https://commons.wikimedia.org/wiki/File:Person_fills_a_glass_with_water_at_a_kitchen_sink_closeup.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `running-water` | [Water flowing from modern kitchen faucet into silver sink during daytime kitchen activity](https://commons.wikimedia.org/wiki/File:Water_flowing_from_modern_kitchen_faucet_into_silver_sink_during_daytime_kitchen_activity.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `shutoff-valve` | [Close-up of brass plumbing valves with red handles in a home installation](https://commons.wikimedia.org/wiki/File:Close-up_of_brass_plumbing_valves_with_red_handles_in_a_home_installation.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `phone-kitchen` | [Man using smartphone in modern kitchen while smiling and enjoying the moment](https://commons.wikimedia.org/wiki/File:Man_using_smartphone_in_modern_kitchen_while_smiling_and_enjoying_the_moment.jpg) | Shixart1985 | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `aerators` | [Strahlregler1](https://commons.wikimedia.org/wiki/File:Strahlregler1.jpg) | SRuhnke | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| `glass-clear` | [Drinking glass fingerprint FTIR](https://commons.wikimedia.org/wiki/File:Drinking_glass_fingerprint_FTIR.jpg) | Olli Niemitalo | Public domain |
| `coin-cell` | [CR2032 coincell battery (2531864076)](https://commons.wikimedia.org/wiki/File:CR2032_coincell_battery_(2531864076).jpg) | Becky Stern from Brooklyn, USA | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |
| `tape-measure` | [Tape measure diagonal 1](https://commons.wikimedia.org/wiki/File:Tape_measure_diagonal_1.jpg) | Douglas Perkins | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `drip` | [Dripping faucet 1](https://commons.wikimedia.org/wiki/File:Dripping_faucet_1.jpg) | Dschwen | [CC BY-SA 2.5](https://creativecommons.org/licenses/by-sa/2.5/) |
| `fill-bottle` | [Woman filling a glass water bottle at a kitchen sink](https://commons.wikimedia.org/wiki/File:Woman_filling_a_glass_water_bottle_at_a_kitchen_sink.jpg) | Femivaco | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |

The line drawings were made for this project.
