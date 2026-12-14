// 独立子窗口（完整作弊窗口 / 地图窗口）是独立的 JS 环境，不能直接看到
// 游戏里的 `$gamePlayer`、`ImageManager`、`Tilemap` 等全局。这里统一把
// 引擎全局代理到 `window.opener`（游戏窗口）上：
//   - 读：始终取游戏窗口里的最新对象；
//   - 写：写回游戏窗口的全局。
//
// 注意这里必须包含真实地图渲染会用到的 `Tilemap`，否则地图事件面板
// 拿不到引擎的绘制方法，会一直回退到雷达网格。

// 只代理 RPG Maker 注入的全局；nw / process / require / window 等保持子窗口自己的。
export const ENGINE_GLOBALS = [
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
  // KC_CompositeBitmaps 等插件的合成素材登记表（合成头像 / 行走图）。
  "KCDev",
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
  "Tilemap",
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

export function installOpenerProxies(openerWindow: any): void {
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
    } catch (error: any) {
      console.warn(`[cheat plugin] 无法代理全局 ${name}`, error);
    }
  }
}
