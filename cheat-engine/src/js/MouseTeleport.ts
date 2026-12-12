// 鼠标点击传送：开启后点击游戏画面，把角色放到点击的格子上。
//
// 独立作弊窗口里模块运行在子窗口，但监听必须挂在游戏窗口的 document 上，
// 否则只能点到作弊 UI 自己的画面。坐标换算直接调用引擎的 Graphics /
// Game_Map 方法，缩放、窗口大小和 MZ 的 zoom 都由引擎处理。
import { Alert } from "./AlertHelper.js";
import { isCheatUiTarget } from "./ClickGuard.js";
import { isGameReady } from "./GameState.js";
import { callEngine, registerEngineHandler } from "./EngineBridge.js";
import {
  publishEngineState,
  registerEngineStateApplier,
  registerEngineStateProvider,
} from "./EngineStateSync.js";
import { isChildCheatWindow } from "./WindowRole.js";
import { t } from "./strings.js";

let enabled = false;
let listeningDocument: Document | null = null;

function isStandalone(): boolean {
  return typeof window !== "undefined" && window.__CHEAT_STANDALONE__ === true;
}

function getTargetWindow(): any {
  try {
    if (isStandalone() && window.opener) {
      return window.opener as any;
    }
  } catch (error: any) {
    // 跨窗口访问失败时退回当前窗口
  }

  return window as any;
}

function getTargetDocument(): Document | null {
  const targetWindow = getTargetWindow();

  try {
    return targetWindow && targetWindow.document ? targetWindow.document : null;
  } catch (error: any) {
    return null;
  }
}

function getGameCanvas(target: any): any {
  if (target && target.tagName === "CANVAS") {
    return target;
  }

  const doc = getTargetDocument();

  if (!doc) {
    return null;
  }

  return doc.getElementById("gameCanvas") || doc.querySelector("canvas");
}

function pageToCanvas(event: any, canvas: any): { x: number; y: number } {
  if (
    typeof Graphics !== "undefined" &&
    Graphics &&
    typeof Graphics.pageToCanvasX === "function" &&
    typeof Graphics.pageToCanvasY === "function"
  ) {
    return {
      x: Graphics.pageToCanvasX(event.clientX),
      y: Graphics.pageToCanvasY(event.clientY),
    };
  }

  const rect = canvas.getBoundingClientRect();
  const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
  const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;

  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

function tryTeleport(event: any): boolean {
  if (!isGameReady()) {
    return false;
  }

  if (
    typeof $gameMap === "undefined" ||
    !$gameMap ||
    typeof $gameMap.canvasToMapX !== "function" ||
    typeof $gameMap.canvasToMapY !== "function"
  ) {
    return false;
  }

  const canvas = getGameCanvas(event.target);

  if (!canvas) {
    return false;
  }

  const point = pageToCanvas(event, canvas);
  const mapX = Number($gameMap.canvasToMapX(point.x));
  const mapY = Number($gameMap.canvasToMapY(point.y));

  if (
    !Number.isInteger(mapX) ||
    !Number.isInteger(mapY) ||
    mapX < 0 ||
    mapY < 0 ||
    mapX >= $gameMap.width() ||
    mapY >= $gameMap.height()
  ) {
    return false;
  }

  $gamePlayer.setPosition(mapX, mapY);
  $gamePlayer.center(mapX, mapY);
  $gamePlayer.makeEncounterCount();
  return true;
}

function onPointerDown(event: any): void {
  if (!enabled) {
    return;
  }

  // 只处理左键；触屏 / 笔的 button 通常是 0
  if (typeof event.button === "number" && event.button !== 0) {
    return;
  }

  if (isCheatUiTarget(event.target)) {
    return;
  }

  let handled = false;

  try {
    handled = tryTeleport(event);
  } catch (error: any) {
    console.warn("[cheat plugin] 鼠标传送失败", error);
  }

  if (!handled) {
    return;
  }

  // 阻止引擎把这次点击再当成普通触摸 / 移动输入处理
  if (typeof event.preventDefault === "function") {
    event.preventDefault();
  }
  if (typeof event.stopPropagation === "function") {
    event.stopPropagation();
  }
}

function attach(): void {
  // 子窗口不再把监听器挂到游戏窗口的 document 上；改为调用游戏窗口的
  // EngineBridge handler，避免关闭子窗口后留下死引用。
  if (isChildCheatWindow()) {
    return;
  }

  const doc = getTargetDocument();

  if (!doc || doc === listeningDocument) {
    return;
  }

  detach();
  listeningDocument = doc;
  doc.addEventListener("pointerdown", onPointerDown, true);
}

function detach(): void {
  if (!listeningDocument) {
    return;
  }

  try {
    listeningDocument.removeEventListener("pointerdown", onPointerDown, true);
  } catch (error: any) {
    // 窗口已经销毁
  }

  listeningDocument = null;
}

export function isMouseTeleportEnabled(): boolean {
  return enabled;
}

// 子窗口从游戏窗口拉到的运行时状态；只改 UI 标记，不安装监听。
export function hydrateMouseTeleportState(value: any): void {
  if (!isChildCheatWindow()) {
    return;
  }

  enabled = !!value;
}

export function setMouseTeleportEnabled(value: any, notify = false): boolean {
  const next = !!value;

  if (next === enabled) {
    if (notify) {
      Alert.success(
        t(
          enabled
            ? "alerts.mouseTeleportEnabled"
            : "alerts.mouseTeleportDisabled",
        ),
      );
    }

    return enabled;
  }

  enabled = next;

  if (isChildCheatWindow()) {
    callEngine("setMouseTeleport", enabled);
  } else if (enabled) {
    attach();
  } else {
    detach();
  }

  publishEngineState();

  if (notify) {
    Alert.success(
      t(
        enabled
          ? "alerts.mouseTeleportEnabled"
          : "alerts.mouseTeleportDisabled",
      ),
    );
  }

  return enabled;
}

export function toggleMouseTeleport(notify = false): boolean {
  return setMouseTeleportEnabled(!enabled, notify);
}

// 独立窗口关闭 / 面板切走时不需要停用，但测试和重载需要能主动清理监听。
export function stopMouseTeleport(): void {
  enabled = false;

  if (!isChildCheatWindow()) {
    detach();
  }
}

// 游戏窗口里的实际开关；子窗口通过 EngineBridge 调到这里。
registerEngineHandler("setMouseTeleport", (value) => {
  setMouseTeleportEnabled(value);
});

registerEngineStateProvider("mouse-teleport", () => ({
  mouseTeleport: isMouseTeleportEnabled(),
}));

registerEngineStateApplier("mouse-teleport", (state) => {
  hydrateMouseTeleportState(state.mouseTeleport);
});
