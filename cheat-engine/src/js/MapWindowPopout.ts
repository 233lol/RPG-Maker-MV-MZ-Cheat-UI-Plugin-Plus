// 「地图独立窗口」：只打开 cheat/map.html，里面仅加载地图事件面板。
//
// 与完整作弊独立窗口分开维护：地图窗口可以一直开着，游戏窗口里的作弊菜单
// 会收起，但关闭地图窗口不会重新弹出整个作弊菜单。
import { Alert } from "./AlertHelper.js";
import { t } from "./strings.js";

const OPEN_FEATURES = "width=780,height=820,min_width=360,min_height=320";
const WINDOW_NAME = "cheat-map-window";

let mapWindow: any = null;
const boundWindows = new WeakSet<object>();

function buildUrl(): string {
  const base = String(window.location.href || "").split(/[?#]/)[0];
  return new URL("cheat/map.html", base).href;
}

function isWindowAlive(win: any): boolean {
  try {
    return !!win && !win.closed;
  } catch (error: any) {
    return false;
  }
}

export function isMapWindowSupported(): boolean {
  try {
    return (
      typeof nw === "object" &&
      !!nw &&
      !!nw.Window &&
      typeof nw.Window.open === "function"
    );
  } catch (error: any) {
    return false;
  }
}

export function isMapWindowOpen(): boolean {
  return isWindowAlive(mapWindow);
}

export function open(): boolean {
  if (!isMapWindowSupported()) {
    Alert.warn(t("alerts.popoutUnsupported"));
    return false;
  }

  if (isMapWindowOpen()) {
    try {
      mapWindow.focus();
    } catch (error: any) {
      // 窗口已经不可聚焦时忽略
    }

    return true;
  }

  bindGameShutdown();

  try {
    mapWindow = window.open(buildUrl(), WINDOW_NAME, OPEN_FEATURES);

    if (!mapWindow) {
      throw new Error("window.open returned null");
    }

    watchClosedWindow();
    return true;
  } catch (error: any) {
    console.warn("[cheat plugin] 打开地图窗口失败", error);

    try {
      if (isMapWindowOpen()) {
        mapWindow.close();
      }
    } catch (closeError) {
      // 忽略关闭失败
    }

    mapWindow = null;
    Alert.error(t("alerts.popoutFailed"), error);
    return false;
  }
}

let closeWatcherToken = 0;

function watchClosedWindow(): void {
  const token = ++closeWatcherToken;

  const check = () => {
    if (token !== closeWatcherToken) {
      return;
    }

    if (!mapWindow) {
      return;
    }

    if (isWindowAlive(mapWindow)) {
      setTimeout(check, 1000);
      return;
    }

    mapWindow = null;
  };

  setTimeout(check, 1000);
}

export function close(): boolean {
  return destroyChildWindow();
}

export function closeForGameShutdown(): boolean {
  return destroyChildWindow();
}

function destroyChildWindow(): boolean {
  const win = mapWindow;
  mapWindow = null;
  closeWatcherToken++;

  if (!isWindowAlive(win)) {
    return false;
  }

  try {
    win.close();
    return true;
  } catch (error: any) {
    console.warn("[cheat plugin] 关闭地图窗口失败", error);
    return false;
  }
}

// 游戏窗口关闭 / 刷新时同步关闭地图窗口。和完整独立窗口一样，不使用
// NW.js 的 "close" 事件，避免阻止游戏自己的关闭流程。
function bindGameShutdown(): void {
  try {
    if (boundWindows.has(window)) {
      return;
    }

    boundWindows.add(window);

    for (const type of ["beforeunload", "pagehide", "unload"]) {
      window.addEventListener(type, closeForGameShutdown);
    }
  } catch (error: any) {
    // 测试 / 非浏览器环境
  }
}
