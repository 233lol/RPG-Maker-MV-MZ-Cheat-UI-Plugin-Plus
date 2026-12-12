// 鼠标控制：在游戏禁用 / 改写 TouchInput 时恢复鼠标点击移动与菜单交互。
//
// 只包裹 TouchInput 的查询方法和 Scene_Map 的地图点击流程，保留引擎原始的
// 触摸逻辑；关闭时逐项还原。鼠标点击传送仍由 MouseTeleport 单独处理。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import { callEngine, registerEngineHandler } from "./EngineBridge.js";
import { isChildCheatWindow } from "./WindowRole.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

const STORAGE_KEY = "data";

let enabled = false;
let loaded = false;
let storage: KeyValueStorage | null = null;
let originals: any = null;
let mapOriginals: any = null;

function getStorage(): KeyValueStorage {
  if (!storage) {
    storage = new KeyValueStorage(getCheatSettingsPath("mouse-controls.json"));
  }

  return storage;
}

function readSetting(): boolean {
  if (loaded) {
    return enabled;
  }

  loaded = true;

  try {
    const raw = getStorage().getItem(STORAGE_KEY);

    if (!raw) {
      return enabled;
    }

    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed.enabled === "boolean") {
      enabled = parsed.enabled;
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 读取鼠标控制设置失败，使用默认值", error);
  }

  return enabled;
}

function writeSetting(): void {
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify({ enabled }));
  } catch (error: any) {
    console.warn("[cheat plugin] 保存鼠标控制设置失败", error);
  }
}

