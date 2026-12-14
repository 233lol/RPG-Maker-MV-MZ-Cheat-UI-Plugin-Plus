import test from "node:test";
import assert from "node:assert/strict";

import {
  SHORTCUT_CATEGORY_BY_ID,
  SHORTCUT_CATEGORY_ORDER,
  getShortcutCategory,
  getShortcutCategoryLabelKey,
  shortcutConfig,
} from "../../cheat-engine/www/cheat/js/shortcut-config.js";

test("快捷键分类：每个动作都有分类且顺序固定", () => {
  for (const id of Object.keys(shortcutConfig)) {
    assert.ok(SHORTCUT_CATEGORY_BY_ID[id], `${id} 缺少快捷键分类`);
    assert.ok(SHORTCUT_CATEGORY_ORDER.includes(getShortcutCategory(id)));
  }

  assert.equal(getShortcutCategory("quickSave"), "save");
  assert.equal(getShortcutCategory("toggleNoClip"), "movement");
  assert.equal(getShortcutCategory("forceVictory"), "battle");
  assert.equal(getShortcutCategory("unknown-id"), "window");
});

test("快捷键分类：标签 key 覆盖所有分类", () => {
  const keys = SHORTCUT_CATEGORY_ORDER.map((category) =>
    getShortcutCategoryLabelKey(category),
  );

  assert.equal(new Set(keys).size, SHORTCUT_CATEGORY_ORDER.length);
  assert.ok(keys.every((key) => typeof key === "string" && key.length > 0));
  assert.equal(
    getShortcutCategoryLabelKey("missing"),
    "shortcut.categoryWindow",
  );
});
