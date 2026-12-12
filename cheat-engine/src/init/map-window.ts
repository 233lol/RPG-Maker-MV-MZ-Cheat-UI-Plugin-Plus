// 地图事件独立窗口的启动入口：只加载地图事件面板，不显示作弊导航 / 其它面板。
//
// 与完整独立窗口一样，把子窗口的引擎全局代理到 `window.opener`（游戏窗口），
// 让真实地图渲染、点击传送、事件工具仍然读写同一份游戏数据。
import { installOpenerProxies } from "./OpenerGlobals.js";

const MAP_WINDOW_FLAG = "__CHEAT_MAP_WINDOW__";

async function main() {
  const openerWindow = window.opener as any;

  if (!openerWindow) {
    document.body.textContent =
      "This window must be opened from the cheat panel.";
    return;
  }

  window[MAP_WINDOW_FLAG] = true;
  installOpenerProxies(openerWindow);

  // 必须在代理安装之后再加载 shared chunk：CrossWindowState 会连带执行
  // 模块顶层代码，提前加载会读到未代理的引擎全局。
  try {
    const { installSettingsBridge } = await import("../js/CrossWindowState.js");
    installSettingsBridge(openerWindow);
  } catch (error: any) {
    console.warn("[cheat plugin] 地图窗口无法安装设置同步桥", error);
  }

  try {
    // 游戏窗口通过 window 事件广播数据变化；子窗口转成自己模块实例的通知，
    // 让地图面板在独立窗口里也能自动刷新。
    const gameData = await import("../js/GameDataState.js");

    openerWindow.addEventListener("cheat:game-data-changed", () => {
      gameData.notifyGameDataChanged("embedded");
    });
  } catch (error: any) {
    console.warn("[cheat plugin] 地图窗口无法订阅游戏数据变化", error);
  }

  try {
    await import("./setup.js");
  } catch (error: any) {
    window.__CHEAT_MAP_WINDOW_ERROR__ = String(
      (error && error.stack) || error || "unknown error",
    );
    console.error("[cheat plugin] 地图窗口初始化失败", error);
  }
}

main().catch((error) => {
  window.__CHEAT_MAP_WINDOW_ERROR__ = String(
    (error && error.stack) || error || "unknown error",
  );
  console.error("[cheat plugin] 地图窗口启动失败", error);
});
