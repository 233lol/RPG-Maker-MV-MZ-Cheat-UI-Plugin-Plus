// @ts-check
// 「独立窗口」模式：把作弊 UI 放到一个单独的 NW.js 窗口里。
//
// 不在原窗口里搬 DOM，而是打开 cheat/standalone.html。那个页面会把引擎
// 全局代理到 window.opener（见 init/standalone.js），所以面板仍然读写同一份
// 游戏数据，同时拥有自己的键盘监听、弹层和窗口尺寸。
import { Alert } from "./AlertHelper.js";
import { GeneralCheat } from "./CheatHelper.js";
import { t } from "./strings.js";

const OPEN_FEATURES = "width=920,height=720,min_width=420,min_height=320";

/** @type {any} */
let popoutWindow = null;
let restoring = false;
let gameClosing = false;
const boundWindows = new WeakSet();
const boundNwWindows = new WeakSet();

function getOpener() {
  return /** @type {any} */ (window);
}

function buildUrl() {
  const base = String(window.location.href || "").split(/[?#]/)[0];
  return new URL("cheat/standalone.html", base).href;
}

function restoreEmbeddedCheat() {
  // 游戏主窗口正在关闭时不要再把嵌入窗口打开。
  if (restoring || gameClosing) {
    return;
  }

  restoring = true;

  try {
    GeneralCheat.openCheatModal();
  } catch (error) {
    console.warn("[cheat plugin] 恢复嵌入窗口失败", error);
  } finally {
    restoring = false;
  }
}

function isWindowAlive(win) {
  try {
    return !!win && !win.closed;
  } catch (error) {
    return false;
  }
}

export function isPopoutSupported() {
  try {
    return (
      typeof nw === "object" &&
      !!nw &&
      !!nw.Window &&
      typeof nw.Window.open === "function"
    );
  } catch (error) {
    return false;
  }
}

export function isPopoutOpen() {
  return isWindowAlive(popoutWindow);
}

export function open() {
  gameClosing = false;

  if (!isPopoutSupported()) {
    Alert.warn(t("alerts.popoutUnsupported"));
    return false;
  }

  if (isPopoutOpen()) {
    try {
      popoutWindow.focus();
    } catch (error) {
      // 窗口已经不可聚焦时忽略
    }

    return true;
  }

  bindGameShutdown();

  const opener = getOpener();

  try {
    // window.open 会设置子窗口的 window.opener，standalone.js 依赖它代理
    // 游戏全局；nw.Window.open 不保证提供 opener，所以只作为兜底。
    popoutWindow = window.open(buildUrl(), "cheat-popout", OPEN_FEATURES);

    if (!popoutWindow) {
      throw new Error("window.open returned null");
    }

    // 子窗口 beforeunload 时也会回调这里，两个入口都做幂等处理。
    opener.__CHEAT_POPOUT_CLOSED__ = () => {
      popoutWindow = null;
      restoreEmbeddedCheat();
    };

    watchClosedWindow();
    return true;
  } catch (error) {
    console.warn("[cheat plugin] 打开独立窗口失败", error);

    try {
      if (isPopoutOpen()) {
        popoutWindow.close();
      }
    } catch (closeError) {
      // 忽略关闭失败
    }

    popoutWindow = null;
    Alert.error(t("alerts.popoutFailed"), error);
    return false;
  }
}

let closeWatcherToken = 0;

function watchClosedWindow() {
  const token = ++closeWatcherToken;

  const check = () => {
    if (token !== closeWatcherToken) {
      return;
    }

    if (!popoutWindow) {
      return;
    }

    if (isWindowAlive(popoutWindow)) {
      setTimeout(check, 1000);
      return;
    }

    popoutWindow = null;
    restoreEmbeddedCheat();
  };

  setTimeout(check, 1000);
}

export function close() {
  return destroyChildWindow();
}

/**
 * 游戏主窗口关闭时调用：先标记关闭中（避免子窗口回调控件恢复嵌入窗口），
 * 再关闭独立窗口。
 */
export function closeForGameShutdown() {
  gameClosing = true;
  return destroyChildWindow();
}

function destroyChildWindow() {
  const win = popoutWindow;
  popoutWindow = null;
  closeWatcherToken++;

  if (!isWindowAlive(win)) {
    return false;
  }

  try {
    win.close();
    return true;
  } catch (error) {
    console.warn("[cheat plugin] 关闭独立窗口失败", error);
    return false;
  }
}

// 游戏窗口关闭 / 刷新时，子窗口不会自动跟着退出，需要主动关掉。
function bindGameShutdown() {
  try {
    if (!boundWindows.has(window)) {
      boundWindows.add(window);
      window.addEventListener("beforeunload", closeForGameShutdown);
    }
  } catch (error) {
    // 测试 / 非浏览器环境
  }

  try {
    if (typeof nw === "object" && nw && nw.Window) {
      const nwWindow = nw.Window.get();

      if (
        nwWindow &&
        typeof nwWindow.on === "function" &&
        !boundNwWindows.has(nwWindow)
      ) {
        boundNwWindows.add(nwWindow);
        nwWindow.on("close", closeForGameShutdown);
      }
    }
  } catch (error) {
    // nw.Window.get() 不可用时只依赖 beforeunload
  }
}
