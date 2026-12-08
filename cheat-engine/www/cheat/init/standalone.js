// @ts-check
// 独立作弊窗口的启动入口。
//
// 子窗口是一个独立的 JS 环境，不能直接看到游戏里的 `$gamePlayer` 等全局。
// 这里把子窗口的引擎全局代理到 `window.opener`（游戏窗口）上：
//   - 读：始终取游戏窗口里的最新对象；
//   - 写：写回游戏窗口的全局（大多数修改其实是改对象属性，会自然生效）。
//
// 这样做不用把作弊 UI 的 DOM 搬到另一个窗口，Vuetify 的弹层 / 菜单 /
// tooltip 仍然渲染在自己的窗口里，也不会和游戏页面抢输入焦点。
const STANDALONE_FLAG = "__CHEAT_STANDALONE__";

// 只代理 RPG Maker 注入的全局；nw / process / require / window 等保持子窗口自己的。
const ENGINE_GLOBALS = [
  "Utils",
  "DataManager",
  "ConfigManager",
  "StorageManager",
  "SceneManager",
  "BattleManager",
  "SoundManager",
  "ImageManager",
  "AudioManager",
  "TextManager",
  "ColorManager",
  "FontManager",
  "EffectManager",
  "PluginManager",
  "Input",
  "TouchInput",
  "Graphics",
  "JsonEx",
  "LZString",
  "pako",
  "$gamePlayer",
  "$gameParty",
  "$gameActors",
  "$gameTroop",
  "$gameMap",
  "$gameSystem",
  "$gameSwitches",
  "$gameVariables",
  "$gameSelfSwitches",
  "$gameTemp",
  "$gameScreen",
  "$gameTimer",
  "$dataSystem",
  "$dataMap",
  "$dataMapInfos",
  "$dataActors",
  "$dataClasses",
  "$dataSkills",
  "$dataItems",
  "$dataWeapons",
  "$dataArmors",
  "$dataStates",
  "$dataEnemies",
  "$dataTroops",
  "$dataCommonEvents",
  "$dataTilesets",
  "$plugins",
  "Game_Actor",
  "Game_Party",
  "Game_System",
  "Game_Player",
  "Game_CharacterBase",
  "Game_Interpreter",
  "Game_Event",
  "Game_Map",
  "Game_Troop",
  "Game_Variables",
  "Game_Switches",
  "Game_Screen",
  "Scene_Title",
  "Scene_Boot",
  "Scene_Map",
  "Scene_Battle",
  "Scene_Save",
  "Scene_Load",
  "Scene_Debug",
  "Window_Message",
  "Window_ScrollText",
  "Window_BattleLog",
  "Sprite_Character",
  "Spriteset_Base",
];

/**
 * @param {any} openerWindow
 */
function installOpenerProxies(openerWindow) {
  for (const name of ENGINE_GLOBALS) {
    if (Object.prototype.hasOwnProperty.call(window, name)) {
      continue;
    }

    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get() {
          return openerWindow[name];
        },
        set(value) {
          openerWindow[name] = value;
        },
      });
    } catch (error) {
      console.warn(`[cheat plugin] 无法代理全局 ${name}`, error);
    }
  }
}

async function main() {
  const openerWindow = /** @type {any} */ (window.opener);

  if (!openerWindow) {
    document.body.textContent =
      "This window must be opened from the cheat panel.";
    return;
  }

  window[STANDALONE_FLAG] = true;
  installOpenerProxies(openerWindow);

  try {
    // 游戏窗口通过 window 事件广播数据变化；子窗口转成自己模块实例的通知，
    // 让各面板在独立窗口里也能自动刷新。
    const gameData = await import("../js/GameDataState.js");

    openerWindow.addEventListener("cheat:game-data-changed", () => {
      gameData.notifyGameDataChanged("embedded");
    });
  } catch (error) {
    console.warn("[cheat plugin] 独立窗口无法订阅游戏数据变化", error);
  }

  window.addEventListener("beforeunload", () => {
    try {
      openerWindow.__CHEAT_POPOUT_CLOSED__?.();
    } catch (error) {
      // 游戏窗口也在关闭时忽略
    }
  });

  try {
    await import("./setup.js");
  } catch (error) {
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

