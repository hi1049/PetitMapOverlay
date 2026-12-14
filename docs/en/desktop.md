# Petit Map Overlay · Legacy desktop guide

[← README](../../README.en.md)　|　[한국어](../사용법.md) · **English** · [日本語](../ja/desktop.md) · [简体中文](../zh-CN/desktop.md) · [繁體中文](../zh-TW/desktop.md)

This guide covers the older desktop app built with `.\build.ps1` from the source folder. For automatic grid sizing and rotation or full-planet editing, extract `PetitOverlayWeb.zip` from the [latest release](https://github.com/hi1049/PetitMapOverlay/releases/latest) and run `PetitOverlayWeb.exe`. See the [web guide](./guide.md) for details.

Double-click **PetitOverlay.exe** to open the practice map. This single file runs without installation or sign-in. It was tested on 64-bit Windows with .NET Framework 4.8. The legacy app’s buttons are in Korean. The labels below pair them with their English meanings.

![Practice map and overlay position controls](../미리보기.png)

## Align your first plan

1. In [PetitMaker](https://petitmaker.cc/), choose **Save and share → Keep working** to export the full map as JSON. Blueprints and shareable images use different formats.
2. Select **파일 열기** (Open file) and choose the JSON, or drop it onto the window. Click **16칸** to change the selection size to **8칸** (8 cells), then click an area with a small hill. The yellow outline marks the selection. You can also drag to select a custom rectangle.
3. Run Petit Planet in windowed mode. Find the same area in Planet Maker’s mountain or water editor. The [terrain and furniture grids](https://github.com/Stry233/PetitMaker/blob/main/src/i18n/locales/help/en.ts#L524) differ by half a cell in both directions. Start on flat ground.
4. Click **도면 띄우기** (Show overlay). Drag inside the plan to move it and scroll to resize it. Starting at ① in the upper left, work clockwise and align each corner with an intersection on the game’s terrain grid. If you chose 8 cells, count 8 cells between the two end intersections. Check the center and edges too.
5. Click **고정하고 클릭 통과** (Lock and pass clicks through) or right-click the overlay. Once the green outline and handles disappear, clicks reach the window underneath. You can minimize the control window.
6. In **쌓기** (Build), start at level 2 and work up one level at a time. A cell that will reach level 4 appears in the plans for levels 2, 3 and 4. Compare the plan with the existing terrain and change only the necessary cells. Once the ground is ready, use **물길** (Water) to build rivers and lakes at each level. Save your work in the game.

## Read the plan

- **종합** (Overview) shows the target height of each cell, with flat ground at level 1. Blue means water and gray marks the plaza. Areas with no height data are transparent. Built-in planet saves do not distinguish flat land from ocean, so both appear transparent.
- **쌓기** (Build) shows the ground needed at the selected level in green, including ground underneath water at higher elevations. Yellow dots mark corners to adjust. If the numbers are too small to read, select a smaller area or enlarge the overlay.
- **물길** (Water) starts at the lowest level with water whenever you change areas. If the area has no water, it shows the level 1 grid. A level you select manually stays selected within that area. The map in the upper left always shows the overview for navigation.
- PNG and JPG files open as images only. Drag to crop the part you need. To separate the terrain by level, import the original shared image into PetitMaker and export the full map as JSON.

## Common controls

| Where | Control | Action |
| --- | --- | --- |
| Anywhere | Ctrl + Alt + L | Toggle between locking and repositioning the overlay. |
| Anywhere | Ctrl + Alt + H | Hide or show the overlay. |
| Unlocked overlay | Scroll / Ctrl + scroll | Resize / rotate. Hold Shift for finer adjustments. |
| Unlocked overlay | Click inside the plan or on a corner, then press an arrow key | Nudge the selected part. Hold Shift to move ten times as far. |
| Unlocked overlay | R / Enter / Esc | Rotate 90° / lock / hide. |
| Map preview | Scroll / right-click | Zoom / reset zoom. |
| Map preview | Click, then press an arrow key / Shift + arrow key | Move one cell / move to the adjacent area by the size of the selection. |

If another app is using a shortcut, the bottom of the window indicates that it is in use. Use the buttons instead. The overlay keeps its four corner positions when the new area has the same cell dimensions as the previous one. Changing the size resets the position. To switch monitors, move the control window to the other monitor and click **위치 초기화** (Reset position).

## Scope and limitations

The app draws terrain and water from v3 map JSON and custom planet files (`.planet` versions 1–3). It omits individual building and furniture placements and paths, and does not compute differences from the live game. Realign the plan when the elevation or camera angle changes. For uneven terrain, work on smaller sections for better accuracy. Exclusive fullscreen mode may cover the overlay.

The overlay is a regular Windows window. The legacy app does not capture the game screen, access game processes, automate keyboard or mouse input, or transfer files. Closing the app removes the overlay and releases its shortcuts. [HoYoverse’s fair play policy](https://planet.hoyoverse.com/en-us/news/167485) prohibits scripts that simulate player actions and changes to game data. We have no confirmation of official approval for this standalone display tool.

[Map format reference](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/io/save) · [PetitMaker terms of use](https://petitmaker.cc/terms)
