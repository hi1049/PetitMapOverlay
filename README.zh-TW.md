# Petit Map Overlay

[한국어](README.md) · [English](README.en.md) · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · **繁體中文**

在《星布谷地》（Petit Planet）重現 PetitMaker 設計的地形時，你可以用 Petit Map Overlay **把圖紙疊在遊戲畫面上，逐格比對**。將圖紙對準中央廣場的花紋，開啟**自動追蹤**，圖紙就會跟著鏡頭移動。地形和物品仍由你在遊戲中親手布置。

**[下載 Windows 版 ZIP](https://github.com/hi1049/PetitMapOverlay/releases/latest/download/PetitOverlayWeb.zip)** · [下載瀏覽器版 HTML](https://github.com/hi1049/PetitMapOverlay/releases/latest/download/PetitOverlay.html) · [使用說明](docs/zh-TW/guide.md) · [v1.0.1 更新內容](docs/zh-TW/releases/v1.0.1.md) · [v1.0.0](docs/zh-TW/releases/v1.0.0.md) · [歷次版本](https://github.com/hi1049/PetitMapOverlay/releases)

![Petit Map Overlay 編輯畫面，顯示 Hexia 西南海岸的蘋果樹、地板和河流](docs/지형-편집.png)

## 該下載哪個檔案？

| 想做的事 | 使用方式 |
| --- | --- |
| 在遊戲畫面上顯示透明圖紙，同時直接操作遊戲 | 在 64 位元 Windows 上解壓縮 `PetitOverlayWeb.zip`，再執行 **`PetitOverlayWeb.exe`**。需要 .NET Framework 4.8。 |
| 編輯地圖，或將圖紙與分享的遊戲畫面比對 | 用 Chrome 或 Edge 開啟 **`PetitOverlay.html`**。也可以開啟小視窗，隨時對照圖紙。 |

第一次開啟時，預設顯示 **Hexia**。如果你在遊戲中的星球是 **Taffeh**，請在左上角切換。若要使用 [PetitMaker](https://petitmaker.cc/) 的地圖，請先在 PetitMaker 選擇 **Save and share → Keep working**，將整張地圖匯出為 JSON 檔，再回到 Petit Map Overlay 點選**開啟地圖**。

## 在廣場對齊圖紙的四個步驟

1. 在遊戲中移動鏡頭，讓中央廣場的橘色花紋出現在畫面裡。點選**自動對齊**，分享遊戲視窗。
2. 點選**中心座標**。基準點固定為**廣場花紋中心**。
3. 點選**直接在畫面上指定**，在暫停的預覽畫面中點一下花紋的正中央。
4. 開啟**自動追蹤**，回到遊戲，試著慢慢移動鏡頭。

使用 Windows 版時，若要將圖紙疊在遊戲畫面上，請點選**顯示圖紙**，選取遊戲視窗，再按 **Ctrl + Alt + G** 固定圖紙。按 **Ctrl + Alt + L** 可在調整位置和點擊穿透之間切換，按 **Ctrl + Alt + H** 可隱藏或重新顯示圖紙。

<details>
<summary>查看花紋位置與對齊範例</summary>

花紋不必位於畫面正中央。請對照下圖，在遊戲畫面中找到十字準線所指的位置。

![十字準線對準中央廣場圓形花紋的正中央](docs/중앙-광장.png)

如果圖紙偏了半格，請確認遊戲和圖紙選用的是同一種工具。物品和地板使用一套網格，山地和河流則使用另一套。也可以參閱[位置偏移時的檢查項目](docs/zh-TW/guide.md#位置對不準時)。

</details>

## 從 JSON 檔選取並移動區域

1. 點選**開啟地圖**，開啟在 PetitMaker 儲存的整張地圖 JSON 檔。若只想將部分區域匯入另一張地圖，請先開啟目標地圖，再選擇**移動區域 → 從其他 JSON 匯入**。
2. 在**移動區域**中確認自動選取的範圍。你可以在左圖拖曳，重新選取範圍。若想保留原本的區域，請選擇**複製**。
3. 在右圖點選要放置的位置，用方向鍵微調後，點選**套用**。地形、水域、物品和地板會一起移動。按 **Ctrl + Z** 即可一次復原。

[區域選取與放置檢查說明](docs/zh-TW/guide.md#移動區域)

## 編輯與儲存

- 你可以編輯 Hexia 和 Taffeh 的**內建地圖**，每張地圖都有 169 × 140 格。點選**重設地圖**可清除山地、河流、物品和地板，並保留廣場、沙灘和港口。
- 點選**儲存圖紙**，將進度儲存為 `.petit.json` 檔，方便日後繼續編輯。檢查下載的檔案後，請點選**已確認儲存**。
- 兩顆內建星球都支援**匯出 v3**，可將地圖匯出為 PetitMaker 能開啟的 v3 格式 JSON 檔。點選**儲存 PNG** 可將選取區域儲存為透明背景的圖紙。
- 在右上角可切換介面語言，選項包括 **한국어 · English · 日本語 · 简体中文 · 繁體中文**。

## 畫面分享與隱私權

地圖和分享的畫面都在你的裝置上處理。這項工具不會修改遊戲記憶體或檔案，也不會自動操作鍵盤或滑鼠。Windows 桌面小幫手透過 `127.0.0.1` 與同一台電腦上的瀏覽器通訊。

點選**關閉背景**即可立即停止分享畫面。偵測到 Windows 桌面小幫手連線中斷時，程式會停止分享與追蹤。回報問題時，請遮住小幫手的臨時網址。

預設情況下，每次開啟頁面時，程式會向 GitHub 查詢一次最新正式版的資訊，不會傳送地圖或分享的畫面。你可以在**使用說明 → 練習地圖 · 隱私權與資料來源**中關閉自動檢查。離線時仍可編輯地圖和使用自動追蹤。

## 從原始碼執行

下載此儲存庫後，直接開啟 `web/index.html` 即可使用瀏覽器版編輯器。若要建置 Windows 桌面小幫手，請在已安裝 .NET Framework 4.8 的 64 位元 Windows 電腦上，於儲存庫根目錄開啟 PowerShell，執行下列指令。

```powershell
.\web\build.ps1 -Package
```

建置完成後，根目錄會出現 `PetitOverlay.html`、`PetitOverlayWeb.exe` 和 `PetitOverlayWeb.zip`。若已安裝 Node.js 24，可執行 `.\tests\verify.ps1` 進行基本檢查。[其他檢查與建置方式](docs/zh-TW/guide.md#從原始碼建置與測試) · [舊版桌面應用程式說明](docs/zh-TW/desktop.md)

## 專案與資料來源

這是玩家為非商業用途開發的非官方工具。本專案與 HoYoverse 及 PetitMaker 團隊均無合作關係，也未獲任一方正式認可。遊戲更新或鏡頭角度改變可能造成位置偏差，實際放置前請先確認網格是否對齊。

[PetitMaker](https://github.com/Stry233/PetitMaker) 團隊已同意我們將該團隊擁有權利的地圖與物品轉換資料收錄在本工具中，並隨本工具免費散布，限非商業用途。遊戲相關權利歸各權利人所有。資料涵蓋範圍與本專案自有程式碼的使用條件，請參閱[資料來源與權利說明](docs/zh-TW/credits.md)。

© COGNOSPHERE · Copyright 2026 PetitMaker contributors
