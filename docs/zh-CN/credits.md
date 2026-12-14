# Petit Map Overlay 资料来源与权利说明

[← README](../../README.zh-CN.md)　|　[한국어](../자료%20출처.md) · [English](../en/credits.md) · [日本語](../ja/credits.md) · **简体中文** · [繁體中文](../zh-TW/credits.md)

Petit Map Overlay 是玩家制作的免费非官方工具，供个人设计自己的星球并与游戏画面对照。它并非《星布谷地》运营方或 PetitMaker 团队的官方产品。我们尚未收到游戏运营方专门批准本工具使用屏幕共享、自动跟踪或叠加层功能的确认。

## 授权范围

[PetitMaker](https://github.com/Stry233/PetitMaker) 团队允许本工具收录该团队拥有权利的两颗星球的地图及物品转换数据，供个人使用，并允许以独立 HTML 文件、Windows 可执行文件和免费网站的形式，出于非商业目的免费分发本工具。这项授权不转让游戏素材的相关权利，也不授予第三方单独再分发这些数据的权利。

本项目未为自有代码另行指定源码许可证。下文列出的 PetitMaker 软件使用条款仅适用于其涵盖的内容。外部资料的权利归各自的权利人所有。

## 内置星球与放置数据

本工具参考了 [Stry233/PetitMaker 的提交 72de374d](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a)。[PetitMaker 网站](https://petitmaker.cc/)和游戏更新后，相关内容可能与当前图纸存在差异。

| 参考资料 | 图纸采用的内容 |
| --- | --- |
| [Hexia](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/hexia.json) 和 [Taffeh](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/tafa.json) 的地图测量数据 | 169×140 格内海洋、沙滩、边界和草地的分布，原始山地和水域的高度与边角，以及广场、码头和各区域的位置。为方便离线打开，区域数据已压缩并存入 `web/planets.js`。 |
| [网格及固定设施规格](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/game/profile.ts)和[地图分区](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/grid/map-chunks.ts) | 家具网格与地形网格之间的半格偏移、16×16 格分区、包含外海的显示范围，以及固定设施的尺寸和朝向。 |
| [各类物品的放置数据](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog) | 物品标识符、英文名、占用格数、颜色、旋转和放置条件已整理到 `web/catalog.js`。韩文名称为方便在本工具中搜索而翻译，可能与游戏官方译名不同。 |
| [放置规则](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/rules)和[地图保存格式](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save) | 检查山地支撑条件、瀑布周边高度、物品间距等主要条件。内置星球的地图可通过 v3 JSON 格式导入和导出。 |

对于旧版地图中未记录尺寸的 15 种建筑、设施和坡道，工具会根据[最初的放置规格](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog/footprint-baseline.json)换算位置。

物品符号、地板贴花、广场和码头由 Petit Map Overlay 的 `web/scenery.js` 直接绘制。工具未收录 PetitMaker 的图标和 3D 模型，也未收录游戏的地板纹理和角色肖像。同类物品在图纸上的符号可能很相似，请同时核对名称和尺寸。

## PetitMaker 声明

**PetitMaker (谷地工坊)**

Copyright 2026 PetitMaker contributors

原软件的使用条款见 [Functional Source License 1.1, ALv2 Future License](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/LICENSE) 和[原版权声明](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/NOTICE)。该许可证限制以竞争为目的提供商业产品或服务，并要求在再分发其涵盖的内容时保留版权声明以及许可证全文或链接。每个版本自发布之日起满两年后，该版本还将适用 Apache License 2.0。

[各项资料的权利与来源](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/docs/ASSET_LICENSES.md)将内置星球的测量数据归类为源自游戏的资料。除软件许可证外，游戏素材、项目名称和标志、插图及用户地图各有相应的权利归属。如需单独复用或公开分发，请先核对相关资料的使用条件。可通过 [petit.maker@outlook.com](mailto:petit.maker@outlook.com) 联系 PetitMaker 团队。

## 星布谷地

© COGNOSPHERE

> All other property not derived from Petit Planet, and all rights, title, and interest therein (including intellectual property rights), belong to their respective rights holders.

以上声明依据[《星布谷地》同人创作指引第三章](https://planet.hoyoverse.com/en-us/news/168315)列出。请一并查阅[韩文版指引](https://planet.hoyoverse.com/ko-kr/news/168315)第 4 条 Q5 对未经授权的插件所作的限制，以及[公平游戏公告](https://planet.hoyoverse.com/en-us/news/167485)。图纸显示在独立于游戏的窗口中，工具不提供修改游戏数据或自动输入的功能。
