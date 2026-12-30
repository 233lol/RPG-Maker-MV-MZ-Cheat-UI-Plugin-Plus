# RPG Maker MV / MZ Cheat UI Plugin Plus

[简体中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

A modern, fully offline in-game cheat and debugging UI plugin for **RPG Maker MV / MZ**. Rebuilt from
[Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin),
[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin) and
[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin).

The UI has been migrated to **Vue 3 + Vuetify 4**, and the entire source code is now **TypeScript + Vue single-file
components** (Options API). It adds a one-click Go installer, map event visualization, an event analyzer, snapshot
comparison, a save time machine, a message log, a watch overlay, and many other features. The UI supports Simplified
Chinese, English, Japanese, and Korean, and works completely offline.

![General panel](assets/screenshot-general.png)

## Table of Contents

- [Highlights](#highlights)
- [Feature Overview](#feature-overview)
- [Screenshots](#screenshots)
- [Installation](#installation)
- [Getting Started & Shortcuts](#getting-started--shortcuts)
- [Core Modules](#core-modules)
- [Browser UI Preview](#browser-ui-preview)
- [Building](#building)
- [Testing](#testing)
- [Project Structure](#project-structure)
- [Settings & Data Directory](#settings--data-directory)
- [How It Works](#how-it-works)
- [Troubleshooting](#troubleshooting)
- [Versioning & Releases](#versioning--releases)
- [License & Credits](#license--credits)

## Highlights

- **Modern source**: TypeScript + Vue 3 single-file components + Vuetify 4. Templates are compiled to render
  functions at build time, using the runtime-only Vue build, with strict type checking via `tsc` + `vue-tsc`.
- **Two installation methods**: An unzip-and-play MV / MZ archive, or a one-click Go installer that auto-detects the
  engine and injects a loader into the existing `main.js`. Re-running the installer upgrades cleanly without breaking
  other plugins' changes to `main.js`.
- **Complete actor and database editors**: Edit actors, party, items, weapons, armors, skills, enemies, troops,
  classes, switches, and variables; with drafts, type filters, favorites, locking, icons / walking sprites / profile
  previews, and hover detail cards.
- **Map events and event analysis**: Real tileset map rendering with zoom, follow, layers, a floating minimap, real
  walking sprites, an event browser, an event analyzer, and full-map search.
- **Save protection**: The save time machine automatically takes snapshots, supports rollback / restore to another
  slot / import & export; snapshot comparison diffs game state; all settings and data use atomic writes and preserve
  corrupted files.
- **Global variables and debug tools**: Browse and edit game / plugin JS globals in a folder tree, with JSON editing,
  favorites, undo, event command trees, a debug REPL, and DevTools.
- **Watch and in-game overlay**: Add switches, variables, events, actors, battle stats, items, and statistics from any
  panel to the watch list; after closing the cheat window, the floating overlay stays visible over the game.
- **UI and localization**: Draggable / resizable / idle-fading main window, popout windows, feature finder (Ctrl+P),
  portable settings backup, persistent panel state, and Simplified Chinese / English / Japanese / Korean UI.

## Feature Overview

| Group | Panels | Main capabilities |
| --- | --- | --- |
| General | General | No-clip, party god mode, mouse-click teleport / movement, gold and gold lock, move speed / fixed speed / force lock, game speed (all scenes / in battle / hold Ctrl for temporary boost), quick actions, debug REPL, event inspector, debug menu, DevTools, popout window |
| Battle & Actors | Battle | Disable random encounters, one-hit kill, freeze encounter counter, set encounter steps, encounter / victory / defeat / escape / abort; batch or per-row HP / MP / TP editing and locking for enemies and party; add / remove party states; edit party TP |
| Battle & Actors | Game Stats | View and edit playtime, steps, gold, save / battle / victory / escape counts; show current map, coordinates, party size, engine; reset stats |
| Battle & Actors | Level / Stats | Edit identity, class, level, EXP, eight parameters, equipment, skills, states, stat buffs / debuffs (level and turns), and skill type enable / seal per actor; invincibility mode, class change keeping level, class skill preview |
| Battle & Actors | Party | Manage party members and battle order, add / remove members, toggle battle members; click an actor to open the editor |
| Battle & Actors | Actors | Browse all actors in the database (including non-party members), search / filter (all / party / other), edit equipment, skills, and states, and add actors to the party |
| Items & Skills | Item / Weapon / Armor / Skill | Edit held quantities / ownership, quantity locking, filter by native type, favorites and favorites filter, hide IDs / icons; add, remove, and adjust skills |
| Database | Enemy / Troop & Battle / Item / Weapon / Armor / Skill / Class / State DB | Draft editing, apply, discard, reset, search, and multi-column lists; items, weapons, and armors include type, price, consumable, usage, damage, effects, traits, and stat bonus editing; icon / enemy picture previews, hover detail cards, TCG info cards; the troop panel can start original / custom battles and summon reinforcements during battle |
| Variables & Switches | Variable / Switch | Search (space-separated keywords), lock / unlock, preview and filter, favorites, hide IDs, batch actions, pagination and large-table optimization |
| Variables & Switches | Global Variables | Folder-tree browsing for `$dataXxx`, game globals, and plugin globals; enter nested objects, edit numbers / strings / booleans, JSON-edit arrays and objects, add / delete properties, search the current level or recurse deeply, favorite by full path, undo the last 50 edits |
| Maps & Events | Map Events | Real tileset map / radar view, zoom / pan / follow / full map, layer toggles (including impassable tiles, save points, real walking sprites), floating minimap (Alt+N), event browser (search / filter / sort / two-way sync), standalone map window, A-D self switches, common events, force-trigger current event, erase / restore, move event, stand next to event |
| Maps & Events | Teleport / Saved Locations | Pick a map and preview coordinates, "Map center" button, explicit teleport; save / manage locations and shortcuts; click a minimap cell to select, double-click to teleport |
| Maps & Events | Event Analyzer | Locate events in facing / nearby / browse modes; view trigger, page conditions, current switch / variable values, and an expandable command tree (common event recursion and loop markers); execute from a single command, add to watch; full-map search for dialogue / choices / scripts / comments / plugin commands / event names |
| Saves & Safety | Saved Locations / Save Slots / Save Time Machine | View each save slot's map / playtime / save time / size, load or overwrite directly; automatic save snapshots, restore to original / other slot, import & export, clear |
| Saves & Safety | Snapshot Comparison | Record variables, switches, events, self switches, actors, enemies, party, position, screen, plugin values, and items; compare with the current game or another snapshot, grouped into added / removed / changed; rename / edit notes, swap, overview |
| Logs & Tools | Message Log | Capture the last 1000 dialogue entries (speaker, face / portrait, map, time, choices), search, export text, clear, adjust font and size; optional disk history with retention and clear rules |
| Logs & Tools | Watch / Utility | Add watch items from any panel, aliases, ordering, jump back to the source panel, in-game overlay (draggable / collapsible / adjustable opacity); utility panel manages pictures, screen effects, audio, and the game timer (freeze / close) |
| Settings | Game Options / Appearance / Shortcuts / About | Change and pin always dash / command remember / volumes / MZ touch UI; theme, color style, accent color, opacity, sidebar, UI language; grouped shortcut editor; version / engine / scene / map / runtime info and copyable diagnostics; portable settings export / import |

## Screenshots

> All screenshots below are taken from the browser UI preview (`pnpm preview`) with mock data; the window is the real
> cheat UI component.

| General | Battle |
| --- | --- |
| ![General panel](assets/screenshot-general.png) | ![Battle panel](assets/screenshot-battle.png) |

| Level / Stats | Enemy Database |
| --- | --- |
| ![Level / Stats panel](assets/screenshot-stats.png) | ![Enemy database](assets/screenshot-database.png) |

| Map Events | Global Variables |
| --- | --- |
| ![Map event panel](assets/screenshot-map-event.png) | ![Global variable panel](assets/screenshot-global-variable.png) |

| Game Stats | Utility |
| --- | --- |
| ![Game stats panel](assets/screenshot-game-system.png) | ![Utility panel](assets/screenshot-utility.png) |

| Game Options | Appearance |
| --- | --- |
| ![Game options panel](assets/screenshot-game-options.png) | ![Appearance panel](assets/screenshot-appearance.png) |

## Installation

Choose either method. Both eventually load `cheat/init/import.js`.

### Method 1: Archive

1. Download `mv-*.zip` or `mz-*.zip` (or `mv-latest.zip` / `mz-latest.zip`).
2. Extract and overwrite directly into the game root directory (the folder containing `Game.exe`).

| Archive | Top-level folders | Extraction result |
| --- | --- | --- |
| `mv-*.zip` | `www/cheat/`, `www/js/main.js` | MV files go into `www/` automatically |
| `mz-*.zip` | `cheat/`, `js/main.js` | MZ files go directly into the game root |

The archive method replaces the game's original `main.js`; keep a backup before upgrading if you want to uninstall.

**MZ + FOSSIL**: [FOSSIL](https://github.com/FossilMZ/fossil-MV-MZ) games launch through `FOSSILindex.html` without
running `js/main.js`. Add this line to both `index.html` and any existing `FOSSILindex.html` in the game root, before the
game's startup `<script>`:

```html
<script type="text/javascript" src="cheat/init/import.js"></script>
```

### Method 2: Go One-Click Installer

Running `make installer` builds `cheat-installer` (or `cheat-installer.exe` on Windows) for the current platform with
the current production `cheat/` files embedded. Put it in the game root (the folder containing `Game.exe`) and
double-click it — no manual extraction or directory selection needed:

- Automatically locates `index.html` + `js/main.js` (root or `www/`, also honors `package.json`'s `main`), then detects MV
  or MZ via `js/rmmz_core.js` / `js/rpg_core.js`.
- Copies the embedded `cheat/` into the web root.
- **Modifies instead of replacing** `js/main.js`: injects a loader for `cheat/init/import.js` at the end of the file;
  for MZ, also injects error isolation before `main.run()` so a cheat module failure never blocks game startup.
- For MZ, inserts the entry tag into both `index.html` and any existing `FOSSILindex.html`, compatible with FOSSIL
  regenerating the entry page.
- Before the first modification, backs up each original file as `<file>.cheat-backup` (`js/main.js`, `index.html`,
  `FOSSILindex.html` each get their own backup; existing backups are never overwritten).
- If an entry file already contains the cheat loader (including files wholesale-replaced by an older archive), skips the
  modification and only updates `cheat/`. You can simply re-run the installer to upgrade.
- Uses the executable's directory by default; also supports `-path <dir>`, `-engine mv|mz`, `-no-pause`, `--version`.

`make installer-all` produces all of the following:

| Artifact | Platform |
| --- | --- |
| `cheat-installer-windows-amd64.exe` / `cheat-installer-windows-arm64.exe` | Windows x64 / ARM64 |
| `cheat-installer-linux-amd64` / `cheat-installer-linux-arm64` | Linux x64 / ARM64 |
| `cheat-installer-darwin-amd64` / `cheat-installer-darwin-arm64` | macOS Intel / Apple Silicon |

Installers are static binaries built with `CGO_ENABLED=0`; cross-compilation needs no target toolchain. If macOS
blocks an unsigned binary on first run, allow it in System Settings > Privacy & Security, or run
`xattr -d com.apple.quarantine ./cheat-installer-darwin-arm64`.

To restore the original entry files, copy the matching `.cheat-backup` back to its original filename.

### Upgrading

Upgrading from 1.4 or 2.0 works by overwriting / re-running the installer: existing settings, shortcuts, and save
snapshots remain compatible, and legacy settings directories are migrated automatically on first load.

### Using with RPG Maker Online (RMO)

This plugin also works with the browser-based manager [RPG-Maker-Online](https://github.com/233lol/RPG-Maker-Online):

- Start RMO with `-cheat-dir <this repo's cheat-engine/www/cheat folder>` (or set `RMO_CHEAT_DIR`) to serve `/cheat/`
  for every game without touching game directories. Alternatively, copy only the `cheat/` folder into the game's web
  root: RMO detects `cheat/init/import.js` and injects the loader automatically (no `main.js` patch needed).
- RMO's runtime provides the NW.js compatibility layer and virtual file system. Plugin settings, the save time
  machine, and snapshots live under `<webroot>/cheat-settings/`, which RMO mirrors into the game subdomain's browser
  `localStorage` (persists across reloads, but is local to the browser and subject to storage quota).
- Separate cheat/map windows work too; features requiring real NW.js (such as DevTools) degrade gracefully in the browser.

## Getting Started & Shortcuts

Press <kbd>Ctrl</kbd>+<kbd>C</kbd> in-game to open or close the cheat window. Drag the title bar to move, drag edges to
resize, and the geometry is remembered. On open it focuses automatically and blocks game keyboard input so typing
doesn't move the player or open menus. Press <kbd>Esc</kbd> to close. The version and commit are shown near the bottom.
The sidebar can be collapsed / hidden, and the window can be popped out.

Default shortcuts (all can be changed or cleared in Settings > Shortcuts):

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd>+<kbd>C</kbd> | Open / close cheat window |
| <kbd>Ctrl</kbd>+<kbd>P</kbd> | Feature finder (panels / settings / shortcut actions) |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | Save time machine |
| <kbd>Ctrl</kbd>+<kbd>H</kbd> | Message log |
| <kbd>Ctrl</kbd>+<kbd>M</kbd> | Saved locations |
| <kbd>Alt</kbd>+<kbd>N</kbd> | Toggle floating minimap |
| <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>Q</kbd> | Quick save / quick load (slot 1 by default) |
| <kbd>Ctrl</kbd>+<kbd>T</kbd> | Return to title |
| <kbd>Alt</kbd>+<kbd>W</kbd> | Toggle no-clip |
| <kbd>Alt</kbd>+<kbd>M</kbd> | Toggle mouse-click teleport |
| <kbd>Alt</kbd>+<kbd>1</kbd> / <kbd>Alt</kbd>+<kbd>0</kbd> | Enemies to 1 HP / heal enemies |
| <kbd>Alt</kbd>+<kbd>2</kbd> / <kbd>Alt</kbd>+<kbd>9</kbd> | Damage party / heal party |
| <kbd>F12</kbd> | DevTools |

Other notes:

- Navigation is grouped into General, Actors / Items, Database, Saves, and Settings; the Settings and Saves groups are
  collapsed by default and remember their expanded state.
- Searches accept multiple space-separated keywords in any order. Panel search text, filter toggles, page size, page
  number, and the last opened panel are persisted.
- The current panel refreshes automatically after loading a save, starting a new game, battle end, or map change.
- The eye icon on many rows adds the target to the watch list; the feature finder jumps anywhere.
- Switch the UI language in Settings > Appearance (Simplified Chinese / English / Japanese / Korean).

## Core Modules

### Save Time Machine

Default shortcut <kbd>Ctrl</kbd>+<kbd>B</kbd>. Editing saves is risky; this panel is the undo button.

- **Two automatic snapshot triggers**: **after an in-game save** (opt-in, off by default), and **before every restore**
  (always on, unaffected by the toggle). There is no manual "new snapshot" and no note field.
- **Retention**: keep only the latest N snapshots per slot (configurable, default 5).
- **Restore to original slot**: writes a snapshot back to its own slot; before overwriting, it takes a snapshot of the
  overwritten save, so restores themselves can be undone. If that backup fails, the restore aborts instead of
  overwriting without a safety net.
- **Restore to another slot**: copies the snapshot into a different slot without touching the original.
- **Import / Export**: export all snapshots as one JSON file (including data), import on another machine or save slot;
  importing never overwrites existing snapshots. Limits: 64 MB file, 5000 snapshots per import; version mismatch or
  validation failures reject / skip the affected items.
- **Clear**: delete all snapshots.

Each row shows the slot, current-loaded marker, save count, map name, in-save playtime, file size, save time, snapshot
capture time and relative time; restored snapshots show restore counts. Automatic snapshots deduplicate using
`$gameSystem._saveCount` so "one save = at most one snapshot"; the marker resets after new game / load. Failed saves
don't leave snapshots, and hook exceptions only warn, never affecting the game's own save flow. Pre-restore snapshots
are matched precisely by save count: already snapshotted saves aren't duplicated.

Snapshot files use the engine's native encoding (MV: `<id>.rpgsave`, MZ: `<id>.rmmzsave`), so they can be renamed and
dropped back into `save/`. Restores also update the MV `global.rpgsave` / MZ `global.rmmzsave` save index so
"restore to another slot" appears immediately in the game's load list. Restoration writes **disk saves**: if you are
currently playing that slot, save in-game (or switch to another slot and load) before reading, so the change takes
effect.

Data lives in `<settings dir>/save-backups/`:

```
index.json          # snapshot index (metadata); rebuilt from <id>.json if corrupted or missing
<id>.json           # metadata for one snapshot
<id>.rpgsave        # MV snapshot data (JSON + LZString)
<id>.rmmzsave       # MZ snapshot data (pako)
```

Automatic snapshot settings live in `save-backups/config.json` (defaults):

```json
{ "autoOnSave": false, "autoSaveInterval": 1, "autoKeep": 5 }
```

`autoSaveInterval` means "snapshot when the save count is a multiple of N"; N=1 snapshots every save.

### Snapshot Comparison

Record a snapshot of the current game state anytime, then compare it with the current game or another snapshot. Up to
30 snapshots are kept, each in its own file under `cheat-settings/snapshots/`. Compared groups include:

- Variables, switches, map events and self switches;
- Actors (class, nickname, enhancements, per-slot equipment, image names, plugin fields), party system, position and
  vehicles;
- Enemies in battle (if the two sides are not in the same battle, only a notice is shown and enemies are skipped);
- Screen (weather / timer / pictures), plugin values, and items.

Results are grouped into added / removed / changed with totals at the top, and an Overview tab summarizing counts and
the first three changes per group. Switches / system switches / timers render as On / Off, and gold includes the
currency unit. Supports editing names and notes, swapping sides, one-click compare with the current game, and a
snapshot shortcut. Each group shows at most 200 changes plus the remaining count; read failures display a notice.

### Map Events & Event Analyzer

The Map Events panel turns the cheat UI into an interactive map browser:

- **Map view**: real tileset rendering (ground, autotiles, shadows, upper tiles) with drag zoom, pan, follow player,
  full map, explicit teleport, and map size options; falls back to a radar grid when assets are unavailable. Layers
  independently toggle grid, shadows, impassable tiles, save points, and real walking sprites.
- **Floating minimap**: configurable corner, follow / full map, opacity, markers, and walking sprites; drag the top
  handle or use arrow keys to fine-tune its position (Shift accelerates), saved to `map-minimap.json`. Click a cell to
  select and save a location, double-click empty ground to move the player, click event / actor markers to open panels.
- **Event browser**: search by name / ID / coordinates, filter by type / state, sort by ID / distance / name; inspect
  active page, trigger, priority, move type, walking sprite, notes, command count, first text, A-D self switches, page
  conditions, page preview, and force page switching. Erase / restore events, move events to a cell, stand next to an
  event, refresh event pages, run common events, force-trigger current events; list and map markers stay in sync.
- **Standalone map window**: shows only the Map Events panel, resizable and refreshed live.

The Event Analyzer locates map events, common events, and troop events in Facing / Nearby / Browse modes, showing the
trigger, page conditions, current switch / variable values, command tree (with common event recursion and loop
markers), references, and watch; it can execute from a single command. The new Full-map Search scans all maps, common
events, and troop events by dialogue / choices, script / comments, plugin commands, or event name, with progress, stop,
and paginated results; clicking a result jumps to the event page.

### Global Variables

Browse RPG Maker and third-party plugin JS globals (such as `$dataSystem`, `$gameParty`, plugin globals) as a folder
tree, automatically filtering out functions / methods. Enter nested objects / arrays (search clears when entering a
level so inner variables aren't hidden), edit numbers / strings / booleans directly, JSON-edit arrays and objects, add
or delete properties; search the current level or recurse deeply, favorite variables by full path, and undo the last
50 edits.

### Watch & In-Game Overlay

Switches, variables, event analyzer, actor stats, battle HP·MP·TP, items, weapons, armors, global variables, game stats,
and party panels all have an eye icon to add entries to the watch list. The Watch panel supports search, aliases,
ordering, and jumping back to the source panel; values are read live from the current game.

With the in-game overlay enabled, the overlay stays in the top-left corner even after closing the cheat window. It
supports dragging / arrow-key nudging, collapsing, clicking rows to open the Watch panel, opacity adjustment, and
"allow clicks" (click-through when disabled). Position and interaction settings are stored in `watcher.json`.

### Portable Settings Backup

In Settings > Game Options you can export / import appearance, shortcuts, and game options explicitly changed in that
panel. Import shows validation errors, warnings, and a per-item change preview, and lets you choose which groups to
apply. It excludes saves, locks / favorites, the watch list, and map saved locations.

### Pinning Game Options

Always dash, command remember, volume levels, and MZ touch UI options changed in the cheat panel can be pinned
individually ("pin on startup"); the plugin writes them back on every launch. Each item can be unpinned separately.

### Data Protection & Self-Healing

- Settings and snapshots use atomic writes (temp file + `fsync` + rename); MZ save restores use synchronous atomic
  writes too.
- Corrupted JSON is saved as `<file>.corrupt-<timestamp>` before writing a fresh file — it is never overwritten in place.
- If `index.json` is corrupted or missing, the snapshot index is rebuilt from `<id>.json` metadata; on a mid-import
  failure, already-written items are still indexed.
- Atomic writes clean up stale `.tmp` files older than a day.
- Missing `param` fields in legacy `shortcuts.json` are filled automatically; unserializable key codes are rejected.
- Variable locks use `structuredClone` to preserve `Date` / `Map` / `Set` values.
- Under NW.js, settings always write files in the game directory rather than shared `localStorage`; only browser mode
  falls back to `localStorage` keys isolated by settings file path.

## Browser UI Preview

If you don't have a test game or don't want to install NW.js, you can inspect the full UI in a normal browser:

```shell
pnpm preview          # dev build preview (default); http://127.0.0.1:8080/preview/
pnpm preview --prod   # production build preview (vendor + app match make)
pnpm preview --port 9000
pnpm preview --port 9000 --host 0.0.0.0   # access from other LAN devices
```

- `pnpm preview` regenerates Vue / Vuetify / Shiki / CSS and the app code for the chosen mode; `--prod` matches the
  production build, and `pnpm preview:prod` is also available.
- Uses `preview/mock-game.js` demo data (actors / items / events / switches & variables / images / timer, etc.) and the
  real `cheat/init/setup.js` to mount the cheat UI; the top toolbar switches panels and UI language.
- **For visual inspection only, not a functional test**: save slots / time machine need NW.js file access and show a
  notice; maps fall back to the radar view without tileset assets; the message log starts empty.
- Settings use the preview page's own `localStorage` and don't affect real games; `preview/` is not included in the
  MV / MZ archives.
- A built-in diagnostics bar at the bottom shows URL, viewport, window geometry, computed styles, and recent errors when
  the UI fails to mount / is invisible / errors, with one-click copy; append `?debug=1` to force it open.
- The preview must be served over HTTP (ES Module restrictions); don't open `preview/index.html` directly. If the UI
  is blank or elements disappear, disable translation / ad-blocking extensions and reload.

## Building

### Prerequisites

- [Node.js](https://nodejs.org/) >= 22 (builds and headless tests; test scripts use the built-in `WebSocket`)
- [pnpm](https://pnpm.io/)
- GNU Make (on Windows: `winget install GnuWin32.Make`, `choco install make`, or `scoop install make`)
- [Go](https://go.dev/) >= 1.22 (only for building the Go installer)

Build scripts don't depend on POSIX shell tools (`find` / `ln` / `printf` / `rm` are replaced by `tools/*.mjs`), so
`make` works directly on Windows / macOS / Linux without Git Bash or WSL.

### Common Commands

```shell
# Install dependencies and package MV + MZ
pnpm i && make

make mv                 # package MV only
make mz                 # package MZ only
make dev                # package with the Vue dev build (warnings + Devtools)
make prod               # switch back to Vue production build and rebuild
make installer          # build the Go installer for the current platform
make installer-all      # build Windows / Linux / macOS (amd64 + arm64) installers
make test-installer     # run installer tests only
make clean              # clean build outputs
make check              # lint + format:check + test:unit + typecheck
```

Every `make` / `make mv` / `make mz` forces the Vue production build, even after `make dev`, so dev builds never leak
into release archives.

### Development Checks

```shell
pnpm run lint             # ESLint
pnpm run format           # Prettier auto-format
pnpm run format:check     # format check only (CI)
pnpm run typecheck        # tsc (.ts) + vue-tsc (.vue) + strict type checking
pnpm run build:cheat      # transpile src, split per-panel chunks, merge shared modules
pnpm run test:unit        # node --test unit tests (no game / nwjs-sdk required)
pnpm run test:coverage    # coverage report (Node.js >= 22.8)
pnpm run test:coverage:check # coverage thresholds (CI)
pnpm run test:packaging   # archive structure test; run make first for vendor files
```

Vue components use single-file components (`.vue`, Options API): `<template>` compiles to render functions at build
time via `@vue/compiler-sfc`, styles stay in `css/main.css`. `.vue` scripts and templates are checked by `vue-tsc`
(isolated TypeScript 6 API in `tools/vue-typecheck/`). Enabled flags include `strictNullChecks` /
`strictFunctionTypes` / `strictPropertyInitialization` / `strictBindCallApply` / `useUnknownInCatchVariables` /
`noUnusedLocals` / `noUnusedParameters` / `noUncheckedIndexedAccess`; `noImplicitAny` / `noImplicitThis` are being
rolled out per directory. Style configs live in `.editorconfig`, `.prettierrc.json`, and `eslint.config.mjs`.

Shared UI copy lives in `cheat-engine/src/js/strings.ts` and `locales/`, accessed with `t("common.search")`.

### Vendor Builds

| Command | Output | Description |
| --- | --- | --- |
| `pnpm run vendor:shiki` | `cheat/libs/shiki.bundle.mjs` | Shiki syntax highlighting (esbuild, minified production) |
| `pnpm run vendor:shiki:dev` | same | Unminified + inline sourcemap |
| `pnpm run vendor:vuetify` | `cheat/libs/vuetify.js` | Vuetify 4 ESM (minified production) |
| `pnpm run vendor:vuetify:dev` | same | Unminified (readable stack traces) |
| `pnpm run vendor:vue` | `cheat/libs/vue.js` | runtime-only production build (SFC templates precompiled) |
| `pnpm run vendor:vue:dev` | same | runtime-only dev build (warnings + Devtools) |
| `pnpm run vendor:assets` | `css/vuetify.css`, `css/materialdesignicons.css`, `fonts/*` | Copy CSS and fonts from npm packages (icons subset by usage) |
| `pnpm run vendor:libs` | - | Runs `vendor:vuetify` + `vendor:vue` + `vendor:assets` |

`make vendor` builds all vendor files; the Makefile triggers it automatically through dependencies. Vendor files under
`libs/`, `css/`, `fonts/` are not tracked by git; `pnpm i && make` on a fresh clone fills them in.

### Build Artifacts & Archive Structure

Build outputs in the repo root:

- `mv-<commit-hash>.zip` / `mz-<commit-hash>.zip`
- `mv-latest.zip` / `mz-latest.zip` (symlink to the latest build; copies automatically when symlinks aren't permitted
  on Windows)
- Go installer artifacts (`make installer*`)

Archives are packed by `tools/pack.mjs`. MV archives are prefixed with `www/` (the MV game root); MZ archives are not.

## Testing

### Unit Tests & Type Checking

```shell
pnpm run test:unit            # node --test unit tests
pnpm run test:coverage:check  # unit tests + coverage thresholds (CI)
pnpm run typecheck            # tsc + vue-tsc
```

Unit tests cover pure functions, settings migration, i18n guards, panel render smoke tests, save snapshots, map events,
global variables, item locks, shortcut edge cases, window geometry, and more. `tests/unit/import-bootstrap.test.mjs`
runs the classic `init/import.js` in `node:vm`, covering low-version NW.js warnings, ResizeObserver loop error filtering,
and duplicate-load protection. There is also a regression test ensuring the Map Events panel only writes its settings
file and never touches `localStorage`.

### Headless End-to-End Tests (NW.js)

Test games are never committed to the repository. After installing dependencies and `nwjs-sdk`, you can fetch two pinned free test games into the git-ignored `mv/` and `mz/` directories at the repo root:

```shell
pnpm run fetch:games         # MV: GameDev: The Beginning (pinned commit, sparse checkout) + MZ: Hitori (SHA-256 verified)
pnpm run fetch:games:hp-bar  # optional smaller MV smoke game HP Bar (overwrites mv/)
HTTPS_PROXY=http://127.0.0.1:7890 pnpm run fetch:games  # when a local proxy is needed
```

Downloads are cached in `.cache/test-games/`, so local runs download once and reuse it; CI downloads fresh every run. You can also place games manually:

```
mv/   # MV game, must contain www/index.html
mz/   # MZ game, must contain index.html
```

```shell
pnpm test             # MV + MZ + packaging
pnpm test:mv          # MV only
pnpm test:mz          # MZ only
pnpm test:packaging   # packaging structure only
make test-installer   # Go installer tests
```

GameDev ships many real MV plugins and covers the NW.js bridge, plugin loading, saves and touch / cheat layer; Hitori ships encrypted MZ assets and VisuStella plugins and covers encrypted images / audio and real MZ plugin compatibility. `node tools/fetch-test-games.mjs [all|mv|mz]` also accepts `--mv hp-bar`, `--force`, `--cache <dir>` and `--proxy <url>`.

| Variable | Description |
| --- | --- |
| `NWJS_PATH` | Path to the `nw` executable; defaults to searching scoop / PATH for `nwjs-sdk` |
| `NW_TEST_GPU=1` | Use the real GPU; defaults to SwiftShader software WebGL so MZ runs headless |
| `NWJS_ARGS` | Extra arguments passed to nw.js |
| `NW_TEST_KEEP_PROFILE=1` | Keep the temporary user directory after tests |

Each run syncs the current `cheat-engine/www/cheat` into the test games and replaces `main.js`; settings directories and
`save/global.*` are backed up and restored afterwards, and tests use only free save slots so existing saves aren't
overwritten. Coverage includes startup and UI mounting, every panel, shortcuts, no-clip / speed / game speed / random
encounters / invincibility, gold / level / variables / switches / teleport / map events / game stats, disk persistence,
the save time machine's save / snapshot / restore / copy to another slot / quick load / import-export, database drafts,
message log, event analyzer, real map view / minimap / standalone map window, and many stability regressions.

### Performance Tests

```shell
pnpm run test:perf              # browser UI performance tests (Chromium / Chrome required)
pnpm run test:perf:compare      # compare against a baseline commit (default 4e71ddd^)
pnpm run test:perf:js           # pure JS logic benchmarks (optional, no browser)
pnpm run test:perf:compare:js   # before / after pure JS benchmark comparison
```

Browser performance tests open `preview/` in headless Chromium, scale up the mock data, and exercise navigation, search,
pagination, sorting, filtering, database drafts, the virtual message log, event browser, event analyzer, deep global
variable search, snapshot comparison, feature finder, and dialogs. They measure click-to-Vue-render / layout / next-frame
times, long tasks, layout and style recalc counts, DOM node counts, and check DOM / JS Heap growth across a full
navigation cycle with keep-alive. `CHROME_PATH` selects the browser, `PERF_SAMPLES` sets sample rounds (default 5), and
`PERF_BUDGET_SCALE` relaxes budgets (CI uses 1.5).

## Project Structure

| Path | Purpose |
| --- | --- |
| `cheat-engine/src/` | Cheat UI source: TypeScript + Vue 3 single-file components + Vuetify 4 |
| `cheat-engine/src/panels/` | Feature panels (`.vue` / settings panels `.ts`) |
| `cheat-engine/src/components/` | Shared components (`SearchField`, `RefreshButton`, `PaginationFooter`, `PageJump`, etc.) |
| `cheat-engine/src/js/` | Utilities, Cheat API, settings and state services |
| `cheat-engine/src/js/locales/` | Simplified Chinese / English / Japanese / Korean message tables |
| `cheat-engine/src/js/map/`, `map-event/` | Real map / minimap rendering, markers, event classification, event tools |
| `cheat-engine/src/js/save-backup/` | Save time machine modules (format / codec / index / import-export / settings) |
| `cheat-engine/src/js/snapshot/` | Snapshot capture, storage, and diff calculation |
| `cheat-engine/src/js/global-object/`, `actor/`, `message/`, `event-analyzer/`, `battle/`, `watch/` | Domain logic modules |
| `cheat-engine/src/js/SettingsPath.ts`, `AtomicFile.ts`, `KeyValueStorage.ts` | Settings path migration, atomic file writes, key-value storage |
| `cheat-engine/src/js/LockService.ts`, `PanelState.ts`, `GameDataState.ts` | Lock service, panel state persistence, game data refresh events |
| `cheat-engine/src/js/EngineBridge.ts`, `CrossWindowState.ts`, `EngineStateSync.ts` | Main / popout / child window communication |
| `cheat-engine/src/init/` | Plugin entry and initialization |
| `cheat-engine/www/cheat/` | Build output (generated by `tools/build-cheat.mjs`, git-ignored) + static assets |
| `cheat-engine/www/_cheat_initialize/mv|mz/` | Replacement `main.js` for the archive method |
| `installer/` | Go one-click installer: game detection, idempotent patching, embedded payload extraction |
| `tools/` | Vendor scripts, `build-cheat.mjs`, `pack.mjs`, `build-installer.mjs`, `preview.mjs`, etc. |
| `tools/vue-typecheck/` | Isolated `vue-tsc` + TypeScript 6 API workspace |
| `preview/` | Browser UI preview page and mock game data (not packed into archives) |
| `tests/`, `tests/unit/`, `tests/perf/` | NW.js e2e, unit tests, and performance tests |
| `assets/` | README screenshots |
| `CHANGELOG.md` | Release history |

## Settings & Data Directory

The cheat plugin stores its persistent data under the game root (not the game save directory):

| Engine | Settings directory |
| --- | --- |
| MV | `www/cheat-settings/` |
| MZ | `cheat-settings/` (game root) |

| File | Contents |
| --- | --- |
| `shortcuts.json` | Shortcut bindings and parameters |
| `gameSpeed.json` | Game speed and active scene scope |
| `speed.json` | Move speed / fixed speed |
| `locale.json` | UI language |
| `appearance.json` | Theme, color style, accent color, opacity, sidebar / nav collapsed / idle fade and display options |
| `panel-state.json` | Panel search, filters, pagination, last opened panel, window geometry, expanded groups |
| `game-options-meta.json` / `game-options-pinned.json` | Game options tracked for portable settings and "pin on startup" settings |
| `map-event.json` | Map Events panel view mode, map size, limited view, click teleport, refresh interval, etc. |
| `map-layers.json` | Map layer visibility (grid, shadows, impassable tiles, save points, real walking sprites) |
| `map-minimap.json` | Floating minimap position, range, opacity, and display settings |
| `watcher.json` | Watch list, overlay position, and interaction settings |
| `message-log.json` | Message log history (written only when persistence is enabled in the panel) |
| `switch-locks.json` / `variable-locks.json` | Switch / variable locks |
| `item-locks.json` | Item / weapon / armor quantity locks |
| `kv-storage.json` | Key-value data such as saved teleport locations |
| `save-backups/` | Save time machine snapshots, index, and `config.json` |
| `snapshots/` | Snapshot comparison snapshots (one JSON file per snapshot) |

Notes:

- Paths resolve against `nw.App.startPath` so launchers / shortcuts with different working directories don't write
  outside the game folder.
- Legacy MZ `www/cheat-settings/` is migrated to root `cheat-settings/` on first load, and can resume after interruption.
- Under NW.js all settings write files in the game directory, never `localStorage` — all NW.js games share one user
  data directory, so `localStorage` would leak settings across games.
- Writes use "temp file + `fsync` + rename" atomic writes; corrupted JSON is first saved as `<file>.corrupt-<timestamp>`
  instead of being overwritten.
- Browser mode (without the NW.js filesystem) falls back to `localStorage` with keys isolated by settings file path.

## How It Works

The archive method replaces the game's original `main.js`; the Go installer injects a small loader into the existing
`main.js` instead, preserving other plugins' changes. Both eventually load:

`cheat/init/import.js` → `cheat/init/setup.js` (ES Module) → mount `MainComponent` (Vue 3 app).

Toggle the cheat menu with a button or shortcut. The main window and the standalone map window forward engine actions
through `EngineBridge`, and broadcast settings changes through `CrossWindowState`.

## Troubleshooting

- **Cheat window won't open**: press <kbd>Ctrl</kbd>+<kbd>C</kbd>; if nothing happens, check whether `toggleCheatModal`
  was rebound in the Shortcuts panel, and open DevTools (<kbd>F12</kbd>) to inspect `[cheat plugin]` logs.
- **Settings aren't saved**: make sure the game directory (`nw.App.startPath`) is writable. Read-only locations such as
  Program Files or antivirus locks cause writes to fail; warnings appear as `[cheat plugin]` in the console. Corrupted
  JSON is preserved as `*.corrupt-<timestamp>`.
- **Nothing changed after restoring a save**: restoration writes the disk save. If you're currently playing that slot,
  save in-game once (or switch slots and load) and then load again.
- **MZ restore reports failure**: check that the save directory is writable / files aren't locked. If writing fails,
  the save index is not updated and success is not reported.
- **Shortcuts don't work or conflict**: check duplicate bindings in the Shortcuts panel; first registered wins. Missing
  parameters in old configs are filled automatically, and unserializable keys are ignored.
- **Preview page is blank or elements vanish**: disable translation / ad-blocking extensions and reload, or check the
  diagnostics bar at the bottom, or add `?debug=1` to the URL.

## Versioning & Releases

- `package.json`'s `version` is the single semantic version source (current version `2.1.0`; release dates and history
  are in [`CHANGELOG.md`](CHANGELOG.md)).
- At build time `tools/gen-version.mjs` writes the version and commit into `cheat/version.js` (`RPGSEMVER` /
  `RPGVERSION`), displayed at the bottom-right as `v<version> · <commit>`.
- For each release, update `package.json` and `CHANGELOG.md` together and tag `vX.Y.Z`; archives are still named by
  short commit hash.
- GitHub Actions runs on pushes to `main` / `vue-3` and related `pull_request`s: `lint`, `format:check`,
  `test:coverage:check` (including unit tests), `typecheck`, `make`, and `test:packaging`, then uploads MV / MZ `.zip`
  artifacts. The browser performance budget suite also runs in CI; its standalone workflow is manual-only. CI also runs
  the headless e2e suite in an MV / MZ matrix, downloading the test games and NW.js SDK fresh on every run.

## License & Credits

This project follows the upstream [MIT License](LICENSE). Thanks to
[Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin),
[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin), and
[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin) for their work.
