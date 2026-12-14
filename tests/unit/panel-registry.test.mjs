import test from "node:test";
import assert from "node:assert/strict";

import {
  PANEL_DEFINITIONS,
  PANEL_NAV_TREE,
  getPanelDefinition,
  isPanelKey,
} from "../../cheat-engine/www/cheat/js/panel-registry.js";
import { buildNavTreeItems } from "../../cheat-engine/www/cheat/js/nav-items.js";
import {
  buildSettingFeatures,
  buildShortcutFeatures,
} from "../../cheat-engine/www/cheat/js/FeatureCatalog.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";
import CheatModal from "../../cheat-engine/www/cheat/CheatModal.js";

function navPanelKeys(nodes = PANEL_NAV_TREE, result = []) {
  for (const node of nodes) {
    if ("panel" in node) {
      result.push(node.panel);
    } else {
      result.push(...node.children);
    }
  }

  return result;
}

function flattenNavItems(items, result = []) {
  for (const item of items) {
    if (Array.isArray(item.children)) {
      flattenNavItems(item.children, result);
    } else {
      result.push(item);
    }
  }

  return result;
}

test("面板注册表：key / component / loader / 文案都完整", () => {
  const keys = new Set();

  for (const definition of PANEL_DEFINITIONS) {
    assert.ok(definition.key, "面板缺少 key");
    assert.equal(
      keys.has(definition.key),
      false,
      `重复的面板 key: ${definition.key}`,
    );
    keys.add(definition.key);

    assert.ok(definition.component, `${definition.key} 缺少 component`);
    assert.equal(
      typeof definition.loader,
      "function",
      `${definition.key} 缺少 loader`,
    );
    assert.match(
      definition.icon,
      /^mdi-/,
      `${definition.key} 的图标不是 mdi 图标`,
    );

    const label = t(definition.labelKey);
    assert.notEqual(
      label,
      definition.labelKey,
      `${definition.key} 的 labelKey 没有对应文案: ${definition.labelKey}`,
    );
    assert.notEqual(label.trim(), "", `${definition.key} 的文案为空`);
  }

  assert.ok(PANEL_DEFINITIONS.length > 20);
});

test("面板注册表：每个面板在导航里恰好出现一次", () => {
  const navKeys = navPanelKeys();
  const unique = new Set(navKeys);

  assert.equal(
    unique.size,
    navKeys.length,
    `导航里有重复面板: ${navKeys.filter((key, index) => navKeys.indexOf(key) !== index).join(", ")}`,
  );

  for (const key of navKeys) {
    assert.equal(isPanelKey(key), true, `导航引用了未注册的面板: ${key}`);
    assert.ok(getPanelDefinition(key), `getPanelDefinition 找不到: ${key}`);
  }

  for (const definition of PANEL_DEFINITIONS) {
    assert.equal(
      unique.has(definition.key),
      true,
      `面板没有出现在导航里: ${definition.key}`,
    );
  }

  assert.equal(unique.size, PANEL_DEFINITIONS.length);
});

test("面板注册表：导航引用未注册的面板时给出明确错误", () => {
  PANEL_NAV_TREE.push({ panel: "not-registered-panel" });

  try {
    assert.throws(() => buildNavTreeItems(), /未注册的面板/);
  } finally {
    PANEL_NAV_TREE.pop();
  }
});

test("面板注册表：导航分组 id 唯一，buildNavTreeItems 使用注册表文案 / 图标", () => {
  const groupIds = PANEL_NAV_TREE.filter((node) => "children" in node).map(
    (node) => node.id,
  );

  assert.equal(new Set(groupIds).size, groupIds.length, "导航分组 id 重复");

  const leaves = flattenNavItems(buildNavTreeItems());
  assert.equal(leaves.length, PANEL_DEFINITIONS.length);

  for (const leaf of leaves) {
    const definition = getPanelDefinition(leaf.component);

    assert.ok(definition, `导航项没有对应面板: ${leaf.component}`);
    assert.equal(leaf.name, t(definition.labelKey));
    assert.equal(leaf.icon, definition.icon);
  }
});

test("面板注册表：功能搜索引用的面板都存在", () => {
  for (const entry of [...buildSettingFeatures(), ...buildShortcutFeatures()]) {
    assert.equal(
      isPanelKey(entry.panel),
      true,
      `功能搜索引用了未注册的面板: ${entry.id} -> ${entry.panel}`,
    );
  }
});

test("面板注册表：所有 loader 都能解析到组件", async () => {
  for (const definition of PANEL_DEFINITIONS) {
    const module = await definition.loader();

    assert.ok(module, `${definition.key} 的 loader 返回空`);
    assert.ok(module.default, `${definition.key} 的 loader 没有默认导出`);
  }
});

test("面板注册表：CheatModal 注册了所有面板组件", () => {
  for (const definition of PANEL_DEFINITIONS) {
    assert.ok(
      CheatModal.components[definition.component],
      `CheatModal 没有注册组件: ${definition.component}`,
    );
  }

  assert.ok(CheatModal.components.PanelErrorBoundary);
});

test("面板注册表：动态 props 不会覆盖 fixedProps", () => {
  assert.deepEqual(
    CheatModal.computed.activePanelProps.call({
      modelValue: "actor-setting-panel",
      panelProps: { actorId: 7 },
    }),
    { scope: "all", actorId: 7 },
  );

  assert.deepEqual(
    CheatModal.computed.activePanelProps.call({
      modelValue: "enemy-database-panel",
      panelProps: { kind: "override", foo: 1 },
    }),
    { kind: "enemy", foo: 1 },
  );

  assert.equal(
    CheatModal.computed.activePanelComponent.call({
      modelValue: "class-database-panel",
    }),
    "DatabaseEditorPanel",
  );
});
