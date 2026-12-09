// @ts-check
// 消息记录的运行时安装 / 跨窗口访问。
//
// 历史捕获必须挂在游戏窗口的引擎原型上；独立作弊窗口通过 window.opener
// 读取同一份运行时对象。面板只轮询 list()，不直接接触引擎钩子。
import { subscribeGameData } from "../GameDataState.js";
import { createMessageHistory } from "./MessageHistory.js";
import { createMessageLogStorage } from "./MessageLogStorage.js";
import { readMessageLogPreferences } from "./MessageLogPreferences.js";

/**
 * @param {any} [viewWindow]
 * @returns {any}
 */
export function getGameWindow(viewWindow) {
  const view =
    viewWindow ||
    (typeof window !== "undefined" ? /** @type {any} */ (window) : null);

  if (!view) {
    return null;
  }

  try {
    if (view.__CHEAT_STANDALONE__ && view.opener) {
      return view.opener;
    }
  } catch (error) {
    // 跨窗口访问失败时退回当前窗口
  }

  return view;
}

/**
 * @param {any} [viewWindow]
 * @returns {any}
 */
export function getMessageHistory(viewWindow) {
  const game = getGameWindow(viewWindow);
  return (game && game.__CHEAT_MESSAGE_HISTORY__) || null;
}

/**
 * @param {any} [game]
 * @returns {any}
 */
export function installMessageHistory(game) {
  const target =
    game ||
    (typeof window !== "undefined" ? /** @type {any} */ (window) : null);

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
