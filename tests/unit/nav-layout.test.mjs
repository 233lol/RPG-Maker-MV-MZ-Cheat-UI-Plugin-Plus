import test from "node:test";
import assert from "node:assert/strict";

import {
  NAV_EXPANDED_WIDTH,
  NAV_RAIL_WIDTH,
  getNavLayoutMode,
  resolveNavLayout,
} from "../../cheat-engine/www/cheat/js/NavLayout.js";

test("getNavLayoutMode：按窗口宽度切换完整侧栏 / 图标栏 / 抽屉", () => {
  assert.equal(getNavLayoutMode(1024), "full");
  assert.equal(getNavLayoutMode(720), "full");
  assert.equal(getNavLayoutMode(719), "rail");
  assert.equal(getNavLayoutMode(560), "rail");
  assert.equal(getNavLayoutMode(559), "drawer");
  assert.equal(getNavLayoutMode(480), "drawer");
  // 非数字 / 空值走默认的完整侧栏，避免把界面误收成抽屉。
  assert.equal(getNavLayoutMode(Number.NaN), "full");
  assert.equal(getNavLayoutMode("bad"), "full");
});

test("resolveNavLayout：完整侧栏遵循用户的显示 / 折叠设置", () => {
  assert.deepEqual(
    resolveNavLayout({
      windowWidth: 775,
      sidebarVisible: true,
      navCollapsed: false,
      drawerOpen: false,
    }),
    {
      mode: "full",
      inline: true,
      overlay: false,
      visible: true,
      collapsed: false,
      width: NAV_EXPANDED_WIDTH,
    },
  );

  assert.deepEqual(
    resolveNavLayout({
      windowWidth: 775,
      sidebarVisible: true,
      navCollapsed: true,
      drawerOpen: false,
    }),
    {
      mode: "full",
      inline: true,
      overlay: false,
      visible: true,
      collapsed: true,
      width: NAV_RAIL_WIDTH,
    },
  );

  assert.deepEqual(
    resolveNavLayout({
      windowWidth: 775,
      sidebarVisible: false,
      navCollapsed: false,
      drawerOpen: false,
    }),
    {
      mode: "full",
      inline: false,
      overlay: false,
      visible: false,
      collapsed: false,
      width: 0,
    },
  );
});

test("resolveNavLayout：中等宽度自动收成图标栏，不依赖 navCollapsed", () => {
  const layout = resolveNavLayout({
    windowWidth: 600,
    sidebarVisible: true,
    navCollapsed: false,
    drawerOpen: false,
  });

  assert.equal(layout.mode, "rail");
  assert.equal(layout.inline, true);
  assert.equal(layout.overlay, false);
  assert.equal(layout.collapsed, true);
  assert.equal(layout.width, NAV_RAIL_WIDTH);
});

test("resolveNavLayout：窄窗口不占布局宽度，只按 drawerOpen 显示覆盖抽屉", () => {
  const closed = resolveNavLayout({
    windowWidth: 480,
    sidebarVisible: true,
    navCollapsed: false,
    drawerOpen: false,
  });

  assert.deepEqual(closed, {
    mode: "drawer",
    inline: false,
    overlay: false,
    visible: false,
    collapsed: false,
    width: 0,
  });

  const opened = resolveNavLayout({
    windowWidth: 480,
    sidebarVisible: false,
    navCollapsed: true,
    drawerOpen: true,
  });

  assert.deepEqual(opened, {
    mode: "drawer",
    inline: false,
    overlay: true,
    visible: true,
    collapsed: false,
    width: 0,
  });
});
