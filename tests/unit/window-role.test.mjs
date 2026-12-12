import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { isChildCheatWindow } from "../../cheat-engine/www/cheat/js/WindowRole.js";

afterEach(() => {
  delete globalThis.window;
});

test("isChildCheatWindow：没有窗口时返回 false", () => {
  assert.equal(isChildCheatWindow(), false);
});

test("isChildCheatWindow：完整独立窗口与地图窗口都算子窗口", () => {
  globalThis.window = { __CHEAT_STANDALONE__: true };
  assert.equal(isChildCheatWindow(), true);

  globalThis.window = { __CHEAT_MAP_WINDOW__: true };
  assert.equal(isChildCheatWindow(), true);

  globalThis.window = {};
  assert.equal(isChildCheatWindow(), false);

  globalThis.window = { __CHEAT_PREVIEW__: true };
  assert.equal(isChildCheatWindow(), false);
});
