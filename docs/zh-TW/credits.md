# Petit Map Overlay 資料來源與權利說明

[← README](../../README.zh-TW.md)　|　[한국어](../자료%20출처.md) · [English](../en/credits.md) · [日本語](../ja/credits.md) · [简体中文](../zh-CN/credits.md) · **繁體中文**

Petit Map Overlay 是玩家製作的免費非官方工具，供個人設計自己的星球，並將圖紙與遊戲畫面比對。這項工具並非《星布谷地》營運方或 PetitMaker 團隊的官方產品。我們尚未取得遊戲營運方個別核准本工具畫面分享、自動追蹤或疊圖功能的確認。

## 使用授權範圍

[PetitMaker](https://github.com/Stry233/PetitMaker) 團隊已同意我們將該團隊擁有權利的兩顆星球地圖及物品轉換資料收錄於本工具中，供個人使用，並允許以獨立 HTML 檔、Windows 執行檔和免費網站等形式，基於非商業目的免費散布。本授權不涉及遊戲素材的權利移轉，也未授予第三方單獨再散布這些資料的權利。

本專案尚未為自行撰寫的程式碼指定原始碼授權條款。下列 PetitMaker 軟體使用條款僅限於其適用範圍。外部資料的權利歸各自的權利人所有。

## 內建星球與放置資料

本專案參考的版本是 [Stry233/PetitMaker 的提交紀錄 72de374d](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a)。[PetitMaker 網站](https://petitmaker.cc/)或遊戲更新後，實際內容可能與目前的圖紙有所差異。

| 參考資料 | 圖紙採用的內容 |
| --- | --- |
| [Hexia](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/hexia.json) 和 [Taffeh](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/maps/tafa.json) 的地圖量測資料 | 169 × 140 格地圖中的海洋、沙灘、邊界和草地分布，原有山地與水域的高度及邊角，以及廣場、碼頭和各區域的位置。為了讓地圖能離線開啟，我們將區域資料壓縮後存入 `web/planets.js`。 |
| [網格與固定設施規格](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/game/profile.ts)和[地圖分區](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/core/grid/map-chunks.ts) | 家具網格和地形網格之間的半格偏移、16 × 16 格的分區、包含外海的顯示範圍，以及固定設施的大小和朝向。 |
| [各項物品的放置資料](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog) | 物品識別碼、英文名稱、占用格數、顏色、旋轉方式和放置條件整理於 `web/catalog.js`。韓文名稱是為了方便在本工具中搜尋而翻譯的，可能與遊戲官方譯名不同。 |
| [放置規則](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/rules)和[地圖儲存格式](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save) | 工具會檢查山地支撐條件、瀑布周圍的高度、物品間距等主要條件。內建星球的地圖可用 v3 JSON 格式匯入及匯出。 |

舊版地圖中有 15 種建築、設施和坡道缺少尺寸紀錄，工具會依據[最初的放置規格](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/config/catalog/footprint-baseline.json)換算位置。

物品符號、地板圖案、廣場和碼頭都由 Petit Map Overlay 的 `web/scenery.js` 自行繪製。工具未收錄 PetitMaker 的圖示、3D 模型或遊戲中的地板材質貼圖和角色肖像。同類物品的圖紙符號可能相似，請一併核對名稱和尺寸。

## PetitMaker 聲明

**PetitMaker (谷地工坊)**

Copyright 2026 PetitMaker contributors

原軟體的使用條件請參閱 [Functional Source License 1.1, ALv2 Future License](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/LICENSE) 和[原始著作權聲明](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/NOTICE)。該授權條款限制以競爭為目的，將軟體作為商業產品或服務提供。再散布適用該授權的內容時，須保留著作權聲明，以及授權條款全文或連結。每個版本自公開發行日起滿兩年後，該版本亦適用 Apache License 2.0。

[各項資料的權利與來源](https://github.com/Stry233/PetitMaker/blob/72de374d5780cd570ee7f1ae114aff2287ff2f9a/docs/ASSET_LICENSES.md)將內建星球的量測值歸類為衍生自遊戲的資料。除了軟體的授權條款，遊戲素材、專案名稱與標誌、圖像和使用者製作的地圖也各有其權利歸屬。若要單獨重複使用或公開散布某項資料，請先確認該項資料的使用條件。可透過 [petit.maker@outlook.com](mailto:petit.maker@outlook.com) 聯絡 PetitMaker 團隊。

## 星布谷地

© COGNOSPHERE

> All other property not derived from Petit Planet, and all rights, title, and interest therein (including intellectual property rights), belong to their respective rights holders.

以上為依據[《星布谷地》同人創作指南第三章](https://planet.hoyoverse.com/en-us/news/168315)列出的聲明。另請參閱[韓文版指南](https://planet.hoyoverse.com/ko-kr/news/168315)第四條 Q5 對未經授權外掛程式的限制，以及[公平遊戲公告](https://planet.hoyoverse.com/en-us/news/167485)。圖紙顯示在獨立於遊戲的視窗中，本工具不提供修改遊戲資料或自動輸入操作的功能。
