# CartSlotter

CartSlotter is a Windows game launcher from IntelGen V3. It brings your installed PC games into one library. Launch a game from its cover, organize games into groups, or switch to Big Picture to browse with a controller.

## Licence

Copyright © 2026 IntelGenV2

CartSlotter is licensed under the [GNU General Public License, version 3 only](LICENSE) (`GPL-3.0-only`). You may use, modify, share and sell copies under its terms. If you distribute a modified version, keep it under GPLv3 and identify your changes. If you distribute binaries, provide the corresponding source as required by the licence.

The launcher comes without warranty, to the extent permitted by law. Third-party dependencies retain their own licences.

## Download for Windows

Visit the [latest Windows release](https://github.com/IntelGenV2/Game-Launcher/releases/latest) and run the x64 setup file. For the portable version, extract the x64 portable ZIP and open the launcher inside. To check for a newer version from the launcher, open **Settings → Updates**.

## What it does

- Scans the stores you already have installed and lists those games in one place
- Launch from cover art (usually through the store client — same idea as Playnite)
- Groups with a fanned cover stack; each grouped cover keeps that group’s color border
- Bulk select and desktop keyboard navigation; controller support in Big Picture only
- **Big Picture** — fullscreen, controller-first couch mode
- Pinned games, hide, custom sort order (old favorites are merged into pins)
- One **Recently played** shortcut next to **Pinned games** in All. It shows your last available, unpinned game in the selected store. The original stays in its group or usual library position.
- Choose **Undo** after moving one or more games into or out of a group to put them back in their original positions.
- Grid/list views for games and groups, combined search/store/status filters, and random-pick previews
- Linked store copies with a preferred installation; original launch targets are retained
- Process-based launch status and playtime; Steam local playtime is imported when available
- Library backup/restore, plus seven rotating daily local backups while the launcher is open
- Custom draggable title bar with minimize, maximize/restore, and close controls
- Cover art from Steam / Epic / Xbox catalog / Wikipedia / optional SteamGridDB key
- Choose Grey, Emerald, Teal, Navy, Brass, Copper, Burgundy or Plum in **Settings → Appearance**. New libraries start with Grey. Existing libraries keep their saved colour choice.
- Auto-update from GitHub Releases

Minecraft Java and Bedrock count toward regular playtime while CartSlotter is running, including in the system tray. Overlapping sessions count once. Opening a launcher alone adds no time.

With **Settings → System → Hide launcher while playing** enabled, leave CartSlotter open. It hides when a game starts and returns a few seconds after the last game exits. For Minecraft, it follows the game itself, even if you keep Modrinth, Prism or the official launcher open. The **Close to tray** option only controls what happens when you press X.

## Big Picture

Sidebar → **Big Picture**. The couch UI covers the library, then the window goes fullscreen. Built for a gamepad first; keyboard still works.

The sidebar contains Library, Stats and Power. Enable **System** in Settings → System for hardware details and file browsing. From the main library, press **Esc** or **B** to focus the sidebar. Move up or down and press **Enter** or **A** to open a section. **LB / RB** or **Q / E** also switch sections.

**Library** is a wrapping 3D cover wheel. Left/right pick a game. Up opens a folder or game info. **Enter** or **A** plays a game or opens a folder. Press **Esc** or **B** inside a folder to return to its cover, then press again to focus the sidebar. Down also closes a game folder.

**Game info** opens with **Back** selected, above the cover. Left/right move within a row. Up/down move between rows: Back → Overview/Sessions → Play / Pin / folders.

In **Files**, left/right moves along a row and up/down switches rows. **Enter** or **A** opens an item. **Esc** or **B** goes up one folder and focuses the sidebar from **This PC**. **LB / RB** still switch sections.

**System** shows hardware details in component sections. **Power** provides sleep, lock, restart and shut down with confirmation. Leave Big Picture from Power → Desktop.

| Control | Gamepad | Keyboard |
| --- | --- | --- |
| Move | D-pad / left stick | Arrows |
| Select / play / open | A | Enter |
| Back one level, then focus the sidebar | B | Esc |
| Game info / open folder | Up | Up |
| Close game folder | B or Down | Esc or Down |
| Browse (filter / sort / keyboard) | Y | Y |
| Cycle sections | LB / RB | Q / E |
| System | Start | — |

Controller input is active only in Big Picture. The desktop library supports mouse and keyboard navigation.

## Find your games

After installing a game, choose **Refresh** beside **Add** in the library toolbar. The launcher checks for installations from Steam, Epic, GOG, Xbox, EA, Battle.net, Ubisoft, Riot, Rockstar, Amazon Games, itch.io, Humble, Wargaming, and Roblox. You can also add a game by dragging its executable onto the library.

Games that disappear from disk show **Unavailable** and retain their pins and playtime. Open the game to locate it or retry detection.

## Cover art

Tried in order (portrait/square box art only — no wide headers):

1. Steam library capsule (when an AppID is known or found by name)
2. Epic product art (Epic titles)
3. Microsoft Store catalog (Xbox titles)
4. IGDB box art (optional Twitch Client ID + Secret in Settings → Covers)
5. SteamGridDB (optional key in Settings → Covers)
6. Wikipedia
7. Roblox brand art (Roblox only)

IGDB is the game catalog Twitch uses: look up the title (Steam ID first, then name) and take that record’s cover/metadata. Discord is different — it only matches a running `.exe` filename against its own detectable-games list, which is why some launches never show as “Playing …”.

You can also set a custom cover on a game (Edit → Cover art); the image is copied into app storage.

Settings → Covers separates **Refresh downloaded artwork** from **Delete custom artwork**. Refresh preserves manually chosen and install-folder artwork. Deleting custom artwork creates a recovery backup first. Provider credentials live under **Advanced artwork providers**.

## Data

`%APPDATA%\IntelLauncher\`

Library DB, cached covers, etc. live there.

Settings → Library previews backup contents before a restore. Restoration replaces the library on restart and preserves a recovery zip in the backup folder. Backups exclude provider credentials and game saves. Imported histories for linked copies use the largest baseline; locally observed sessions are added once.

## Notes

- Opening a game often flashes the store client. That’s normal.
- Only one launcher window runs at a time. Opening it again (or clicking the shortcut while it’s in the tray) focuses the existing instance.

In **Settings → Appearance**, adjust **UI scale** from 85% to 125% or use **Card scale** to resize covers independently. Each **Reset** button restores just its slider. UI scale defaults to 100%, Card scale to 1.00× and UI sounds to 50%. **Cozy** gives covers more room, while **Compact** fits smaller covers closer together. **Save** keeps your changes. **Cancel** or Escape restores the previous appearance.

**UI sounds** controls the desktop and Big Picture together. Release the slider to hear a sample. Set it to 0% for silence. The sound button under **Big Picture → Power** mutes and restores your last nonzero level. Game audio and Windows volume stay unchanged.

The library toolbar groups **Random**, **Select**, **Add** and **Refresh** beside **Grid** and **List**.

Drag anywhere on the title bar background, wordmark or empty control-container space to move the window; inputs and buttons remain interactive. Double-click the background to maximize or restore. The quick filters use an animated sliding selection, with separate Stores and Sort menus.
