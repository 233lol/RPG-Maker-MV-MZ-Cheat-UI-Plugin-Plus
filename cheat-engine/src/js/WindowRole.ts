// 当前窗口的身份判断。
//
// 独立作弊窗口 / 地图窗口是游戏窗口用 window.open 打开的独立 JS 环境，
// 它们把引擎全局代理到 window.opener。跨 realm 的规则只有一条：
// 子窗口可以调用游戏窗口的函数，但绝不能把自己的函数 / 监听器装到
// 游戏窗口的引擎对象上 —— 子窗口关闭后，这些函数会指向已销毁的 JS 上下文。
//
// 需要安装引擎钩子的模块统一用 isChildCheatWindow() 判断；需要在游戏窗口
// 执行的动作走 EngineBridge。
export function isChildCheatWindow(): boolean {
  try {
    if (typeof window === "undefined" || !window) {
      return false;
    }

    return (
      window.__CHEAT_STANDALONE__ === true ||
      window.__CHEAT_MAP_WINDOW__ === true
    );
  } catch (error: any) {
    return false;
  }
}
