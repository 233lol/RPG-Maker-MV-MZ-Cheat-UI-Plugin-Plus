import test from "node:test";
import assert from "node:assert/strict";

import { getSettingsStorage } from "../../cheat-engine/www/cheat/js/SettingsStorage.js";

test("getSettingsStorage：同一设置文件复用实例，不同文件互相独立", () => {
  const first = getSettingsStorage("settings-storage-test-a.json");
  const second = getSettingsStorage("settings-storage-test-a.json");
  const other = getSettingsStorage("settings-storage-test-b.json");

  assert.equal(first, second);
  assert.notEqual(first, other);
  assert.equal(first.filePath, second.filePath);
  assert.notEqual(first.filePath, other.filePath);
});
