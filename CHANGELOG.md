# Changelog

## 4.0.3

Studio 256 Game Launcher is now **CartSlotter**, from IntelGen V3.

- The new rainbow V3 icon appears on the desktop, in Big Picture, and on Windows shortcuts.
- The silent intro gives the V3 logo a shadow. The CartSlotter name follows your colour theme on startup, on the desktop and in Big Picture.
- The Windows installer recognises previous installations and refreshes matching shortcuts and taskbar pins. Your library, playtime, and settings stay in the same place.

If you installed the earlier CartSlot build of 4.0.3, run the new installer once. The in-app updater skips equal version numbers.

## 4.0.2

- Groups close smoothly in Grid, List and Big Picture. In Big Picture, the games fold back into their stack as the surrounding covers return. Reduced motion keeps this instant.
- Press **Esc** or controller **B** in a Big Picture folder to return to its cover. Press again to focus the sidebar. On desktop, **Esc** returns keyboard focus to the group you closed.
- Choose Grey, Emerald, Teal, Navy, Brass, Copper, Burgundy or Plum in **Settings → Appearance**. New libraries start with Grey. Existing libraries keep their saved colour.
- The desktop and Big Picture headers pair the intro’s metallic **STUDIO** lettering with solid **256** digits in your theme colour.
- The Windows installer refreshes shortcuts and existing taskbar pins with a simpler, squarer cartridge icon.

## 4.0.1

- **Hide launcher while playing** now works with Minecraft Java and Bedrock. Studio 256 hides when the game starts and returns a few seconds after the last game closes. Modrinth, Prism, MultiMC and the official Minecraft Launcher can stay open.
- Studio 256 stays in the tray if you put it there yourself. Opening Studio 256 during an existing Minecraft session leaves the window visible.
- The Windows installer and portable ZIP now include the GNU GPLv3 licence.

## 4.0.0

Studio 256 has a new look across the desktop and Big Picture. Brushed metal, recessed buttons and warm amber accents frame your games. You can still choose your own accent color in **Settings → Appearance**.

### Jump back in

- **Recently Played** puts one game beside **Pinned Games**. It shows the last available game you played that isn't already pinned, and leaves it in its usual group or library spot.
- **Undo** puts games back in their original positions after a group move. It works for a single game or a whole selection.
- **Random**, **Select**, **Add** and **Refresh** now sit together beside the Grid and List controls.

### Make it fit

- Adjust **UI scale** from 85% to 125% and resize game covers separately with **Card scale**. Each slider has its own Reset button.
- **Cozy** gives covers more room. **Compact** fits more games on screen. Sliders now use your theme color on a dark track, including Crimson.
- The rounded window keeps the close button within reach, even during startup. Update checks start as soon as you open the launcher.

### A new cartridge and quieter controls

- The silent C64-inspired intro draws the cartridge, seats it in the matching socket and lights up the circuit traces. The new cartridge icon also appears on Windows shortcuts and existing taskbar pins.
- Short mechanical clicks replace the electronic beeps. Adjust **UI sounds** for both desktop and Big Picture, or set it to 0% for silence. Game volume stays the same.
- Minecraft Java and Bedrock playtime now appears in regular game stats. Overlapping sessions still count once.

## 0.3.13

- Fixed a window restore bug that could leave the launcher larger than the desktop. Oversized windows reopen within the usable screen area, and you can drag any edge or corner to resize.
- The new rounded rainbow cartridge appears in the launcher, Big Picture, system tray, Windows installer, shortcuts, and existing taskbar pins.
- The silent 13-second intro traces the upper-left edges of the cartridge before the color fills in, with no flash. The original C64 dots form 256 beside the themed lettering. Click or press Esc, Space, or Enter to skip, or turn it off in **Settings → Appearance**.
- **Stats → Minecraft** combines Java and Bedrock time while Studio 256 is running, including games opened through Modrinth, Prism or the official launcher. Overlapping instances count once. Older launcher hours stay separate.

## 0.3.12

- The startup cartridge now has twelve color stripes, keyed gold contacts, and clips that close as it docks. The circuit traces keep pulsing in your selected theme through the Studio 256 title.
- The Studio 256 name fades from white to your theme color in the desktop title bar and Big Picture.
- The Windows installer refreshes the striped cartridge icon in Installed Apps, Start menu and desktop shortcuts, and existing taskbar pins, including renamed pins.

## 0.3.11

- An animated 3D Studio 256 title appears as the cartridge docks. Color pulses keep moving along the circuit traces while the title is visible and as the library fades in.
- Turn the intro on or off in **Settings → Appearance → Play startup animation**. Reduced motion still opens the library directly.
- The Windows installer refreshes the cartridge icon on desktop and Start menu shortcuts and existing taskbar pins, including renamed pins.

## 0.3.10

- The launcher opens with the Studio 256 C64 cartridge sliding into its socket as the circuit traces grow in your theme color. The three boxes on the cartridge label stay in place through docking.
- Click or press Escape, Space, or Enter to skip the opening. The launcher opens directly to the library when reduced motion is enabled in Windows or the app.
- The Windows app, installer, shortcuts, and taskbar use a rounded, letter-free Studio 256 cartridge icon.

## 0.3.9

- The title bar gives the full Studio 256 name room beside Search.
- Fixed a crash when opening hardware details and corrected the labels for Windows storage devices.
- Settings, System, and navigation buttons use dark recessed surfaces. Removed decorative glow effects from the library and Big Picture.
- Windows shortcuts and existing taskbar pins use the Studio 256 cartridge icon.

## 0.3.8

- Renamed the app to **Studio 256 Game Launcher** and added the Studio 256 cartridge icon to the desktop, Big Picture, and Windows installer.

- **Big Picture** is controller-first: **B** focuses the left rail (it pops out); up/down highlight, **A** selects. Library: left/right on the wheel, up opens a folder or game info, down closes a folder. Browse uses a smaller filter list plus an on-screen keyboard.
- Opening Big Picture covers the library first, then the window goes fullscreen.
- Groups in Big Picture use the same fanned cover stack as the desktop library. Opening a group slides covers out of the fan; closing slides them back in, then the rest of the library slides back onto the wheel.
- Grouped covers keep that group’s accent border on the desktop grid and in Big Picture, including stacked covers while the group is closed.
- System power actions (sleep, lock, restart, shut down) ask for confirmation; Cancel is the default.
- Files in Big Picture: left/right move place chips or the file list, up/down moves between those rows, A / Enter selects. Controller B / LB / RB still work; extra keyboard shortcuts are off on that screen.
- Only one launcher instance is allowed; a second start focuses the existing window (including when it is in the tray).
- Optional **IGDB** covers and metadata via Twitch Client ID + Secret (Settings → Covers). Identifies the actual game by Steam ID or name — not Discord’s `.exe` matching.
