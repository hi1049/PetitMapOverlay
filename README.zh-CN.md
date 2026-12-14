# Petit Map Overlay

[한국어](README.md) · [English](README.en.md) · [日本語](README.ja.md) · **简体中文** · [繁體中文](README.zh-TW.md)

想在《星布谷地》中搭建用 PetitMaker 设计的地形？用 Petit Map Overlay 可以**把图纸叠加在游戏画面上，逐格对照**。将图纸与中央广场的花纹对齐，开启**自动跟踪**，图纸就会跟随游戏镜头移动。地形改造和物品摆放仍由你在游戏中手动完成。

**[下载 Windows 版 ZIP](https://github.com/hi1049/PetitMapOverlay/releases/latest/download/PetitOverlayWeb.zip)** · [下载浏览器版 HTML](https://github.com/hi1049/PetitMapOverlay/releases/latest/download/PetitOverlay.html) · [使用指南](docs/zh-CN/guide.md) · [v1.0.1 更新说明](docs/zh-CN/releases/v1.0.1.md) · [v1.0.0](docs/zh-CN/releases/v1.0.0.md) · [所有版本](https://github.com/hi1049/PetitMapOverlay/releases)

![Petit Map Overlay 编辑界面，Hexia 西南海岸上有苹果树、铺好的地板和河流](docs/지형-편집.png)

## 该下载哪个文件？

| 想做什么 | 如何使用 |
| --- | --- |
| 在游戏上方显示透明图纸，同时直接操作游戏 | 在 64 位 Windows 上解压 `PetitOverlayWeb.zip`，运行 **`PetitOverlayWeb.exe`**。需要安装 .NET Framework 4.8。 |
| 编辑地图，或将图纸与共享的游戏画面对照 | 用 Chrome 或 Edge 打开 **`PetitOverlay.html`**。也可以点击**打开小窗**，随时查看图纸。 |

首次打开时，默认显示 **Hexia**。如果你在游戏中使用的是 **Taffeh**，请在左上角切换星球。要导入在 [PetitMaker](https://petitmaker.cc/) 中设计的地图，请先在 PetitMaker 中选择 **Save and share → Keep working**，将整张地图导出为 JSON 文件，再回到本工具点击**打开地图**。

## 在广场对齐图纸的四个步骤

1. 让中央广场的橙色花纹出现在游戏画面中，点击**自动对齐**，选择共享游戏窗口。
2. 点击**中心坐标**。图纸参考点已固定为**广场花纹中心**。
3. 点击**在画面中选点**，在定格的预览画面中单击花纹的正中心。
4. 开启**自动跟踪**，回到游戏中缓慢移动镜头。

在 Windows 上，要把图纸叠加到游戏画面上，请点击**显示图纸**，选中游戏窗口，再按 **Ctrl + Alt + G** 锁定位置。按 **Ctrl + Alt + L** 可在调整位置和点击穿透之间切换。按 **Ctrl + Alt + H** 可隐藏或重新显示图纸。

<details>
<summary>查看花纹位置和对齐示例</summary>

花纹不必位于屏幕正中央。在游戏画面中找到下图十字线所指的位置即可。

![十字线对准中央广场圆形图案的正中心](docs/중앙-광장.png)

如果图纸总是偏移半格，请在游戏和图纸中选择相同的工具。物品和地板使用家具网格，山地和河流使用地形网格。另请参阅[位置偏移时的排查方法](docs/zh-CN/guide.md#位置偏移时如何调整)。

</details>

## 从 JSON 地图中选取并移动区域

1. 点击**打开地图**，选择从 PetitMaker 导出的完整地图 JSON 文件。如果只想把其中一部分导入另一张地图，请先打开目标地图，再选择**移动区域 → 从其他 JSON 导入**。
2. 在**移动区域**窗口中检查自动选取的范围。可以在第一张地图上拖动鼠标重新框选。如果想保留原来的区域，请选择**复制**。
3. 在第二张地图上点击目标位置，用方向键微调后点击**应用**。地形、水域、物品和地板会一起移动。按 **Ctrl + Z** 即可撤销整次操作。

[区域选取与放置检查指南](docs/zh-CN/guide.md#移动区域)

## 编辑与保存

- **内置地图**提供 Hexia 和 Taffeh 两个星球的地形，每张地图均为 169 × 140 格。点击**重置地图**可清除山地、河流、物品和地板，同时保留广场、沙滩和港口。
- 点击**保存图纸**可生成 `.petit.json` 文件，方便以后继续编辑。检查下载的文件后，点击**已确认保存**。
- 点击**导出 v3**，可将任一内置星球的地图导出为 v3 格式的 JSON 文件。点击**保存 PNG**，可将选取区域的图纸保存为透明 PNG 图片。
- 可在右上角切换界面语言，支持 **한국어 · English · 日本語 · 简体中文 · 繁體中文**。

## 屏幕共享与隐私

地图和共享画面均在你的设备上处理。工具不会修改游戏内存或文件，也不会自动执行键盘或鼠标操作。Windows 桌面助手通过 `127.0.0.1` 与同一台电脑上的浏览器通信。

点击**关闭背景**可立即停止共享。工具检测到 Windows 桌面助手断开连接时，会停止共享和跟踪。反馈问题时，请遮住桌面助手的临时地址。

默认情况下，每次打开页面时，工具都会向 GitHub 查询一次最新正式版信息。查询时不会发送地图或共享画面。可在**帮助 → 练习地图 · 隐私与来源**中关闭自动检查。离线时也能编辑地图和跟踪镜头。

## 从源码运行

下载本仓库后，打开 `web/index.html` 即可使用浏览器编辑器。要构建 Windows 桌面助手，请在装有 .NET Framework 4.8 的 64 位 Windows 上，进入仓库根目录，在 PowerShell 中运行以下命令。

```powershell
.\web\build.ps1 -Package
```

构建完成后，根目录下会生成 `PetitOverlay.html`、`PetitOverlayWeb.exe` 和 `PetitOverlayWeb.zip`。如果已安装 Node.js 24，可运行 `.\tests\verify.ps1` 进行基本检查。

[更多检查与构建方法](docs/zh-CN/guide.md#从源码构建和测试) · [旧版桌面应用指南](docs/zh-CN/desktop.md)

## 项目与资料来源

这是玩家出于非商业目的开发的非官方工具。本项目不隶属于 HoYoverse 或 PetitMaker 团队，也未获得任何一方的官方认可。游戏更新或镜头角度变化可能导致位置偏差，请在实际放置前核对网格。

[PetitMaker](https://github.com/Stry233/PetitMaker) 团队已允许本工具收录该团队拥有权利的地图和物品转换数据，并允许将这些数据随工具一起免费分发，仅限非商业用途。游戏相关权利归各自的权利人所有。资料范围及本项目自有代码的使用条件详见[资料来源与权利说明](docs/zh-CN/credits.md)。

© COGNOSPHERE · Copyright 2026 PetitMaker contributors
