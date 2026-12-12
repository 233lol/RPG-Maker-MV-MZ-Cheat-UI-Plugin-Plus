# TODO

> 记录尚未处理的问题。已完成的修复见 `git log` / `CHANGELOG.md`。
> 优先级：P1 用户可见或数据风险，P2 性能，P3 可维护性 / 工具链。

## P1 — 正确性 / 用户可见

- [ ] **跨窗口同步其余缓存型设置**
  - `HoldSpeedBoost` / `MouseControls` 的 `enabled` 只在各自窗口模块内存里；一个窗口切换后，另一个窗口的 UI / 行为可能仍是旧值（文件已写入）。
  - `MessageLogPreferences`、`WatchService`、`FavoriteService` 等 `KeyValueStorage` 缓存也有同样问题。
  - `Appearance` / `Locale` 目前按窗口独立，是否需要同步需先确认交互预期。
  - 现有 `CrossWindowState` 只有 `shortcuts` / `locks` / `minimap` / `map-layers` / `engine-state`；建议把上述类型接入 `notifySettingsChanged` + 重新读取。
- [ ] **游戏倍速的跨窗口 UI 同步**：`GeneralPanel` 在 `initializeVariables` 时读 `GameSpeedCheat.getRate()`，游戏窗口改倍速后已打开的 popout 面板不会刷新。
- [ ] **`HoldSpeedBoost.onKeyUp` 未判断 `event.location`**：按住左 Ctrl 加速时，按一下右 Ctrl 再松开会让加速提前结束。
- [ ] **`DatabaseOverrides.install()` 与自动快照 reset 钩子的包装顺序**：`installAutoSnapshotResetHooks` 的「只装一次」标记会被外层 DB 包装绕过，形成 `SB2 → DB → SB1`；功能基本无害，但可收敛成单一包装器。
- [ ] **MZ `updateGlobalInfoAfterRestore` 的 global 索引 fallback**：MZ `DataManager.loadGlobalInfo()` 返回 `undefined`，`|| DataManager._globalInfo` 在没有缓存时仍为 null，当前 fallback 实际不会生效。
- [ ] **`MessageHistory.dispose()` / 窗口关闭时的异步写**：常驻写盘已改异步，`beforeunload` 会同步 flush；若 `dispose` 在异步写进行中被调用，确认不会留下未完成的旧 token 写入（当前 token 只阻止覆盖，不等待完成）。
- [ ] **快照导入长时间持有索引锁**：`importFromJson` 整个循环都在 `withIndexLock` 内，导入大量快照时另一个窗口的自动快照可能等到 `withIndexLock` 超时（2s 忙等）。可考虑先生成唯一 ID / 写 payload，最后再短暂锁索引。
- [ ] **快捷键坏条目的原文件不保留**：单条损坏现在只跳过该条，但下一次写盘会用默认值覆盖原坏条目；如需保留现场，可在首次发现坏条目时备份原 `shortcuts.json`。

## P2 — 性能

- [ ] **索引锁的同步忙等**：`save-backup/store.ts` 的 `withIndexLock` 最多忙等 2s；极端锁竞争 / 长导入时会阻塞主线程。
- [ ] **消息记录仍整份 `JSON.stringify`**：异步写只解决了磁盘 I/O；保留 5000 条时序列化仍在主线程。可考虑增量 / 列式存储或降低默认保留数。
- [ ] **`MessageLogStorage.save` 每次写都 `fs.mkdirSync`**：目录已存在时也有一次系统调用，可缓存目录是否已创建。
- [ ] **雷达 `drawWalkableBoundaries` 仍是逐格 `stroke`**：`drawMapGrid` 的 1px 路径已优化，边界绘制在中型地图上仍可能偏重。
- [ ] **启动期同步读盘**：`shortcuts.json`、`locale.json`、5 个锁定文件、`panel-state.json` 等约 7 次同步读取发生在首帧前；锁定文件可延后到 `mounted` 后。
- [ ] **`SaveBackupPanel` / `SaveSlotPanel` 在语言切换时重建**：即使面板被 keep-alive 隐藏也会触发磁盘读取，可只标记脏、切回时再刷新。
- [ ] **`save-backup` 压缩仍在索引锁内**：`createSnapshot` 的 `writePayload`（MZ pako inflate/deflate）包在锁里，可先生成 id、写 payload，再短暂锁索引。

