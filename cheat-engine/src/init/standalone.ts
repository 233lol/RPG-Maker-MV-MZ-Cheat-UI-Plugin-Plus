// 独立作弊窗口的启动入口。
//
// 子窗口是一个独立的 JS 环境，不能直接看到游戏里的 `$gamePlayer` 等全局。
// 这里把子窗口的引擎全局代理到 `window.opener`（游戏窗口）上：
//   - 读：始终取游戏窗口里的最新对象；
//   - 写：写回游戏窗口的全局（大多数修改其实是改对象属性，会自然生效）。
//
// 这样做不用把作弊 UI 的 DOM 搬到另一个窗口，Vuetify 的弹层 / 菜单 /
// tooltip 仍然渲染在自己的窗口里，也不会和游戏页面抢输入焦点。
import { installOpenerProxies } from "./OpenerGlobals.js";

const STANDALONE_FLAG = "__CHEAT_STANDALONE__";

async function main() {
  const openerWindow = window.opener as any;

  if (!openerWindow) {
    document.body.textContent =
      "This window must be opened from the cheat panel.";
    return;
  }

  window[STANDALONE_FLAG] = true;
  installOpenerProxies(openerWindow);

  // 必须在代理安装之后再加载 shared chunk：CrossWindowState 会连带执行
  // 模块顶层代码，提前加载会读到未代理的引擎全局。
  try {
    const { installSettingsBridge } = await import("../js/CrossWindowState.js");
    installSettingsBridge(openerWindow);
  } catch (error: any) {
    console.warn("[cheat plugin] 独立窗口无法安装设置同步桥", error);
  }

  try {
    // 游戏窗口通过 window 事件广播数据变化；子窗口转成自己模块实例的通知，
    // 让各面板在独立窗口里也能自动刷新。
    const gameData = await import("../js/GameDataState.js");

    openerWindow.addEventListener("cheat:game-data-changed", () => {
      gameData.notifyGameDataChanged("embedded");
    });
  } catch (error: any) {
    console.warn("[cheat plugin] 独立窗口无法订阅游戏数据变化", error);
  }

  window.addEventListener("beforeunload", () => {
    try {
      openerWindow.__CHEAT_POPOUT_CLOSED__?.();
    } catch (error: any) {
      // 游戏窗口也在关闭时忽略
    }
  });

  try {
    await import("./setup.js");
  } catch (error: any) {
    window.__CHEAT_STANDALONE_ERROR__ = String(
      (error && error.stack) || error || "unknown error",
    );
    console.error("[cheat plugin] 独立窗口初始化失败", error);
  }
}

main().catch((error) => {
  window.__CHEAT_STANDALONE_ERROR__ = String(
    (error && error.stack) || error || "unknown error",
  );
  console.error("[cheat plugin] 独立窗口启动失败", error);
});
