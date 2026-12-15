import { KeyValueStorage } from "../KeyValueStorage.js";
import { getCheatSettingsPath } from "../SettingsPath.js";
import { callEngine, registerEngineHandler } from "../EngineBridge.js";
import { isChildCheatWindow } from "../WindowRole.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "../CrossWindowState.js";

// 面板订阅基础倍速变化：游戏窗口改倍速后已经打开的独立窗口也能刷新。
const rateListeners = new Set<
  (rate: number, sceneKey: "all" | "battle") => void
>();

function emitGameSpeedChanged(): void {
  const rate = GameSpeedCheat.getRate();
  const sceneKey = GameSpeedCheat.sceneOptionKey() as "all" | "battle";

  for (const listener of rateListeners) {
    try {
      listener(rate, sceneKey);
    } catch (error: any) {
      console.warn("[cheat plugin] 倍速变更监听器执行失败", error);
    }
  }
}

export function subscribeGameSpeed(
  listener: (rate: number, sceneKey: "all" | "battle") => void,
): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  rateListeners.add(listener);

  return () => {
    rateListeners.delete(listener);
  };
}

export class GameSpeedCheat {
  declare static _sceneOptions:
    { all: () => boolean; battle: () => boolean } | undefined;
  declare static rate: number | undefined;
  declare static sceneOption: any;
  declare static isApplied: boolean;
  declare static origin_SceneManager_updateScene: any;
  declare static overrides:
    Map<string, { rate: number; sceneOption: any }> | undefined;

  static sceneOptions() {
    if (!this._sceneOptions) {
      this._sceneOptions = {
        all() {
          return true;
        },

        battle() {
          return SceneManager._scene instanceof Scene_Battle;
        },
      };
    }

    return this._sceneOptions;
  }

  static getRate() {
    if (isChildCheatWindow()) {
      const state = callEngine("getGameSpeed");
      const rate = state && Number(state.rate);

      return Number.isFinite(rate) && rate > 0 ? rate : 1;
    }

    if (this.rate) {
      return this.rate;
    }

    return 1;
  }

  static getSceneOption() {
    if (isChildCheatWindow()) {
      const state = callEngine("getGameSpeed");
      const options = this.sceneOptions();

      return state && state.sceneKey === "battle"
        ? options.battle
        : options.all;
    }

    if (this.sceneOption) {
      return this.sceneOption;
    }

    return this.sceneOptions().all;
  }

  static sceneOptionKey(sceneOption = this.getSceneOption()) {
    const options = this.sceneOptions();

    return sceneOption === options.battle ? "battle" : "all";
  }

  static getOverrides() {
    if (!this.overrides) {
      this.overrides = new Map();
    }

    return this.overrides;
  }

  // 最后加入的覆盖生效；先加入的覆盖在它被弹出后自动恢复。
  static peekOverride() {
    let current: { rate: number; sceneOption: any } | null = null;

    for (const override of this.getOverrides().values()) {
      current = override;
    }

    return current;
  }

  static getEffectiveRate() {
    if (isChildCheatWindow()) {
      const state = callEngine("getGameSpeed");
      const rate = state && Number(state.effectiveRate ?? state.rate);

      return Number.isFinite(rate) && rate > 0 ? rate : 1;
    }

    const override = this.peekOverride();

    return override ? override.rate : this.getRate();
  }

  static normalizeRate(rate: any): number {
    const value = Number(rate);

    return Number.isFinite(value) && value > 0 ? value : 1;
  }

  static normalizeSceneOption(sceneOption: any) {
    return typeof sceneOption === "function"
      ? sceneOption
      : this.sceneOptions().all;
  }

  // 临时倍速覆盖（Ctrl 加速 / 跳过消息）。用 owner 区分来源，避免两个功能
  // 各自保存 / 恢复基线时互相覆盖（先松开的那个会把另一个的倍速也清掉）。
  static pushOverride(owner: any, rate: any, sceneOption: any) {
    const key = String(owner || "");

    if (!key) {
      return;
    }

    if (isChildCheatWindow()) {
      callEngine(
        "pushGameSpeedOverride",
        key,
        this.normalizeRate(rate),
        this.sceneOptionKey(this.normalizeSceneOption(sceneOption)),
      );
      return;
    }

    this.getOverrides().set(key, {
      rate: this.normalizeRate(rate),
      sceneOption: this.normalizeSceneOption(sceneOption),
    });
    this.applyEffective();
  }

  static popOverride(owner: any) {
    const key = String(owner || "");

    if (!key) {
      return;
    }

    if (isChildCheatWindow()) {
      callEngine("popGameSpeedOverride", key);
      return;
    }

    if (this.getOverrides().delete(key)) {
      this.applyEffective();
    }
  }

  // 计算当前应该使用的倍速：最后一个覆盖优先，否则用户设置的基础倍速。
  static applyEffective() {
    const override = this.peekOverride();

    this.applySetting(
      override ? override.rate : this.getRate(),
      override ? override.sceneOption : this.getSceneOption(),
    );
  }

  static removeApplied() {
    if (this.isApplied) {
      // 只还原真正被替换过的 SceneManager.updateScene。
      // Scene_Map / Spriteset_Base 本来就没改，旧代码会把备份重新赋回去，
      // 反而覆盖其它插件在这之后打的补丁。
      SceneManager.updateScene = this.origin_SceneManager_updateScene;
      this.isApplied = false;
    }
  }

