// 独立窗口的运行时功能状态同步。
//
// 快捷键 / 锁定 / 小地图等设置会落盘，另一窗口可以重新读取；无敌、一击必杀、
// 禁止随机遇敌、鼠标传送只存在于游戏窗口内存里。新开的 popout 需要通过
// EngineBridge 向游戏窗口要一次快照，否则 UI 会全部显示为关闭。
//
// 各功能模块在自身模块加载时注册 provider（游戏窗口）和 applier（子窗口）；
// 这个文件不直接 import CheatHelper，避免在子窗口 flag 设置前提前执行引擎初始化。
import { callEngine, registerEngineHandler } from "./EngineBridge.js";
import { isChildCheatWindow } from "./WindowRole.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

export interface EngineStateSnapshot {
  godModeActorIds?: number[];
  oneHitKill?: boolean;
  disableRandomEncounter?: boolean;
  freezeEncounterCount?: boolean;
  mouseTeleport?: boolean;
}

type Provider = () => EngineStateSnapshot | null | undefined;
type Applier = (state: EngineStateSnapshot) => void;

const providers = new Map<string, Provider>();
const appliers = new Map<string, Applier>();

function collectEngineState(): EngineStateSnapshot {
  const state: EngineStateSnapshot = {};

  for (const provider of providers.values()) {
    try {
      Object.assign(state, provider() || {});
    } catch (error: any) {
      console.warn("[cheat plugin] 收集引擎状态失败", error);
    }
  }

  return state;
}

// 游戏窗口注册：返回当前运行时功能状态。
export function registerEngineStateProvider(
  name: string,
  provider: Provider,
): void {
  if (isChildCheatWindow() || typeof provider !== "function") {
    return;
  }

  providers.set(String(name), provider);
}

// 子窗口注册：把游戏窗口返回的状态写回本地模块（只影响 UI / 状态标记）。
export function registerEngineStateApplier(
  name: string,
  applier: Applier,
): void {
  if (typeof applier === "function") {
    appliers.set(String(name), applier);
  }
}

export function hydrateEngineState(): void {
  if (!isChildCheatWindow()) {
    return;
  }

  const state = callEngine("getEngineState");

  if (!state || typeof state !== "object") {
    return;
  }

  // 便于 e2e / 排查确认子窗口确实拉到了游戏窗口的快照。
  try {
    (window as any).__CHEAT_ENGINE_STATE__ = state;
  } catch (error: any) {
    // 忽略
  }

  for (const applier of appliers.values()) {
    try {
      applier(state);
    } catch (error: any) {
      console.warn("[cheat plugin] 应用引擎状态失败", error);
    }
  }
}

// 游戏窗口状态变化后通知子窗口重新拉取快照。
export function publishEngineState(): void {
  if (isChildCheatWindow()) {
    return;
  }

  notifySettingsChanged("engine-state");
}

// 子窗口：另一个窗口改了运行时状态时重新 hydrate。
subscribeSettingsChanged((kind) => {
  if (kind === "engine-state") {
    hydrateEngineState();
  }
});

// 游戏窗口：提供快照给子窗口。registerEngineHandler 在子窗口会自动忽略。
registerEngineHandler("getEngineState", () => collectEngineState());
