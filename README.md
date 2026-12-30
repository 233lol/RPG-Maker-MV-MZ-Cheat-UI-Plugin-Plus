# RPG Maker MV / MZ Cheat UI Plugin Plus

[简体中文](README.md) | [English](README.en.md) | [日本語](README.ja.md) | [한국어](README.ko.md)

面向 **RPG Maker MV / MZ** 的现代化、完全离线的游戏内作弊与调试界面插件。基于
[Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin)、
[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin) 与
[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin) 重构而来。

本项目将界面迁移至 **Vue 3 + Vuetify 4**，源码全面改为 **TypeScript + Vue 单文件组件**（Options API），
并新增 Go 一键安装器、地图事件可视化、事件分析器、快照对比、存档时间机器、消息记录、监视浮层等大量功能。
界面支持简体中文、English、日本語、한국어，无需联网即可使用。

![常用面板](assets/screenshot-general.png)

## 目录

- [功能亮点](#功能亮点)
- [功能一览](#功能一览)
- [界面预览](#界面预览)
- [安装](#安装)
- [开始使用与快捷键](#开始使用与快捷键)
- [核心模块](#核心模块)
- [浏览器 UI 预览](#浏览器-ui-预览)
- [构建](#构建)
- [测试](#测试)
- [项目结构](#项目结构)
- [设置与数据目录](#设置与数据目录)
- [工作原理](#工作原理)
- [故障排查](#故障排查)
- [版本与发布](#版本与发布)
- [许可证与致谢](#许可证与致谢)

## 功能亮点

- **源码现代化**：TypeScript + Vue 3 单文件组件 + Vuetify 4；模板在构建期编译为 render 函数，
  使用 runtime-only Vue，并通过 `tsc` + `vue-tsc` 进行严格类型检查。
- **两种安装方式**：解压即用的 MV / MZ 压缩包，或自动识别引擎并向原 `main.js` 注入入口的 Go 一键安装器；
  安装器重复运行即可升级，不会破坏其他插件对 `main.js` 的修改。
- **完整的角色与数据库编辑器**：角色、队伍、物品、武器、防具、技能、敌人、敌群、职业、开关、变量均可编辑；
  支持草稿、类型筛选、收藏、锁定、图标 / 行走图 / 档案预览与详情卡。
- **地图事件与事件分析**：用真实 tileset 渲染地图，支持缩放、跟随、图层、浮动小地图、真实行走图、
  事件浏览器、事件分析器与全图检索。
- **存档保护**：存档时间机器自动留快照、可回滚 / 跨槽还原 / 导入导出；快照对比可比较游戏状态差异；
  所有设置与数据采用原子写入并自动留档损坏文件。
- **全局变量与调试工具**：以文件夹树浏览和修改游戏 / 插件 JS 全局变量，支持 JSON 编辑、收藏、撤销、
  事件指令树、调试 REPL 与开发者工具。
- **监视与游戏内浮层**：任意面板的开关、变量、事件、角色、战斗数值、物品、统计等都能加入监视，
  关闭作弊窗口后仍可在游戏画面上显示浮动信息。
- **界面与多语言**：可拖动 / 缩放 / 淡出的主窗口、独立窗口、查找功能（Ctrl+P）、便携设置备份、
  持久化面板状态，以及简体中文 / English / 日本語 / 한국어 界面。

## 功能一览

| 分组 | 面板 | 主要能力 |
| --- | --- | --- |
| 常用 | 常用 | 穿墙、全队无敌、鼠标点击传送 / 移动、金币及锁定、移动速度 / 固定速度 / 强力锁定、游戏速度（全场景 / 战斗中 / 按住 Ctrl 临时加速）、快捷操作、调试 REPL、事件检查、调试菜单、开发者工具、独立窗口 |
| 战斗与角色 | 战斗 | 禁用随机遇敌、一击必杀、冻结遇敌计数、修改遇敌步数、遇敌 / 胜利 / 失败 / 逃跑 / 中止；敌人与队伍批量或逐行修改 HP / MP / TP 并锁定；增删我方状态；修改我方 TP |
| 战斗与角色 | 游戏统计 | 查看并修改游玩时长、步数、金钱、存档 / 战斗 / 胜利 / 逃跑次数；显示当前地图、坐标、队伍人数、引擎；一键重置统计 |
| 战斗与角色 | 等级/属性 | 按角色编辑身份、职业、等级、经验、八项参数、装备、技能、状态、能力增减益（Buff / Debuff 等级与回合）与技能类型开关；支持无敌模式、转职保留等级、职业升级技能预览 |
| 战斗与角色 | 队伍 | 管理当前队伍成员与战斗顺序、添加 / 移出成员、切换战斗成员；点击角色直接打开编辑器 |
| 战斗与角色 | 角色 | 遍历数据库全部角色（含未入队），搜索 / 筛选（全部 / 队伍 / 其他），编辑装备、技能与状态并加入队伍 |
| 物品与技能 | 道具 / 武器 / 防具 / 技能 | 修改持有数量 / 持有状态、数量锁定、按原生类型筛选、收藏与收藏筛选、隐藏编号 / 图标；技能可增删与调整 |
| 数据库 | 敌人 / 敌群·战斗 / 道具 / 武器 / 防具 / 技能 / 职业 / 状态数据库 | 草稿编辑、应用写回、丢弃、重置、搜索与多列列表；道具 / 武器 / 防具有类型、价格、消耗品、使用设置、伤害、效果、特性与能力加成编辑；图标 / 敌人图片预览、悬停详情卡、TCG 信息卡；敌群面板可发起原版 / 自定义战斗、在战斗中召唤增援 |
| 变量与开关 | 变量 / 开关 | 搜索（支持空格分词）、锁定 / 解除锁定、预览与过滤、收藏、隐藏编号、批量操作、分页与大表格优化 |
| 变量与开关 | 全局变量 | 文件夹树浏览 `$dataXxx`、游戏全局与插件全局；进入嵌套对象、修改数字 / 字符串 / 布尔值、JSON 编辑数组与对象、增删属性、当前层与递归深度搜索、按完整路径收藏、最近 50 次撤销 |
| 地图与事件 | 地图事件 | 真实 tileset 地图 / 雷达视图、缩放 / 平移 / 跟随 / 全图、图层开关（含不可通行格、保存点、真实行走图）、浮动小地图（Alt+N）、事件浏览器（搜索 / 过滤 / 排序 / 双向联动）、独立地图窗口、A-D 独立开关、公共事件、强制触发当前事件、擦除 / 恢复、移动事件、站到事件旁边 |
| 地图与事件 | 传送 / 存读位置 | 选择地图并预览坐标、地图中心按钮、显式传送；保存 / 管理常用位置与快捷键；小地图单击选格、双击传送 |
| 地图与事件 | 事件分析器 | 按面前 / 附近 / 浏览定位事件，查看触发方式、页面条件、开关变量当前值与可展开指令树（公共事件递归与循环标记）；支持从单条指令执行、加入监视；全图检索对话 / 选项 / 脚本 / 注释 / 插件指令 / 事件名 |
| 存档与安全 | 存读位置 / 存档槽 / 存档时间机器 | 查看各存档槽地图 / 时长 / 存档时间 / 大小、直接读取或覆盖存档；存档快照自动备份、还原到原槽 / 其他槽、导入导出、清空 |
| 存档与安全 | 快照对比 | 记录变量、开关、事件、独立开关、角色、敌群、队伍、位置、画面、插件数值与物品；与当前游戏或其他快照对比并分组显示新增 / 移除 / 修改；支持名称 / 说明编辑、互换、总览 |
| 记录与工具 | 消息记录 | 捕获最近 1000 条对话（说话人、脸图 / 立绘、地图、时间、玩家选项），搜索、导出文本、清空、字号与字体调整；可选写入磁盘历史与清空策略 |
| 记录与工具 | 监视 / 实用工具 | 跨面板加入监视项、别名、排序、跳回来源面板、游戏内浮层（可拖动 / 折叠 / 调整不透明度）；实用工具管理图片、屏幕效果、音频、游戏计时器（冻结 / 关闭） |
| 设置 | 游戏选项 / 外观 / 快捷键 / 关于 | 修改并固定总是奔跑 / 记住指令 / 音量 / MZ 触屏 UI；主题、配色、强调色、不透明度、侧栏、界面语言；分组快捷键编辑；版本 / 引擎 / 场景 / 地图 / 运行环境信息与诊断复制；便携设置导出 / 导入 |

## 界面预览

> 以下截图均来自浏览器 UI 预览（`pnpm preview`）的演示数据，窗口为真实作弊界面组件。

| 常用 | 战斗 |
| --- | --- |
| ![常用面板](assets/screenshot-general.png) | ![战斗面板](assets/screenshot-battle.png) |

| 等级 / 属性 | 敌人数据库 |
| --- | --- |
| ![等级属性面板](assets/screenshot-stats.png) | ![敌人数据库](assets/screenshot-database.png) |

| 地图事件 | 全局变量 |
| --- | --- |
| ![地图事件面板](assets/screenshot-map-event.png) | ![全局变量面板](assets/screenshot-global-variable.png) |

| 游戏统计 | 实用工具 |
| --- | --- |
| ![游戏统计面板](assets/screenshot-game-system.png) | ![实用工具面板](assets/screenshot-utility.png) |

| 游戏选项 | 外观 |
| --- | --- |
| ![游戏选项面板](assets/screenshot-game-options.png) | ![外观面板](assets/screenshot-appearance.png) |

## 安装

两种方式任选其一。两种方式最终都会加载 `cheat/init/import.js`。

### 方式一：压缩包

1. 下载 `mv-*.zip` 或 `mz-*.zip`（或 `mv-latest.zip` / `mz-latest.zip`）。
2. 直接解压并覆盖到游戏根目录（包含 `Game.exe` 的那一层）。

| 压缩包 | 顶层目录 | 解压结果 |
| --- | --- | --- |
| `mv-*.zip` | `www/cheat/`、`www/js/main.js` | MV 的文件自动进入 `www/` |
| `mz-*.zip` | `cheat/`、`js/main.js` | MZ 的文件直接进入游戏根目录 |

压缩包方式会替换游戏原始的 `main.js`，升级前建议先保留原文件。

**MZ + FOSSIL**：[FOSSIL](https://github.com/FossilMZ/fossil-MV-MZ) 游戏通过 `FOSSILindex.html` 启动而不执行 `js/main.js`，
因此需要在游戏根目录的 `index.html` 和已有的 `FOSSILindex.html` 中、启动游戏的 `<script>` 之前各加一行：

```html
<script type="text/javascript" src="cheat/init/import.js"></script>
```

### 方式二：Go 一键安装器

`make installer` 会生成当前平台的 `cheat-installer`（Windows 为 `cheat-installer.exe`），内置当前生产版 `cheat/`。
把程序放到游戏根目录（包含 `Game.exe` 的目录）后双击运行即可，无需手动解压或选择目录：

- 自动查找 `index.html` + `js/main.js`（根目录或 `www/`，也支持 `package.json` 的 `main` 指向），
  并通过 `js/rmmz_core.js` / `js/rpg_core.js` 判断 MV 或 MZ。
- 复制内置 `cheat/` 到网页根目录。
- **修改而不是覆盖** `js/main.js`：在文件末尾注入加载 `cheat/init/import.js` 的代码；MZ 还会在 `main.run()` 之前注入错误隔离，
  作弊模块加载失败也不会阻止游戏启动。
- MZ 同时为 `index.html` 和已存在的 `FOSSILindex.html` 插入入口标签，兼容 FOSSIL 重建入口。
- 首次修改前将原文件备份为 `<文件>.cheat-backup`（`js/main.js`、`index.html`、`FOSSILindex.html` 各自备份，已有备份不覆盖）。
- 入口文件已包含作弊入口（包括旧版压缩包整份替换的文件）时跳过修改，只更新 `cheat/` 文件，因此可以直接重复运行升级。
- 首次修改入口前会保存在 `<WebRoot>/cheat-installer-backups/original-game/`（与 `cheat-settings/` 同级的
  版本化原版入口备份）；每次在已安装插件上运行升级前会保存 `<WebRoot>/cheat-installer-backups/plugin-version-<时间>-v<版本>/`，
  默认保留最近 5 份，用于恢复到旧插件版本。
- 默认使用程序所在目录，也支持 `-path <目录>`、`-engine mv|mz`、`-no-pause`、`--version` 等参数。

安装器还提供恢复与卸载命令：

```shell
# 查看检测到的游戏、当前插件版本、入口补丁状态与可用备份
cheat-installer status -path "C:/Games/MyGame"

# 恢复最近一个旧插件版本（只替换 cheat/，保留入口补丁和 cheat-settings/）
cheat-installer restore -path "C:/Games/MyGame"

# 指定备份名称恢复；非交互环境必须加 -yes
cheat-installer restore -path "C:/Games/MyGame" -backup plugin-version-20261222-113000-v2.1.0-abc123 -yes

# 卸载：恢复原版 main.js / index.html / FOSSILindex.html，并删除 cheat/
cheat-installer uninstall -path "C:/Games/MyGame"

# 卸载时同时删除 cheat-settings/（默认保留）
cheat-installer uninstall -path "C:/Games/MyGame" -yes -clean-settings
```

- `restore` / `uninstall` 会先校验备份清单与 SHA-256，损坏或缺失时不会写入任何文件。
- `uninstall` 默认保留 `cheat-settings/`；只有显式传入 `-clean-settings` 才会删除设置、存档快照等数据。
- 卸载会恢复 `cheat-installer-backups/original-game/` 中的原版入口，并兼容迁移已有的
  `<文件>.cheat-backup`；恢复后会清理已消费的备份，下次重新安装会重新捕获当时的原版文件。
- 如果是旧版压缩包整份替换过 `main.js` 且没有任何原版备份，卸载不会破坏入口文件，而是删除其余
  `cheat/` 文件并保留一个禁用的 `cheat/init/import.js` 占位文件，避免游戏启动报错。
- 旧版手动恢复方式仍然有效：将对应的 `.cheat-backup` 复制回原文件名即可。

`make installer-all` 一次生成以下产物：

| 产物 | 平台 |
| --- | --- |
| `cheat-installer-windows-amd64.exe` / `cheat-installer-windows-arm64.exe` | Windows x64 / ARM64 |
| `cheat-installer-linux-amd64` / `cheat-installer-linux-arm64` | Linux x64 / ARM64 |
| `cheat-installer-darwin-amd64` / `cheat-installer-darwin-arm64` | macOS Intel / Apple Silicon |

安装器使用 `CGO_ENABLED=0` 静态二进制，交叉编译不需要目标平台工具链。macOS 首次运行未签名程序时，
可能需要在「系统设置 > 隐私与安全性」中允许，或执行 `xattr -d com.apple.quarantine ./cheat-installer-darwin-arm64`。

需要还原原版入口时，可使用 `cheat-installer uninstall`，或将对应的 `.cheat-backup` 复制回原文件名。

### 升级说明

从 1.4 或 2.0 升级可直接覆盖安装 / 重复运行安装器：既有设置、快捷键与存档快照保持兼容，
旧版设置目录会在首次加载时自动迁移。

### 在 RPG Maker Online（RMO）中使用

本插件也适配浏览器版管理器 [RPG-Maker-Online](https://github.com/233lol/RPG-Maker-Online)：

- 启动 RMO 时传 `-cheat-dir <本仓库的 cheat-engine/www/cheat 目录>`（或设置环境变量 `RMO_CHEAT_DIR`），
  所有游戏都会通过 `/cheat/` 加载作弊插件，无需修改游戏目录；也可以只把 `cheat/` 目录放进游戏 web 根目录，
  RMO 检测到 `cheat/init/import.js` 后会自动注入加载器（无需替换或修改 `main.js`）。
- RMO 运行时提供虚拟文件系统与 NW.js 兼容层；插件设置、存档时间机器和快照保存在
  `<webroot>/cheat-settings/`，在 RMO 中会镜像到该游戏子域的浏览器 `localStorage`（刷新保留，但不在设备间同步，且受浏览器存储配额限制）。
- 独立作弊窗口和地图窗口同样可用；开发者工具等依赖真实 NW.js 的功能在浏览器环境中会退化。

## 开始使用与快捷键

进入游戏后按 <kbd>Ctrl</kbd>+<kbd>C</kbd> 打开或关闭作弊窗口。窗口可拖动标题栏移动、拖动边缘缩放并记住尺寸与位置；
打开时会自动聚焦并拦截游戏键盘输入，避免输入文本时角色移动或误开菜单。按 <kbd>Esc</kbd> 关闭窗口。
左下角版本号旁显示当前版本与 commit；侧栏可折叠 / 隐藏，也可弹出独立窗口。

常用默认快捷键（均可在「设置 > 快捷键」面板修改或清空）：

| 快捷键 | 动作 |
| --- | --- |
| <kbd>Ctrl</kbd>+<kbd>C</kbd> | 打开 / 关闭作弊窗口 |
| <kbd>Ctrl</kbd>+<kbd>P</kbd> | 查找功能（面板 / 设置项 / 快捷键动作） |
| <kbd>Ctrl</kbd>+<kbd>B</kbd> | 存档时间机器 |
| <kbd>Ctrl</kbd>+<kbd>H</kbd> | 消息记录 |
| <kbd>Ctrl</kbd>+<kbd>M</kbd> | 存读位置 |
| <kbd>Alt</kbd>+<kbd>N</kbd> | 开关浮动小地图 |
| <kbd>Ctrl</kbd>+<kbd>S</kbd> / <kbd>Ctrl</kbd>+<kbd>Q</kbd> | 快速存档 / 快速读档（默认槽位 1） |
| <kbd>Ctrl</kbd>+<kbd>T</kbd> | 返回标题画面 |
| <kbd>Alt</kbd>+<kbd>W</kbd> | 开关穿墙 |
| <kbd>Alt</kbd>+<kbd>M</kbd> | 开关鼠标点击传送 |
| <kbd>Alt</kbd>+<kbd>1</kbd> / <kbd>Alt</kbd>+<kbd>0</kbd> | 敌人 1 血 / 敌人回满 |
| <kbd>Alt</kbd>+<kbd>2</kbd> / <kbd>Alt</kbd>+<kbd>9</kbd> | 我方受伤 / 我方回满 |
| <kbd>F12</kbd> | 开发者工具 |

其他使用要点：

- 导航栏分为常用、角色 / 物品、数据库、存档、设置等区域；「设置」与「存档」分组默认折叠并记住展开状态。
- 搜索框支持空格分隔多个关键词，顺序不限。面板的搜索词、过滤开关、分页大小、页码与上次打开的面板会被持久化。
- 读档、新游戏、战斗结束、地图切换后，当前面板会自动刷新。
- 任意元素旁的「眼睛」图标可将目标加入监视；「查找功能」可从任意位置快速跳转。
- 界面语言在「设置 > 外观」中切换，支持简体中文 / English / 日本語 / 한국어。

## 核心模块

### 存档时间机器

默认快捷键 <kbd>Ctrl</kbd>+<kbd>B</kbd>。作弊最怕把存档改坏，这个面板提供「后悔药」。

- **两个自动快照时机**：**游戏内存档后**（需手动开启，默认关闭），以及**每次还原前**（始终开启，不受开关影响）。
  没有「手动新建」，也不需要填写备注。
- **保留份数**：每个存档槽只保留最近 N 份（可调，默认 5 份）。
- **还原到原槽位**：把快照写回它自己的存档槽；覆盖前会为被覆盖的存档再留一份快照，所以还原本身也能回退。
  如果这次备份失败，还原会直接中止，不会出现原存档被覆盖却没有任何退路。
- **还原到其他槽位**：把快照复制为另一个存档槽，原槽位不受影响。
- **导入 / 导出**：全部快照导出为一个 JSON（含数据），可在别的机器或存档号导入；导入不会覆盖已有快照。
  文件上限 64 MB、单次最多 5000 份快照，格式版本不匹配或校验失败会拒绝 / 跳过对应内容。
- **清空**：删除全部快照。

每一行列出售位、当前载入标记、第几次存档、地图名、存档内时长、文件大小、存档时间，以及快照抓取时间与相对时间；
被还原过的快照会标出还原次数。自动快照使用 `$gameSystem._saveCount` 去重，保证「一次存档 = 最多一份快照」；
开始新游戏 / 读档后清空去重标记。存档失败时不留快照，钩子中的异常只会警告，绝不影响游戏本身的存档流程。
还原前快照会按存档次数精确判定，当前存档已留过档则不重复留。

快照文件编码与当前引擎一致（MV：`<id>.rpgsave`，MZ：`<id>.rmmzsave`），也可以改名放回 `save/` 目录使用。
还原时会同步更新 MV 的 `global.rpgsave` / MZ 的 `global.rmmzsave` 存档索引，保证「还原到其他槽位」后游戏内读档列表立即可见。
还原的是**磁盘上的存档**：如果你正在游玩的就是那个槽位，需要先在游戏内存档一次（或切到其他槽读档）再读取。

数据位于 `<设置目录>/save-backups/`：

```
index.json          # 快照索引（元数据），损坏或丢失时会用 <id>.json 重建
<id>.json           # 单份快照的元数据
<id>.rpgsave        # MV 快照数据（JSON + LZString）
<id>.rmmzsave       # MZ 快照数据（pako）
```

自动快照设置保存在 `save-backups/config.json`（默认值）：

```json
{ "autoOnSave": false, "autoSaveInterval": 1, "autoKeep": 5 }
```

`autoSaveInterval` 的语义是「存档次数为 N 的整数倍时留档」，N=1 即每次都留。

### 快照对比

随时记录当前游戏状态的快照，并和当前游戏或另一份快照对比，默认最多保留 30 份，每份单独存于
`cheat-settings/snapshots/`。对比范围包括：

- 变量、开关、地图事件与独立开关；
- 角色（职业、称号、强化、按槽位的装备、图像名称与插件字段）、队伍系统、位置与交通工具；
- 战斗中的敌人（两边不在同一场战斗时只提示、不对比敌人）；
- 画面（天气 / 计时器 / 图片）、插件数值与物品。

结果按分组显示新增 / 移除 / 修改，顶部汇总数量，并提供「总览」标签显示各分组变化数量和前三条变更；
开关 / 系统开关 / 计时器显示为开 / 关，金币带货币单位。支持名称与说明编辑、前后互换、一键对比当前游戏、
拍快照快捷键；每组最多显示 200 条变更并提示剩余数量，读取失败时显示提示。

### 地图事件与事件分析器

「地图事件」面板将作弊界面变成一个可交互的地图浏览器：

- **地图视图**：真实 tileset 渲染（地面、自动元件、阴影与上层图块），支持拖拽缩放、平移、跟随角色、全图、
  显式传送与地图尺寸选项；素材不可用时自动回退雷达网格。图层可单独控制网格、阴影、不可通行格、保存点与真实行走图。
- **浮动小地图**：可配置角落、跟随 / 全图、不透明度、显示标记与行走图；拖动顶部把手或方向键微调位置（Shift 加速），
  位置保存到 `map-minimap.json`。单击选格并保存位置、双击空地直接移动、点击事件 / 角色标记打开对应面板。
- **事件浏览器**：按名称 / ID / 坐标搜索，按类型 / 状态过滤，按 ID / 距离 / 名称排序；查看活动页、触发方式、优先级、
  移动类型、行走图、备注、指令数、首条文本、A-D 独立开关、页面条件、页面预览与强制切页；可擦除 / 恢复事件、
  移动事件到指定格、站到事件旁边、刷新事件页、执行公共事件与强制触发当前事件；列表与地图标记双向联动。
- **独立地图窗口**：只显示地图事件面板，支持调整尺寸与实时刷新。

「事件分析器」按「面前 / 附近 / 浏览」定位地图事件、公共事件与敌群事件，查看触发方式、页面条件、开关 / 变量当前值、
指令树（含公共事件递归与循环标记）、引用与监视；支持从单条指令执行。新增的「全图检索」可以按对话 / 选项、
脚本 / 注释、插件指令或事件名扫描全部地图、公共事件与敌群事件，支持进度、停止与结果分页，点击结果直接定位事件页。

### 全局变量

以文件夹形式浏览 RPG Maker 与第三方插件定义的 JS 全局变量（如 `$dataSystem`、`$gameParty`、插件自建全局），
自动过滤函数 / 方法。可以进入嵌套对象 / 数组（进入层级时自动清空搜索，避免内部变量被过滤），
直接修改数字 / 字符串 / 布尔值，用 JSON 编辑数组与对象，新增 / 删除属性；支持当前层搜索与递归深度搜索、
按完整路径收藏变量，以及撤销最近 50 次修改。

### 监视与游戏内浮层

开关、变量、事件分析器、角色属性、战斗 HP·MP·TP、物品、武器、防具、全局变量、游戏统计、队伍等面板都可以用眼睛图标
一键加入监视。监视面板支持搜索、别名、排序与跳回来源面板定位；值始终从当前游戏实时读取。

启用游戏内浮层后，关闭作弊窗口仍会在游戏画面左上角显示小卡片；支持拖动 / 方向键微调位置、折叠、点击行打开监视面板、
调整不透明度与「允许点击」（关闭后恢复点击穿透）。浮层位置与交互设置保存在 `watcher.json`。

### 便携设置备份

在「设置 > 游戏选项」中可以导出 / 导入外观、快捷键和在本面板显式改过的游戏选项。导入前会显示校验错误、
警告与逐项变更预览，并可按组选择应用范围；不包含存档、锁定 / 收藏内容、监视列表和地图保存点。

### 游戏选项固定

在作弊面板中修改的总是奔跑、记住指令位置、各类音量以及 MZ 触屏 UI 选项，可以逐项开启「启动时固定」，
每次启动游戏由插件写回；每项可单独取消固定。

### 数据保护与自恢复

- 设置与快照写入使用「临时文件 + `fsync` + rename」原子写；MZ 存档还原同样使用同步原子写。
- JSON 损坏时先另存为 `<文件>.corrupt-<时间戳>`，不会直接覆盖原文件。
- `index.json` 损坏或丢失时凭 `<id>.json` 元数据重建快照索引；导入中途失败时已写入的条目仍登记进索引。
- 原子写会清理一天前的旧 `.tmp` 文件，避免残留。
- 旧版 `shortcuts.json` 缺少的 `param` 字段自动补齐；无法序列化的键码会被拒绝。
- 变量锁定使用 `structuredClone` 保留 `Date` / `Map` / `Set` 等类型。
- NW.js 下设置始终写入游戏目录文件而不是共享的 `localStorage`；浏览器模式才退回按设置文件路径隔离的 `localStorage`。

## 浏览器 UI 预览

没有测试游戏、也不想装 NW.js 时，可以在普通浏览器里查看完整界面：

```shell
pnpm preview          # 默认开发构建；http://127.0.0.1:8080/preview/
pnpm preview --prod   # 使用生产构建预览（vendor + 业务代码都与 make 一致）
pnpm preview --port 9000
pnpm preview --port 9000 --host 0.0.0.0   # 局域网其他设备访问
```

- `pnpm preview` 会按当前模式重新生成 Vue / Vuetify / Shiki / CSS 与业务代码；`--prod` 看到的就是生产构建效果，
  也可以使用 `pnpm preview:prod`。
- 使用 `preview/mock-game.js` 的演示数据（角色 / 物品 / 事件 / 开关变量 / 图片 / 计时器等），复用真实的
  `cheat/init/setup.js` 挂载作弊界面；顶部工具栏可切换面板与界面语言。
- **只用于人工查看界面，不是功能测试**：存档槽 / 时间机器依赖 NW.js 文件访问会显示提示；地图在没有 tileset 素材时
  回退雷达视图；消息记录初始为空。
- 设置为预览页自身的 `localStorage`，不影响真实游戏；`preview/` 不会打进 MV / MZ 压缩包。
- 页面底部内置诊断条：界面未挂载 / 窗口不可见 / 页面报错时显示 URL、视口、窗口几何、计算样式与最近错误，可一键复制；
  可访问 `?debug=1` 强制展开诊断条。
- 预览页面必须通过 HTTP 访问（ES Module 限制），不能直接双击 `preview/index.html`。若界面空白或元素消失，
  先禁用翻译 / 广告拦截类浏览器扩展再刷新。

## 构建

### 前置要求

- [Node.js](https://nodejs.org/) >= 22（构建与无头测试；测试脚本使用内置 `WebSocket`）
- [pnpm](https://pnpm.io/)
- GNU Make（Windows 可通过 `winget install GnuWin32.Make`、`choco install make` 或 `scoop install make` 安装）
- [Go](https://go.dev/) >= 1.22（仅构建 Go 安装器时需要）

构建脚本不依赖 POSIX shell 工具（`find` / `ln` / `printf` / `rm` 已由 `tools/*.mjs` 替代），
Windows / macOS / Linux 上均可直接运行 `make`，无需 Git Bash 或 WSL。

### 常用命令

```shell
# 安装依赖并打包 MV + MZ
pnpm i && make

make mv                 # 只打包 MV
make mz                 # 只打包 MZ
make dev                # 使用 Vue 开发构建打包（组件告警 + Devtools，排查问题时用）
make prod               # 切回 Vue 生产构建并重新打包
make installer          # 构建当前平台的 Go 一键安装器
make installer-all      # 构建 Windows / Linux / macOS（amd64 + arm64）安装器
make test-installer     # 只跑安装器测试
make clean              # 清理构建产物
make check              # lint + format:check + test:unit + typecheck
```

每次 `make` / `make mv` / `make mz` 都会强制使用 Vue 生产构建，即使之前执行过 `make dev` 也不会把开发版误打包。

### 开发检查

```shell
pnpm run lint             # ESLint
pnpm run format           # Prettier 自动格式化
pnpm run format:check     # 只检查格式（CI 使用）
pnpm run typecheck        # tsc（.ts）+ vue-tsc（.vue）+ 严格类型检查
pnpm run build:cheat      # 转译 src，按面板拆分 chunk 并合并共享模块
pnpm run test:unit        # node --test 单测（不需要游戏 / nwjs-sdk）
pnpm run test:coverage    # 覆盖率报告（Node.js >= 22.8）
pnpm run test:coverage:check # 覆盖率门槛（CI 使用）
pnpm run test:packaging   # 压缩包结构测试，需要先 make 生成 vendor 文件
```

Vue 组件使用单文件组件（`.vue`，Options API）：`<template>` 在构建时由 `@vue/compiler-sfc` 编译成 render 函数，
样式集中在 `css/main.css`。`.vue` 的脚本与模板由 `vue-tsc` 检查（隔离的 TypeScript 6 API，见 `tools/vue-typecheck/`）。
项目已开启 `strictNullChecks` / `strictFunctionTypes` / `strictPropertyInitialization` / `strictBindCallApply` /
`useUnknownInCatchVariables` / `noUnusedLocals` / `noUnusedParameters` / `noUncheckedIndexedAccess`；
`noImplicitAny` / `noImplicitThis` 仍按目录分阶段推进。代码风格配置见 `.editorconfig`、`.prettierrc.json`、`eslint.config.mjs`。

共享 UI 文案集中在 `cheat-engine/src/js/strings.ts` 与 `locales/`，通过 `t("common.search")` 读取。

### Vendor 构建

| 命令 | 产物 | 说明 |
| --- | --- | --- |
| `pnpm run vendor:shiki` | `cheat/libs/shiki.bundle.mjs` | Shiki 语法高亮（esbuild 打包，生产压缩） |
| `pnpm run vendor:shiki:dev` | 同上 | 未压缩 + 内联 sourcemap |
| `pnpm run vendor:vuetify` | `cheat/libs/vuetify.js` | Vuetify 4 ESM（生产压缩） |
| `pnpm run vendor:vuetify:dev` | 同上 | 未压缩（堆栈可读） |
| `pnpm run vendor:vue` | `cheat/libs/vue.js` | runtime-only 生产构建（SFC 模板已预编译） |
| `pnpm run vendor:vue:dev` | 同上 | runtime-only 开发构建（告警 + Devtools） |
| `pnpm run vendor:assets` | `css/vuetify.css`、`css/materialdesignicons.css`、`fonts/*` | 从 npm 包复制 CSS 与字体（图标按使用子集化） |
| `pnpm run vendor:libs` | - | 运行 `vendor:vuetify` + `vendor:vue` + `vendor:assets` |

`make vendor` 可一键生成全部 vendor 文件；Makefile 依赖会自动触发。`libs/`、`css/`、`fonts/` 中的 vendor 文件未纳入 git，
clone 后直接 `pnpm i && make` 即可自动补齐。

### 构建产物与压缩包结构

构建产物位于项目根目录：

- `mv-<commit-hash>.zip` / `mz-<commit-hash>.zip`
- `mv-latest.zip` / `mz-latest.zip`（指向最新构建的符号链接；Windows 无符号链接权限时退化为复制）
- Go 安装器产物（`make installer*`）

压缩包由 `tools/pack.mjs` 生成；MV 压缩包以 `www/` 为前缀（MV 游戏根目录），MZ 压缩包不以 `www/` 为前缀。

## 测试

### 单元测试与类型检查

```shell
pnpm run test:unit            # node --test 单测
pnpm run test:coverage:check  # 单测 + 覆盖率门槛（CI 使用）
pnpm run typecheck            # tsc + vue-tsc
```

单元测试覆盖纯函数、设置迁移、i18n 守卫、面板 render 冒烟、存档快照、地图事件、全局变量、物品锁定、快捷键边界、
窗口几何等；其中 `tests/unit/import-bootstrap.test.mjs` 使用 `node:vm` 执行 classic `init/import.js`，
覆盖低版本 NW.js 提示、ResizeObserver 循环错误过滤与重复加载保护。地图事件面板「只写设置文件、不碰 localStorage」
也有独立回归用例。

### 无头端到端测试（NW.js）

测试游戏不会提交到仓库。先安装依赖并准备 `nwjs-sdk`，然后可以用脚本自动下载两个固定版本的免费测试游戏到仓库根目录（`mv/`、`mz/` 已被 `.gitignore` 忽略）：

```shell
pnpm run fetch:games         # MV: GameDev: The Beginning（固定 commit 稀疏检出）+ MZ: Hitori（SHA-256 校验）
pnpm run fetch:games:hp-bar  # 可选的更小 MV 快速冒烟游戏 HP Bar（覆盖 mv/）
HTTPS_PROXY=http://127.0.0.1:7890 pnpm run fetch:games  # 本地需要代理时
```

下载物会缓存到 `.cache/test-games/`，本地下载一次后后续运行直接复用；CI 每次都会重新下载。也可以手动把游戏放到：

```
mv/   # MV 游戏，需包含 www/index.html
mz/   # MZ 游戏，需包含 index.html
```

```shell
pnpm test             # MV + MZ + 压缩包结构
pnpm test:mv          # 只测 MV
pnpm test:mz          # 只测 MZ
pnpm test:packaging   # 只跑压缩包结构测试
make test-installer   # Go 安装器测试
```

GameDev 带大量真实 MV 插件，用于覆盖 NW.js bridge、插件加载、存档与触摸 / 作弊层；Hitori 带 MZ 加密资源和 VisuStella 插件库，用于覆盖加密图片 / 音频与真实 MZ 插件兼容性。`node tools/fetch-test-games.mjs [all|mv|mz]` 还支持 `--mv hp-bar`、`--force`、`--cache <dir>`、`--proxy <url>`。

| 环境变量 | 说明 |
| --- | --- |
| `NWJS_PATH` | 指定 `nw` 可执行文件；默认自动查找 scoop / PATH 中的 `nwjs-sdk` |
| `NW_TEST_GPU=1` | 使用真实 GPU；默认用 SwiftShader 软件 WebGL，保证无显示器环境也能跑 MZ |
| `NWJS_ARGS` | 追加传给 nw.js 的参数 |
| `NW_TEST_KEEP_PROFILE=1` | 测试结束后保留临时用户目录 |

每轮测试会把当前 `cheat-engine/www/cheat` 同步到测试游戏并替换 `main.js`；备份并在结束后还原设置目录与 `save/global.*`，
测试只使用空闲存档槽，不覆盖现有存档。覆盖范围包括启动与 UI 挂载、全部面板、快捷键、穿墙 / 速度 / 游戏速度 /
随机遇敌 / 无敌、金币 / 等级 / 变量 / 开关 / 传送 / 地图事件 / 游戏统计、磁盘持久化、存档时间机器的保存 / 快照 /
还原 / 跨槽复制 / 快速读取 / 导入导出、数据库草稿、消息记录、事件分析器、地图真实视图 / 小地图 / 独立地图窗口，
以及大量稳定性回归。

### 性能测试

```shell
pnpm run test:perf              # 浏览器界面性能测试（需要 Chromium / Chrome）
pnpm run test:perf:compare      # 与基线提交对比（默认 4e71ddd^）
pnpm run test:perf:js           # 纯 JS 逻辑性能基准（可选，不启动浏览器）
pnpm run test:perf:compare:js   # 纯 JS 逻辑基准优化前后对比
```

浏览器性能测试用无头 Chromium 打开 `preview/`，放大演示数据后真实操作导航、搜索、分页、排序、筛选、数据库草稿、
消息记录虚拟列表、地图事件浏览器、事件分析器、全局变量深度搜索、快照对比、查找功能与弹层，测量从操作到 Vue 渲染 /
布局完成 / 下一帧绘制的耗时、长任务、回流与样式重算、DOM 节点数，并通过两轮全导航循环检查 keep-alive 后的
DOM / JS Heap 增长。`CHROME_PATH` 指定浏览器，`PERF_SAMPLES` 调整采样轮数（默认 5），`PERF_BUDGET_SCALE` 放宽预算倍率
（CI 使用 1.5）。

## 项目结构

| 路径 | 说明 |
| --- | --- |
| `cheat-engine/src/` | Cheat UI 源码：TypeScript + Vue 3 单文件组件 + Vuetify 4 |
| `cheat-engine/src/panels/` | 各功能面板（`.vue` / 设置面板 `.ts`） |
| `cheat-engine/src/components/` | 通用组件（`SearchField`、`RefreshButton`、`PaginationFooter`、`PageJump` 等） |
| `cheat-engine/src/js/` | 工具函数、Cheat API、设置与状态服务 |
| `cheat-engine/src/js/locales/` | 简体中文 / English / 日本語 / 한국어 文案表 |
| `cheat-engine/src/js/map/`、`map-event/` | 真实地图 / 小地图渲染、标记、事件识别与事件工具 |
| `cheat-engine/src/js/save-backup/` | 存档时间机器模块（格式 / 编解码 / 索引 / 导入导出 / 设置） |
| `cheat-engine/src/js/snapshot/` | 快照对比采集、存储与差异计算 |
| `cheat-engine/src/js/global-object/`、`actor/`、`message/`、`event-analyzer/`、`battle/`、`watch/` | 各领域纯逻辑模块 |
| `cheat-engine/src/js/SettingsPath.ts`、`AtomicFile.ts`、`KeyValueStorage.ts` | 设置目录迁移、原子文件写入与键值存储 |
| `cheat-engine/src/js/LockService.ts`、`PanelState.ts`、`GameDataState.ts` | 锁定服务、面板状态持久化与游戏数据刷新 |
| `cheat-engine/src/js/EngineBridge.ts`、`CrossWindowState.ts`、`EngineStateSync.ts` | 独立窗口 / 子窗口与主窗口通信 |
| `cheat-engine/src/init/` | 插件入口与初始化 |
| `cheat-engine/www/cheat/` | 构建产物（由 `tools/build-cheat.mjs` 生成，已 gitignore）+ 静态资源 |
| `cheat-engine/www/_cheat_initialize/mv|mz/` | 压缩包方式替换用的 `main.js` |
| `installer/` | Go 一键安装器：游戏识别、幂等注入、版本化备份、恢复与卸载、内置 payload 解压 |
| `tools/` | Vendor 脚本、`build-cheat.mjs`、`pack.mjs`、`build-installer.mjs`、`preview.mjs` 等 |
| `tools/vue-typecheck/` | 隔离的 `vue-tsc` + TypeScript 6 API 工作区 |
| `preview/` | 浏览器 UI 预览页与 mock 游戏数据（不打包进压缩包） |
| `tests/`、`tests/unit/`、`tests/perf/` | NW.js 端到端、纯函数单测与性能测试 |
| `assets/` | README 截图 |
| `CHANGELOG.md` | 版本变更记录 |

## 设置与数据目录

作弊插件自己的持久化数据保存在游戏根目录下（不是游戏存档目录）：

| 引擎 | 设置目录 |
| --- | --- |
| MV | `www/cheat-settings/` |
| MZ | `cheat-settings/`（游戏根目录） |

| 文件 | 内容 |
| --- | --- |
| `shortcuts.json` | 快捷键绑定与参数 |
| `gameSpeed.json` | 游戏速度与生效场景 |
| `speed.json` | 移动速度 / 固定速度 |
| `locale.json` | 界面语言 |
| `appearance.json` | 主题、配色、强调色、不透明度、侧栏 / 导航折叠 / 淡出与显示选项 |
| `panel-state.json` | 面板搜索、过滤、分页、上次打开的面板、窗口几何与展开分组 |
| `game-options-meta.json` / `game-options-pinned.json` | 便携设置记录的游戏选项与「启动时固定」设置 |
| `map-event.json` | 地图事件面板的视图模式、地图尺寸、有限视野、点击传送、刷新间隔等 |
| `map-layers.json` | 地图图层显隐（含网格、阴影、不可通行格、保存点、真实行走图） |
| `map-minimap.json` | 浮动小地图的位置、范围、透明度与显示设置 |
| `watcher.json` | 监视列表、浮层位置与交互设置 |
| `message-log.json` | 消息记录历史（仅在面板中开启持久化时写入） |
| `switch-locks.json` / `variable-locks.json` | 开关 / 变量锁定 |
| `item-locks.json` | 物品 / 武器 / 防具数量锁定 |
| `kv-storage.json` | 存读位置（保存的传送点）等键值数据 |
| `save-backups/` | 存档时间机器快照、索引与 `config.json` |
| `snapshots/` | 快照对比快照（每份一个 JSON 文件） |

说明：

- 路径按 `nw.App.startPath` 解析，避免启动器 / 快捷方式工作目录不同导致写到游戏目录之外。
- MZ 旧版本的 `www/cheat-settings/` 会在首次加载时自动迁移到游戏根目录的 `cheat-settings/`，迁移可从中断处继续。
- NW.js 下所有设置都写入游戏目录下的文件，不使用 `localStorage` —— NW.js 所有游戏共用一个用户目录，`localStorage`
  会跨游戏串设置。
- 写入使用「临时文件 + `fsync` + rename」原子写；JSON 损坏时先另存为 `<文件>.corrupt-<时间戳>`，不会直接覆盖原文件。
- 浏览器模式（没有 NW.js 文件系统）退回 `localStorage`，并按设置文件路径隔离 key。

## 工作原理

压缩包安装方式会替换游戏原始的 `main.js`；Go 安装器则改为在原始 `main.js` 中注入一小段加载代码，
不破坏其他插件对 `main.js` 的修改。两种方式最终都会加载：

`cheat/init/import.js` → `cheat/init/setup.js`（ES Module）→ 挂载 `MainComponent`（Vue 3 应用）。

可通过按钮或快捷键呼出 / 隐藏作弊菜单。主窗口与地图独立窗口通过 `EngineBridge` 在主窗口与子窗口之间转发引擎操作，
设置变更通过 `CrossWindowState` 广播同步。

## 故障排查

- **作弊窗口打不开**：按 <kbd>Ctrl</kbd>+<kbd>C</kbd>；若仍无反应，检查「快捷键」面板中 `toggleCheatModal` 是否被改为其他键，
  并打开开发者工具（<kbd>F12</kbd>）查看 `[cheat plugin]` 日志。
- **设置没有保存**：确认游戏目录（`nw.App.startPath`）可写。Program Files 等只读目录、杀毒软件占用会导致写入失败，
  控制台会出现 `[cheat plugin]` 警告；损坏的 JSON 会另存为 `*.corrupt-<时间戳>`。
- **还原存档后没变化**：还原的是磁盘存档。当前正在玩的槽位需要先在游戏内存档一次（或切到其他槽读档）再读取。
- **MZ 还原提示失败**：检查存档目录是否可写 / 文件是否被占用；写盘失败时不会更新存档索引，也不会提示成功。
- **快捷键失效或冲突**：打开「快捷键」面板检查重复绑定；重复绑定先注册者生效。旧配置缺少的参数会自动补齐，
  无法序列化的按键会被忽略。
- **预览页面空白或元素消失**：先禁用翻译 / 广告拦截类浏览器扩展再刷新；也可以查看页面底部诊断条，或在 URL 加上 `?debug=1`。

## 版本与发布

- `package.json` 的 `version` 是唯一的语义化版本来源（当前版本 `2.1.0`，发布日期与历史见 [`CHANGELOG.md`](CHANGELOG.md)）。
- 构建时 `tools/gen-version.mjs` 会把版本与 commit 写进 `cheat/version.js`（`RPGSEMVER` / `RPGVERSION`），
  面板右下角显示 `v<版本> · <commit>`。
- 每次发版请同时更新 `package.json`、`CHANGELOG.md`，并打 `vX.Y.Z` 标签；压缩包仍按 commit 短哈希命名。
- GitHub Actions 在推送到 `main`、`vue-3` 及相关 `pull_request` 时运行 `lint`、`format:check`、`test:coverage:check`（含单测）、
  `typecheck`、`make` 与 `test:packaging`，并上传 MV / MZ `.zip` 产物；浏览器性能预算套件也在 CI 中运行，
  单独的浏览器性能工作流仅支持手动触发。CI 还会在 MV / MZ 矩阵中每次重新下载测试游戏和 NW.js SDK，
  运行真实游戏的无头端到端测试。

## 许可证与致谢

本项目沿用上游的 [MIT License](LICENSE)。感谢
[Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin)、
[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin) 与
[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin) 等上游项目的贡献。
