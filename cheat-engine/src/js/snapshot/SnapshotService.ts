// 运行状态快照与对比入口。
//
// 快照只读：记录变量、开关、地图事件 / 独立开关、角色、战斗中的敌人、
// 队伍 / 系统统计、位置与交通工具、画面（天气 / 计时器 / 图片）、
// 插件数值与持有物品，之后和当前游戏或另一份快照比较。不会修改游戏，也不写入存档。
//
// 数据存到 cheat-settings/snapshots/，每份快照一个 JSON 文件，
// 最多保留 MAX_SNAPSHOTS 份；浏览器预览下退回 localStorage。
//
// 实现按职责拆分：
// - types.js：类型与常量
// - format.js：展示 / 时间 / 名称格式化
// - capture.js：从游戏运行时采集快照
// - storage.js：快照文件 / 浏览器存储读写
// - diff.js：快照对比
export { buildSnapshot, isSnapshotAvailable } from "./capture.js";
export {
  deleteSnapshot,
  didSnapshotReadFail,
  readSnapshots,
  saveSnapshot,
  updateSnapshotSummary,
  writeSnapshots,
} from "./storage.js";
export { compareSnapshots } from "./diff.js";
export { formatSnapshotTime } from "./format.js";
export { MAX_SNAPSHOTS, VERSION } from "./types.js";
export type {
  DiffBreakdown,
  DiffGroupKey,
  DiffKind,
  DiffRow,
  Snapshot,
  SnapshotActor,
  SnapshotBattle,
  SnapshotDiff,
  SnapshotEnemy,
  SnapshotLocation,
  SnapshotMapEvent,
  SnapshotPicture,
  SnapshotPluginValue,
  SnapshotScreen,
  SnapshotSelfSwitch,
  SnapshotSystem,
  SnapshotVehicle,
} from "./types.js";
