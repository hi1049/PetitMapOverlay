# Petit Map Overlay · Data sources and rights

[← README](../../README.en.md)　|　[한국어](../자료%20출처.md) · **English** · [日本語](../ja/credits.md) · [简体中文](../zh-CN/credits.md) · [繁體中文](../zh-TW/credits.md)

Petit Map Overlay is a free, unofficial fan tool for designing your own planet and comparing it with the game screen. It is independent of the Petit Planet operator and the PetitMaker team. We have no confirmation that the game operator has specifically approved this tool’s screen sharing, automatic tracking or overlay.

## Scope of permission

The [PetitMaker](https://github.com/Stry233/PetitMaker) team granted permission to include the converted data they own for the two planet maps and item catalog in this tool. The permission covers personal use and free, noncommercial distribution as a standalone HTML file, a Windows executable or a free website. It does not transfer rights to game materials or grant third parties the right to redistribute the data on its own.

This project has not assigned a separate source code license to its own code. The PetitMaker software terms below apply only to the materials they cover. Rights to third-party materials remain with their respective owners.

## Built-in planets and placement data

The reference version is [Stry233/PetitMaker commit 72de374d](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a). Updates to the [PetitMaker website](https://petitmaker.cc/) or the game may cause differences between the plan and the current version.

| Source | How the overlay uses it |
| --- | --- |
| Map measurements for [Hexia](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/hexia.json) and [Taffeh](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/tafa.json) | The 169×140 grid distinguishes ocean, beach, boundary and grass. It records the original heights and corners of mountains and water, plus the positions of the plaza, pier and map regions. Compressed region data in `web/planets.js` makes the maps available offline. |
| [Grid and fixed structure specifications](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/game/profile.ts) and [map regions](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/grid/map-chunks.ts) | The plan uses the half-cell offset between furniture and terrain grids, 16×16-cell regions, the display bounds including the outer ocean, and the dimensions and orientation of fixed structures. |
| [Item placement data](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog) | `web/catalog.js` contains item IDs, English names, footprints, colors, rotation and placement requirements. Korean item names were translated for search in this tool and may differ from the game’s official translations. |
| [Placement rules](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/rules) and [map save format](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save) | The app checks key requirements such as mountain support, heights around waterfalls and item spacing. Maps of the built-in planets can be imported and exported as v3 JSON. |

For 15 types of buildings, facilities and ramps whose sizes are missing from older saves, the app uses the [original placement dimensions](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog/footprint-baseline.json) to convert positions.

Petit Map Overlay draws its own item symbols, floor patterns, plaza and pier in `web/scenery.js`. It does not include PetitMaker icons or 3D models, game floor textures or character portraits. Similar items can share similar symbols, so check both the name and the dimensions.

## PetitMaker notices

**PetitMaker (谷地工坊)**

Copyright 2026 PetitMaker contributors

See the [Functional Source License 1.1, ALv2 Future License](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/LICENSE) and the [original copyright notice](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/NOTICE) for the terms of the original software. The license restricts competing commercial offerings. Redistribution of covered materials requires retaining the copyright notice and the license text or a link to it. Two years after each version’s publication date, that version also becomes available under the Apache License 2.0.

[PetitMaker’s asset rights and sources](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/docs/ASSET_LICENSES.md) classify the built-in planet measurements as game-derived data. Game materials, project names and logos, artwork and user maps have their own rights separate from the software license. Check the terms for each material before reusing it separately or distributing it publicly. Contact the PetitMaker team at [petit.maker@outlook.com](mailto:petit.maker@outlook.com).

## Petit Planet

© COGNOSPHERE

> All other property not derived from Petit Planet, and all rights, title, and interest therein (including intellectual property rights), belong to their respective rights holders.

This notice follows [Chapter 3 of the Petit Planet fan creation guidelines](https://planet.hoyoverse.com/en-us/news/168315). See also the restriction on unauthorized plug-ins in Article 4, Q5 of the [Korean guidelines](https://planet.hoyoverse.com/ko-kr/news/168315) and the [fair play notice](https://planet.hoyoverse.com/en-us/news/167485). The plan appears in a separate window. The tool does not modify game data or automate player input.
