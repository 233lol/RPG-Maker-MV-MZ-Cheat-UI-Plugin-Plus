// 按住左 Ctrl 临时加速。
//
// 默认开启；按下约 200ms 后才进入加速，避免和 Ctrl 组合快捷键冲突。
// 松开 Ctrl 或窗口失焦时恢复加速前的倍率与场景范围。
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import { GameSpeedCheat } from "./cheat/game-speed.js";
import { callEngine, registerEngineHandler } from "./EngineBridge.js";
import { isChildCheatWindow } from "./WindowRole.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

const STORAGE_KEY = "data";
const HOLD_DELAY_MS = 200;
const BOOST_RATE = 2;

let enabled = true;
let loaded = false;
let storage: KeyValueStorage | null = null;
let applied = false;
let holdTimer: ReturnType<typeof setTimeout> | null = null;
let listeningDocument: Document | null = null;

function getStorage(): KeyValueStorage {
  if (!storage) {
    storage = new KeyValueStorage(
      getCheatSettingsPath("hold-speed-boost.json"),
    );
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
    console.warn("[cheat plugin] 读取 Ctrl 加速设置失败，使用默认值", error);
  }

  return enabled;
}

function writeSetting(): void {
  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify({ enabled }));
  } catch (error: any) {
    console.warn("[cheat plugin] 保存 Ctrl 加速设置失败", error);
  }
}

// 另一个窗口改了设置：绕过模块缓存重新读盘，并在游戏窗口里重新挂 / 摘监听。
function reloadSetting(): boolean {
  loaded = true;

  try {
    const raw = getStorage().getItemFresh(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;

    if (parsed && typeof parsed.enabled === "boolean") {
      enabled = parsed.enabled;
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 重新读取 Ctrl 加速设置失败", error);
  }

  if (!isChildCheatWindow()) {
    if (enabled) {
      attach();
    } else {
      restoreBoost();
      detach();
    }
  }

  return enabled;
}

export function boostRate(rate: number): number {
  const current = Number(rate);

  if (!Number.isFinite(current) || current <= 0) {
    return BOOST_RATE;
  }

  return Math.max(current, BOOST_RATE);
}

function isEditableTarget(target: any): boolean {
  if (!target || typeof target.closest !== "function") {
    return false;
  }

  try {
    return !!target.closest(
      "input, textarea, select, [contenteditable='true'], [contenteditable=''], [contenteditable='plaintext-only']",
    );
  } catch (error: any) {
    return false;
  }
}

function startBoost(): void {
  if (!enabled || applied) {
    return;
  }

  applied = true;
  // 用覆盖栈而不是保存 / 恢复基线：跳过消息等其它功能也可能临时改倍速，
  // 谁先松开都不能把另一个的倍速也清掉。
  GameSpeedCheat.pushOverride(
    "hold-speed-boost",
    boostRate(GameSpeedCheat.getEffectiveRate()),
    GameSpeedCheat.getSceneOption(),
  );
}

function restoreBoost(): void {
  if (holdTimer) {
    clearTimeout(holdTimer);
    holdTimer = null;
  }

  if (!applied) {
    return;
  }

  applied = false;
  GameSpeedCheat.popOverride("hold-speed-boost");
}

function onKeyDown(event: any): void {
  if (!enabled || event.key !== "Control") {
    return;
  }

  // 只处理左 Ctrl，避免影响右手 Ctrl 组合键。
  if (event.location !== undefined && event.location !== 1) {
    return;
  }

  if (isEditableTarget(event.target)) {
    return;
  }

  if (holdTimer || applied) {
    return;
  }

  holdTimer = setTimeout(() => {
    holdTimer = null;
    startBoost();
  }, HOLD_DELAY_MS);
}

function onKeyUp(event: any): void {
  if (event.key !== "Control") {
    return;
  }

  // 与 keydown 保持同一套判定：只响应左 Ctrl。否则按住左 Ctrl 加速时
  // 顺手按一下右 Ctrl 再松开，会提前结束左 Ctrl 的加速。
  if (event.location !== undefined && event.location !== 1) {
    return;
  }

  restoreBoost();
}

function onBlur(): void {
  restoreBoost();
}

function attach(): void {
  // 子窗口不直接监听游戏窗口的键盘；开关通过 EngineBridge 交给游戏窗口。
  if (isChildCheatWindow()) {
    return;
  }

  if (typeof document === "undefined" || !document) {
    return;
  }

  if (listeningDocument === document) {
    return;
  }

  detach();
  listeningDocument = document;
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", onBlur);
}

function detach(): void {
  if (!listeningDocument) {
    return;
  }

  try {
    listeningDocument.removeEventListener("keydown", onKeyDown, true);
    listeningDocument.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("blur", onBlur);
  } catch (error: any) {
    // 窗口已销毁
  }

  listeningDocument = null;
}

export function initializeHoldSpeedBoost(): void {
  if (isChildCheatWindow()) {
    readSetting();
    detach();
    return;
  }

  if (readSetting() && enabled) {
    attach();
  } else {
    detach();
  }
}

export function isHoldSpeedBoostEnabled(): boolean {
  return readSetting();
}

export function setHoldSpeedBoostEnabled(value: any): boolean {
  readSetting();
  enabled = !!value;
  writeSetting();

  if (isChildCheatWindow()) {
    callEngine("setHoldSpeedBoost", enabled);
    return enabled;
  }

  if (enabled) {
    attach();
  } else {
    restoreBoost();
    detach();
  }

  notifySettingsChanged("hold-speed-boost");

  return enabled;
}

export function stopHoldSpeedBoost(): void {
  restoreBoost();
  detach();
}

// 另一个窗口切换后，本窗口的 UI / 监听也要跟着更新。
subscribeSettingsChanged((kind) => {
  if (kind !== "hold-speed-boost") {
    return;
  }

  try {
    reloadSetting();
  } catch (error: any) {
    console.warn("[cheat plugin] 同步 Ctrl 加速设置失败", error);
  }
});

// 游戏窗口里的实际开关；子窗口通过 EngineBridge 调到这里。
registerEngineHandler("setHoldSpeedBoost", (value) => {
  setHoldSpeedBoostEnabled(value);
});
