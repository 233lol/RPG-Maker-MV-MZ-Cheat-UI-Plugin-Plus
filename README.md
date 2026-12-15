# RPG-Maker-MV-MZ-Cheat-UI-Plugin-Plus

基于 [Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/Justype/RPG-Maker-MV-MZ-Cheat-UI-Plugin)、[paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/paramonos/RPG-Maker-MV-MZ-Cheat-UI-Plugin)、[notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin](https://github.com/notch1p/RPG-Maker-MV-MZ-Cheat-UI-Plugin) 修改而来。

Vue 2 + Vuetify 2 迁移至 Vue 3，UI 框架升级至 Vuetify 4，源码进一步迁移为 TypeScript + Vue 单文件组件。

## 2.0 版本亮点

- 源码迁移到 TypeScript + Vue 单文件组件（`.vue`，Options API）：模板在构建期编译为 render 函数，
  使用 runtime-only Vue，并由 `tsc` + `vue-tsc` 做严格类型检查。
- 新增 Go 一键安装器：单文件程序放到游戏根目录双击即可自动识别 MV / MZ；
  改为向原 `main.js` 注入加载入口，首次备份为 `main.js.cheat-backup`，重复运行可安全升级；
  MZ 同时给 `index.html` / `FOSSILindex.html` 注入入口，兼容 FOSSIL 游戏。
- 新增独立「角色」面板：遍历数据库全部角色（含未入队），可编辑身份、职业、等级、经验、参数、
  装备、技能与状态，并直接加入 / 移出队伍。
- 地图事件大升级：真实 tileset 地图、缩放 / 跟随 / 全图、可拖动浮动小地图、真实行走图与保存点图层；
  新增事件浏览器（搜索 / 过滤 / 排序 / 双向联动）与事件分析器。
- 新增「监视」联动与游戏内浮层：任意面板可用眼睛图标加入监视，关闭作弊窗口后浮层仍固定在游戏画面。
- 新增消息记录、存档槽总览、敌群 / 战斗、关于 / 诊断等面板。
- 新增「便携设置备份」：导出 / 导入外观、快捷键与显式改过的游戏选项，导入前显示校验与变更预览。
- 新增「查找功能」（Ctrl+P）：搜索面板、常用设置与快捷键动作。
- 新增浏览器 UI 预览：`pnpm preview` 无需游戏 / NW.js 即可查看完整界面。
- 压缩包体积从约 1.13 MB 降到约 0.76 MB：MDI 图标字体按实际使用子集化（约 400 KB → 12 KB），
  Roboto 只保留 Latin / Latin-ext；大表格分页、面板缓存与事件分析器刷新也做了性能优化。

## 变化 / 功能
- Vue 3 + Vuetify 4 重构，源码迁移到 TypeScript + Vue 单文件组件（`.vue`）
- Go 一键安装器：自动识别 MV / MZ，向 `main.js` 注入入口且可重复运行
- Makefile 构建系统
- 诸多 bug 修复
- 添加了角色技能修改
- 添加了「角色 / 队伍 / 装备」编辑：修改姓名 / 昵称 / 简介 / 职业，增删状态，按装备槽更换武器 / 防具，管理队伍成员与战斗顺序
- 添加了「全局变量」面板：以文件夹形式浏览 RPG Maker / 第三方插件定义的 JS 全局变量（自动过滤函数 / 方法），可进入嵌套对象（进入层级时自动清空搜索，避免内部变量被过滤）、直接修改数字 / 字符串 / 布尔值、用 JSON 编辑数组与对象、新增 / 删除属性，支持当前层搜索与递归深度搜索；支持按完整路径收藏变量，以及撤销最近 50 次修改
- 添加了「存档时间机器」面板：为任意存档槽留快照、一键回滚、导入导出（详见下文）
- 添加了物品 / 武器 / 防具数量锁定：按当前持有数量持续写回，可逐项或批量锁定
- 添加了地图事件工具：查看 / 切换任意事件的独立开关 A-D、执行公共事件、强制触发当前事件
- 地图面板升级：真实 tileset 地图、缩放 / 跟随 / 全图、图层开关、标记搜索、显式传送、地图尺寸调整，以及可开关的浮动小地图（Alt+N）；可另开只显示地图的独立窗口
- 传送面板的目的地预览新增「地图中心」按钮（只填入中心坐标，仍需点击传送），作弊界面覆盖层会恢复系统光标，游戏使用透明 / 自定义光标时不再出现无指针
- 地图事件浏览器：搜索 / 过滤 / 排序事件，查看活动页、触发方式、优先级、页面条件和首条文本；列表与地图标记双向联动，支持定位、传送、批量独立开关、刷新事件页、公共事件确认和跳转事件分析器
- 新增「事件分析器」：按面前 / 附近 / 浏览查找事件，查看触发方式、页面条件、开关变量与指令树（含公共事件递归与循环标记）
- 事件分析器支持「全图检索」：按对话 / 选项、脚本 / 注释、插件指令或事件名扫描全部地图、公共事件与敌群事件，支持进度、停止与分页，点击结果直接定位到对应事件页
- 添加了「消息记录」面板：捕获最近 1000 条对话（说话人 / 脸图 / 地图 / 时间 / 玩家选项），支持搜索、导出、清空与字号调整，可选择是否写入磁盘历史
- 消息记录头像、角色 / 敌人档案与数据库图标支持加密素材，以及 KCDev 等插件的合成脸图 / 立绘
- 添加了「游戏统计」面板：查看并修改游玩时长、步数、金钱、存档 / 战斗 / 胜利 / 逃跑次数，以及当前地图 / 坐标 / 队伍人数
- 添加了「监视」联动与游戏内浮层：开关 / 变量 / 事件 / 角色 / 战斗 / 物品 / 全局变量 / 统计等都能一键加入监视，关闭作弊窗口后仍固定显示
- 战斗面板支持编辑我方角色的 TP，并可增删我方状态
- 添加了「存档槽」总览：查看各槽位的地图 / 时长 / 存档时间 / 大小，直接读取或覆盖存档
- 添加了「关于」面板：显示版本 / 引擎 / 场景 / 地图 / 运行时版本与设置目录，可一键复制摘要或完整诊断信息
- 物品 / 武器 / 防具面板新增「类型」筛选：按游戏原生类型表（物品 itypeId、武器 wtypeId、防具 etypeId 含饰品）过滤，并记住上次选择
- 添加了「查找功能」（Ctrl+P）：搜索面板、常用设置与快捷键动作，支持方向键 / Enter 选择
- 添加了「便携设置备份」：导出 / 导入外观、快捷键与显式改过的游戏选项，导入前显示校验与逐项变更预览
- 添加了「游戏选项」固定：在作弊面板改过的总是奔跑 / 记住指令 / 音量会在每次启动时写回，可逐项取消固定；MZ 触屏 UI 也支持
- 战斗面板支持设置遇敌步数与冻结遇敌计数；实用工具的计时器支持冻结剩余时间或直接关闭
- 主窗口支持未使用时自动淡出，鼠标悬停或窗口重新获得焦点时恢复；标题栏眼睛按钮可关闭
- 浮动小地图支持单击选格、保存格子、双击传送和点击事件 / 角色标记打开面板；地图图层可显示不可通行格
- 地图事件浏览器支持擦除 / 恢复事件、移动事件到指定格子，以及站到事件旁边
- 状态效果与敌人名称支持悬停详情卡，显示说明、参数、奖励、行动、掉落与特性数量
- 角色装备槽支持锁定，游戏改动装备后会写回锁定装备，跨重启保留
- 战斗面板支持按行锁定 HP / MP / TP，敌方锁在战斗结束后自动清除
- 常规面板支持全队无敌；快捷键新增面板开关、全队无敌、随机遇敌与强制遇敌
- 新增「快照对比」：记录变量 / 开关 / 地图事件与独立开关 / 角色（含职业、称号、强化、按槽位的装备、图像与插件字段）/ 战斗中的敌人 / 队伍系统 / 位置 / 画面 / 插件数值 / 物品，与当前游戏或另一份快照对比；支持名称与说明编辑、前后互换、一键对比当前游戏、拍快照快捷键，并汇总新增 / 移除 / 修改、对超长结果分组截断提示、读取失败提示，提供带变更预览的总览页、开 / 关文案与货币单位；每份快照独立存于 `cheat-settings/snapshots/`
- 界面支持简体中文 / English / 日本語 / 한국어 切换，覆盖导航、全部面板与提示文案
- 主窗口支持拖动、缩放，并记住尺寸 / 位置；打开时自动聚焦、Tab 焦点循环并拦截键盘输入，避免打字时角色移动或误开菜单；主窗口、导航当前项与图标按钮提供基础 ARIA 语义
- 记住上次打开的面板
- 导航栏新增「设置」「存档」分组：游戏选项 / 外观 / 快捷键 / 关于、保存位置 / 存档槽 / 存档时间机器收进二级菜单，默认折叠并记住展开状态
- 面板的搜索词、过滤开关、分页大小和页码会持久化，下次打开保持上次状态
- 读档 / 新游戏 / 战斗结束 / 地图切换后，当前面板会自动刷新
- 设置 / 快照 / 快捷键配置损坏时自动备份并尝试恢复，减少升级或异常退出导致的数据丢失
- 完全离线化

## 界面预览

| 常用 | 战斗 |
| --- | --- |
| ![常用面板](assets/Screenshot-general.png) | ![战斗面板](assets/Screenshot-battle.png) |

| 地图事件 | 事件检查 |
| --- | --- |
| ![地图事件面板](assets/Screenshot-mapevent.png) | ![事件检查](assets/eventInspector.png) |

![调试 REPL](assets/repl.png)

## UI 预览（不需要游戏）

没有测试游戏、也不想装 NW.js 时，可以在普通浏览器里查看完整界面：

```shell
pnpm preview          # 默认开发构建；http://127.0.0.1:8080/preview/
pnpm preview --prod   # 使用生产构建预览（vendor + 业务代码都与 make 一致）
pnpm preview --port 9000
pnpm preview --port 9000 --host 0.0.0.0   # 局域网其他设备访问
```

- `pnpm preview` 会按当前模式重新生成 Vue / Vuetify / Shiki / CSS 与业务代码，
  因此 `--prod` 看到的就是生产构建的实际显示效果；也可以直接使用 `pnpm preview:prod`。
- 从其他设备访问时用 `--host 0.0.0.0`，再打开 `http://<本机IP>:9000/preview/`；
  直接访问 `/preview`（不带结尾斜杠）会自动重定向到 `/preview/`。
- 使用 `preview/mock-game.js` 的演示数据（角色 / 物品 / 事件 / 开关变量 / 图片 / 计时器等），
  复用真实的 `cheat/init/setup.js` 挂载作弊界面。
- 顶部工具栏可切换面板与界面语言；导航、面板状态、主题等交互与游戏内一致。
- **只用于人工查看界面，不是功能测试**：存档槽 / 时间机器依赖 NW.js 文件访问会显示提示，
  地图在没有 tileset 素材时回退雷达视图，消息记录初始为空。
- 设置为预览页自身 `localStorage`，不影响真实游戏；`preview/` 不会打进 MV/MZ 压缩包。
- 页面底部内置诊断条：界面未挂载 / 窗口不可见 / 页面报错时，会显示 URL、视口、
  窗口几何、计算样式和最近的错误，并可一键复制；也可以打开 DevTools Console 查看完整堆栈。
- 工具栏会显示「窗口已显示 / 窗口不可见」状态；排查时可访问 `?debug=1` 强制展开诊断条。
- 如果界面空白或元素消失，先禁用**翻译 / 广告拦截类浏览器扩展**再刷新（扩展可能隐藏或重排页面元素），
  仍无法恢复时把诊断条内容或 Console 报错反馈出来。
- 预览页面需要通过 HTTP 访问（ES Module 限制），不能直接双击 `preview/index.html`。

## 安装

两种方式任选其一：

1. **压缩包**：下载 `mv-*.zip` 或 `mz-*.zip`，直接解压覆盖到游戏根目录（包含 `Game.exe` 的那一层），
   文件会按 MV / MZ 的结构自动进入 `www/` 或根目录，详见下文「压缩包结构」。
2. **Go 一键安装器**：下载对应平台的 `cheat-installer-*`，放到游戏根目录双击运行；
   它会自动识别引擎，复制 `cheat/` 并向 `main.js` 注入入口，详见下文「Go 一键安装器」。

两种方式最终都会加载 `cheat/init/import.js`。安装器首次修改 `main.js` / HTML 入口前会备份为
`<文件>.cheat-backup`；压缩包方式会直接替换 `main.js`，升级前建议先保留游戏原始的 `main.js`。

MZ 游戏如果使用 [FOSSIL](https://github.com/FossilMZ/fossil-MV-MZ)，启动的是 `FOSSILindex.html`
而不是 `js/main.js`，压缩包方式需要在游戏根目录的 `index.html` 和已有的 `FOSSILindex.html` 中、
启动游戏的 `<script>` 之前各加一行：

```html
<script type="text/javascript" src="cheat/init/import.js"></script>
```

Go 安装器会自动完成这一步（含 FOSSIL 重建入口后仍保留入口标签），无需手动修改。

从 1.4 升级可直接覆盖安装：既有设置、快捷键与存档快照保持兼容，旧版设置目录会在首次加载时自动迁移。

## 构建

### 前置要求

- [Node.js](https://nodejs.org/) >= 22（构建与无头测试；测试脚本使用内置 `WebSocket`）
- [pnpm](https://pnpm.io/)
- GNU Make（Windows 可通过 `winget install GnuWin32.Make`、`choco install make` 或 `scoop install make` 安装）
- [Go](https://go.dev/) >= 1.22（仅构建 Go 安装器时需要）

构建脚本不依赖任何 POSIX shell 工具（`find` / `ln` / `printf` / `rm` 已由 `tools/*.mjs` 等替代），Windows / macOS / Linux 上均可直接运行 `make`，无需 Git Bash 或 WSL。

### 构建命令

```shell
# 安装依赖并打包 MV + MZ
pnpm i && make

# 仅打包 MV
make mv

# 仅打包 MZ
make mz

# 使用 Vue 开发构建打包（组件告警 + Devtools，排查问题时用）
make dev

# 切回 Vue 生产构建并重新打包
make prod

# 构建 Go 一键安装器（内置生产版 MV/MZ 作弊文件）
make installer

# 只跑安装器单测
make test-installer

# 清理构建产物
make clean
```

`make` / `make mv` / `make mz` 每次构建都会强制使用 Vue 生产构建，即使之前执行过 `make dev`，也不会把开发版误打包进产物；`make dev` 仅在本次打包使用开发构建。

### 开发检查

```shell
pnpm run lint          # ESLint
pnpm run format        # Prettier 自动格式化
pnpm run format:check  # 只检查格式（CI 使用）
pnpm run typecheck     # 类型检查：tsc（.ts）+ vue-tsc（.vue）+ src/js 严格空值检查
pnpm run build:cheat   # 生产构建：转译 src，按面板拆分 chunk 并合并共享模块
pnpm run test:unit     # node --test 单测（纯函数 / 设置迁移 / 启动入口），不需要游戏 / nwjs-sdk
pnpm run test:coverage # 查看覆盖率报告（Node.js >= 22.8）
pnpm run test:coverage:check # 覆盖率门槛（CI 使用）
pnpm run test:packaging # 压缩包结构测试，需要先 make 生成 vendor 文件
make check             # lint + format:check + test:unit + typecheck
```

Vue 组件使用单文件组件（`.vue`，Options API）：`<template>` 在构建时由 `@vue/compiler-sfc` 编译成 render 函数，样式仍集中在 `css/main.css`；`.vue` 的脚本与模板由 `vue-tsc` 检查（隔离的 TypeScript 6 API，见 `tools/vue-typecheck/`）。已开启 `strictNullChecks` / `strictFunctionTypes` / `strictPropertyInitialization` / `strictBindCallApply` / `useUnknownInCatchVariables` / `noUnusedLocals` / `noUnusedParameters` / `noUncheckedIndexedAccess`；`noImplicitAny` / `noImplicitThis` 仍按目录分阶段推进。

代码风格配置见 `.editorconfig`、`.prettierrc.json`、`eslint.config.mjs`。ESLint 目前覆盖 JS 工具、测试、预览页与 MV/MZ 的 `main.js` 引导脚本；`cheat-engine/src` 下的 TS / Vue 由 `tsc` + `vue-tsc` 检查（typescript-eslint 尚未支持项目使用的 TypeScript 7）。RPG Maker 在运行时注入大量全局变量（`$gamePlayer`、`DataManager` 等），因此引导脚本关闭了 `no-undef`。

单元测试除纯函数外，还会用 `node:vm` 执行 classic script 形式的 `cheat/init/import.js`，覆盖低版本 NW.js 提示、ResizeObserver 循环错误过滤与重复加载保护；地图事件面板「只写设置文件、不碰 localStorage」也有独立回归用例。

共享文案（搜索、分页、刷新、导航名称等）集中在 `cheat-engine/src/js/strings.ts`，通过 `t("common.search")` 读取；面板内的一次性游戏名词仍保留在各自模板中，避免为改一个词引入额外间接层。

构建产物位于项目根目录：
- `mv-<commit-hash>.zip` / `mz-<commit-hash>.zip`
- `mv-latest.zip` / `mz-latest.zip`（指向最新构建的符号链接；Windows 上无符号链接权限时自动退化为复制）

### 压缩包结构

MV 游戏的可执行文件所在目录下是 `www/`，而 MZ 游戏直接以 `js/`、`index.html` 为游戏根目录，因此两个压缩包的顶层结构不同：

| 压缩包 | 顶层目录 | 说明 |
|---|---|---|
| `mv-*.zip` | `www/cheat/`、`www/js/main.js` | 解压到游戏根目录后文件会进入 `www/` |
| `mz-*.zip` | `cheat/`、`js/main.js` | 解压到游戏根目录后文件直接在根目录 |

两者均直接解压覆盖到游戏根目录（包含 `Game.exe` 的那一层）即可，无需手动切换目录。

### Go 一键安装器

`make installer` 会生成当前平台的安装器（Windows 为 `cheat-installer.exe`，Linux / macOS 为
`cheat-installer`），内置当前生产版的 `cheat/` 文件。把程序放到游戏根目录（包含 `Game.exe`
的目录）后**双击运行**即可，不需要手动解压或选择目录：

```shell
# 只生成当前平台
make installer

# 一次生成 Windows / Linux / macOS（amd64 + arm64）的安装器
make installer-all

# 只跑安装器测试（需要 Go 1.22+）
make test-installer

# 也可以用 pnpm 脚本（会自动补齐生产构建）
pnpm run build:installer
pnpm run build:installer:all
pnpm run test:installer
```

`make installer-all` 会生成：

| 产物 | 平台 |
|---|---|
| `cheat-installer-windows-amd64.exe` | Windows x64 |
| `cheat-installer-windows-arm64.exe` | Windows ARM64 |
| `cheat-installer-linux-amd64` | Linux x64 |
| `cheat-installer-linux-arm64` | Linux ARM64 |
| `cheat-installer-darwin-amd64` | macOS Intel |
| `cheat-installer-darwin-arm64` | macOS Apple Silicon |

构建使用 `CGO_ENABLED=0` 的静态二进制，交叉编译不需要目标平台工具链。也可以手动指定目标：

```shell
node tools/build-installer.mjs --targets linux/amd64,darwin/arm64
node tools/build-installer.mjs --target windows --arch amd64 --out cheat-installer.exe
```

macOS 首次运行未签名程序时，可能需要在「系统设置 > 隐私与安全性」中允许，或执行
`xattr -d com.apple.quarantine ./cheat-installer-darwin-arm64`。

安装器会：

- 自动查找 `index.html` + `js/main.js`（根目录或 `www/`，也支持 `package.json` 的 `main` 指向），
  再根据 `js/rmmz_core.js` / `js/rpg_core.js` 判断 MV 或 MZ；
- 把内置的 `cheat/` 复制到网页根目录（MV 通常是 `www/cheat`；MZ 通常是根目录 `cheat`，
  部分带 `www/` 的部署会自动跟随入口所在目录）；
- **修改而不是覆盖** `js/main.js`：在文件末尾注入一段加载 `cheat/init/import.js` 的代码；
  MZ 还会在 `main.run()` 之前注入错误隔离，作弊模块加载失败不会阻止游戏启动；
- MZ 会同时给 `index.html` 以及已存在的 `FOSSILindex.html` 插入
  `<script src="cheat/init/import.js"></script>`，兼容通过 FOSSIL 启动、不执行
  `js/main.js` 的游戏；`index.html` 的标签会被 FOSSIL 重建入口时继承（失败时自动回退到
  `</body>` 前或文件末尾）；
- 第一次修改前把原文件备份为 `<文件>.cheat-backup`（`js/main.js`、`index.html`、
  `FOSSILindex.html` 各自备份，已存在则不覆盖，保留最早的原始文件）；
- 如果入口文件已经包含作弊入口（包括旧版压缩包整份替换的文件），跳过修改，只更新 `cheat/` 文件。
  因此直接重复运行即可升级插件，入口文件不会被重复注入。

需要还原原版入口时，手动把对应的 `.cheat-backup` 复制回原文件名即可。
安装器默认使用程序所在目录，也支持 `-path <目录>`、`-engine mv|mz`、`-no-pause` 等参数；
Linux 下可执行 `./cheat-installer -path /path/to/game`。

### Vendor 构建脚本

| 命令 | 产物 | 说明 |
|---|---|---|
| `pnpm run vendor:shiki` | `cheat-engine/www/cheat/libs/shiki.bundle.mjs` | Shiki 语法高亮引擎（esbuild 打包，生产压缩） |
| `pnpm run vendor:shiki:dev` | `cheat-engine/www/cheat/libs/shiki.bundle.mjs` | 同上但未压缩且内联 sourcemap（排查问题时用） |
| `pnpm run vendor:vuetify` | `cheat-engine/www/cheat/libs/vuetify.js` | Vuetify 4 ESM（esbuild 打包，生产压缩） |
| `pnpm run vendor:vuetify:dev` | `cheat-engine/www/cheat/libs/vuetify.js` | 同上但未压缩（Vuetify 堆栈可读，排查问题时用） |
| `pnpm run vendor:vue` | `cheat-engine/www/cheat/libs/vue.js` | 复制 runtime-only 生产构建 `vue.runtime.esm-browser.prod.js`（SFC 模板已预编译） |
| `pnpm run vendor:vue:dev` | `cheat-engine/www/cheat/libs/vue.js` | 复制 runtime-only 开发构建（有告警 + Devtools，排查问题时用） |
| `pnpm run vendor:assets` | `css/vuetify.css`, `css/materialdesignicons.css`, `fonts/*` | 从 npm 包复制 CSS 和字体 |
| `pnpm run vendor:libs` | - | 运行 `vendor:vuetify` + `vendor:vue` + `vendor:assets` |

`make vendor` 可一键执行全部 vendor 构建。

Vendor 构建由 Makefile 依赖自动触发，无需手动执行。

## 无头测试

在仓库根目录放置两个测试游戏（已被 `.gitignore` 忽略）：

```
mv/   # MV 游戏，需包含 www/index.html
mz/   # MZ 游戏，需包含 index.html
```

测试使用 `nwjs-sdk` 无头运行（窗口 `show: false`，不弹窗），自动找到 `nw`：

```shell
pnpm test           # MV + MZ + 压缩包结构
pnpm test:mv        # 只测 MV
pnpm test:mz        # 只测 MZ
```

`pnpm test` 会先用逐文件 `test` 构建跑 MV / MZ 端到端测试（e2e 直接导入内部模块），
结束后再重新构建生产包并校验压缩包结构；`test:mv` / `test:mz` 只跑对应游戏的 e2e。

| 环境变量 | 说明 |
|---|---|
| `NWJS_PATH` | 指定 `nw` 可执行文件；默认自动查找 scoop / PATH 中的 `nwjs-sdk` |
| `NW_TEST_GPU=1` | 使用真实 GPU；默认用 SwiftShader 软件 WebGL，保证无显示器环境也能跑 MZ |
| `NWJS_ARGS` | 追加传给 nw.js 的参数 |
| `NW_TEST_KEEP_PROFILE=1` | 测试结束后保留临时用户目录 |

每轮测试会：

- 把当前 `cheat-engine/www/cheat` 同步到测试游戏（MV 为 `www/cheat`，MZ 为 `cheat`），并替换 `main.js`；
- 备份并在结束后还原设置目录（MV 为 `www/cheat-settings/`，MZ 为 `cheat-settings/`）与 `save/global.*`，测试只用空闲存档槽，不覆盖现有存档；
- 覆盖启动、UI 挂载、全部面板、键盘快捷键、穿墙 / 速度 / 游戏速度 / 随机遇敌 / 无敌、金币 / 等级 / 变量 / 开关 / 传送 / 地图事件 / 游戏统计、快捷键与设置在磁盘上的持久化，以及存档时间机器的保存 / 快照 / 还原 / 复制到其他槽 / 快速读取 / 导入导出；
- 覆盖新增工具：敌人 / 技能 / 职业数据库编辑器的草稿、写回、丢弃、重置与搜索，TCG 信息卡翻面 / 关闭，角色 / 敌人档案，消息记录的捕获 / 转义 / 脸图 / 搜索 / 清空，事件分析器的浏览 / 指令树 / 引用值 / 监视 / 从单条指令执行，以及地图真实视图、小地图覆盖层与独立地图窗口；
- 覆盖稳定性回归：分页 `All` 边界与过滤后页码回收、原子写入失败清理、初始化提示队列及 20 条上限、弹层（菜单 / snackbar / tooltip）点击拦截、技能字段缺失、对象变量 JSON 编辑、传送坐标 / 地图校验、game-ready 保护、Vue `markRaw`、损坏的存读位置数据、物品数量与技能增删、恢复默认快捷键、自动快照保留份数裁剪与旧快照回填标记；
- 校验 `tools/pack.mjs` 生成的 MV / MZ 压缩包目录结构、`main.js` 内容，以及 `main.js` 引用的入口路径确实存在于压缩包内。

要求 Node.js >= 22（测试脚本使用内置 `WebSocket` 连接 nw.js 的 CDP；仓库根目录提供了 `.nvmrc`）。

## 性能测试

性能回归以真实浏览器界面测试为主（`tests/perf/browser.mjs`）：无头 Chromium 打开 `preview/`
页面，放大演示数据后真实操作导航、搜索框、分页、排序、筛选、标签页、数据库草稿、消息记录
虚拟列表、地图事件浏览器、事件分析器、全局变量深度搜索、快照对比、查找功能和弹层，测量从
操作到 Vue 渲染 / 布局完成 / 下一帧绘制的耗时、长任务、回流与样式重算次数、DOM 节点数，
并通过两轮全导航循环检查 keep-alive 后的 DOM / JS Heap 增长。全部导航面板的首次打开和热切换
都单独计量。存档时间机器依赖文件系统，其完整读写流程由 NW.js 无头端到端测试覆盖。

```shell
pnpm run test:perf              # 浏览器界面性能测试（需要 Chromium / Chrome）
pnpm run test:perf:compare      # 与优化前提交对比（默认 4e71ddd^）
pnpm run test:perf:js           # 纯 JS 逻辑性能基准（可选，不启动浏览器）
pnpm run test:perf:compare:js   # 纯 JS 逻辑基准的优化前后对比
```

`CHROME_PATH` 可指定浏览器可执行文件；`PERF_SAMPLES` 调整采样轮数（默认 5），
`PERF_BUDGET_SCALE` 放宽预算倍率（例如 CI 使用 1.5）。浏览器用例默认按「点击到下一帧」
判断预算，首次打开单独记录耗时并检查预算；长任务、DOM 增长和 JS Heap 增长也有对应预算。
搜索 / 分页 / 草稿 / 快照等交互会校验结果后再计入统计；JSON 输出包含 CDP `Performance`
指标（布局 / 样式重算 / 脚本耗时、JS Heap 等）以及 `PerformanceObserver` 长任务统计。

## 项目结构

| 路径 | 说明 |
|---|---|
| `cheat-engine/src/` | Cheat UI 源码 (Vue 3 单文件组件 + Vuetify 4 + TypeScript) |
| `cheat-engine/www/cheat/` | 构建产物（`tools/build-cheat.mjs` 从 `src/` 生成）+ 静态资源 |
| `cheat-engine/src/panels/` | 各功能面板（`.vue` 单文件组件） |
| `cheat-engine/src/components/` | 通用 UI 组件（`.vue`：`SearchField`、`RefreshButton`、`PaginationFooter` 等） |
| `cheat-engine/src/components/PaginationFooter.vue` | 统一分页栏（每页条数 / 范围 / 页码 / 跳转） |
| `cheat-engine/src/js/` | 工具函数 / Cheat API |
| `cheat-engine/src/js/SettingsPath.ts` | MV/MZ 设置目录与旧目录迁移 |
| `cheat-engine/src/js/LockService.ts` | 全局开关 / 变量锁定服务 |
| `cheat-engine/src/js/AtomicFile.ts` | 原子写入 JSON / 文本文件 |
| `cheat-engine/src/js/GameState.ts` | 游戏数据就绪检查 |
| `cheat-engine/src/js/PaginationHelper.ts` | 统一分页计算（含“全部”，大表格可关闭） |
| `cheat-engine/src/js/strings.ts` | 共享 UI 文案 + 多语言入口（`t()` / `formatNumber()` / `formatDateTime()`） |
| `cheat-engine/src/js/locales/` | 简体中文 / English / 日本語 / 한국어 文案表（支持 `{count}` 复数） |
| `cheat-engine/src/js/LocaleService.ts` | 语言检测与持久化 |
| `cheat-engine/src/js/PanelState.ts` | 面板筛选 / 分页状态持久化与 mixin |
| `cheat-engine/src/js/GameDataState.ts` | 统一游戏数据变化事件 |
| `cheat-engine/src/js/GameDataWatcher.ts` | 面板自动刷新 mixin |
| `cheat-engine/src/js/save-backup/` | 存档时间机器拆分模块（格式 / 编解码 / 索引 / 导入导出 / 设置） |
| `cheat-engine/src/js/actor/` | 角色 / 队伍 / 装备编辑的纯逻辑模块 |
| `cheat-engine/src/js/global-object/` | 全局变量拆分模块（名称 / 格式化 / 编辑 / 扫描） |
| `cheat-engine/src/js/game-system/` | 游戏统计读取 / 写入（时长 / 步数 / 次数 / 金钱） |
| `cheat-engine/src/js/map-event/` | 地图事件识别规则与事件工具（独立开关 / 公共事件） |
| `cheat-engine/src/js/map/` | 真实地图 / 小地图渲染、标记与传送 |
| `cheat-engine/src/js/message/` | 消息记录捕获、存储与展示 |
| `cheat-engine/src/js/event-analyzer/` | 事件分析器指令树 / 引用追踪 |
| `cheat-engine/src/js/watch/` | 监视项来源与浮层数据 |
| `cheat-engine/src/js/portable-settings/` | 便携设置导出 / 导入 |
| `cheat-engine/src/js/battle/` | 敌群 / 战斗工具 |
| `cheat-engine/src/js/about/` | 关于面板版本 / 环境信息 |
| `cheat-engine/src/js/nav-items.ts` | 导航目录（主窗口与 Ctrl+P 查找共用） |
| `cheat-engine/src/js/ClickGuard.ts` | 作弊 UI / 弹层点击拦截 |
| `cheat-engine/src/init/` | 插件入口 & 初始化 |
| `cheat-engine/www/cheat/libs/` | 第三方库 (Vue, Vuetify, Shiki，由 vendor 脚本生成) |
| `cheat-engine/www/cheat/css/` | 样式文件 |
| `cheat-engine/www/cheat/fonts/` | Material Design Icons 字体 |
| `cheat-engine/www/_cheat_initialize/mv/` | MV 替换用 `main.js`（旧压缩包方式） |
| `cheat-engine/www/_cheat_initialize/mz/` | MZ 替换用 `main.js`（旧压缩包方式） |
| `installer/` | Go 一键安装器源码：游戏识别、幂等注入、内置 payload 解压 |
| `installer/assets/payload.zip` | 安装器内置的生产版 `cheat/`（由 `tools/build-installer.mjs` 生成） |
| `tools/` | Vendor 构建脚本、`build-cheat.mjs`（TS/Vue → 运行时 JS）、`pack.mjs`（压缩包）、`build-installer.mjs`（Go 安装器）、`preview-server.mjs` |
| `tools/pack-lib.mjs` | `pack.mjs` 与 `build-installer.mjs` 共用的目录收集逻辑 |
| `tools/vue-typecheck/` | 隔离的 `vue-tsc` + TypeScript 6 API 工作区（`.vue` 类型检查） |
| `tools/preview-server.mjs` | 浏览器 UI 预览用的零依赖静态服务器（`pnpm preview`） |
| `tools/preview.mjs` | `pnpm preview` 入口：按 `--prod` / dev 重新生成 vendor + 业务代码后启动预览 |
| `preview/` | 浏览器 UI 预览页与 mock 游戏数据（不打包进 MV/MZ 压缩包） |
| `tests/` | nw.js 无头端到端测试（需要测试游戏与 nwjs-sdk） |
| `tests/unit/` | `node --test` 纯函数 / 设置迁移 / 启动逻辑单元测试（CI 可直接运行） |
| `tests/unit/import-bootstrap.test.mjs` | 用 `node:vm` 执行 classic `init/import.js`，测试版本提示、错误过滤与重复加载保护 |
| `tests/run-packaging.mjs` | 只跑压缩包结构测试，不需要测试游戏 |
| `CHANGELOG.md` | 版本变更记录 |

## 工作原理

压缩包安装方式会替换游戏原始的 `main.js`；Go 安装器则改为在原始 `main.js` 中注入一小段加载代码，
不破坏其它插件对 `main.js` 的修改。两种方式最终都会加载 `cheat/init/import.js` →
`cheat/init/setup.js` (ES Module) → 挂载 `MainComponent`。

可通过点击对应按钮或快捷键呼出/隐藏作弊菜单。

## 设置与数据目录

作弊插件自己的持久化数据保存在游戏根目录下（不是游戏存档目录）：

| 引擎 | 设置目录 |
| --- | --- |
| MV | `www/cheat-settings/` |
| MZ | `cheat-settings/` |

| 文件 | 内容 |
| --- | --- |
| `shortcuts.json` | 快捷键绑定与参数 |
| `gameSpeed.json` | 游戏速度与生效场景 |
| `speed.json` | 移动速度 / 固定速度 |
| `locale.json` | 界面语言 |
| `panel-state.json` | 面板搜索、过滤、分页、上次打开的面板与窗口几何 |
| `map-event.json` | 地图事件面板的有限视野、点击传送、刷新间隔与地图尺寸 |
| `map-layers.json` | 地图图层显隐（含保存点图层） |
| `map-minimap.json` | 浮动小地图的位置、范围与显示设置 |
| `watcher.json` | 监视列表、监视浮层位置与交互设置 |
| `message-log.json` | 消息记录历史（仅在面板中开启持久化时写入） |
| `switch-locks.json` / `variable-locks.json` | 开关 / 变量锁定 |
| `item-locks.json` | 物品 / 武器 / 防具数量锁定 |
| `kv-storage.json` | 存读位置（保存的传送点） |
| `save-backups/` | 存档时间机器快照与索引 |

说明：

- 路径按 `nw.App.startPath` 解析，避免启动器 / 快捷方式的工作目录不同导致写到游戏目录之外；
- MZ 旧版本的 `www/cheat-settings/` 会在首次加载时自动迁移到游戏根目录的 `cheat-settings/`，迁移可从中断处继续；
- NW.js 下所有设置都写入游戏目录下的文件，不使用 localStorage —— NW.js 的所有游戏共用一个用户目录，localStorage 会跨游戏串设置；
- 写入使用「临时文件 + `fsync` + rename」原子写；JSON 损坏时先另存为 `<文件>.corrupt-<时间戳>`，不会直接覆盖原文件；
- 浏览器模式（没有 nw.js 文件系统）才退回 localStorage，并按设置文件路径隔离 key；NW.js 始终走文件。

## 存档时间机器

作弊最怕把存档改坏，这个面板提供「后悔药」。默认快捷键 <kbd>Ctrl</kbd>+<kbd>B</kbd>（可在「快捷键」面板改）。

| 功能 | 说明 |
|---|---|
| 全自动快照 | 快照只有两个产生时机，都由插件自动完成：**游戏内存档后**、**每次还原前**。没有「手动新建」，也不需要填备注 |
| 存档时自动快照 | 接管 `DataManager.saveGame`，游戏内存档后自动留一份。**默认关闭**，需要在面板上打开（不主动往玩家硬盘写东西） |
| 还原前自动快照 | 每次还原前自动为「被覆盖的那一份」留快照，所以还原本身也能再还原回去。**不受开关影响，始终保留**；如果这次快照失败，还原会中止而不是直接覆盖 |
| 保留份数 | 每个存档槽只保留最近 N 份（可调，默认 5） |
| 还原到原槽位 | 把快照写回它自己的存档槽；覆盖前会自动为被覆盖的存档留一份快照，所以这一步也能再回退 |
| 还原到其他槽位 | 把这份快照复制成**另一个**存档槽（原槽位不受影响），用来把旧进度拉成一份新存档 |
| 导入 / 导出 | 全部快照导出成一个 JSON（含数据），可在别的机器 / 别的存档号导入，导入不会覆盖已有快照 |
| 清空 | 清空全部快照 |

导入保护：文件上限 64 MB、单次最多 5000 份快照；格式版本不匹配或数据校验失败会拒绝/跳过对应内容。
导出使用原子写入，避免中途崩溃留下半截 JSON。

「每 N 次存档留一份」的语义是**存档次数是 N 的整数倍时留档**（N=1 即每次都留），
所以改动 N 之后触发点会跟着变。

每一行都列出了区分快照所需的信息：**槽位**（`#N`，当前载入的槽位高亮并带 ⬇ 标记）、**第几次存档**、
**地图名**、**存档内时长**、**文件大小**、**该存档的存档时间**，以及**快照自身的抓取时间与相对时间**
（被还原过的快照还会标出还原次数）。

自动快照两道保险，避免刷爆磁盘：

- 用 `$gameSystem._saveCount` 去重 —— 保证「一次存档 = 最多一份快照」（引擎内部的重复调用不会重复留档）；
  `_saveCount` 为 0（部分自动存档插件不调用 `onBeforeSave`）时不做去重，宁可多留一份；
  开始新游戏 / 读档后会清空去重标记，避免下一周目被上一周目的记录误伤；
- 存档失败（`saveGame` 返回 false）时不留快照；钩子里的任何异常都被吞掉并只打警告，**绝不影响游戏本身的存档流程**。

「还原前快照」也按存档次数精确判定：当前存档已经留过档就不再重复留，没留过（例如插件关闭期间存的档）就一定补一份，保证任何一次还原都有退路。
**如果这一次备份失败（目录只读、磁盘满、存档格式无法读取等），还原会直接中止**，不会出现「原存档被覆盖但没有任何退路」。
还原到**空槽位**时不会去备份那个空槽位（否则会凭空多出一份空快照）。

自动快照设置存在 `<设置目录>/save-backups/config.json`（MV 为 `www/cheat-settings`，MZ 为游戏根目录的 `cheat-settings`；
设置目录以 nw.js 的应用启动目录（`nw.App.startPath`）为根解析，不受快捷方式 / 启动器工作目录影响；默认值即下面这份）：

```json
{ "autoOnSave": false, "autoSaveInterval": 1, "autoKeep": 5 }
```

存档内进度（地图 / 时长 / 存档时间）：

- 时长 / 存档时间优先取引擎自己的存档头：MV 用 `DataManager.loadSavefileInfo`，MZ 用 `DataManager.savefileInfo`，
  与游戏内「读取」列表显示的值一致；
- 地图信息靠解压整份存档：MV 是 LZString base64（`.rpgsave`），MZ 是 pako（`.rmmzsave`）。
  注意 `www/js/libs/lz-string.js` 是 UMD 包装，**在 nw.js 下只挂 `module.exports`、不会设置 `window.LZString`**，
  所以本插件按「全局 → 模块 → require 备选路径」依次取用；MZ 的 pako 同理；
- 部分老版本 MV 的存档里根本没有 `_playtime`，这种情况时长显示「未记录」，不会瞎编；
- 地图 ID 的位置因版本而异，`player.map._mapId` 与顶层 `map._mapId` 都会尝试；
- 打开面板时会尝试给**旧版本建的快照**补上缺失的时长 / 存档时间（只改元数据，不动快照数据）：
  存档时间只在该槽位当前存档与快照创建时间吻合时才采用存档头，避免之后又存过档时把旧快照的时间永久改成新存档的时间；
- 存档头里也没有时长时（老版本 MV），会从快照自己那份存档数据里读 `system._framesOnSave`
  —— 这正是引擎算 `playtime` 的原料（`_framesOnSave + _frames`，存档那刻 `_frames` 归零）；
- 缺地图名 / 时长的旧快照直接读**快照自己的载荷**补 `map._mapId` / `player.map._mapId`，
  不再依赖当前槽位的存档文件是否存在（存档被删、只剩快照时也能补）；
- 快照自己没记时长时，表格会实时借用该槽位存档头的值来显示（不写回，避免把近似值固化成事实）。

数据位置：`<设置目录>/save-backups/`（MZ 旧版本的 `www/cheat-settings/` 会在首次加载时自动迁移到游戏根目录的 `cheat-settings/`）。

```
index.json                    # 快照索引（元数据）
<id>.json                     # 单份快照的元数据
<id>.rpgsave                  # MV：快照数据（JSON + LZString，可直接改名回存档）
<id>.rmmzsave                 # MZ：快照数据（pako，可直接改名回存档）
```

快照文件编码与当前引擎的存档一致，所以也可以直接改名成 `fileN.rpgsave` / `fileN.rmmzsave`
放回对应的 `save/` 目录使用。

还原时会同步更新 MV 的 `global.rpgsave` / MZ 的 `global.rmmzsave` 存档索引，因此「还原到其他槽位」后
游戏内读档列表能立即看到该存档，不会出现文件存在但列表里找不到的情况。

两点注意：

- 快照读写走文件系统；实际存档的读取 / 还原按引擎格式处理（MV LZString、MZ pako），因此 nw.js 下可用；浏览器环境没有文件系统，快照面板不可用。
- 还原的是**磁盘上的存档**。如果你正在游玩的就是那个槽位，游戏内存里仍是旧进度，需要先在游戏内存一次档（或切到别的槽读档）再读取，改动才会生效 —— 面板会弹窗明确提示这一点。

MZ 的存档写入使用「同目录临时文件 + `fsync` + rename」的同步原子写；写盘失败会中止还原，
不会出现文件没写成但存档索引已经更新、界面却提示成功的情况。

### 数据保护 / 自恢复

- `index.json` 损坏或丢失时，会用 `<id>.json` 元数据重建快照索引，不会让磁盘上已有的快照从列表里消失；
- 导入快照中途失败时，已经成功写入的条目仍会登记进索引，避免留下找不到的孤儿文件；
- 快照 / 设置文件解析失败时，原文件会先改名为 `.corrupt-<时间戳>` 留档，不会在下一次写入时被整份覆盖；
- 原子写会 `fsync` 临时文件和父目录，并清理一天前的旧 `.tmp` 文件；
- 浏览器模式（无 nw.js 文件系统）按文件路径隔离 localStorage key，避免开关锁 / 变量锁 / 速度设置互相覆盖；
- 旧版 `shortcuts.json` 缺少的 `param` 字段会在加载时自动补齐；无法序列化的键码会被拒绝，不会写坏配置；
- 变量锁定使用 `structuredClone` 保留 `Date` / `Map` / `Set` 等类型，不再用 JSON 深拷贝改写原值。

### 故障排查

- **作弊窗口打不开**：按 <kbd>Ctrl</kbd>+<kbd>C</kbd>；若仍无反应，检查「快捷键」面板里 `toggleCheatModal` 是否被改成其他键，并打开开发者工具（<kbd>F12</kbd>）查看 `[cheat plugin]` 日志。
- **设置没有保存**：确认游戏目录（`nw.App.startPath`）可写。Program Files 等只读目录、杀毒软件占用会导致写入失败，控制台会出现 `[cheat plugin]` 警告；损坏的 JSON 会另存为 `*.corrupt-<时间戳>`。
- **还原后没变化**：还原的是磁盘存档。当前正在玩的槽位需要先在游戏内存档一次（或切到别的槽读档）再读取，详见上文。
- **MZ 还原提示失败**：检查存档目录是否可写 / 文件是否被占用；写盘失败时不会更新存档索引，也不会提示成功。
- **快捷键失效或冲突**：打开「快捷键」面板检查重复绑定；重复绑定先注册者生效。旧配置缺少的参数会自动补齐，无法序列化的按键会被忽略。

## Git 仓库说明

`libs/`、`css/`、`fonts/` 中的 vendor 文件**未纳入 git 跟踪**（见 `.gitignore`），clone 后需通过以下命令生成：

```shell
pnpm run vendor:libs   # 生成 vue.js + vuetify.js + CSS + fonts
pnpm run vendor:shiki  # 生成 shiki.bundle.mjs
make vendor            # 生成全部 vendor 文件
```

最简单的方式是直接 `pnpm i && make`，构建时会按依赖自动补齐全部 vendor 文件。

## 版本与发布

- `package.json` 的 `version` 是唯一的语义化版本来源（当前开发版本 `2.1.0`，计划发布，发布日期见 [`CHANGELOG.md`](CHANGELOG.md)；上一版本 `2.0.0`）。
- 构建时 `tools/gen-version.mjs` 会把版本与 commit 写进 `cheat/version.js`（`RPGSEMVER` / `RPGVERSION`），面板底部显示 `v<版本> · <commit>`。
- 每次发版请同时更新 `package.json`、`CHANGELOG.md`，并打 `vX.Y.Z` 标签；压缩包仍按 commit 短哈希命名。
- 版本历史见 [`CHANGELOG.md`](CHANGELOG.md)。

## CI

GitHub Actions 在推送到 `main`、`vue-3`（以及相关 `pull_request`）时执行：

1. `pnpm run lint`、`pnpm run format:check`
2. `pnpm run test:unit`（纯函数单测）
3. `pnpm run test:coverage:check`（覆盖率报告与最低门槛）
4. `pnpm run typecheck`（`tsc` + `vue-tsc` + `src/js` 严格空值检查）
5. `make` 构建 MV / MZ 压缩包
6. `pnpm run test:packaging` 校验压缩包目录结构与入口路径

最后上传两个 `.zip` 产物。完整的 nw.js 无头测试仍需本地准备 `mv/`、`mz/` 测试游戏，未放进 CI。

## 许可证

参见原项目许可证。
MIT License