  static setGameSpeed(rate: any, sceneOption: any) {
    // 子窗口只把设置转发给游戏窗口；SceneManager.updateScene 必须由
    // 游戏窗口自己的 realm 安装，否则关闭子窗口后游戏循环会引用死函数。
    if (isChildCheatWindow()) {
      callEngine(
        "setGameSpeed",
        Number(rate),
        this.sceneOptionKey(sceneOption),
      );
      return;
    }

    this.rate = this.normalizeRate(rate);
    this.sceneOption = this.normalizeSceneOption(sceneOption);
    this.applyEffective();
    notifySettingsChanged("game-speed");
  }

  // 真正安装 / 还原 SceneManager.updateScene 包装器。rate === 1 时不包装。
  static applySetting(rate: any, sceneOption: any) {
    // 损坏的配置 / 缺失的 param 可能传进 NaN、0 或非函数，
    // 直接进入 updateScene 包装器会让 currStep 恒为 NaN，游戏一帧都不再更新。
    rate = this.normalizeRate(rate);
    sceneOption = this.normalizeSceneOption(sceneOption);

    // backup original functions
    if (!this.origin_SceneManager_updateScene) {
      this.origin_SceneManager_updateScene = SceneManager.updateScene;
    }

    // remove previously modified functions
    this.removeApplied();

    // if rate is 1, do not modify functions
    if (Math.abs(rate - 1.0) < Number.EPSILON) {
      return;
    }

    // updateScene triggers event such as key inpuy, mouse input ...
    // It occurs double click.
    const SceneManager_updateScene = this.origin_SceneManager_updateScene;
    let currentUpdateSceneRate = 0;
    SceneManager.updateScene = function () {
      if (!sceneOption()) {
        SceneManager_updateScene.call(this);
        return;
      }

      currentUpdateSceneRate += rate;
      const currStep = Math.floor(currentUpdateSceneRate);
      currentUpdateSceneRate -= currStep;

      if (currStep > 0) {
        // update original frame
        SceneManager_updateScene.call(this);

        // update duplicated frames
        for (let i = 0; i < currStep - 1; ++i) {
          if (SceneManager.updateInputData) {
            SceneManager.updateInputData();
          }
          SceneManager.changeScene();
          SceneManager_updateScene.call(this);
        }
      }
    };

    this.isApplied = true;
  }

  static __writeSettings(rate: any, sceneOption: any) {
    const options = GameSpeedCheat.sceneOptions();
    const optionsByKey = options as Record<string, () => boolean>;
    const sceneOptionKey = Object.keys(options).find(
      (key) => optionsByKey[key] === sceneOption,
    );

    const storage = new KeyValueStorage(getCheatSettingsPath("gameSpeed.json"));

    storage.setItem(
      "data",
      JSON.stringify({ rate: rate, sceneOption: sceneOptionKey }),
    );
  }

  static __readSettings() {
    const storage = new KeyValueStorage(getCheatSettingsPath("gameSpeed.json"));

    const json = storage.getItem("data");

    if (!json) {
      return;
    }

    let data;
    try {
      data = JSON.parse(json);
    } catch (e) {
      return;
    }

    // rate 未校验会让损坏的配置直接进 setGameSpeed：
    // 超大值使 SceneManager.updateScene 每帧进入巨量循环（游戏卡死且每次启动自动重试），
    // 非数值则变 NaN 静默失效。范围与 GeneralPanel.maxGameSpeed 保持一致。
    if (typeof data.rate !== "number" || !Number.isFinite(data.rate)) {
      return;
    }

    if (data.rate <= 0 || data.rate > 10) {
      return;
    }

    // 白名单校验：__proto__ / 不存在的方法名会取到 Object.prototype，
    // 之后包装器每帧调用 sceneOption() 都会抛错，表现为游戏卡死。
    const options = GameSpeedCheat.sceneOptions();
    const optionsByKey = options as Record<string, () => boolean>;
    const sceneOption = Object.prototype.hasOwnProperty.call(
      options,
      data.sceneOption,
    )
      ? optionsByKey[data.sceneOption]
      : options.all;

    GameSpeedCheat.setGameSpeed(data.rate, sceneOption);
  }
}

// 游戏窗口里的实际倍速设置；子窗口通过 EngineBridge 调到这里。
registerEngineHandler("setGameSpeed", (rate, sceneKey) => {
  const options = GameSpeedCheat.sceneOptions();
  const sceneOption = sceneKey === "battle" ? options.battle : options.all;

  GameSpeedCheat.setGameSpeed(rate, sceneOption);
});

registerEngineHandler("getGameSpeed", () => ({
  rate: GameSpeedCheat.getRate(),
  effectiveRate: GameSpeedCheat.getEffectiveRate(),
  sceneKey: GameSpeedCheat.sceneOptionKey(),
}));

registerEngineHandler("pushGameSpeedOverride", (owner, rate, sceneKey) => {
  const options = GameSpeedCheat.sceneOptions();
  const sceneOption = sceneKey === "battle" ? options.battle : options.all;

  GameSpeedCheat.pushOverride(owner, rate, sceneOption);
});

registerEngineHandler("popGameSpeedOverride", (owner) => {
  GameSpeedCheat.popOverride(owner);
});

// 另一个窗口改了基础倍速：通知本窗口的面板重新读取。
subscribeSettingsChanged((kind) => {
  if (kind !== "game-speed") {
    return;
  }

  emitGameSpeedChanged();
});