// 另一个窗口改了设置：绕过模块缓存重新读盘，并在游戏窗口里重新应用补丁。
function reloadSetting(): boolean {
  loaded = true;

  try {
    const raw = getStorage().getItemFresh(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;

    if (parsed && typeof parsed.enabled === "boolean") {
      enabled = parsed.enabled;
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 重新读取鼠标控制设置失败", error);
  }

  if (!isChildCheatWindow()) {
    apply(enabled);
  }

  return enabled;
}

function targetWindow(): any {
  try {
    if (
      typeof window !== "undefined" &&
      window.__CHEAT_STANDALONE__ &&
      window.opener
    ) {
      return window.opener;
    }
  } catch (error: any) {
    // 跨窗口访问失败
  }

  return typeof window !== "undefined" ? window : null;
}

function storeTouchOriginals(touchInput: any): boolean {
  if (!touchInput) {
    return false;
  }

  if (!originals) {
    originals = {
      isPressed: touchInput.isPressed,
      isTriggered: touchInput.isTriggered,
      isRepeated: touchInput.isRepeated,
      isLongPressed: touchInput.isLongPressed,
      isCancelled: touchInput.isCancelled,
      isMoved: touchInput.isMoved,
      isReleased: touchInput.isReleased,
      wheelX: Object.getOwnPropertyDescriptor(touchInput, "wheelX"),
      wheelY: Object.getOwnPropertyDescriptor(touchInput, "wheelY"),
    };
  }

  return true;
}

function restoreTouch(touchInput: any): void {
  if (!touchInput || !originals) {
    return;
  }

  for (const key of [
    "isPressed",
    "isTriggered",
    "isRepeated",
    "isLongPressed",
    "isCancelled",
    "isMoved",
    "isReleased",
  ]) {
    if (originals[key]) {
      touchInput[key] = originals[key];
    }
  }

  for (const key of ["wheelX", "wheelY"]) {
    if (originals[key]) {
      Object.defineProperty(touchInput, key, originals[key]);
    }
  }

  originals = null;
}

function patchTouch(touchInput: any): void {
  if (!storeTouchOriginals(touchInput)) {
    return;
  }

  touchInput.isPressed = function () {
    return !!(this._mousePressed || this._screenPressed);
  };
  touchInput.isTriggered = function () {
    return !!this._triggered;
  };
  touchInput.isRepeated = function () {
    return (
      this.isPressed() &&
      (this._triggered ||
        (this._pressedTime >= this.keyRepeatWait &&
          this._pressedTime % this.keyRepeatInterval === 0))
    );
  };
  touchInput.isLongPressed = function () {
    return this.isPressed() && this._pressedTime >= this.keyRepeatWait;
  };
  touchInput.isCancelled = function () {
    return !!this._cancelled;
  };
  touchInput.isMoved = function () {
    return !!this._moved;
  };
  touchInput.isReleased = function () {
    return !!this._released;
  };
  Object.defineProperty(touchInput, "wheelX", {
    get() {
      return this._wheelX || 0;
    },
    configurable: true,
  });
  Object.defineProperty(touchInput, "wheelY", {
    get() {
      return this._wheelY || 0;
    },
    configurable: true,
  });
}

function storeMapOriginals(sceneMap: any): boolean {
  if (!sceneMap || !sceneMap.prototype) {
    return false;
  }

  if (!mapOriginals) {
    mapOriginals = {
      updateDestination: sceneMap.prototype.updateDestination,
      processMapTouch: sceneMap.prototype.processMapTouch,
      onMapTouch: sceneMap.prototype.onMapTouch,
    };
  }

  return true;
}

function restoreMap(sceneMap: any): void {
  if (!sceneMap || !sceneMap.prototype || !mapOriginals) {
    return;
  }

  for (const key of ["updateDestination", "processMapTouch", "onMapTouch"]) {
    if (mapOriginals[key]) {
      sceneMap.prototype[key] = mapOriginals[key];
    }
  }

  mapOriginals = null;
}

function patchMap(sceneMap: any): void {
  if (!storeMapOriginals(sceneMap)) {
    return;
  }

  const proto = sceneMap.prototype;

  proto.updateDestination = function () {
    const player = targetWindow()?.$gamePlayer;
    const canTouchMap =
      (!this.isActive || this.isActive()) &&
      (!player || typeof player.canMove !== "function" || player.canMove());

    if (canTouchMap) {
      this.processMapTouch();
    } else {
      const gameTemp = targetWindow()?.$gameTemp;

      if (gameTemp && typeof gameTemp.clearDestination === "function") {
        gameTemp.clearDestination();
      }
    }
  };

  proto.processMapTouch = function () {
    const touchInput = targetWindow()?.TouchInput;

    if (!touchInput) {
      return;
    }

    if (typeof this._touchCount !== "number") {
      this._touchCount = 0;
    }

    const isTriggered =
      typeof touchInput.isTriggered === "function" && touchInput.isTriggered();
    const isPressed =
      typeof touchInput.isPressed === "function" && touchInput.isPressed();

    if (isTriggered || this._touchCount > 0) {
      if (isPressed) {
        this._touchCount += 1;

        if (this._touchCount === 1 || this._touchCount >= 15) {
          this.onMapTouch();
        }
      } else {
        this._touchCount = 0;
      }
    }
  };

  proto.onMapTouch = function () {
    const game = targetWindow();
    const touchInput = game?.TouchInput;
    const gameMap = game?.$gameMap;
    const gameTemp = game?.$gameTemp;

    if (
      !touchInput ||
      !gameMap ||
      !gameTemp ||
      typeof gameMap.canvasToMapX !== "function" ||
      typeof gameMap.canvasToMapY !== "function" ||
      typeof gameTemp.setDestination !== "function"
    ) {
      return;
    }

    gameTemp.setDestination(
      gameMap.canvasToMapX(touchInput.x),
      gameMap.canvasToMapY(touchInput.y),
    );
  };
}

function apply(enabledNow: boolean): void {
  // 子窗口不直接改写游戏窗口的 TouchInput / Scene_Map 原型。
  if (isChildCheatWindow()) {
    return;
  }

  const game = targetWindow();

  if (!game) {
    return;
  }

  if (!enabledNow) {
    restoreTouch(game.TouchInput);
    restoreMap(game.Scene_Map);
    return;
  }

  patchTouch(game.TouchInput);
  patchMap(game.Scene_Map);
}

export function isMouseControlsEnabled(): boolean {
  return readSetting();
}

export function setMouseControlsEnabled(value: any): boolean {
  readSetting();
  enabled = !!value;
  writeSetting();

  if (isChildCheatWindow()) {
    callEngine("setMouseControls", enabled);
    return enabled;
  }

  apply(enabled);
  notifySettingsChanged("mouse-controls");
  return enabled;
}

export function initializeMouseControls(): void {
  if (isChildCheatWindow()) {
    return;
  }

  if (readSetting() && enabled) {
    apply(true);
  }
}

export function stopMouseControls(): void {
  if (isChildCheatWindow()) {
    enabled = false;
    return;
  }

  apply(false);
  enabled = false;
}

// 另一个窗口切换后，本窗口的 UI / 补丁也要跟着更新。
subscribeSettingsChanged((kind) => {
  if (kind !== "mouse-controls") {
    return;
  }

  try {
    reloadSetting();
  } catch (error: any) {
    console.warn("[cheat plugin] 同步鼠标控制设置失败", error);
  }
});

// 游戏窗口里的实际开关；子窗口通过 EngineBridge 调到这里。
registerEngineHandler("setMouseControls", (value) => {
  setMouseControlsEnabled(value);
});
