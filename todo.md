# TODO

> 记录尚未处理的问题。已完成的修复见 `git log` / `CHANGELOG.md`。
> 优先级：P1 用户可见或数据风险，P2 性能，P3 可维护性 / 工具链。

## P1 — 正确性 / 用户可见

- [ ] **`Appearance` / `Locale` 是否需要跨窗口同步**：目前按窗口独立，需先确认交互预期再决定是否接入 `CrossWindowState`。

## P2 — 性能

- [ ] **索引锁的同步忙等**：`save-backup/store.ts` 的 `withIndexLock` 最多忙等 2s；锁持有时间已经缩短，但极端锁竞争时仍会阻塞主线程。彻底解决需要把索引读写改成异步。
- [ ] **消息记录仍整份 `JSON.stringify`**：异步写只解决了磁盘 I/O；保留 5000 条时序列化仍在主线程。可考虑增量 / 列式存储或降低默认保留数。
- [ ] **启动期同步读盘**：`shortcuts.json`、`locale.json`、5 个锁定文件、`panel-state.json` 等约 7 次同步读取发生在首帧前；锁定文件可考虑延后到首帧后再读（需保证锁定仍然及时生效）。

## P3 — 可维护性 / 工具链

- [ ] **类型覆盖**：约 1600 处 `any`，`strict: false` / `noImplicitAny` 关闭；建议先在 `js/` 纯逻辑层打开 `noImplicitAny`。
- [ ] **ESLint 不检查 `cheat-engine/src`**：typescript-eslint 与 TS 7 不兼容，目前缺少 `no-floating-promises`、`no-explicit-any` 等规则。
- [ ] **E2E 进 CI（暂缓，保持本地手动运行）**：本地 `pnpm test:mv` / `pnpm test:mz` 已各 64 项全部通过；`mv/`、`mz/` 含引擎本体且被 `.gitignore` 忽略，暂不接入 CI。以后若要接，需要维护者提供可下载的测试游戏包（私有 Release / 自托管 runner）。
  - [x] 打开 popout → 关闭 → 存档 / 读档；
  - [x] popout 启动时无敌 / 一击必杀 / 随机遇敌 / 鼠标传送状态正确；
  - [x] 打开 popout → 关闭 → 新游戏 / 切地图（跨 realm 钩子）；
  - [x] 两个窗口同时修改快捷键 / 锁定 / 小地图。
- [ ] **大文件拆分**：`MapEventPanel.vue`（约 1266 行）、`EventAnalyzerPanel.vue`（1169）、`DatabaseEditorPanel.vue`（1009）、`SaveBackupPanel.vue`（967）、`GlobalVariablePanel.vue`（970）等可继续拆子组件。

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
- Ctrl 加速 / 鼠标控制 / 消息记录偏好 / 监视列表 / 收藏的跨窗口同步。
- 游戏倍速设置的跨窗口面板刷新。
- 右 Ctrl 松开不再中断左 Ctrl 加速。
- 数据库补丁不再让自动快照重置钩子重复包装。
- MZ 索引未加载时从 `global.rmmzsave` 回退读取。
- 消息记录 `dispose` 前同步落盘。
- 快照导入缩短索引锁持有时间。
- 快捷键坏条目首次发现时备份原文件。
- 快照创建把压缩 / payload 写入移出索引锁；导入同样缩短锁持有。
- 消息记录目录只创建一次。
- 雷达可通行边界合并为一条路径描边。
- 存档槽面板隐藏时语言切换不再立即读盘。
- 选项块遇到空指令安全结束。
- base64 兜底编码改为分块转换。
- 地图预览的大地图按小数比例缩放整图。
- `gen-version` 从脚本位置推导仓库根；`pack.mjs` 跟随符号链接；预览服务器校验软链目标。
- 旧 `panels` 全部迁移后删除冗余 key。
- `setup.js` 加载失败时允许重新初始化。
- Vuetify 主题背景色复用 `Appearance` 的单一来源。
- `AGENTS.md` 补充独立窗口相关模块说明。
- 子窗口入口先安装 opener 代理再加载 shared chunk（修复独立窗口加载超时 / 打包检查）。
- E2E 补充 popout 运行时状态同步、关闭 popout 后存读档回归。
- E2E 补充关闭 popout 后新游戏 / 切地图的跨 realm 钩子，以及双窗口交替修改快捷键 / 锁定 / 小地图。
- 单元测试补齐 PanelState 旧数据迁移、地图图层 / 小地图跨窗口刷新、引擎桥与跨窗口状态异常分支，覆盖率回到 97% / 90% / 94% 门槛以上。
- 移除 `MinimapOverlay.vue` 中不会执行的 standalone 分支。