## P3 — 可维护性 / 工具链

- [ ] **主题色重复定义**：`init/setup.ts` 的 `cheatThemes` 与 `js/Appearance.ts` 的 `CURRENT_THEME_COLORS` / `LEGACY_THEME_COLORS` 是同一组值，建议单一来源。
- [ ] **类型覆盖**：约 1600 处 `any`，`strict: false` / `noImplicitAny` 关闭；建议先在 `js/` 纯逻辑层打开 `noImplicitAny`。
- [ ] **ESLint 不检查 `cheat-engine/src`**：typescript-eslint 与 TS 7 不兼容，目前缺少 `no-floating-promises`、`no-explicit-any` 等规则。
- [ ] **E2E 不在 CI**：`tests/specs/*` 依赖本地 `mv/`、`mz/` 和 nwjs-sdk。建议加夜间 / 手动 workflow，并补以下回归：
  - 打开 popout → 关闭 → 存档 / 读档 / 新游戏 / 切地图（跨 realm 钩子）；
  - 两个窗口同时修改快捷键 / 锁定 / 小地图；
  - popout 启动时无敌 / 一击必杀 / 鼠标传送状态正确；
  - 关闭 popout 后游戏仍能正常存档 / 读档。
- [ ] **`tools/pack.mjs` 跳过符号链接**：`entry.isDirectory()/isFile()` 对 symlink 返回 false；dev 环境用软链放 vendor 文件时会静默漏打包。
- [ ] **`tools/gen-version.mjs` 依赖当前目录**：应像其它脚本一样从 `import.meta.url` 推导仓库根。
- [ ] **预览服务器的符号链接**：`tools/preview-server.mjs` 只做路径前缀 / `path.resolve` 检查，`--host 0.0.0.0` 时软链仍可能指向允许目录之外；低风险。
- [ ] **`PanelState` 旧 `panels` key 不清理**：迁移到 `panel:<id>` 后旧 key 永久保留一份冗余数据。
- [ ] **死代码 / 启动顺序**：
  - `components/MinimapOverlay.vue` 的 standalone 分支（该组件在 standalone 不挂载）；
  - `init/import.ts` 在 `setup.js` 加载前就置 `__CHEAT_APPLIED__`，加载失败后无法重试。
- [ ] **`CommandParser._parseShowChoices` 未判空指令**：事件指令列表里出现 `null` 会让整个事件解析失败（同文件其它解析器有判空）。
- [ ] **`save-backup/codec.ts` Base64 fallback O(n²)**：逐字节 `binary +=`，LZString/pako 不可用时几 MB 存档会卡数秒。
- [ ] **`map/MapPreview.ts` 大图裁剪**：`unit` 被钳到 `>= 1`，地图大于画布时只显示中心区域，与「整图缩放」注释不符。
- [ ] **大文件拆分**：`MapEventPanel.vue`（约 1266 行）、`EventAnalyzerPanel.vue`（1169）、`DatabaseEditorPanel.vue`（1009）、`SaveBackupPanel.vue`（967）、`GlobalVariablePanel.vue`（970）等可继续拆子组件。
- [ ] **文档同步**：`AGENTS.md` 的目录表补上 `WindowRole` / `EngineBridge` / `CrossWindowState` / `EngineStateSync`；`README` 如涉及独立窗口 / 测试也同步更新。

## 已修复（仅回溯）

- 子窗口跨 realm 钩子（含保存钩子 / GameDataState / 鼠标控制 / 无敌 / 一击必杀 / 随机遇敌 / 倍速）。
- 快捷键单条损坏不再重置全部绑定。
- 倍速覆盖栈（Ctrl 加速 / 跳过消息）。
- 快照索引跨窗口锁。
- MDI 图标校验。
- 跨窗口同步快捷键 / 锁定 / 小地图 / 图层。
- popout 全局对象深度搜索跨 realm。
- MZ 存档 resolve(false)、Windows rename 重试。
- 快照回填失败冷却 / meta 标记 / 导入 autoKeep。
- 消息记录异步写、快照复用存档文本、雷达 ImageData、列表/统计去重、事件地图异步读取。
- popout 启动时同步无敌 / 一击必杀 / 随机遇敌 / 鼠标传送状态。
