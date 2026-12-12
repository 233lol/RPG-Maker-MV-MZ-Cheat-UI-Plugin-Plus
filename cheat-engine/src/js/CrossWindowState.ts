// 游戏窗口 ↔ 独立窗口之间的设置变更广播。
//
// 独立窗口里的模块实例和游戏窗口是两份内存状态；只在磁盘上写设置不会让
// 另一个窗口重新加载（快捷键映射、锁定表、小地图 / 图层尤其明显）。
// 这里用同源窗口事件做轻量通知：
//   - 每个窗口有自己的 source id，自己的事件不会被自己处理；
//   - 子窗口把事件同时发到 opener，游戏窗口把事件发到自己的 window，
//     子窗口监听 opener 后转发到本地；
//   - 只传 kind 字符串，不传函数 / 对象，避免跨 realm 引用。
import { isChildCheatWindow } from "./WindowRole.js";

const EVENT_NAME = "cheat:settings-changed";
const WINDOW_SOURCE = `w${Date.now().toString(36)}${Math.random()
  .toString(36)
  .slice(2, 8)}`;

const listeners = new Set<(kind: string) => void>();

function sourceOf(event: any): string {
  try {
    return String((event && event.detail && event.detail.source) || "");
  } catch (error: any) {
    return "";
  }
}

function kindOf(event: any): string {
  try {
    return String((event && event.detail && event.detail.kind) || "");
  } catch (error: any) {
    return "";
  }
}

function emitLocal(kind: string): void {
  if (typeof window === "undefined" || !window) {
    return;
  }

  try {
    window.dispatchEvent(
      new CustomEvent(EVENT_NAME, {
        detail: { kind, source: WINDOW_SOURCE },
      }),
    );
  } catch (error: any) {
    // 旧内核 / 沙箱环境没有 CustomEvent：调用方已经更新过本地状态，
    // 这里不再重复通知本窗口监听器。
  }
}

if (
  typeof window !== "undefined" &&
  window &&
  typeof window.addEventListener === "function"
) {
  window.addEventListener(EVENT_NAME, (event: any) => {
    // 自己发出的通知已经由调用方直接更新过本地状态，避免重复刷新。
    if (sourceOf(event) === WINDOW_SOURCE) {
      return;
    }

    const kind = kindOf(event);

    if (!kind) {
      return;
    }

    for (const listener of listeners) {
      try {
        listener(kind);
      } catch (error: any) {
        console.warn("[cheat plugin] 设置变更监听器执行失败", error);
      }
    }
  });
}

/**
 * 当前窗口修改了某类设置。调用方应先在本地更新内存状态。
 * 事件会发到本窗口和（子窗口时）opener；其它窗口据此重新读取磁盘。
 */
export function notifySettingsChanged(kind: string): void {
  const name = String(kind || "");

  if (!name) {
    return;
  }

  emitLocal(name);

  if (!isChildCheatWindow()) {
    return;
  }

  try {
    const opener = (window as any).opener;

    if (opener && typeof opener.dispatchEvent === "function") {
      opener.dispatchEvent(
        new CustomEvent(EVENT_NAME, {
          detail: { kind: name, source: WINDOW_SOURCE },
        }),
      );
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 广播设置变更到游戏窗口失败", error);
  }
}

/** 监听其它窗口的设置变更；本窗口自己发出的通知不会触发。 */
export function subscribeSettingsChanged(
  listener: (kind: string) => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

/** 子窗口启动时调用：把 opener 上的设置事件转发到本窗口。 */
export function installSettingsBridge(openerWindow: any): void {
  if (
    !openerWindow ||
    typeof openerWindow.addEventListener !== "function" ||
    typeof window === "undefined" ||
    !window
  ) {
    return;
  }

  openerWindow.addEventListener(EVENT_NAME, (event: any) => {
    const kind = kindOf(event);

    if (!kind) {
      return;
    }

    // 保留原始 source：如果是本窗口发给 opener 的事件，本地监听器会忽略。
    try {
      window.dispatchEvent(
        new CustomEvent(EVENT_NAME, {
          detail: { kind, source: sourceOf(event) },
        }),
      );
    } catch (error: any) {
      for (const listener of listeners) {
        try {
          listener(kind);
        } catch (listenerError: any) {
          console.warn("[cheat plugin] 设置变更监听器执行失败", listenerError);
        }
      }
    }
  });
}

export function getSettingsWindowSource(): string {
  return WINDOW_SOURCE;
}
