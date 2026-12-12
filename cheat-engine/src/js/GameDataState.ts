/**
 * 统一的游戏数据状态层。
 *
 * 面板不再各自猜测「什么时候该刷新」，而是订阅这里：
 * - 新游戏 / 读档完成
 * - 战斗结束
 * - 地图切换完成
 *
 * 事件只在数据可能变化时触发，不轮询。面板通过 `gameDataWatcherMixin`
 * 自动调用自己的 `initializeVariables()` / `reload()`。
 */
import { isChildCheatWindow } from "./WindowRole.js";

const listeners = new Set<(reason: string, version: number) => void>();

let version = 0;

/**
 * 订阅游戏数据变化。
 *
 * @returns 取消订阅
 */
export function subscribeGameData(
  listener: (reason: string, version: number) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  installGameDataHooks();
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

/**
 * 主动通知游戏数据已变化。
 */
export function notifyGameDataChanged(reason = "manual"): void {
  version++;

  for (const listener of listeners) {
    try {
      listener(reason, version);
    } catch (error: any) {
      console.warn("[cheat plugin] 游戏数据监听器执行失败", error);
    }
  }

  // 独立作弊窗口监听游戏窗口的这个事件，让自己的模块实例也收到刷新通知。
  try {
    if (
      typeof window !== "undefined" &&
      window &&
      typeof window.dispatchEvent === "function" &&
      typeof CustomEvent === "function"
    ) {
      window.dispatchEvent(
        new CustomEvent("cheat:game-data-changed", {
          detail: { reason, version },
        }),
      );
    }
  } catch (error: any) {
    // 非浏览器环境 / 旧内核没有 CustomEvent 时忽略
  }
}

function wrapMethod(
  target: any,
  name: string,
  after: (result: any) => void,
): boolean {
  if (!target || typeof target[name] !== "function") {
    return false;
  }

  const original = target[name];
  if (original.__cheatGameDataWrapped) {
    return true;
  }

  const wrapped = function (...args: any[]) {
    const result = original.apply(this, args);
    after(result);
    return result;
  };

  (wrapped as any).__cheatGameDataWrapped = true;
  target[name] = wrapped;

  return true;
}

/**
 * 安装引擎钩子。重复调用是幂等的。
 *
 * 引擎全局对象还没创建时（例如在被延迟加载的模块里调用）返回 false，
 * 之后任意一次调用都会补装，不会出现「先调一次就永久放弃」的情况。
 */
export function installGameDataHooks(): boolean {
  // 独立窗口只订阅游戏窗口广播过来的事件，绝不能把子窗口 realm 的函数
  // 包装到游戏的 DataManager / Scene_Map 上：子窗口关闭后这些包装会
  // 引用已销毁的上下文，存档 / 切地图都会失败。
  if (isChildCheatWindow()) {
    return false;
  }

  // 不再用一次性 installed 标志：首次调用时某些引擎对象可能还没创建，
  // 只要有一个包装成功就永久放弃会导致 Scene_Map 等钩子永远补不上。
  // wrapMethod 自身用 __cheatGameDataWrapped 去重，重复调用是安全的。
  let wrappedAny = false;

  const wrap = (target: any, name: string, reason: string) => {
    if (wrapMethod(target, name, () => notifyGameDataChanged(reason))) {
      wrappedAny = true;
    }
  };

  if (typeof DataManager !== "undefined" && DataManager) {
    wrap(DataManager, "setupNewGame", "new-game");
    wrap(DataManager, "extractSaveContents", "load-game");
  }

  if (typeof BattleManager !== "undefined" && BattleManager) {
    wrap(BattleManager, "endBattle", "battle-end");
  }

  if (typeof Scene_Map !== "undefined" && Scene_Map.prototype) {
    wrap(Scene_Map.prototype, "onMapLoaded", "map-loaded");
  }

  return wrappedAny;
}
