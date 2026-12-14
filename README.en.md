# Petit Map Overlay

[한국어](README.md) · **English** · [日本語](README.ja.md) · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md)

To recreate a PetitMaker design in Petit Planet, **overlay your plan on the game and check it one cell at a time**. Align the plan with the flower in the central plaza, then turn on **Auto-track** so the plan follows the game camera. You shape the terrain and place items yourself in the game.

**[Download the Windows ZIP](https://github.com/hi1049/PetitMapOverlay/releases/latest/download/PetitOverlayWeb.zip)** · [Download the browser HTML](https://github.com/hi1049/PetitMapOverlay/releases/latest/download/PetitOverlay.html) · [User guide](docs/en/guide.md) · [What’s new in v1.0.1](docs/en/releases/v1.0.1.md) · [v1.0.0](docs/en/releases/v1.0.0.md) · [All releases](https://github.com/hi1049/PetitMapOverlay/releases)

![Petit Map Overlay editor showing apple trees, flooring and a river on the southwest coast of Hexia](docs/지형-편집.png)

## Which file should I download?

| What you want to do | How to get started |
| --- | --- |
| Play with a transparent plan over the game | On 64-bit Windows, extract `PetitOverlayWeb.zip` and run **`PetitOverlayWeb.exe`**. Requires .NET Framework 4.8. |
| Edit a map or compare it with the shared game window | Open **`PetitOverlay.html`** in Chrome or Edge. Select **Open mini window** to keep the plan in view. |

The first time you open the app, it loads **Hexia**. If you play on **Taffeh**, select it in the upper left. To use a map you made in [PetitMaker](https://petitmaker.cc/), choose **Save and share → Keep working** there to export the full map as JSON. Then select **Open map** in Petit Map Overlay.

## Align the plan at the plaza in four steps

1. Bring the orange flower pattern in the central plaza into view. Click **Auto-fit** and share the game window.
2. Click **Center**. The reference point is preset to **Plaza flower center**.
3. Click **Pick on screen**, then click the center of the flower once in the frozen preview.
4. Turn on **Auto-track**, return to the game and move the camera slowly.

In the Windows app, click **Show overlay**, select the game window and press **Ctrl + Alt + G** to lock the plan in place. **Ctrl + Alt + L** switches between repositioning the overlay and passing clicks through to the game. **Ctrl + Alt + H** hides or shows the overlay.

<details>
<summary>See where to click on the plaza flower</summary>

The flower can be anywhere on your screen. Find the point in the game that matches the crosshairs in this plan.

![Crosshairs marking the center of the circular flower pattern in the central plaza](docs/중앙-광장.png)

If the plan is off by half a cell, select the same tool in the game and the overlay. **Items** and **Flooring** use a different grid from **Mountains** and **Rivers**. See [Troubleshooting alignment](docs/en/guide.md#troubleshooting-alignment).

</details>

## Move part of a map from a JSON file

1. Use **Open map** to load a full map JSON file saved in PetitMaker. To bring just one area into a different map, open the destination map first, then choose **Move area → Import from JSON**.
2. In **Move area**, check the selection on the first map. Drag to change the selection. Choose **Copy** to keep the original area intact.
3. Click the destination on the second map, fine-tune the position with the arrow keys and click **Apply**. Terrain, waterways, items and flooring move together. Press **Ctrl + Z** to undo the entire move.

[Selecting an area and checking placement](docs/en/guide.md#move-an-area)

## Edit and save

- Both **Hexia** and **Taffeh** have a 169 × 140 grid. **Reset map** clears mountains, rivers, items and flooring while keeping the plaza, beaches and harbor.
- Choose **Save plan** to create a `.petit.json` file you can edit later. Check that the file downloaded, then click **I have the file**.
- **Export v3** saves either planet as a v3 JSON map for PetitMaker. **Save PNG** exports the selected area as a transparent image.
- Use the language menu in the upper right to switch between **한국어 · English · 日本語 · 简体中文 · 繁體中文**.

## Screen sharing and privacy

The app processes maps and shared screen images on your device. It leaves game memory and files untouched and never automates keyboard or mouse input. The Windows helper communicates with the browser on the same PC over `127.0.0.1`.

Click **Close background** to stop sharing immediately. Sharing and tracking also stop if the app detects that the Windows helper has disconnected. When reporting an issue, hide the helper’s temporary URL in any screenshots.

By default, the page checks GitHub once on startup for the latest stable release. The request does not include your map or shared screen. To disable the check, open **Help → Practice map · Privacy and credits** and turn off **Check GitHub for updates on startup**. Editing and tracking work offline.

## Run from source

Download the repository and open `web/index.html` to use the browser editor. To build the Windows helper, use 64-bit Windows with .NET Framework 4.8. Run this command in PowerShell from the repository root.

```powershell
.\web\build.ps1 -Package
```

The build creates `PetitOverlay.html`, `PetitOverlayWeb.exe` and `PetitOverlayWeb.zip` in the repository root. With Node.js 24 installed, run `.\tests\verify.ps1` for the basic checks.

[Build instructions and additional tests](docs/en/guide.md#build-and-test-from-source) · [Legacy desktop app guide](docs/en/desktop.md)

## About the project and its data

Petit Map Overlay is an unofficial, noncommercial fan project. It is neither affiliated with nor officially endorsed by HoYoverse or the PetitMaker team. Game updates and camera angles can affect alignment, so check the grid before placing anything.

The [PetitMaker](https://github.com/Stry233/PetitMaker) team gave permission to include the converted map and item data they own in this tool and distribute the tool free of charge for noncommercial use. Game-related rights remain with their respective owners. See [Data sources and rights](docs/en/credits.md) for the scope of that permission and the terms for this project’s own code.

© COGNOSPHERE · Copyright 2026 PetitMaker contributors
