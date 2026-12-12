// 消息记录的运行时安装 / 跨窗口访问。
//
// 历史捕获必须挂在游戏窗口的引擎原型上；独立作弊窗口通过 window.opener
// 读取同一份运行时对象。面板只轮询 list()，不直接接触引擎钩子。
import { subscribeGameData } from "../GameDataState.js";
import { subscribeSettingsChanged } from "../CrossWindowState.js";
import { createMessageHistory } from "./MessageHistory.js";
import { createMessageLogStorage } from "./MessageLogStorage.js";
import {
  readMessageLogPreferences,
  readMessageLogPreferencesFresh,
} from "./MessageLogPreferences.js";

export function getGameWindow(viewWindow?: any): any {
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

export function getMessageHistory(viewWindow?: any): any {
  const game = getGameWindow(viewWindow);
  return (game && game.__CHEAT_MESSAGE_HISTORY__) || null;
}

export function installMessageHistory(game?: any): any {
  const target =
    game || (typeof window !== "undefined" ? (window as any) : null);

  if (!target) {
    return null;
  }

  if (target.__CHEAT_MESSAGE_HISTORY__) {
    target.__CHEAT_MESSAGE_HISTORY__.install();
    return target.__CHEAT_MESSAGE_HISTORY__;
  }

  const history = createMessageHistory(target, {
    storage: createMessageLogStorage(),
    preferences: readMessageLogPreferences(),
    subscribeGameData,
  });

  history.install();
  target.__CHEAT_MESSAGE_HISTORY__ = history;

  return history;
}

// 另一个窗口修改了消息记录设置（保留条数 / 是否持久化）后，让游戏窗口里
// 已经安装的历史实例也使用新设置，而不是等下次打开面板才生效。
subscribeSettingsChanged((kind) => {
  if (kind !== "message-log") {
    return;
  }

  try {
    const view = typeof window !== "undefined" ? (window as any) : null;
    const history = view && view.__CHEAT_MESSAGE_HISTORY__;

    if (history && typeof history.configure === "function") {
      history.configure(readMessageLogPreferencesFresh());
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 同步消息记录设置失败", error);
  }
});
