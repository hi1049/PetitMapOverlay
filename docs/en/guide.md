# Petit Map Overlay web guide

[← README](../../README.en.md)　|　[한국어](../웹%20사용법.md) · **English** · [日本語](../ja/guide.md) · [简体中文](../zh-CN/guide.md) · [繁體中文](../zh-TW/guide.md)

<details>
<summary>Contents</summary>

- [Align the plan with the plaza flower and start tracking](#align-the-plan-with-the-plaza-flower-and-start-tracking)
- [Troubleshooting alignment](#troubleshooting-alignment)
- [Choose or reset a map](#choose-or-reset-a-map)
- [Move an area](#move-an-area)
- [Edit items and terrain](#edit-items-and-terrain)
- [Work areas and levels](#work-areas-and-levels)
- [Save and resume](#save-and-resume)
- [Windows helper and shortcuts](#windows-helper-and-shortcuts)
- [Updates and privacy](#updates-and-privacy)
- [Build and test from source](#build-and-test-from-source)

</details>

## Align the plan with the plaza flower and start tracking

Download `PetitOverlayWeb.zip` from the [latest release](https://github.com/hi1049/PetitMapOverlay/releases/latest) and extract it. Run `PetitOverlayWeb.exe` on Windows, or open `PetitOverlay.html` to edit in your browser.

Choose the planet you play on, **Hexia** or **Taffeh**. If you already have a plan, select **Open map** to load it.

1. In Petit Planet, open Planet Maker and bring the **orange flower pattern** in the central plaza into view.
2. In Petit Map Overlay, click **Auto-fit** and select the **game window** to share.
3. Click **Center**. The reference point is fixed at **Plaza flower center**. Click **Pick on screen**, then click the very center of the flower **once** in the frozen preview.
4. Turn on **Auto-track**, return to the game and slowly move the camera.

The flower can be anywhere on the screen. If you miss the center, repeat from step 3.

**To place the plan over the game**, click **Show overlay** in the Windows helper, select the game window and press **Ctrl + Alt + G**. If you opened just the HTML file, click **Open mini window** to keep a reference beside the game. You edit the actual terrain yourself in the game.

## Troubleshooting alignment

| What you see | What to try |
| --- | --- |
| The grid disappears when I switch back to the browser. | Stop moving the camera and leave the cursor over flat ground for 1–2 seconds. Switch back and click **Auto-fit**. It checks recent frames too. |
| The app still can’t find the grid. | Click **Freeze in 3s**, switch back to the game and bring up the white grid. In the browser, use **‹ Previous** and **Next ›** to find a clear frame, then click **Auto-fit**. To cancel, click **Return to live view**. |
| The plan is half a cell off in both directions. | **Items** and **Flooring** use the furniture grid. **Mountains** and **Rivers** use the terrain grid. Select the same tool in the game and the overlay. After editing, you can also switch grids in **Overview** using the button next to **Grid**. |
| The scale is right but the position is off. | Pick the flower center in the plaza again. Dragging the plan sets a new reference position. Sharing a different window triggers a new grid measurement. |
| Only the center lines up. | Return to the default camera direction, find ground at a uniform height and select a smaller work area. **Cell** shows the size at the center of the screen. |
| The plan shifts after I reach the southern edge and return. | If you started tracking at the plaza flower, switch to **Items** in the game. Pause where you can see a green area boundary or several bends in the dashed yellow coastline. The overlay realigns after detecting the lines in consecutive frames. If you dragged the plan manually, it keeps the position you chose. |
| The status says **Holding position**. | Slow down and bring distinctive features into view, such as trees, a bend in a path or a corner of the coast. If you went past the map boundary, move back inside. |
| I can barely see the game. | Reduce **Overlay opacity** or turn off **Base**. You can also hide **Items** and **Flooring** separately. |

**Auto-track** requires a shared game window. After you zoom, the app measures the cell size again when the white grid reappears. Turning tracking off keeps the last position. Turn it back on after running **Auto-fit** again or manually changing the scale or angle.

On the southwest coast, select **SW coast · Pier**. Find a spot where the dashed yellow line forms several steps, then click **Auto-fit**. Waves or a single straight line give too little information to locate the spot. Check that the white grid lines up with the edge of the beach.

To adjust the measurements yourself, enter the horizontal and vertical spacing under **Cell** (2–1,024 px), set **Angle** and click **Apply**. For example, if four cells span 192 px horizontally and 144 px vertically, enter **48 × 36 px**. **Reset preview** clears the measurements so you can adjust perspective by moving each of the four corners independently.

Reference images · [Plaza flower](../중앙-광장.png) · [Southwest coast and pier](../남서-해안.png) · [Planet map](../웹-미리보기.png) · [Editing area](../지형-편집.png)

## Choose or reset a map

**Use Save plan before opening another map.** Canceling the switch keeps the current plan and edit history. The app does not automatically import terrain changes or objects you move in the game.

| Goal | Steps |
| --- | --- |
| Open a planet’s original terrain | Under **Planet**, select **Hexia** or **Taffeh**. To start over on the current planet, choose **New map → Original terrain → Start editing**. |
| Start without mountains or rivers | Select a planet in **New map**, then choose **Flat → Start editing**. |
| Practice editing | Choose **Help → Practice map · Privacy and credits → Open practice map**. The practice map has no plaza, so the **Center** button is hidden. |
| Open an existing file | Use **Open map** to select a native plan, a full map JSON exported from [PetitMaker](https://petitmaker.cc/) using **Save and share → Keep working**, or a custom `.planet` file. Older custom-sized plans and versions 1–3 of the planet format are also supported. |

**Edit map → Reset map → Clear map** flattens the entire current map. The plaza and its supporting terrain, beaches, coastline, ocean and harbor stay in place. Editable land returns to level 1. Waterways, corner edits, hidden objects and flooring are cleared. Your work area and screen calibration stay the same. Press **Ctrl + Z** immediately to restore the map in one step.

The first launch opens Hexia. On subsequent launches, the app loads the original terrain of the last planet you selected. Use **Open map** to resume a saved plan. The upper-right menu lets you switch between **한국어, English, 日本語, 简体中文 and 繁體中文** without losing calibration or edit history.

## Move an area

Use **Open map** to load a full map JSON saved in PetitMaker, then click **Move area** next to **Rivers**. Terrain heights, corners, waterways, stairs, items and flooring move together. Use the plan as a reference when placing them in the game.

1. **Move** flattens the original site but leaves any ground needed to support nearby mountains. **Copy** keeps the original area intact. To paste into another map, open the destination map first and choose **Move area → Import from JSON**. You can also drop the file onto the dialog.
2. Drag a rectangle in **Source area**. If you selected a work area on the minimap, that selection is used initially. **Auto-select** prioritizes placed objects and new waterways. Include nearby mountains, both sides of waterfalls, stairs and their landings.
3. In **Destination**, click a spot or drag the selection. Arrow keys move it one cell at a time. **Shift + arrow key** moves it ten cells. When entering coordinates, X and Y refer to the top-left cell of the rectangle. The top-left cell of the map is (0, 0).
4. Review the preview and change counts, then click **Apply**. This changes existing terrain and waterways at the destination. Press **Ctrl + Z** to undo the whole operation or **Ctrl + Y** to redo it. Keep the result with **Save plan**.

| Option | Effect |
| --- | --- |
| Check placement | Checks mountain support, waterfalls, flooring and item placement. The plaza, pier and coastline stay fixed even with checks off. Disabling checks may result in a plan that is difficult to build in the game. |
| Support edges | Adjusts neighboring terrain heights to support mountains and flooring. Adjusted cells outside the selection appear in orange. Existing waterways are never converted into supporting ground. |
| Replace overlapping items | Off by default. When enabled, it removes existing items and flooring inside the destination rectangle. If an object crosses the boundary, adjust the area to include the whole object. |

Keep the copy clear of the original area. If placement fails even in an empty spot, check where the edges meet nearby rivers or cliffs. **Cancel** leaves the map unchanged.

## Edit items and terrain

Select a tool at the top to start editing. **Shift + drag** pans the map. Scroll to zoom. Use **Ctrl + Z** to undo and **Ctrl + Y** to redo. When you finish, click **Done editing**.

- Under **Items**, search by category or name, select an item and click to place it. Press **Q** to rotate it in 90° increments. To move an existing object, choose **Move**, click the object and then its destination. **Esc** cancels the move.
- **Bridges** need a gap of 3–6 cells of water or lower ground between two banks of equal height. Place **Ramps** against a one-level cliff with a flat landing at the bottom. Moving an older ramp updates its length to the current size. Undo restores its original length and position.
- You can place **Decals** over **Flooring**. Painting again replaces only the selected type. **Remove** clears both. Hiding the item or flooring layer you are editing closes the corresponding tool.
- Under **Mountains**, set a height from 1 to 10 or raise and lower the ground one level at a time. Build mountains first because changing a cell’s height resets its water and corners.
- **Dig a river** adds water at the current height. **Remove water** clears it. To round or bevel a corner of a mountain or riverbank, choose the shape and click the corner. Use **Restore corner** or **Restore riverbank** to revert it.

To cover larger areas, change the **Brush** size or choose **Line**, **Rectangle** or **Ellipse** and drag from start to finish. Rectangles and ellipses are filled.

If you can’t place an object, check ground levels, spacing, building entrances and the terrain supporting nearby mountains. Remove items and flooring before digging a waterway underneath them. Even with **Check placement** off, you cannot build mountains or rivers on the plaza, pier, beach or ocean of either built-in planet. Check actual building limits, including area load, in the game.

## Work areas and levels

Each built-in planet measures **169 × 140 cells**. Turn on **Show ocean** to view **208 × 192 cells**, including the surrounding water. The buildable area stays the same. When zoomed out, grid lines appear every 4 or 8 cells.

| Task | How to use the minimap on the left |
| --- | --- |
| Pan at the current zoom | Select **All** or **Select all**, then click where you want to go. The white outline marks the visible area and the white dot marks the center of the view. With the minimap focused, use the arrow keys to move one cell or **Shift + arrow key** to move 16 cells. |
| Work on a fixed-size area | Choose **8×8**, **16×16**, **32×32** or **64×64**, then click the desired location. At the map edge, only the cells that fit are selected. |
| Select a custom area | Drag on the minimap to select the rectangle inside the yellow outline. |
| Zoom the minimap | Scroll to zoom in or out. Right-click to reset the zoom. |
| Move the selection | With the minimap focused, use the arrow keys to move one cell at a time. **Shift + arrow key** moves by the width or height of the selection. |

**Build** starts at level 2 and shows the ground to raise at each level in green. Yellow marks corner adjustments. **Water** starts at the lowest level containing water in the selected area. Use **− / +** next to **Level** to step through the levels. Return to **Overview** to see all the terrain and placed objects together.

## Save and resume

| Button | File contents | How to reopen |
| --- | --- | --- |
| **Save plan** | A native `.petit.json` file with all terrain, items, flooring and decals | Use **Open map** in Petit Map Overlay. |
| **Export v3** | A v3 `.maker.json` file with edited terrain and placements on Hexia or Taffeh | Import the map into PetitMaker or use **Open map** in Petit Map Overlay. |
| **Save PNG** | An image of the selected area using the current level and visibility settings for the base, items, grid and level numbers | Open it as an image. Save a JSON file as well if you want to keep editing. |

Use **Save plan** to keep your edits. Check the file in your browser’s downloads, then click **I have the file**. If the download was canceled or blocked, save it again. If you only saved a PNG or you made further edits after confirming a download, the app still warns you about unsaved changes when you switch maps or close the tab.

### When exporting to PetitMaker changes item sizes

If a plan contains both old and current sizes of the same item, **Export v3** converts all instances of that item to its current size. This can change coordinates in the exported file. If a size change notice appears, also use **Save plan** to keep the original layout. An export with converted sizes alone does not clear the unsaved changes warning.

Export stops if a converted item overlaps another object or no longer fits the terrain. Save a native plan first, then adjust the item at the coordinates shown.

### File size and image resolution

- You can open and save native plans up to **128 MiB** and PetitMaker maps up to **32 MiB**. Use **Save plan** for custom planets. The background, calibration and edit history are not saved. Keep the original JSON if you need the planning notes from PetitMaker.
- For **Open map** and **Background**, PNG and JPG files must be **96 MiB or less**, no more than **16,384 pixels on either side**, and no more than **64 million pixels in total**. If the resolution exceeds a limit, reduce the dimensions before reopening the file, even if the file size is small.
- To measure the grid, use **Background** to open a screenshot of the entire game window. Images opened with **Open map** do not support editing or **Auto-fit**.

## Windows helper and shortcuts

On 64-bit Windows with .NET Framework 4.8, launching the helper opens the web interface in your default browser. You can also open just the HTML file in Chrome or Edge without installing anything. The HTML mini window omits the background and does not pass clicks through to the game.

| Control | Action |
| --- | --- |
| Drag / scroll | Pan / zoom. Use **Shift + drag** to pan while editing. |
| **Ctrl + scroll** | Adjust the angle. Hold **Shift** as well for finer adjustments. |
| Rotate left or right / **R** | Rotate the plan in 90° steps. **R** rotates clockwise when the plan has focus. |
| **Ctrl + Alt + G** | Fit the measured grid to the active window and lock it in place on Windows. |
| **Ctrl + Alt + L** | Switch the Windows overlay between position adjustment and click-through. |
| **Ctrl + Alt + H** | Hide or show the Windows overlay. |

- In the browser, **Lock position** prevents manual movement while keeping automatic tracking active. To lock the Windows overlay, right-click it or choose **Lock and pass clicks through**. Select **Adjust position** to move it again.
- If you move or resize the game window, select it and press **Ctrl + Alt + G** again. During tracking, the overlay hides when the work area goes off screen and reappears when it returns. If it stays hidden, switch the game to windowed mode and click **Reset position**.
- If several tabs are open, the last tab where you clicked **Show overlay** controls the Windows overlay. To apply the language and starting planet from a different tab, click **Show overlay** in that tab.
- When you finish, click **Close background** or use the browser’s stop-sharing control. On Windows, **Disconnect** also closes the helper. If you only closed the tab, right-click **Petit Map Overlay** in the system tray to reopen the web interface or quit.

## Updates and privacy

Automatic checks are **on by default**. When you open the page, the app checks GitHub once for the [latest stable release](https://github.com/hi1049/PetitMapOverlay/releases/latest). Your current version and the result appear at the bottom of the page. **View update** opens GitHub. Updates are not installed automatically.

To prevent automatic external requests, turn off **Help → Practice map · Privacy and credits → Check GitHub for updates on startup**. To prevent even the first check, open the app offline and change the setting before reconnecting. The setting is saved immediately. When you see **Auto-check off**, you can still click the circular arrow beside the version to check once. Manual checks and external links require an internet connection.

If the repository or its first release is not public yet, the app shows **No public release yet**. A network error or request limit results in **Update check unavailable**. Editing and tracking still work in either case. **The version check does not send your map or shared game screen to GitHub.**

Your browser analyzes the shared window. Recent frames stay in memory briefly and are cleared when sharing ends. The app does not request audio or record game video. **To stop sharing immediately, click Close background or use the browser’s stop-sharing control.** In the web interface, **Disconnect** stops sharing before closing the Windows helper. If the helper exits or stops responding, the browser stops sharing and tracking once it detects the disconnection.

The Windows helper receives the plan image, grid, calibration values and display commands at `127.0.0.1` on your PC. Allow this local connection even when offline. **Ctrl + Alt + G** checks the position and size of the active window. The helper URL contains temporary connection information. **Hide the URL in both the address bar and the helper dialog when sharing your screen or reporting an issue.**

The standalone HTML stores your language, starting planet and update preferences in browser local storage. The Windows helper stores them separately in `language.txt`, `planet.txt` and `updates.txt` under `%LOCALAPPDATA%\PetitOverlay`. The two ways of running the app have independent settings. A browser connected to the helper also keeps a temporary identifier in each tab’s session storage.

This tool does not automate game inputs or change game data. Exact alignment with the game and approval by the game operator are not guaranteed. See [Data sources and rights](./credits.md) for the origins of the maps and items, the scope of this unofficial tool and copyright notices.

## Build and test from source

Run `web/build.ps1` from the root of the [source repository](https://github.com/hi1049/PetitMapOverlay) to build the HTML file and Windows web helper. `web/build.ps1 -Package` includes the guide, credits and four example images from `docs/`. It verifies the embedded HTML and all eight files in the ZIP. Use `build.ps1` in the repository root to build the legacy Windows app.

Before publishing, set `appVersion` in `web/index.html` to a version such as `v1.0.0` and rebuild. The Windows helper receives the same file version. Publish a stable GitHub release with the matching tag. The app treats `v1.0.0` and `1.0.0` as the same version.

On Windows with Node.js 24 and .NET Framework installed, run the following command in the project folder. It builds and tests in a temporary directory, keeping your working plans and distribution files intact.

```powershell
.\tests\verify.ps1
```

- If Playwright is installed, add `-Browser msedge,chrome` to test the interface and Windows integration in both browsers. You can also specify just one browser.
- To test sample imports and compatibility with the original loader, pass the extracted [public examples](https://github.com/Stry233/PetitMaker/tree/72de374d5780cd570ee7f1ae114aff2287ff2f9a/src/__tests__/fixtures/compat/2.3.568) folder to `-Fixtures` and your local PetitMaker source directory to `-MakerSource`.
- `-MakerSource` executes TypeScript from the chosen directory. Only use source code you trust. You don’t need this option to run the app.
- To run only unit tests, use `node --test "tests/*.test.cjs"`. Tests marked `skipped` are conditional checks whose input data was unavailable.
- To test the full camera route, set `GAME_ROUTE_QA` to a 512×328 RGB24 file at 15 fps. `FLOWER_QA` and `PERIMETER_QA` check the plaza and coast at specific times in files of the same format. If those two variables are unset, the checks use the `sharp` module and one image per second (`0.png` through `110.png`) in the `LATTICE_FRAMES_QA` folder.
- To check actual tracking scenes, set `TRACK_QA`, `PLAZA_TOP` and `PLAZA_BOTTOM` to the corresponding screenshot paths. Test data and screenshots are excluded from the distribution files.
- To test a round trip to the south coast, set `SOUTH_ROUTE_QA` to a recording cropped to the game window and run `node --test tests/camera.test.cjs`. The input must be a sequence of raw 512×328 RGB24 frames starting with the first frame of the recording at 15 fps.
