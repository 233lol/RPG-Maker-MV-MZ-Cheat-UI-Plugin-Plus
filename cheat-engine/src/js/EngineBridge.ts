// 子窗口 → 游戏窗口的引擎动作桥。
//
// 独立窗口里的模块实例不能直接修改游戏窗口的原型 / 全局函数：把子窗口
// realm 的闭包装到游戏对象上，关闭子窗口后就成了「已销毁的 JS 上下文」。
// 这里让游戏窗口注册一组具名处理函数，子窗口只传基本类型参数调用，
// 真正的引擎修改始终在游戏窗口自己的 realm 里执行。
import { isChildCheatWindow } from "./WindowRole.js";

type EngineHandler = (...args: any[]) => any;

const handlers = new Map<string, EngineHandler>();
const BRIDGE_KEY = "__CHEAT_ENGINE_BRIDGE__";

interface EngineBridge {
  call(name: string, ...args: any[]): any;
}

// 只在游戏窗口注册。子窗口注册会被忽略，避免用子窗口的 handler 覆盖桥。
export function registerEngineHandler(
  name: string,
  handler: EngineHandler,
): boolean {
  try {
    if (
      isChildCheatWindow() ||
      typeof window === "undefined" ||
      !window ||
      typeof name !== "string" ||
      !name ||
      typeof handler !== "function"
    ) {
      return false;
    }

    handlers.set(name, handler);

    const target = window as any;

    if (!target[BRIDGE_KEY]) {
      target[BRIDGE_KEY] = {
        call(bridgeName: string, ...args: any[]) {
          const registered = handlers.get(bridgeName);

          return registered ? registered(...args) : undefined;
        },
      } satisfies EngineBridge;
    }

    return true;
  } catch (error: any) {
    console.warn("[cheat plugin] 注册引擎桥失败", error);
    return false;
  }
}

// 游戏窗口内直接调用本地 handler；子窗口转发给 opener 的桥。
//
// 只允许传字符串 / 数字 / 布尔等基本类型，避免把子窗口的对象或函数带进
// 游戏窗口的闭包。
export function callEngine(name: string, ...args: any[]): any {
  if (isChildCheatWindow()) {
    try {
      const opener = (window as any).opener;
      const bridge = opener && opener[BRIDGE_KEY];

      if (bridge && typeof bridge.call === "function") {
        return bridge.call(name, ...args);
      }
    } catch (error: any) {
      console.warn(`[cheat plugin] 调用游戏窗口引擎动作 ${name} 失败`, error);
    }

    return undefined;
  }

  const handler = handlers.get(name);

  if (!handler) {
    return undefined;
  }

  try {
    return handler(...args);
  } catch (error: any) {
    console.warn(`[cheat plugin] 执行引擎动作 ${name} 失败`, error);
    return undefined;
  }
}
