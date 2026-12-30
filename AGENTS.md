# AGENTS.md

## Build

```shell
pnpm i && make           # build both MV & MZ with the Vue production build
pnpm run fetch:games     # download cached real MV/MZ test games into git-ignored mv/ and mz/
make mv                  # build only MV
make mz                  # build only MZ
make dev                 # build both with the Vue dev build (warnings + Devtools)
make prod                # switch back to the Vue production build and rebuild
make check               # lint + format check + unit tests + typecheck (no game required)
pnpm run build:cheat     # transpile cheat-engine/src -> cheat-engine/www/cheat
pnpm preview             # browser UI preview with mock data (no game / NW.js required)
pnpm preview --prod      # same preview against the production build (vendor + app)
make installer           # build the standalone Go installer (Go 1.22+, embeds the production build)
make installer-all       # build the installer for Windows/Linux/macOS (amd64 + arm64)
make test-installer      # run the Go installer unit/integration tests
```

Source lives in `cheat-engine/src/`: TypeScript modules plus Vue 3 single-file components (`.vue`, Options API). `tools/build-cheat.mjs` transpiles `.ts` with esbuild and compiles `.vue` templates with `@vue/compiler-sfc` into `cheat-engine/www/cheat/`, which is what ships. Production builds (`make`) split the graph into `init/import.js`, `init/setup.js`, `init/standalone.js`, `init/map-window.js`, `version.js`, one lazy `chunks/<Panel>.js` per panel (stable filename, no content hash), and a merged `chunks/shared.js`; `dev` / `test` builds keep per-file ESM for debugging, unit-test imports and coverage. Templates are precompiled to render functions, so the runtime-only Vue build is used. Generated `.js` under `cheat-engine/www/cheat/` is git-ignored — edit `src/`, never the build output. `pnpm run typecheck` runs `tsc` (TS 7) plus `vue-tsc` (isolated TypeScript 6 API under `tools/vue-typecheck/`) for `.vue` script/template checks, and the project enables `strictNullChecks`, `strictFunctionTypes`, `strictPropertyInitialization`, `strictBindCallApply`, `useUnknownInCatchVariables`, `noUnusedLocals`, `noUnusedParameters` and `noUncheckedIndexedAccess`; `noImplicitAny` / `noImplicitThis` remain staged for later passes.

Output: `mv-<hash>.zip` and/or `mz-<hash>.zip`. Packing is done by `node tools/pack.mjs <mv|mz> <output.zip>` (fflate); MV archives are prefixed with `www/` (MV game root), MZ archives are not.

The Makefile is cross-platform: it only invokes `node` / `pnpm` / `git` — the former POSIX-only operations (`find` / `printf` / `ln -s` / `rm`) live in `tools/gen-version.mjs`, `tools/link-latest.mjs`, `tools/clean.mjs` and a pure-make recursive wildcard (`rwildcard`). It runs under cmd.exe and POSIX shells alike; only `make`, `node`, `pnpm`, `git` must be on PATH.

Vendor scripts (all available via `pnpm run vendor:*`):

| Command | Output |
|---|---|
| `vendor:shiki` | `cheat-engine/www/cheat/libs/shiki.bundle.mjs` (minified production bundle) |
| `vendor:shiki:dev` | same file but unminified with inline sourcemap (for debugging) |
| `vendor:vuetify` | `cheat-engine/www/cheat/libs/vuetify.js` (minified production bundle) |
| `vendor:vuetify:dev` | same file but unminified (readable Vuetify stack traces, for debugging) |
| `vendor:vue` | `cheat-engine/www/cheat/libs/vue.js` (runtime-only production build `vue.runtime.esm-browser.prod.js`) |
| `vendor:vue:dev` | same file but runtime-only development build (warnings + Vue Devtools, for debugging) |
| `vendor:assets` | `css/vuetify.css`, `css/materialdesignicons.css`, `fonts/*` (copied from npm packages; prod = minified `*.min.css` + no sourceMappingURL, `vendor:assets:dev` = unminified; MDI CSS/font are subset to the icons used by the source) |
| `vendor:libs` | combo script: runs `vendor:vuetify` + `vendor:vue` + `vendor:assets` (does **not** include shiki) |

`vendor:shiki` is auto-triggered by Makefile dependency. `make vendor` runs all four.


## Test

```shell
pnpm test           # headless MV + MZ + packaging (regenerates missing vendor artifacts)
pnpm test:mv        # MV only
pnpm test:mz        # MZ only
pnpm test:unit      # node --test pure-logic unit tests (no game / nwjs required; regenerates missing vendor artifacts)
pnpm test:fuzz      # deterministic seeded fuzz/property tests (FUZZ_SEED / FUZZ_ITERS override defaults)
pnpm test:coverage  # coverage report (Node.js >= 22.8)
pnpm test:coverage:check # coverage thresholds used by CI
pnpm test:packaging # archive structure test (run `make` first for vendor files)
pnpm test:perf      # real-browser UI performance budgets (Chromium / Chrome required)
pnpm test:perf:js   # pure JS logic perf benchmarks (no browser required)
pnpm run typecheck  # tsc + vue-tsc (strictNullChecks and most strict flags enabled)
```

