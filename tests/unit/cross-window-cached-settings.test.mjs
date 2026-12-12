import test, { after, before } from "node:test";
import assert from "node:assert/strict";

import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

function makeWindow() {
  const listeners = new Map();

  return {
    listeners,
    addEventListener(type, handler) {
      const list = listeners.get(type) || [];
      list.push(handler);
      listeners.set(type, list);
    },
    removeEventListener(type, handler) {
      const list = listeners.get(type) || [];
      listeners.set(
        type,
        list.filter((item) => item !== handler),
      );
    },
    dispatchEvent(event) {
      for (const handler of listeners.get(event.type) || []) {
        handler(event);
      }

      return true;
    },
  };
}

function makeLocalStorage() {
  const data = new Map();

  return {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
    clear() {
      data.clear();
    },
  };
}

const windowMock = makeWindow();

globalThis.window = windowMock;
globalThis.localStorage = makeLocalStorage();

const {
  initializeHoldSpeedBoost,
  isHoldSpeedBoostEnabled,
  setHoldSpeedBoostEnabled,
} = await import("../../cheat-engine/www/cheat/js/HoldSpeedBoost.js");
const { isMouseControlsEnabled, setMouseControlsEnabled } =
  await import("../../cheat-engine/www/cheat/js/MouseControls.js");
const { WatchService } =
  await import("../../cheat-engine/www/cheat/js/WatchService.js");
const { FavoriteService } =
  await import("../../cheat-engine/www/cheat/js/FavoriteService.js");

before(() => {
  // 先写入本地初始状态，避免模块加载时读到其它测试残留。
  setHoldSpeedBoostEnabled(true);
  setMouseControlsEnabled(false);
});

after(() => {
  delete globalThis.window;
  delete globalThis.localStorage;
});

function remoteChange(kind) {
  windowMock.dispatchEvent(
    new CustomEvent("cheat:settings-changed", {
      detail: { kind, source: "another-window" },
    }),
  );
}

function writeFileSetting(fileName, key, value) {
  const store = new KeyValueStorage(getCheatSettingsPath(fileName));
  store.setItem(key, JSON.stringify(value));
}

test("HoldSpeedBoost：另一个窗口关闭后本窗口同步状态", () => {
  assert.equal(isHoldSpeedBoostEnabled(), true);

  writeFileSetting("hold-speed-boost.json", "data", { enabled: false });
  remoteChange("hold-speed-boost");

  assert.equal(isHoldSpeedBoostEnabled(), false);

  writeFileSetting("hold-speed-boost.json", "data", { enabled: true });
  remoteChange("hold-speed-boost");

  assert.equal(isHoldSpeedBoostEnabled(), true);
  initializeHoldSpeedBoost();
});

test("MouseControls：另一个窗口开启后本窗口同步状态", () => {
  assert.equal(isMouseControlsEnabled(), false);

  writeFileSetting("mouse-controls.json", "data", { enabled: true });
  remoteChange("mouse-controls");

  assert.equal(isMouseControlsEnabled(), true);

  writeFileSetting("mouse-controls.json", "data", { enabled: false });
  remoteChange("mouse-controls");

  assert.equal(isMouseControlsEnabled(), false);
});

test("WatchService：另一个窗口修改监视列表后重新读取", () => {
  WatchService.clear();
  assert.deepEqual(WatchService.getEntries(), []);

  writeFileSetting("watcher.json", "data", [
    { type: "switch", id: 3 },
    { type: "variable", id: 9 },
  ]);
  remoteChange("watch-list");

  assert.deepEqual(WatchService.getEntries(), [
    { type: "switch", id: 3 },
    { type: "variable", id: 9 },
  ]);
});

test("FavoriteService：另一个窗口修改收藏后重新读取", () => {
  FavoriteService.setKeys([]);
  assert.deepEqual(FavoriteService.getKeys(), []);

  writeFileSetting("favorites.json", "data", ["switch:2", "variable:5"]);
  remoteChange("favorites");

  assert.deepEqual(FavoriteService.getKeys(), ["switch:2", "variable:5"]);
  assert.equal(FavoriteService.has("switch", 2), true);
});
