// 运行时环境探测（NW.js / 独立窗口的游戏窗口解析）。
//
// 这些判断同时在主窗口、独立作弊窗口、地图窗口和 Node 单测里运行，
// 集中到一处避免各模块各自复制一份略有差异的实现。

/**
 * 是否运行在 NW.js 中。
 *
 * host 可以显式传入另一个窗口对象（例如 EventDatabase 里的 game）；
 * 未传时使用当前全局环境。优先信任引擎的 Utils.isNwjs()，它尚未初始化时
 * 再退回 require + process.versions["node-webkit"] 探测。
 */
export function isNwjsRuntime(host?: any): boolean {
  const scope =
    host || (typeof globalThis !== "undefined" ? globalThis : undefined);

  try {
    const utils =
      scope && scope.Utils !== undefined
        ? scope.Utils
        : typeof Utils !== "undefined"
          ? Utils
          : undefined;

    if (utils && typeof utils.isNwjs === "function" && utils.isNwjs()) {
      return true;
    }
  } catch (error: any) {
    // 继续用进程信息探测
  }

  // Utils 尚未初始化时也要识别出 NW.js：所有游戏共用一个用户目录，
  // 一旦误用 localStorage，设置会跨游戏互相覆盖。
  try {
    const requireFn =
      scope && typeof scope.require === "function"
        ? scope.require
        : typeof require === "function"
          ? require
          : null;
    const processObj =
      scope && scope.process
        ? scope.process
        : typeof process === "object"
          ? process
          : null;

    return (
      typeof requireFn === "function" &&
      !!processObj &&
      !!processObj.versions &&
      !!processObj.versions["node-webkit"]
    );
  } catch (error: any) {
    return false;
  }
}

/**
 * 取真正的游戏窗口：独立作弊窗口代理到 window.opener，其余情况返回
 * 当前窗口（viewWindow 可显式覆盖当前窗口，主要供单测使用）。
 */
export function resolveGameWindow(viewWindow?: any): any {
  const view =
    viewWindow || (typeof window !== "undefined" ? (window as any) : null);

  if (!view) {
    return null;
  }

  try {
    if (view.__CHEAT_STANDALONE__ && view.opener) {
      return view.opener;
    }
  } catch (error: any) {
    // 跨窗口访问失败时退回当前窗口
  }

  return view;
}