Browser performance tests drive the real `preview/` UI in headless Chromium: every navigation panel (cold/warm open), DOM interactions across search, pagination, sorting/filtering, database draft flows, message-log virtual scrolling and polling, map-event/event-analyzer browsing, global-variable deep search, snapshot diffs, feature finder, and dialogs, plus a full navigation stress cycle for DOM / JS Heap growth. Results include `PerformanceObserver` long-task and CDP `Performance` metrics (layout/style recalc, script/task time, heap). File-backed save backups are covered by the NW.js e2e suite because the browser preview has no filesystem. Set `CHROME_PATH` if Chrome is not auto-discovered; `PERF_SAMPLES` and `PERF_BUDGET_SCALE` tune sampling and budgets. `pnpm test:perf:compare` compares the current worktree against a baseline git ref; `pnpm test:perf:js` and `pnpm test:perf:compare:js` keep the legacy pure-JS logic benchmarks.

The e2e suite expects test games at `mv/` (with `www/index.html`) and `mz/` (with `index.html`) in the repo root, and `nwjs-sdk` installed (`NWJS_PATH` overrides discovery). `pnpm run fetch:games` downloads pinned real games (GameDev: The Beginning for MV, Hitori for MZ) into those git-ignored paths and caches archives under `.cache/test-games/`; CI downloads them fresh on each run. It runs nw.js with `show: false` and SwiftShader WebGL by default, drives the game through CDP, and restores the settings directory (`www/cheat-settings/` for MV, `cheat-settings/` for MZ) plus `save/global.*` afterwards. Node.js >= 22 is required for the built-in `WebSocket`. `pnpm test` builds the per-file `test` bundle for the e2e suite because its specs import internal modules directly, then rebuilds the production bundle before the packaging tests.

Code style: `pnpm run lint` (ESLint flat config), `pnpm run format` (Prettier), `pnpm run format:check` (CI). `no-undef` is disabled for RPG Maker sources because the engine injects globals at runtime; do not list every `$gameXxx` symbol by hand.

## Structure

| Path | Purpose |
|---|---|
| `cheat-engine/src/` | Cheat UI source: TypeScript + Vue 3 single-file components (Options API). |
| `cheat-engine/src/components/` | Shared SFC components (`SearchField`, `RefreshButton`, `PaginationFooter`, `PageJump`, ...) |
| `cheat-engine/src/panels/` | SFC panels; templates are compiled at build time, styles stay in `css/main.css`. |
| `cheat-engine/www/cheat/` | Build output from `src/` (generated) plus committed static assets (html/css/fonts). |
| `cheat-engine/src/js/actor/` | Actor / party / equipment pure helpers |
| `cheat-engine/src/js/SettingsPath.ts` | MV/MZ settings directory + legacy migration |
| `cheat-engine/src/js/LockService.ts` | Global switch/variable lock service (independent of panel lifetime) |
| `cheat-engine/src/js/AtomicFile.ts` | Atomic JSON/text file writes (temp file + `fsync` + rename, stale `.tmp` cleanup) |
| `cheat-engine/src/js/GameState.ts` | Game-data readiness checks for panels and shortcuts |
| `cheat-engine/src/js/PaginationHelper.ts` | Shared pagination math (including the `All` option) |
| `cheat-engine/src/js/TablePanelMixin.ts` | Shared search / pagination / panel-state mixin for table panels (`panelStateExtraKeys`) |
| `cheat-engine/src/js/LockTableMixin.ts` | Shared switch/variable table logic: rows, locking, persisted lock map |
| `cheat-engine/src/js/SearchFilter.ts` | Shared keyword matching (`matchesKeyword`, `filterByKeyword`) |
| `cheat-engine/src/js/strings.ts` | Shared UI copy (`t("common.search")`, nav names, ...) |
| `cheat-engine/src/js/ClickGuard.ts` | Ignore game input when clicking cheat UI / overlays |
| `cheat-engine/src/js/WindowRole.ts` | Detect child cheat windows (popout / map window) so they skip engine patches |
| `cheat-engine/src/js/EngineBridge.ts` | Named, primitive-only action bridge: child windows delegate engine changes to the game window |
| `cheat-engine/src/js/CrossWindowState.ts` | Source-tagged settings-changed broadcast between the game window and child cheat windows |
| `cheat-engine/src/js/EngineStateSync.ts` | Runtime feature state snapshot/hydration for popout panels (god mode, one-hit kill, ...) |
| `cheat-engine/www/_cheat_initialize/mv/` | MV-specific `main.js` replacement |
| `cheat-engine/www/_cheat_initialize/mz/` | MZ-specific `main.js` replacement |
| `installer/` | Standalone Go installer: game detection, idempotent `main.js` injection, embedded payload extraction, status / restore / uninstall commands |
| `installer/internal/game/` | Locates the MV/MZ web root and detects the engine |
| `installer/internal/patch/` | Backs up and injects the cheat loader into `main.js` |
| `installer/internal/backup/` | Versioned original-game and plugin-version backups (`<WebRoot>/cheat-installer-backups/`), SHA-256 verification, restore/prune helpers |
| `installer/assets/payload.zip` | Generated production `cheat/` payload (git-ignored; built by `tools/build-installer.mjs`) |
| `tools/pack-lib.mjs` | Shared directory walker for `pack.mjs` and `build-installer.mjs` |
| `tools/build-installer.mjs` | Builds the payload zip and compiles the Go installer |
| `tools/` | Vendor build scripts (`build-shiki.mjs`, `copy-vue.mjs`, ...), `build-cheat.mjs` (TS/Vue → runtime JS), `pack.mjs` (zip packaging), `Makefile` helpers (`gen-version.mjs`, `link-latest.mjs`, `clean.mjs`)|
| `tools/vue-typecheck/` | Isolated `vue-tsc` + TypeScript 6 API workspace for `.vue` script/template type checking |
| `tools/preview-server.mjs` | Zero-dependency static server for `pnpm preview` (`tools/preview.mjs` selects dev/prod build) |
| `preview/` | Browser UI preview page + mock RPG Maker data; not included in MV/MZ zips |
| `tests/` | Headless MV/MZ tests (`tests/run.mjs`, `tests/lib/nw.mjs`, `tests/specs/*`) |
| `tests/unit/` | `node --test` unit tests for pure helpers, settings migration, and classic-script bootstrap logic (`import-bootstrap.test.mjs` runs `init/import.js` in `node:vm`) (CI) |
| `tests/fuzz/` | Seeded property / mutation fuzz tests driven by `harness.mjs`; failures save a reproducible case under `.cache/fuzz-failures/` (CI) |
| `CHANGELOG.md` | Semver release history; bump together with `package.json` |

