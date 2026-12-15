import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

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

const windowMock = makeWindow();
const stored = new Map();

globalThis.window = windowMock;
globalThis.localStorage = {
  getItem(key) {
    return stored.has(key) ? stored.get(key) : null;
  },
  setItem(key, value) {
    stored.set(key, String(value));
  },
  removeItem(key) {
    stored.delete(key);
  },
};

const { getCheatSettingsPath } =
  await import("../../cheat-engine/www/cheat/js/SettingsPath.js");

const holdKey = `${getCheatSettingsPath("hold-speed-boost.json")}:data`;
const mouseKey = `${getCheatSettingsPath("mouse-controls.json")}:data`;

stored.set(holdKey, JSON.stringify({ enabled: false }));
stored.set(mouseKey, JSON.stringify({ enabled: true }));

const hold = await import("../../cheat-engine/www/cheat/js/HoldSpeedBoost.js");
const mouse = await import("../../cheat-engine/www/cheat/js/MouseControls.js");

afterEach(() => {
  delete globalThis.document;
  delete windowMock.opener;
  delete windowMock.__CHEAT_STANDALONE__;
});

test("HoldSpeedBoost：首次读取合法的关闭设置", () => {
  assert.equal(hold.isHoldSpeedBoostEnabled(), false);
  assert.doesNotThrow(() => hold.initializeHoldSpeedBoost());
});

test("MouseControls：首次读取合法的开启设置并立即应用", () => {
  assert.equal(mouse.isMouseControlsEnabled(), true);
  assert.doesNotThrow(() => mouse.initializeMouseControls());
});
