import { BattleCheat } from "./battle.js";
import { GameSpeedCheat } from "./game-speed.js";
import { SpeedCheat } from "./speed.js";

async function multiRetryAction(
  action: any,
  intervalTimeout: any,
  maxTryCount: any,
) {
  let tryCount = 0;

  const interval = setInterval(() => {
    try {
      ++tryCount;
      action();
    } catch (e) {
      // 初始化读取失败按次重试，失败过程需要留痕（最后一次成功即不再输出）
      console.warn(e);
      if (tryCount < maxTryCount) {
        // try again
        return;
      }
    }

    clearInterval(interval);
  }, intervalTimeout);
}

BattleCheat.installGameStateHooks();

function initialize() {
  const intervalTimeout = 500;
  const maxTryCount = 100;

  const initializeActions = [
    SpeedCheat.__readSettings,
    GameSpeedCheat.__readSettings,
  ];

  initializeActions.forEach((action) =>
    multiRetryAction(action, intervalTimeout, maxTryCount),
  );
}

// 独立窗口只是游戏窗口的另一个 UI：设置已经由游戏窗口读取并应用，
// 这里再跑一次会重复包装 SceneManager.updateScene / 启动第二个固定速度定时器。
// 浏览器预览没有引擎可补丁，同样跳过。
const skipGameInit =
  typeof window !== "undefined" &&
  (window.__CHEAT_STANDALONE__ === true || window.__CHEAT_PREVIEW__ === true);

if (!skipGameInit) {
  initialize();
}