The cheat replaces the game's `main.js` with a version that loads `cheat/init/import.js` → `cheat/init/setup.js` (ES module) → mounts Vue 3 `MainComponent`. The standalone Go installer instead injects a loader snippet into the existing `main.js`, backs the original up as `main.js.cheat-backup`, and skips files that already contain the cheat entry.

Cheat-owned persistent settings live under the game's web root:
- MV: `www/cheat-settings/` (`shortcuts.json`, `gameSpeed.json`, `speed.json`, `kv-storage.json`, `locale.json`, `panel-state.json`, `map-event.json`, `map-layers.json`, `map-minimap.json`, `message-log.json`, `switch-locks.json`, `variable-locks.json`, `save-backups/`).
- MZ: `cheat-settings/` at the game root (same files). An existing legacy `www/cheat-settings/` is migrated once on load; the migration merges missing files and can resume after an interrupted copy.
- Paths are resolved against `nw.App.startPath` (fallback `process.cwd()`), not the launcher's working directory.
- `map-event.json` stores the map-event panel display settings. NW.js never uses `localStorage` for settings: all games share the same NW.js user data directory, so `localStorage` would leak settings across games. Use `SettingsPath` / `KeyValueStorage` instead.
- Corrupt settings JSON is renamed to `<file>.corrupt-<timestamp>` before a fresh file is written.

New features that need on-disk state should use `cheat/js/SettingsPath.js` instead of hardcoding a path.

## UI style

- Form controls (`v-text-field` / `v-select` / `v-autocomplete` / `v-textarea`) get their look from the Vuetify defaults in `cheat/init/setup.js`: solo variant, `grey-darken-3` background and compact density. `css/main.css` fixes the shared field size at 32px (10px label + 12px value) and the tab density stays compact. Do not repeat `variant` / `density` / `bg-color` in panel templates; add a component-level default only when a whole new control class needs different styling.
- Compact filter/setting toggles use `v-checkbox` (`density="compact"`, `hide-details`), so their labels stay narrow in toolbars and table headers. The Switch table rows and the Game Options behavior list keep `v-switch` as a clearer on/off control.
- Buttons default to `size="small"`; inline table actions use `size="x-small"`. Section cards use `variant="tonal"` with the same `mb-2` / `pa-2` spacing.
- The pagination footer owns the shared page-size / page-jump sizing (`page-size-select`, `page-jump-input` in `css/main.css`). Keep new table pagination on `PaginationFooter` instead of hand-rolling controls.

## CI

GitHub Actions on push to `main` or `vue-3` and on `pull_request` (paths: `cheat-engine/**`, `tools/**`, `tests/**`, `installer/**`, `types/**`, `preview/**`, `Makefile`, `.github/workflows/**`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.editorconfig`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.json`, `tsconfig.vue.json`), plus manual `workflow_dispatch`. Runs `lint`, `format:check`, `test:unit`, `test:fuzz`, `typecheck`, `make`, then `test:packaging`, and uploads both `.zip` archives as a zip artifact. It also runs the browser-based `test:perf` budget suite with a 1.5× CI allowance, and an MV / MZ e2e matrix that downloads the real test games and NW.js SDK fresh on every run; `.github/workflows/perf-browser.yml` is manual-only (`workflow_dispatch`) and does not run on a schedule.
