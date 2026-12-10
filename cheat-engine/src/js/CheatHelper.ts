// 作弊动作入口。
//
// 具体实现按职责拆到 `js/cheat/` 下：
// - general.js：无敌、穿墙、作弊窗口开关
// - game-speed.js：全局游戏倍速
// - speed.js：角色移动速度 / 固定速度
// - scene.js：标题 / 存档 / 读档场景与快速存读档
// - save.js：强制允许存档
// - battle.js：战斗恢复、胜负、逃跑、随机遇敌开关
// - message.js：跳过消息 / 战斗日志加速
// - init.js：模块加载时的设置恢复与游戏数据钩子
//
// 本文件保留统一的导入入口，面板 / 快捷键 / 测试继续从 CheatHelper.js
// 取到同一份类定义与单例状态。
import "./cheat/init.js";

export { GeneralCheat } from "./cheat/general.js";
export { GameSpeedCheat } from "./cheat/game-speed.js";
export { SpeedCheat } from "./cheat/speed.js";
export { SceneCheat } from "./cheat/scene.js";
export { SaveCheat } from "./cheat/save.js";
export { BattleCheat } from "./cheat/battle.js";
export { MessageCheat } from "./cheat/message.js";
