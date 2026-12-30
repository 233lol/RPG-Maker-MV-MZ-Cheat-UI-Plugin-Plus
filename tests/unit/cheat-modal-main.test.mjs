import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.Utils = {
  isNwjs: () => false,
  RPGMAKER_NAME: "MZ",
};

const originalSetInterval = globalThis.setInterval;

const MAIN_TEMPLATE = readFileSync(
  new URL("../../cheat-engine/src/MainComponent.vue", import.meta.url),
  "utf8",
);
const originalClearInterval = globalThis.clearInterval;

// 模块加载阶段 CheatHelper 会注册 500ms 重试定时器，测试里不需要真的运行。
globalThis.setInterval = () => 0;
globalThis.clearInterval = () => {};

const { GeneralCheat, MessageCheat } =
  await import("../../cheat-engine/www/cheat/js/CheatHelper.js");
const { default: CheatModal } =
  await import("../../cheat-engine/www/cheat/CheatModal.js");
const { default: MainComponent } =
  await import("../../cheat-engine/www/cheat/MainComponent.js");
const { GLOBAL_SHORTCUT } =
  await import("../../cheat-engine/www/cheat/js/GlobalShortcut.js");
const { Key } = await import("../../cheat-engine/www/cheat/js/KeyCodes.js");
const { isGameInputBlocked, setGameInputBlocked } =
  await import("../../cheat-engine/www/cheat/js/ClickGuard.js");
const { setAppearance } =
  await import("../../cheat-engine/www/cheat/js/Appearance.js");

globalThis.setInterval = originalSetInterval;
globalThis.clearInterval = originalClearInterval;

const originalShortcutMethods = {
  runKeyEnterEvent: GLOBAL_SHORTCUT.runKeyEnterEvent,
  runKeyRepeatEvent: GLOBAL_SHORTCUT.runKeyRepeatEvent,
  runKeyLeaveEvent: GLOBAL_SHORTCUT.runKeyLeaveEvent,
};

const originalCheatMethods = {
  toggleCheatModal: GeneralCheat.toggleCheatModal,
  openCheatModal: GeneralCheat.openCheatModal,
};

function resetGlobals() {
  delete globalThis.window;
  delete globalThis.document;
  delete globalThis.ResizeObserver;
  delete globalThis.TouchInput;
  delete globalThis.Input;
  Object.assign(GLOBAL_SHORTCUT, originalShortcutMethods);
  Object.assign(GeneralCheat, originalCheatMethods);
  setGameInputBlocked(false);
}

beforeEach(resetGlobals);
afterEach(resetGlobals);

function applyComputed(target, definition) {
  for (const [name, getter] of Object.entries(definition.computed || {})) {
    Object.defineProperty(target, name, {
      configurable: true,
      get() {
        return getter.call(this);
      },
    });
  }

  return target;
}

function makeModal(overrides = {}) {
  return applyComputed(
    {
      ...CheatModal.methods,
      ...CheatModal.data.call({ modelValue: "general-panel" }),
      $refs: {},
      $emit() {},
      ...overrides,
    },
    CheatModal,
  );
}

function makeMain(overrides = {}) {
  return {
    ...MainComponent.methods,
    currentKey: Key.createEmpty(),
    show: false,
    currentComponentName: "general-panel",
    get shouldBlockGameInput() {
      return this.show && this.currentComponentName !== "map-event-panel";
    },
    $refs: {},
    $nextTick(callback) {
      this.tick = callback;
    },
    $emit() {},
    ...overrides,
  };
}

function targetMatching(predicate) {
  return {
    closest(selector) {
      return predicate(selector) ? {} : null;
    },
  };
}

/* ------------------------------------------------------------------- CheatModal */

test("CheatModal：cardStyle 与组件名到导航项的映射", () => {
  const panel = makeModal({
    geometry: { x: 10, y: 20, width: 500, height: 400 },
  });

  assert.equal(CheatModal.computed.panelStateId.call(panel), "cheat-window");
  assert.deepEqual(CheatModal.computed.cardStyle.call(panel), {
    left: "10px",
    top: "20px",
    width: "500px",
    height: "400px",
  });

  const map = CheatModal.computed.componentNameToNavItem.call(panel);

  assert.equal(map["general-panel"].component, "general-panel");
  assert.equal(map["save-backup-panel"].component, "save-backup-panel");
  assert.equal(map["shortcut-panel"].component, "shortcut-panel");
  assert.equal(
    Object.values(map).length,
    panel.navTreeItems.reduce(
      (sum, item) => sum + (item.children ? item.children.length : 1),
      0,
    ),
  );
});

test("CheatModal：设置 / 存档分组收拢低频面板", () => {
  const modal = makeModal();
  const groups = modal.navTreeItems.filter((item) =>
    Array.isArray(item.children),
  );
  const group = (id) => groups.find((item) => item.id === id);

  assert.deepEqual(
    groups.map((item) => item.id),
    ["items", "database", "saves", "settings"],
  );
  assert.deepEqual(
    group("database").children.map((child) => child.component),
    [
      "enemy-database-panel",
      "troop-panel",
      "item-database-panel",
      "weapon-database-panel",
      "armor-database-panel",
      "skill-database-panel",
      "class-database-panel",
      "state-database-panel",
    ],
  );
  assert.deepEqual(
    group("saves").children.map((child) => child.component),
    ["save-recall-panel", "save-slot-panel", "save-backup-panel"],
  );
  assert.deepEqual(
    group("settings").children.map((child) => child.component),
    ["game-options-panel", "appearance-panel", "shortcut-panel", "about-panel"],
  );

  // 收进分组的页面不再占用一级入口，其余常用面板仍是一级
  const topLevelComponents = modal.navTreeItems
    .filter((item) => !item.children)
    .map((item) => item.component);

  assert.ok(!topLevelComponents.includes("appearance-panel"));
  assert.ok(!topLevelComponents.includes("shortcut-panel"));
  assert.ok(!topLevelComponents.includes("save-backup-panel"));
  assert.ok(!topLevelComponents.includes("save-slot-panel"));
  assert.ok(!topLevelComponents.includes("enemy-database-panel"));
  assert.ok(!topLevelComponents.includes("skill-database-panel"));
  assert.ok(!topLevelComponents.includes("class-database-panel"));
  assert.ok(!topLevelComponents.includes("state-database-panel"));
  assert.ok(topLevelComponents.includes("utility-panel"));
  assert.ok(topLevelComponents.includes("teleport-panel"));

  assert.deepEqual(modal.groupIds(), [
    "items",
    "database",
    "saves",
    "settings",
  ]);
  assert.equal(modal.groupIdOf("shortcut-panel"), "settings");
  assert.equal(modal.groupIdOf("save-backup-panel"), "saves");
  assert.equal(modal.groupIdOf("enemy-database-panel"), "database");
  assert.equal(modal.groupIdOf("class-database-panel"), "database");
  assert.equal(modal.groupIdOf("item-setting-panel"), "items");
  assert.equal(modal.groupIdOf("teleport-panel"), null);
  assert.equal(modal.groupIdOf("general-panel"), null);
  assert.equal(modal.groupIdOf(""), null);
});

test("CheatModal：分组展开状态自动展开 / 持久化过滤", () => {
  const modal = makeModal();

  assert.deepEqual(modal.openedGroups, ["items"]);

  modal.ensureActiveGroupOpen("about-panel");
  assert.deepEqual(modal.openedGroups, ["items", "settings"]);

  modal.ensureActiveGroupOpen("save-backup-panel");
  assert.deepEqual(modal.openedGroups, ["items", "settings", "saves"]);

  // 幂等：重复调用不会插入重复项
  modal.ensureActiveGroupOpen("about-panel");
  modal.ensureActiveGroupOpen("save-backup-panel");
  assert.deepEqual(modal.openedGroups, ["items", "settings", "saves"]);

  // 一级面板 / 空值不影响展开状态
  modal.ensureActiveGroupOpen("general-panel");
  modal.ensureActiveGroupOpen("teleport-panel");
  modal.ensureActiveGroupOpen("");
  assert.deepEqual(modal.openedGroups, ["items", "settings", "saves"]);

  // 旧状态 / 手改数据只保留已知分组 id
  modal.applyOpenedGroups(["settings", "settings", "bad", 7]);
  assert.deepEqual(modal.openedGroups, ["settings"]);

  modal.applyOpenedGroups(["saves", "unknown"]);
  assert.deepEqual(modal.openedGroups, ["saves"]);

  modal.applyOpenedGroups(null);
  assert.deepEqual(modal.openedGroups, ["saves"]);

  // 没有几何信息时也能恢复展开状态
  modal.applyPanelState({ openedGroups: ["items", "settings", "saves"] });
  assert.deepEqual(modal.openedGroups, ["items", "settings", "saves"]);
  assert.deepEqual(modal.getPanelStateSnapshot().openedGroups, [
    "items",
    "settings",
    "saves",
  ]);
});

test("CheatModal：独立窗口铺满视口且不改写游戏内几何", () => {
  const modal = makeModal({
    geometry: { x: 10, y: 20, width: 500, height: 400 },
  });

  globalThis.window = { __CHEAT_STANDALONE__: true };

  try {
    assert.deepEqual(CheatModal.computed.cardStyle.call(modal), {
      left: "0px",
      top: "0px",
      width: "100%",
      height: "100%",
      minWidth: "0px",
      minHeight: "0px",
      maxWidth: "none",
      maxHeight: "none",
      resize: "none",
    });

    // 独立窗口里拖动条不生效
    modal.startDrag({
      button: 0,
      target: { closest: () => null },
    });
    assert.equal(modal.__dragState, undefined);

    // 读到游戏内几何但只记下来，不覆盖当前 geometry
    modal.applyPanelState({
      geometry: { x: 5, y: 6, width: 700, height: 500 },
    });
    assert.equal(modal.geometry.x, 10);
    assert.equal(modal.geometry.width, 500);

    // 写回时保持游戏内原有几何，避免全屏尺寸污染嵌入窗口
    assert.deepEqual(modal.getPanelStateSnapshot(), {
      geometry: { x: 5, y: 6, width: 700, height: 500 },
      openedGroups: ["items"],
    });
  } finally {
    delete globalThis.window;
  }
});

test("CheatModal：根节点 / 聚焦 / 几何信息收敛", () => {
  const focused = [];
  const element = {
    focus(options) {
      focused.push(options);
    },
  };
  const panel = makeModal({
    $refs: { cardRoot: { $el: element } },
    geometry: { x: 0, y: 0, width: 500, height: 400 },
  });

  assert.equal(panel.getRootElement(), element);
  panel.focusModal();
  assert.deepEqual(focused, [{ preventScroll: true }]);

  panel.$refs = { cardRoot: element };
  assert.equal(panel.getRootElement(), element);
  panel.$refs = {};
  assert.equal(panel.getRootElement(), undefined);

  assert.deepEqual(panel.clampGeometry({ x: -10, y: -10 }), {
    x: 0,
    y: 0,
    width: 480,
    height: 320,
  });

  panel.updateGeometry({ x: 100, y: 200 });
  assert.equal(panel.geometry.x, 100);
  assert.equal(panel.geometry.y, 200);

  // 未变化的几何信息保持原对象引用
  const before = panel.geometry;
  panel.updateGeometry({ x: 100, y: 200 });
  assert.equal(panel.geometry, before);

  panel.updateGeometry({ x: 99999, y: 99999 });
  assert.equal(panel.geometry.x, 1280 - panel.geometry.width);
  assert.equal(panel.geometry.y, 800 - panel.geometry.height);

  assert.doesNotThrow(() => panel.onViewportResize());
});

test("CheatModal.scheduleSizeSync：合并连续尺寸变化，在下一个任务写回", () => {
  const timers = [];
  let nextId = 1;

  globalThis.window = {
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.push({ id, fn, ms });
      return id;
    },
    clearTimeout() {},
  };

  const panel = makeModal({
    geometry: { x: 100, y: 100, width: 500, height: 400 },
  });

  panel.scheduleSizeSync(600, 500);
  panel.scheduleSizeSync(700, 600);

  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 0);
  assert.deepEqual(panel.__pendingSize, { width: 700, height: 600 });

  timers[0].fn();

  assert.equal(panel.geometry.width, 700);
  assert.equal(panel.geometry.height, 600);
  assert.equal(panel.__pendingSize, null);
  assert.equal(panel.__sizeSyncTimer, null);

  // 尺寸没有变化时不写回
  const before = panel.geometry;
  panel.scheduleSizeSync(700, 600);
  timers[1].fn();
  assert.equal(panel.geometry, before);
});

test("CheatModal：拖动更新位置，松开 / buttons=0 结束拖动", () => {
  const listeners = new Map();
  const removed = [];
  globalThis.window = {
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type) {
      removed.push(type);
      listeners.delete(type);
    },
  };

  const captures = [];
  const panel = makeModal({
    geometry: { x: 100, y: 100, width: 500, height: 400 },
  });

  // 没有开始拖动时收到 pointermove 不应移动窗口
  const initialGeometry = panel.geometry;
  panel.onDragMove({ buttons: 1, clientX: 999, clientY: 999 });
  assert.equal(panel.geometry, initialGeometry);

  const event = {
    button: 0,
    clientX: 120,
    clientY: 130,
    pointerId: 7,
    target: { closest: () => null },
    currentTarget: {
      setPointerCapture(id) {
        captures.push(id);
      },
    },
    preventDefault() {
      this.prevented = true;
    },
  };

  panel.startDrag(event);

  assert.equal(event.prevented, true);
  assert.deepEqual(captures, [7]);
  assert.deepEqual(panel.__dragState, {
    startX: 120,
    startY: 130,
    originX: 100,
    originY: 100,
    pointerId: 7,
    pointer: { x: 120, y: 130 },
    moved: false,
  });
  assert.equal(typeof listeners.get("pointermove"), "function");
  assert.equal(typeof listeners.get("pointerup"), "function");
  assert.equal(typeof listeners.get("pointercancel"), "function");

  panel.onDragMove({ buttons: 1, clientX: 150, clientY: 170 });
  assert.equal(panel.geometry.x, 130);
  assert.equal(panel.geometry.y, 140);

  panel.onDragMove({ buttons: 0, clientX: 999, clientY: 999 });
  assert.equal(panel.__dragState, null);
  assert.deepEqual(removed, ["pointermove", "pointerup", "pointercancel"]);

  // 关闭按钮不触发拖动
  removed.length = 0;
  panel.startDrag({
    button: 0,
    target: { closest: (selector) => (selector === "button" ? {} : null) },
    currentTarget: {},
  });
  assert.equal(panel.__dragState, null);

  // 右键不触发拖动
  panel.startDrag({
    button: 2,
    target: { closest: () => null },
  });
  assert.equal(panel.__dragState, null);

  panel.startDrag({
    event: true,
    button: 0,
    clientX: 1,
    clientY: 2,
    target: { closest: () => null },
    currentTarget: {
      setPointerCapture() {
        throw new Error("unsupported");
      },
    },
    preventDefault() {},
  });
  assert.notEqual(panel.__dragState, null);
  panel.stopDrag();
});

test("CheatModal：面板状态保存 / 恢复与导航点击", () => {
  const emitted = [];
  const panel = makeModal({
    geometry: { x: 100, y: 100, width: 500, height: 400 },
    $emit(event, value) {
      emitted.push([event, value]);
    },
  });

  assert.deepEqual(panel.getPanelStateSnapshot(), {
    geometry: { x: 100, y: 100, width: 500, height: 400 },
    openedGroups: ["items"],
  });

  panel.applyPanelState({
    geometry: { x: 99999, y: -20, width: 99999, height: 10 },
  });

  assert.equal(panel.geometry.x, 1280 - panel.geometry.width);
  assert.equal(panel.geometry.y, 0);
  assert.equal(panel.geometry.width, 1280 - 8);
  assert.equal(panel.geometry.height, 320);

  panel.onNavItemClick({ component: "teleport-panel" });
  assert.deepEqual(emitted, [["update:modelValue", "teleport-panel"]]);

  // 没有 geometry 时保持原值
  const before = panel.geometry;
  panel.applyPanelState({});
  assert.equal(panel.geometry, before);
});

/* ---------------------------------------------------------------- MainComponent */

test("MainComponent.data：恢复上次面板 / 空输入状态", () => {
  const data = MainComponent.data.call({});

  assert.equal(data.show, false);
  assert.equal(Object.hasOwn(data, "localeKey"), false);
  assert.ok(data.currentKey);
  assert.equal(typeof data.currentComponentName, "string");
  assert.ok(data.currentComponentName.length > 0);
  assert.equal(data.currentComponentName.includes("-panel"), true);
});

test("MainComponent：浏览器预览模式自动显示并注册预览桥接", async () => {
  globalThis.window = { __CHEAT_PREVIEW__: true };

  const data = MainComponent.data.call({});
  assert.equal(data.preview, true);
  assert.equal(data.show, true);

  const opened = [];
  const panel = makeMain({
    preview: true,
    show: true,
    $refs: {
      cheatModal: {
        navTreeItems: [
          { name: "General", icon: "", component: "general-panel" },
          {
            id: "settings",
            name: "Settings",
            icon: "",
            children: [
              { name: "Appearance", icon: "", component: "appearance-panel" },
            ],
          },
        ],
      },
    },
    openCheatModal(component) {
      opened.push(component);
    },
  });

  assert.equal(MainComponent.computed.shouldBlockGameInput.call(panel), false);
  assert.deepEqual(panel.previewNavItems(), [
    { component: "general-panel", name: "General" },
    { component: "appearance-panel", name: "Appearance" },
  ]);

  panel.installPreviewBridge();
  const bridge = globalThis.window.__CHEAT_PREVIEW_BRIDGE__;

  assert.ok(bridge, "预览桥接应挂到 window");
  assert.deepEqual(bridge.listPanels(), panel.previewNavItems());
  bridge.openPanel("appearance-panel");
  assert.deepEqual(opened, ["appearance-panel"]);
  assert.equal(bridge.currentPanel(), "general-panel");
  assert.ok(bridge.locales().some((item) => item.value === "en"));

  const previousLocale = bridge.getLocale();
  assert.equal(await bridge.setLocale("en"), true);
  assert.equal(bridge.getLocale(), "en");
  await bridge.setLocale(previousLocale);

  // 没有 cheatModal ref 时返回空列表而不是抛错
  assert.deepEqual(makeMain({ preview: true }).previewNavItems(), []);
});

test("MainComponent：关闭窗口直接卸载，只保留打开时的 CSS 淡入", () => {
  // 旧实现用 <v-fade-transition>，show=false 后还要等 0.3 秒 leave 动画才移除，
  // 期间窗口仍覆盖页面，看起来像「关不掉」。这里用源码断言防止回退。
  assert.doesNotMatch(MAIN_TEMPLATE, /v-fade-transition/);
  assert.match(MAIN_TEMPLATE, /<cheat-modal[\s\S]*v-if="show"/);

  const css = readFileSync(
    new URL("../../cheat-engine/www/cheat/css/main.css", import.meta.url),
    "utf8",
  );

  assert.match(
    css,
    /\.cheat-window\s*\{[^}]*animation:\s*cheat-window-fade-in/s,
    "打开窗口时应使用 CSS 淡入动画",
  );
  assert.match(css, /@keyframes\s+cheat-window-fade-in/);
});

test("MainComponent.watch.currentComponentName：有值才写入面板状态", () => {
  assert.doesNotThrow(() =>
    MainComponent.watch.currentComponentName.call({}, null),
  );
  assert.doesNotThrow(() =>
    MainComponent.watch.currentComponentName.call({}, "teleport-panel"),
  );
});

test("MainComponent.beforeUnmount：移除全局监听并释放输入状态", () => {
  const removed = [];
  globalThis.window = {
    removeEventListener(...args) {
      removed.push(args[0]);
    },
  };
  globalThis.document = {
    removeEventListener(...args) {
      removed.push(args[0]);
    },
  };

  const panel = makeMain({
    teardownInputGuard() {
      this.guardTornDown = true;
    },
    releaseCurrentKey() {
      this.keyReleased = true;
    },
  });

  MainComponent.beforeUnmount.call(panel);

  assert.equal(panel.keyReleased, true);
  assert.equal(panel.guardTornDown, true);
  assert.ok(removed.includes("keydown"));
  assert.ok(removed.includes("keyup"));
  assert.ok(removed.includes("keypress"));
  assert.ok(removed.includes("blur"));
  assert.ok(removed.includes("focusin"));
});

test("MainComponent.openCheatModal / toggleCheatModal / closeCheatModal", () => {
  const releases = [];
  const panel = makeMain({
    releaseCurrentKey() {
      releases.push("release");
    },
    focusCheatModal() {
      this.focused = true;
    },
  });

  panel.openCheatModal("teleport-panel");
  assert.equal(panel.show, true);
  assert.equal(panel.currentComponentName, "teleport-panel");
  panel.tick();
  assert.equal(panel.focused, true);

  panel.closeCheatModal();
  assert.equal(panel.show, false);
  assert.deepEqual(releases, ["release"]);

  panel.toggleCheatModal();
  assert.equal(panel.show, true);

  panel.toggleCheatModal();
  assert.equal(panel.show, false);
  assert.deepEqual(releases, ["release", "release"]);

  panel.toggleCheatModal("save-backup-panel");
  assert.equal(panel.show, true);
  assert.equal(panel.currentComponentName, "save-backup-panel");

  // 窗口已打开时传入同一个组件 -> 关闭；传入不同组件 -> 仅切换
  panel.toggleCheatModal("save-backup-panel");
  assert.equal(panel.show, false);

  panel.toggleCheatModal("save-backup-panel");
  panel.toggleCheatModal("teleport-panel");
  assert.equal(panel.show, true);
  assert.equal(panel.currentComponentName, "teleport-panel");
});

test("MainComponent.releaseCurrentKey：有按键时补 leave，异常也不残留状态", () => {
  const calls = [];
  GLOBAL_SHORTCUT.runKeyLeaveEvent = (event, key) => {
    calls.push([event.preventDefault instanceof Function, key.asString()]);
  };

  const panel = makeMain({
    currentKey: Key.fromString("ctrl c"),
  });

  panel.releaseCurrentKey();

  assert.deepEqual(calls, [[true, "ctrl c"]]);
  assert.equal(panel.currentKey.isEmpty(), true);

  GLOBAL_SHORTCUT.runKeyLeaveEvent = () => {
    throw new Error("boom");
  };
  panel.currentKey = Key.fromString("ctrl s");
  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    assert.doesNotThrow(() => panel.releaseCurrentKey());
  } finally {
    console.warn = originalWarn;
  }

  assert.equal(panel.currentKey.isEmpty(), true);

  // 空按键不调用 leave
  let count = calls.length;
  GLOBAL_SHORTCUT.runKeyLeaveEvent = () => {
    count++;
  };
  panel.releaseCurrentKey();
  assert.equal(count, calls.length);

  panel.onWindowBlur();
  assert.equal(panel.currentKey.isEmpty(), true);
});

test("MainComponent.focusCheatModal / onDocumentFocusIn", () => {
  const panel = makeMain({
    show: true,
    $refs: {
      cheatModal: {
        focusModal() {
          panel.focused = (panel.focused || 0) + 1;
        },
      },
    },
  });

  panel.focusCheatModal();
  assert.equal(panel.focused, 1);

  panel.onDocumentFocusIn({
    target: targetMatching(() => false),
  });
  assert.equal(panel.focused, 2);

  panel.onDocumentFocusIn({
    target: targetMatching((selector) => selector === "#cheat-modal"),
  });
  assert.equal(panel.focused, 2);

  panel.show = false;
  panel.onDocumentFocusIn({
    target: targetMatching(() => false),
  });
  assert.equal(panel.focused, 2);

  panel.focusCheatModal();
  panel.$refs = {};
  panel.focusCheatModal();
  assert.equal(panel.focused, 3);
});

test("MainComponent.setupInputGuard / teardownInputGuard", () => {
  const listeners = new Map();
  const app = {
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  globalThis.document = {
    getElementById: (id) => (id === "app" ? app : null),
  };

  const panel = makeMain();
  let stops = 0;

  panel.setupInputGuard();
  const guard = listeners.get("keydown");
  assert.equal(typeof guard, "function");
  assert.equal(listeners.size, 3);

  // 重复 setup 不重复监听
  panel.setupInputGuard();
  assert.equal(listeners.size, 3);

  panel.show = true;
  guard({
    stopPropagation() {
      stops++;
    },
  });
  assert.equal(stops, 1);

  // 地图事件面板需要边看地图边操作游戏，不禁用输入
  panel.currentComponentName = "map-event-panel";
  guard({ stopPropagation() {} });
  assert.equal(stops, 1);

  panel.currentComponentName = "general-panel";
  panel.show = false;
  guard({ stopPropagation() {} });
  assert.equal(stops, 1);

  panel.teardownInputGuard();
  assert.equal(listeners.size, 0);
  assert.equal(panel.__inputGuard, null);

  // 没有 #app / 没有 guard 时都是空操作
  globalThis.document = { getElementById: () => null };
  assert.doesNotThrow(() => panel.setupInputGuard());
  assert.doesNotThrow(() => panel.teardownInputGuard());
});

test("MainComponent：面板切换同步引擎输入阻断状态", () => {
  const panel = makeMain();
  const handler = MainComponent.watch.shouldBlockGameInput.handler;

  assert.equal(MainComponent.computed.shouldBlockGameInput.call(panel), false);

  panel.show = true;
  assert.equal(MainComponent.computed.shouldBlockGameInput.call(panel), true);

  handler.call(panel, true);
  assert.equal(isGameInputBlocked(), true);

  panel.currentComponentName = "map-event-panel";
  assert.equal(MainComponent.computed.shouldBlockGameInput.call(panel), false);

  handler.call(panel, false);
  assert.equal(isGameInputBlocked(), false);
});

test("MainComponent.onGlobalKeyPress：只在作弊窗口打开且焦点不在 UI 上时拦截", () => {
  const panel = makeMain();
  const calls = [];

  const event = (isUi) => ({
    target: targetMatching((selector) => isUi && selector === "#cheat-modal"),
    preventDefault: () => calls.push("prevent"),
    stopPropagation: () => calls.push("stop"),
  });

  panel.onGlobalKeyPress(event(false));
  assert.deepEqual(calls, []);

  panel.show = true;
  panel.onGlobalKeyPress(event(true));
  assert.deepEqual(calls, []);

  panel.onGlobalKeyPress(event(false));
  assert.deepEqual(calls, ["prevent", "stop"]);

  // 地图事件面板除外：不拦截游戏输入
  calls.length = 0;
  panel.currentComponentName = "map-event-panel";
  panel.onGlobalKeyPress(event(false));
  assert.deepEqual(calls, []);
});

test("MainComponent.onGlobalKeyDown：普通按键 / repeat / 输入框 / UI 焦点", () => {
  const calls = [];
  GLOBAL_SHORTCUT.runKeyEnterEvent = (event, key) =>
    calls.push(["enter", key.asString()]);
  GLOBAL_SHORTCUT.runKeyRepeatEvent = (event, key) =>
    calls.push(["repeat", key.asString()]);
  GLOBAL_SHORTCUT.runKeyLeaveEvent = (event, key) =>
    calls.push(["leave", key.asString()]);

  const panel = makeMain();
  const makeEvent = (overrides = {}) => ({
    key: "c",
    keyCode: 67,
    ctrlKey: true,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    repeat: false,
    target: targetMatching(() => false),
    preventDefault: () => calls.push("prevent"),
    stopPropagation: () => calls.push("stop"),
    ...overrides,
  });

  panel.onGlobalKeyDown(makeEvent());

  assert.deepEqual(calls, [
    ["leave", ""],
    ["enter", "ctrl c"],
  ]);
  assert.equal(panel.currentKey.asString(), "ctrl c");

  calls.length = 0;
  panel.onGlobalKeyDown(makeEvent({ repeat: true }));
  assert.deepEqual(calls, [["repeat", "ctrl c"]]);

  // 输入框获得焦点时不响应全局快捷键
  calls.length = 0;
  panel.onGlobalKeyDown(
    makeEvent({
      target: targetMatching((selector) => selector.includes("input")),
    }),
  );
  assert.deepEqual(calls, []);

  // 焦点在作弊 UI 上时仍可触发快捷键，但不阻止事件继续冒泡
  calls.length = 0;
  panel.show = true;
  panel.onGlobalKeyDown(
    makeEvent({
      target: targetMatching((selector) => selector === "#cheat-modal"),
    }),
  );
  assert.deepEqual(calls, [
    ["leave", "ctrl c"],
    ["enter", "ctrl c"],
  ]);

  // 焦点不在作弊 UI 上时，普通面板要阻止按键继续传给游戏
  calls.length = 0;
  panel.onGlobalKeyDown(makeEvent());
  assert.deepEqual(calls, [
    ["leave", "ctrl c"],
    ["enter", "ctrl c"],
    "prevent",
    "stop",
  ]);

  // 地图事件面板打开时放行，不阻止事件
  calls.length = 0;
  panel.currentComponentName = "map-event-panel";
  panel.onGlobalKeyDown(makeEvent());
  assert.deepEqual(calls, [
    ["leave", "ctrl c"],
    ["enter", "ctrl c"],
  ]);
});

test("MainComponent.onGlobalKeyDown：target 没有 closest 时按非输入框处理", () => {
  const calls = [];
  GLOBAL_SHORTCUT.runKeyEnterEvent = (event, key) =>
    calls.push(["enter", key.asString()]);
  GLOBAL_SHORTCUT.runKeyLeaveEvent = () => calls.push(["leave"]);
  GLOBAL_SHORTCUT.runKeyRepeatEvent = () => calls.push(["repeat"]);

  const panel = makeMain();
  // 合成事件 / 游戏注入的 DOM 事件可能没有 target.closest。
  const event = {
    key: "c",
    keyCode: 67,
    target: null,
    repeat: false,
    preventDefault() {},
    stopPropagation() {},
  };

  panel.onGlobalKeyDown(event);

  assert.deepEqual(calls, [["leave"], ["enter", "c"]]);
  assert.equal(panel.currentKey.asString(), "c");
});

test("MainComponent.onGlobalKeyDown：Tab 在窗口内循环，Esc 关闭窗口", () => {
  const calls = [];
  const panel = makeMain({
    show: true,
    currentComponentName: "general-panel",
    closeCheatModal() {
      this.show = false;
      calls.push("close");
    },
    $refs: {
      cheatModal: {
        trapFocus(event) {
          calls.push(["trap", event.key]);
        },
      },
    },
  });

  const makeEvent = (key, overrides = {}) => ({
    key,
    target: targetMatching(() => false),
    preventDefault: () => calls.push("prevent"),
    stopPropagation: () => calls.push("stop"),
    ...overrides,
  });

  panel.onGlobalKeyDown(makeEvent("Tab"));
  assert.deepEqual(calls, [["trap", "Tab"], "prevent", "stop"]);

  // 弹层内 Tab 不拦截
  calls.length = 0;
  panel.onGlobalKeyDown(
    makeEvent("Tab", {
      target: targetMatching((selector) => selector.includes(".v-overlay")),
    }),
  );
  assert.deepEqual(calls, []);

  calls.length = 0;
  panel.onGlobalKeyDown(makeEvent("Escape"));
  assert.deepEqual(calls, ["close", "prevent", "stop"]);
  assert.equal(panel.show, false);

  // 弹层内 Esc 交给弹层自己处理：不关闭窗口，也不阻止事件
  panel.show = true;
  calls.length = 0;
  panel.onGlobalKeyDown(
    makeEvent("Escape", {
      target: targetMatching((selector) => selector.includes(".v-menu")),
    }),
  );
  assert.deepEqual(
    calls.filter((item) => ["prevent", "stop", "close"].includes(item)),
    [],
  );
});

test("MainComponent.onGlobalKeyUp / onWindowBlur", () => {
  const calls = [];
  GLOBAL_SHORTCUT.runKeyLeaveEvent = (event, key) =>
    calls.push(["leave", key.asString()]);

  const panel = makeMain({
    show: true,
    currentKey: Key.fromString("ctrl c"),
  });

  const event = {
    keyCode: 67,
    target: targetMatching(() => false),
    stopPropagation: () => calls.push("stop"),
  };

  panel.onGlobalKeyUp(event);

  assert.deepEqual(calls, [["leave", "ctrl c"], "stop"]);
  assert.equal(panel.currentKey.asString(), "ctrl");

  // UI 上的 keyup 不停止冒泡
  calls.length = 0;
  panel.onGlobalKeyUp({
    keyCode: 67,
    target: targetMatching((selector) => selector === "#cheat-modal"),
  });
  assert.deepEqual(calls, [["leave", "ctrl"]]);

  panel.onWindowBlur();
  assert.equal(panel.currentKey.isEmpty(), true);
});

test("CheatModal：最大化 / 还原、双击标题栏与视口变化", () => {
  globalThis.window = { innerWidth: 1280, innerHeight: 800 };

  try {
    const panel = makeModal({
      geometry: { x: 100, y: 100, width: 500, height: 400 },
    });

    panel.toggleMaximize();
    assert.equal(panel.maximized, true);
    assert.deepEqual(panel.geometry, {
      x: 4,
      y: 4,
      width: 1272,
      height: 792,
    });
    assert.deepEqual(CheatModal.computed.cardStyle.call(panel), {
      left: "4px",
      top: "4px",
      width: "1272px",
      height: "792px",
    });

    // 最大化时保存面板状态应写回最大化前的几何
    assert.deepEqual(panel.getPanelStateSnapshot().geometry, {
      x: 100,
      y: 100,
      width: 500,
      height: 400,
    });

    panel.onViewportResize();
    assert.equal(panel.geometry.width, 1272);

    // 双击按钮区域不应切换最大化
    panel.onDragDoubleClick({
      target: { closest: (selector) => (selector === "button" ? {} : null) },
    });
    assert.equal(panel.maximized, true);

    panel.toggleMaximize();
    assert.equal(panel.maximized, false);
    assert.deepEqual(panel.geometry, {
      x: 100,
      y: 100,
      width: 500,
      height: 400,
    });

    // 双击标题栏切换最大化
    panel.onDragDoubleClick({ target: { closest: () => null } });
    assert.equal(panel.maximized, true);

    // 最大化时禁止拖动和缩放
    panel.startDrag({
      button: 0,
      target: { closest: () => null },
    });
    assert.equal(panel.__dragState, undefined);
    panel.startResize({ button: 0 }, "e");
    assert.equal(panel.__resizeState, undefined);
  } finally {
    delete globalThis.window;
  }
});

test("CheatModal：拖动到屏幕边缘吸附半屏 / 顶部最大化", () => {
  globalThis.window = { innerWidth: 1280, innerHeight: 800 };

  const attachWindow = () => {
    globalThis.window.addEventListener = () => {};
    globalThis.window.removeEventListener = () => {};
  };

  try {
    attachWindow();
    const makeDrag = () =>
      makeModal({
        geometry: { x: 300, y: 200, width: 500, height: 400 },
      });

    // 左边缘吸附
    let panel = makeDrag();
    panel.startDrag({
      button: 0,
      clientX: 200,
      clientY: 200,
      target: { closest: () => null },
      currentTarget: {},
      preventDefault() {},
    });
    panel.onDragMove({ buttons: 1, clientX: 10, clientY: 200 });
    panel.stopDrag({ clientX: 10, clientY: 200 });
    assert.equal(panel.maximized, false);
    assert.deepEqual(panel.geometry, {
      x: 4,
      y: 4,
      width: 634,
      height: 792,
    });

    // 右边缘吸附
    panel = makeDrag();
    panel.startDrag({
      button: 0,
      clientX: 900,
      clientY: 200,
      target: { closest: () => null },
      currentTarget: {},
      preventDefault() {},
    });
    panel.onDragMove({ buttons: 1, clientX: 1270, clientY: 200 });
    panel.stopDrag({ clientX: 1270, clientY: 200 });
    assert.equal(panel.geometry.x, 1280 - 4 - 634);

    // 顶部最大化，还原时回到拖动前的位置
    panel = makeDrag();
    panel.startDrag({
      button: 0,
      clientX: 500,
      clientY: 200,
      target: { closest: () => null },
      currentTarget: {},
      preventDefault() {},
    });
    panel.onDragMove({ buttons: 1, clientX: 500, clientY: 5 });
    panel.stopDrag({ clientX: 500, clientY: 5 });
    assert.equal(panel.maximized, true);
    panel.toggleMaximize();
    assert.deepEqual(panel.geometry, {
      x: 300,
      y: 200,
      width: 500,
      height: 400,
    });

    // 没有实际拖动（只是点击标题栏）不触发吸附
    panel = makeDrag();
    panel.startDrag({
      button: 0,
      clientX: 2,
      clientY: 2,
      target: { closest: () => null },
      currentTarget: {},
      preventDefault() {},
    });
    panel.stopDrag({ clientX: 2, clientY: 2 });
    assert.equal(panel.maximized, false);
    assert.deepEqual(panel.geometry, {
      x: 300,
      y: 200,
      width: 500,
      height: 400,
    });
  } finally {
    delete globalThis.window;
  }
});

test("MainComponent：面板历史前进 / 后退与截断", () => {
  const panel = makeMain({
    panelHistory: ["general-panel"],
    panelHistoryIndex: 0,
  });

  panel.recordPanelHistory("teleport-panel");
  panel.recordPanelHistory("map-event-panel");
  assert.deepEqual(panel.panelHistory, [
    "general-panel",
    "teleport-panel",
    "map-event-panel",
  ]);
  assert.equal(panel.panelHistoryIndex, 2);

  // 重复记录当前面板不新增
  panel.recordPanelHistory("map-event-panel");
  assert.equal(panel.panelHistory.length, 3);

  assert.equal(panel.goBackInHistory(), true);
  assert.equal(panel.currentComponentName, "teleport-panel");
  assert.equal(panel.panelHistoryIndex, 1);
  // 历史导航触发的 watcher 不应再记录一条
  panel.recordPanelHistory("teleport-panel");
  assert.equal(panel.panelHistory.length, 3);

  // 从中间打开新面板会截断后面的历史
  panel.recordPanelHistory("item-setting-panel");
  assert.deepEqual(panel.panelHistory, [
    "general-panel",
    "teleport-panel",
    "item-setting-panel",
  ]);
  assert.equal(panel.goForwardInHistory(), false);
  panel.panelHistoryIndex = 2;
  assert.equal(panel.goForwardInHistory(), false);
  panel.panelHistoryIndex = 0;
  assert.equal(panel.goBackInHistory(), false);

  // 键盘 Alt+← / Alt+→
  panel.panelHistoryIndex = 1;
  panel.currentComponentName = "teleport-panel";
  panel.show = true;
  let prevented = false;
  panel.onGlobalKeyDown({
    key: "ArrowLeft",
    altKey: true,
    repeat: false,
    target: {},
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {},
  });
  assert.equal(prevented, true);
  assert.equal(panel.currentComponentName, "general-panel");
});

test("MainComponent：模板传入前进后退状态与事件", () => {
  assert.match(MAIN_TEMPLATE, /:can-go-back="canGoBack"/);
  assert.match(MAIN_TEMPLATE, /:can-go-forward="canGoForward"/);
  assert.match(MAIN_TEMPLATE, /@navigate-back="goBackInHistory"/);
  assert.match(MAIN_TEMPLATE, /@navigate-forward="goForwardInHistory"/);
});

/* ------------------------------------------------- CheatModal 生命周期 */

test("CheatModal.mounted：非法面板回退到第一个导航项并注册 resize / 聚焦", () => {
  const emitted = [];
  const listeners = [];
  let focused = 0;

  globalThis.window = {
    addEventListener(type, handler) {
      listeners.push(["add", type, handler]);
    },
    removeEventListener() {},
  };

  const modal = makeModal({
    modelValue: "missing-panel",
    componentNameToNavItem: {
      "general-panel": { component: "general-panel" },
      "teleport-panel": { component: "teleport-panel" },
    },
    $emit(event, value) {
      emitted.push([event, value]);
    },
    setupResizeObserver() {
      this.observerSetup = true;
    },
    focusModal() {
      focused++;
    },
  });

  CheatModal.mounted.call(modal);

  assert.deepEqual(emitted, [["update:modelValue", "general-panel"]]);
  assert.equal(modal.observerSetup, true);
  assert.ok(
    listeners.some(([action, type]) => action === "add" && type === "resize"),
  );
  assert.equal(focused, 1);

  // 合法面板不回退、不 emit
  emitted.length = 0;
  modal.modelValue = "teleport-panel";
  CheatModal.mounted.call(modal);
  assert.deepEqual(emitted, []);
});

test("CheatModal.onExternalWindowResize：有效尺寸更新几何，非法值忽略", () => {
  const modal = makeModal({
    geometry: { x: 10, y: 20, width: 600, height: 400 },
  });

  CheatModal.methods.onExternalWindowResize.call(modal, {
    detail: { width: 800, height: 600 },
  });
  assert.deepEqual(modal.geometry, {
    x: 10,
    y: 20,
    width: 800,
    height: 600,
  });

  const previous = { ...modal.geometry };
  CheatModal.methods.onExternalWindowResize.call(modal, {
    detail: { width: "bad", height: 500 },
  });
  assert.deepEqual(modal.geometry, previous);

  CheatModal.methods.onExternalWindowResize.call(modal, null);
  assert.deepEqual(modal.geometry, previous);

  CheatModal.methods.onExternalWindowResize.call(modal, {});
  assert.deepEqual(modal.geometry, previous);
});

test("CheatModal.beforeUnmount：清理尺寸同步定时器 / 观察者 / resize 监听", () => {
  const cleared = [];
  const removed = [];
  let disconnected = 0;
  let stopped = 0;

  globalThis.window = {
    clearTimeout(id) {
      cleared.push(id);
    },
    removeEventListener(type) {
      removed.push(type);
    },
  };

  const modal = makeModal({
    stopDrag() {
      stopped++;
    },
    __sizeSyncTimer: 42,
    __pendingSize: { width: 100, height: 200 },
    __resizeObserver: {
      disconnect() {
        disconnected++;
      },
    },
  });

  CheatModal.beforeUnmount.call(modal);

  assert.equal(stopped, 1);
  assert.deepEqual(cleared, [42]);
  assert.equal(modal.__sizeSyncTimer, null);
  assert.equal(modal.__pendingSize, null);
  assert.equal(disconnected, 1);
  assert.equal(modal.__resizeObserver, null);
  assert.deepEqual(removed, ["cheat-window-resize", "resize"]);
});

test("CheatModal.trapFocus：没有可聚焦元素 / 焦点在外部 / 首尾循环", () => {
  const events = [];
  const el = (name) => ({
    name,
    offsetParent: {},
    focus(options) {
      events.push([name, options]);
    },
  });
  const first = el("first");
  const middle = el("middle");
  const last = el("last");

  const root = {
    contains() {
      return false;
    },
    querySelectorAll() {
      return [first, middle, last];
    },
  };

  globalThis.document = { activeElement: middle };

  let focused = 0;
  const modal = makeModal({
    $refs: { cardRoot: { $el: root } },
    focusModal() {
      focused++;
    },
  });

  const event = () => ({
    shiftKey: false,
    prevented: false,
    preventDefault() {
      this.prevented = true;
    },
  });

  // 没有 root：直接返回
  CheatModal.methods.trapFocus.call(makeModal(), event());

  // 没有可聚焦元素：阻止默认行为并把焦点放到窗口
  root.querySelectorAll = () => [];
  let ev = event();
  modal.trapFocus(ev);
  assert.equal(ev.prevented, true);
  assert.equal(focused, 1);

  // 焦点不在窗口里：移动到首个元素
  root.querySelectorAll = () => [first, middle, last];
  root.contains = () => false;
  ev = event();
  modal.trapFocus(ev);
  assert.equal(ev.prevented, true);
  assert.deepEqual(events.at(-1), ["first", { preventScroll: true }]);

  // 焦点就是根节点：Shift+Tab -> 最后一个，Tab -> 第一个
  root.contains = (element) => element === root;
  globalThis.document.activeElement = root;
  ev = { ...event(), shiftKey: true };
  modal.trapFocus(ev);
  assert.deepEqual(events.at(-1), ["last", { preventScroll: true }]);

  ev = event();
  modal.trapFocus(ev);
  assert.deepEqual(events.at(-1), ["first", { preventScroll: true }]);

  // 焦点在第一个 + Shift+Tab -> 最后一个；在最后一个 + Tab -> 第一个
  root.contains = (element) => element === first || element === last;
  globalThis.document.activeElement = first;
  ev = { ...event(), shiftKey: true };
  modal.trapFocus(ev);
  assert.deepEqual(events.at(-1), ["last", { preventScroll: true }]);

  globalThis.document.activeElement = last;
  ev = event();
  modal.trapFocus(ev);
  assert.deepEqual(events.at(-1), ["first", { preventScroll: true }]);
});

test("CheatModal.trapFocus：焦点在中间时不拦截", () => {
  const focused = [];
  const first = { offsetParent: {}, focus: (options) => focused.push(options) };
  const middle = { offsetParent: {}, focus: () => {} };
  const last = { offsetParent: {}, focus: () => {} };

  const root = {
    contains: (element) => element === middle,
    querySelectorAll: () => [first, middle, last],
  };

  globalThis.document = { activeElement: middle };

  const modal = makeModal({ $refs: { cardRoot: root } });
  const event = {
    shiftKey: false,
    preventDefault() {
      throw new Error("不应该阻止默认行为");
    },
  };

  modal.trapFocus(event);
  assert.deepEqual(focused, []);
});

test("CheatModal.setupResizeObserver：无 API / 无根节点时安全返回", () => {
  const modal = makeModal();

  assert.doesNotThrow(() => modal.setupResizeObserver());

  globalThis.ResizeObserver = class {};
  assert.doesNotThrow(() => modal.setupResizeObserver());
  assert.equal(modal.__resizeObserver, undefined);
});

test("CheatModal.setupResizeObserver：尺寸有效且变化时才安排同步", () => {
  const observed = [];
  let callback = null;

  globalThis.ResizeObserver = class {
    constructor(handler) {
      callback = handler;
    }
    observe(element) {
      observed.push(element);
    }
  };

  const root = {
    getBoundingClientRect: () => ({ width: 640.4, height: 480.6 }),
  };
  const scheduled = [];
  const modal = makeModal({
    $refs: { cardRoot: root },
    geometry: { x: 0, y: 0, width: 500, height: 400 },
    scheduleSizeSync(width, height) {
      scheduled.push([width, height]);
    },
  });

  modal.setupResizeObserver();

  assert.deepEqual(observed, [root]);
  assert.ok(modal.__resizeObserver);

  // 空 entries / 尺寸为 0 / 尺寸未变化都不应同步
  callback([]);
  callback([
    { target: { getBoundingClientRect: () => ({ width: 0, height: 0 }) } },
  ]);
  callback([
    { target: { getBoundingClientRect: () => ({ width: 500, height: 400 }) } },
  ]);
  assert.deepEqual(scheduled, []);

  callback([{ target: root }]);
  // 四舍五入后写入，避免 CSS 小数尺寸导致布局抖动
  assert.deepEqual(scheduled, [[640, 481]]);
});

test("CheatModal.scheduleSizeSync：合并多次请求，只取下一次任务的最新尺寸", () => {
  const timers = [];
  globalThis.window = {
    setTimeout(callback) {
      timers.push(callback);
      return timers.length;
    },
  };

  const updates = [];
  const modal = makeModal({
    geometry: { x: 0, y: 0, width: 500, height: 400 },
    updateGeometry(patch) {
      updates.push(patch);
    },
  });

  modal.scheduleSizeSync(600, 500);
  modal.scheduleSizeSync(700, 600);

  assert.equal(timers.length, 1);
  assert.deepEqual(modal.__pendingSize, { width: 700, height: 600 });

  timers[0]();

  assert.equal(modal.__sizeSyncTimer, null);
  assert.equal(modal.__pendingSize, null);
  assert.deepEqual(updates, [{ width: 700, height: 600 }]);
});

test("CheatModal.scheduleSizeSync：尺寸没变 / 请求已清空时不写回", () => {
  const timers = [];
  globalThis.window = {
    setTimeout(callback) {
      timers.push(callback);
      return timers.length;
    },
  };

  const modal = makeModal({
    geometry: { x: 0, y: 0, width: 500, height: 400 },
    updateGeometry() {
      throw new Error("不应该写回尺寸");
    },
  });

  modal.scheduleSizeSync(500, 400);
  timers[0]();

  // 定时器执行前请求被其它路径清空
  modal.scheduleSizeSync(640, 480);
  modal.__pendingSize = null;
  timers[1]();

  assert.equal(modal.__pendingSize, null);
});

test("MainComponent.created 安装补丁 / 接管 CheatHelper / 注册监听", () => {
  const listeners = [];
  globalThis.window = {
    addEventListener(type, handler, capture) {
      listeners.push([type, handler, capture]);
    },
    removeEventListener() {},
  };
  globalThis.TouchInput = {
    _newState: { wheelX: 0, wheelY: 0 },
    _events: { wheelX: 0, wheelY: 0 },
  };

  const originalInitialized = MessageCheat.__initialized;
  MessageCheat.__initialized = true;

  const calls = [];
  const panel = {
    toggleCheatModal(name) {
      calls.push(["toggle", name]);
    },
    openCheatModal(name) {
      calls.push(["open", name]);
    },
  };

  try {
    MainComponent.created.call(panel);
  } finally {
    MessageCheat.__initialized = originalInitialized;
  }

  assert.deepEqual(
    listeners.map(([type]) => type),
    ["keydown", "keyup", "keypress", "blur"],
  );
  assert.equal(typeof GeneralCheat.toggleCheatModal, "function");
  assert.equal(typeof GeneralCheat.openCheatModal, "function");
  assert.equal(Object.hasOwn(panel, "__unsubscribeLocaleChange"), false);

  // 静态方法通过实例转发
  GeneralCheat.toggleCheatModal("x");
  GeneralCheat.openCheatModal("y");
  assert.deepEqual(calls, [
    ["toggle", "x"],
    ["open", "y"],
  ]);
});

test("MainComponent.mounted 设置输入守卫并监听 focusin", () => {
  const listeners = [];
  globalThis.document = {
    addEventListener(type, handler, capture) {
      listeners.push([type, handler, capture]);
    },
    removeEventListener() {},
  };

  const panel = {
    setupInputGuard() {
      this.guardSetup = true;
    },
  };

  MainComponent.mounted.call(panel);

  assert.equal(panel.guardSetup, true);
  assert.equal(listeners.length, 1);
  assert.equal(listeners[0][0], "focusin");
  assert.equal(listeners[0][2], true);
});

test("CheatModal：外观订阅 / 计算属性 / 卸载清理", () => {
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const added = [];
  const removed = [];
  const stored = new Map();

  globalThis.window = {
    addEventListener(type) {
      added.push(type);
    },
    removeEventListener(type) {
      removed.push(type);
    },
    clearTimeout() {},
  };
  globalThis.localStorage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };

  try {
    const panel = makeModal({ __unsubscribeAppearance: null });

    CheatModal.created.call(panel);
    assert.equal(typeof panel.__unsubscribeAppearance, "function");
    assert.ok(added.includes("cheat-window-resize"));

    setAppearance({
      sidebarVisible: false,
      navCollapsed: true,
      fadeWhenIdle: false,
    });
    assert.equal(panel.sidebarVisible, false);
    assert.equal(panel.navCollapsed, true);
    assert.equal(panel.fadeWhenIdle, false);

    setAppearance({
      sidebarVisible: true,
      navCollapsed: false,
      fadeWhenIdle: true,
    });

    const ensured = [];
    panel.ensureActiveGroupOpen = (name) => ensured.push(name);
    CheatModal.watch.modelValue.handler.call(panel, "general-panel");
    assert.deepEqual(ensured, ["general-panel"]);

    panel.navCollapsed = true;
    assert.equal(panel.navWidth, 56);
    panel.navCollapsed = false;
    assert.equal(panel.navWidth, 160);

    globalThis.window.__CHEAT_STANDALONE__ = true;
    assert.equal(panel.standaloneWindow, true);
    globalThis.window.__CHEAT_STANDALONE__ = false;
    assert.equal(panel.standaloneWindow, false);

    panel.fadeWhenIdle = true;
    assert.equal(panel.fadeActive, true);
    globalThis.window.__CHEAT_PREVIEW__ = true;
    assert.equal(panel.fadeActive, false);
    globalThis.window.__CHEAT_PREVIEW__ = false;
    globalThis.window.__CHEAT_STANDALONE__ = true;
    assert.equal(panel.fadeActive, false);
    globalThis.window.__CHEAT_STANDALONE__ = false;

    let unsubscribed = 0;
    panel.__unsubscribeAppearance = () => {
      unsubscribed++;
    };
    panel.stopDrag = () => {};
    panel.stopResize = () => {};
    CheatModal.beforeUnmount.call(panel);

    assert.equal(unsubscribed, 1);
    assert.equal(panel.__unsubscribeAppearance, null);
    assert.ok(removed.includes("cheat-window-resize"));
    assert.ok(removed.includes("resize"));

    CheatModal.beforeUnmount.call(panel);
    assert.equal(unsubscribed, 1, "重复卸载不会再次取消订阅");
  } finally {
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});

test("CheatModal.data：预览窗口按预览栏高度偏移", () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;

  try {
    globalThis.window = {
      __CHEAT_PREVIEW__: true,
      innerWidth: 1000,
      innerHeight: 800,
    };
    globalThis.document = {
      querySelector: () => ({
        getBoundingClientRect: () => ({ height: 40 }),
      }),
    };
    const withBar = CheatModal.data.call({});
    assert.equal(withBar.geometry.y, 50);
    assert.equal(withBar.geometry.height, 738);

    globalThis.document.querySelector = () => null;
    const noBar = CheatModal.data.call({});
    assert.equal(noBar.geometry.y, 56);
    assert.equal(noBar.geometry.height, 732);

    globalThis.document.querySelector = () => ({
      getBoundingClientRect: () => ({ height: 0 }),
    });
    assert.equal(CheatModal.data.call({}).geometry.y, 56);

    globalThis.document.querySelector = () => {
      throw new Error("preview bar unavailable");
    };
    assert.equal(CheatModal.data.call({}).geometry.y, 56);

    globalThis.window.__CHEAT_PREVIEW__ = false;
    const normal = CheatModal.data.call({});
    assert.notEqual(normal.geometry.y, 56);
  } finally {
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
  }
});

test("CheatModal：窗口缩放覆盖八个方向并在指针释放时清理", () => {
  const originalWindow = globalThis.window;
  const listeners = new Map();
  const removed = [];

  globalThis.window = {
    innerWidth: 1200,
    innerHeight: 800,
    addEventListener(type, handler) {
      listeners.set(type, handler);
    },
    removeEventListener(type) {
      removed.push(type);
      listeners.delete(type);
    },
  };

  try {
    const panel = makeModal({
      geometry: { x: 100, y: 100, width: 600, height: 500 },
      __resizeState: null,
    });

    panel.startResize({ button: 2, clientX: 10, clientY: 10 }, "se");
    assert.equal(panel.__resizeState, null);
    assert.equal(listeners.size, 0);

    panel.startResize({ button: 0, clientX: 10, clientY: 10 }, "se");
    assert.equal(panel.__resizeState.direction, "se");
    assert.equal(listeners.size, 3);

    panel.onResizeMove({ buttons: 1, clientX: 30, clientY: 40 });
    assert.equal(panel.geometry.width, 620);
    assert.equal(panel.geometry.height, 530);

    panel.startResize({ button: 0, clientX: 100, clientY: 100 }, "nw");
    panel.onResizeMove({ buttons: 1, clientX: 80, clientY: 90 });
    assert.equal(panel.geometry.width, 640);
    assert.equal(panel.geometry.height, 540);
    assert.equal(panel.geometry.x, 80);
    assert.equal(panel.geometry.y, 90);

    panel.startResize({ button: 0, clientX: 100, clientY: 100 }, "n");
    panel.onResizeMove({ buttons: 1, clientX: 100, clientY: 120 });
    assert.equal(panel.geometry.height, 520);
    assert.equal(panel.geometry.y, 110);

    panel.__resizeState = null;
    panel.onResizeMove({ buttons: 1, clientX: 0, clientY: 0 });
    panel.stopResize();

    panel.startResize({ button: 0, clientX: 10, clientY: 10 }, "e");
    panel.onResizeMove({ buttons: 0, clientX: 20, clientY: 20 });
    assert.equal(panel.__resizeState, null);
    assert.ok(removed.length >= 3);

    panel.__resizeState = {
      direction: "s",
      startX: 0,
      startY: 0,
      origin: panel.geometry,
    };
    panel.stopResize();
    assert.equal(panel.__resizeState, null);

    globalThis.window.__CHEAT_STANDALONE__ = true;
    panel.startResize({ button: 0, clientX: 10, clientY: 10 }, "se");
    assert.equal(panel.__resizeState, null);
  } finally {
    globalThis.window = originalWindow;
  }
});

test("CheatModal：可展开分组只接受已知 id", () => {
  const panel = makeModal({ openedGroups: [] });
  const groups = panel.groupIds();
  const firstGroup = groups[0];
  const leaf = panel.navTreeItems.find((item) => item.id === firstGroup)
    .children[0];

  panel.applyPanelState(null);
  panel.applyPanelState({ openedGroups: "bad" });

  panel.applyOpenedGroups([firstGroup, firstGroup, 42, "missing"]);
  assert.deepEqual(panel.openedGroups, [firstGroup]);

  panel.openedGroups = null;
  panel.ensureActiveGroupOpen(leaf.component);
  assert.deepEqual(panel.openedGroups, [firstGroup]);

  panel.ensureActiveGroupOpen(leaf.component);
  assert.deepEqual(panel.openedGroups, [firstGroup]);

  assert.equal(panel.groupIdOf(null), null);
  assert.equal(panel.groupIdOf("missing-panel"), null);
  panel.ensureActiveGroupOpen("missing-panel");
  assert.deepEqual(panel.openedGroups, [firstGroup]);
});

test("CheatModal：侧栏 / 折叠导航 / 淡出开关写回外观设置", () => {
  const originalWindow = globalThis.window;
  const originalLocalStorage = globalThis.localStorage;
  const stored = new Map();

  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (key) => (stored.has(key) ? stored.get(key) : null),
    setItem: (key, value) => stored.set(key, String(value)),
    removeItem: (key) => stored.delete(key),
  };

  try {
    const panel = makeModal();

    panel.toggleSidebar();
    panel.toggleSidebar();
    panel.toggleNavCollapsed();
    panel.toggleNavCollapsed();
    panel.toggleFade();
    panel.toggleFade();

    assert.equal(typeof panel.sidebarVisible, "boolean");
    assert.equal(typeof panel.navCollapsed, "boolean");
    assert.equal(typeof panel.fadeWhenIdle, "boolean");
  } finally {
    globalThis.window = originalWindow;
    globalThis.localStorage = originalLocalStorage;
  }
});

test("CheatModal：窄窗口把侧栏切换为临时抽屉，Esc 只收起抽屉", () => {
  const panel = makeModal({
    geometry: { x: 0, y: 0, width: 480, height: 340 },
    sidebarVisible: true,
    drawerOpen: false,
  });

  assert.equal(panel.navLayoutMode, "drawer");
  assert.equal(panel.navVisible, false);
  assert.equal(panel.navOverlay, false);
  assert.equal(panel.showCollapseToggle, false);

  panel.toggleSidebar();
  assert.equal(panel.drawerOpen, true);
  assert.equal(panel.navVisible, true);
  assert.equal(panel.navOverlay, true);
  assert.equal(panel.navToggleActive, true);
  assert.equal(panel.handleEscape(), true);
  assert.equal(panel.drawerOpen, false);
  assert.equal(panel.handleEscape(), false);

  // 即使外观里保存为「隐藏侧栏」，窄窗口下仍可临时打开抽屉。
  panel.sidebarVisible = false;
  panel.toggleSidebar();
  assert.equal(panel.navVisible, true);
  panel.handleEscape();
  assert.equal(panel.drawerOpen, false);
});

test("CheatModal：中等宽度自动收成图标栏，完整窗口才显示折叠按钮", () => {
  const rail = makeModal({
    geometry: { x: 0, y: 0, width: 600, height: 400 },
    sidebarVisible: true,
    navCollapsed: false,
  });

  assert.equal(rail.navLayoutMode, "rail");
  assert.equal(rail.navVisible, true);
  assert.equal(rail.navOverlay, false);
  assert.equal(rail.navCollapsedEffective, true);
  assert.equal(rail.navWidth, 56);
  assert.equal(rail.showCollapseToggle, false);

  const full = makeModal({
    geometry: { x: 0, y: 0, width: 775, height: 550 },
    sidebarVisible: true,
    navCollapsed: false,
  });

  assert.equal(full.navLayoutMode, "full");
  assert.equal(full.navCollapsedEffective, false);
  assert.equal(full.navWidth, 160);
  assert.equal(full.showCollapseToggle, true);
});

test("MainComponent：固定面板标签的添加 / 取消 / 选择与持久化", () => {
  const saved = [];
  const opened = [];
  const panel = makeMain({
    currentComponentName: "general-panel",
    pinnedPanels: [],
    panelHistory: ["general-panel"],
    panelHistoryIndex: 0,
    saveMainState() {
      saved.push({
        last: this.currentComponentName,
        pinned: this.pinnedPanels.slice(),
        history: this.panelHistory.slice(),
        index: this.panelHistoryIndex,
      });
    },
    openCheatModal(key) {
      opened.push(key);
    },
  });

  panel.togglePinPanel("general-panel");
  assert.deepEqual(panel.pinnedPanels, ["general-panel"]);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].last, "general-panel");

  panel.togglePinPanel("teleport-panel");
  assert.deepEqual(panel.pinnedPanels, ["general-panel", "teleport-panel"]);

  panel.togglePinPanel("general-panel");
  assert.deepEqual(panel.pinnedPanels, ["teleport-panel"]);

  panel.unpinPanel("not-pinned");
  assert.equal(saved.length, 3, "未固定的面板不写状态");

  panel.unpinPanel("teleport-panel");
  assert.deepEqual(panel.pinnedPanels, []);

  panel.unpinPanel("");
  panel.currentComponentName = "";
  panel.togglePinPanel(null);
  assert.deepEqual(panel.pinnedPanels, []);

  panel.selectPinnedPanel("teleport-panel");
  assert.deepEqual(opened, ["teleport-panel"]);
  panel.selectPinnedPanel("");
  assert.deepEqual(opened, ["teleport-panel"]);

  // 标签页名称 / 图标来自导航目录
  panel.pinnedPanels = ["general-panel", "unknown-panel"];
  const tabs = MainComponent.computed.pinnedPanelTabs.call(panel);
  assert.deepEqual(
    tabs.map((tab) => tab.key),
    ["general-panel"],
  );
  assert.equal(typeof tabs[0].label, "string");
  assert.equal(typeof tabs[0].icon, "string");
});

test("MainComponent：固定面板数量上限与模板传参", () => {
  const panel = makeMain({
    currentComponentName: "general-panel",
    pinnedPanels: Array.from({ length: 20 }, (_, i) => `panel-${i}`),
    saveMainState() {},
  });

  panel.togglePinPanel("new-panel");
  assert.equal(panel.pinnedPanels.length, 12);
  assert.equal(panel.pinnedPanels.at(-1), "new-panel");

  assert.match(MAIN_TEMPLATE, /:pinned-panels="pinnedPanelTabs"/);
  assert.match(MAIN_TEMPLATE, /@toggle-pin-panel="togglePinPanel"/);
  assert.match(MAIN_TEMPLATE, /@unpin-panel="unpinPanel"/);
  assert.match(MAIN_TEMPLATE, /@select-panel="selectPinnedPanel"/);
});

test("CheatModal：当前面板固定状态与固定标签栏模板", () => {
  const modal = makeModal({
    modelValue: "teleport-panel",
    pinnedPanels: [
      { key: "teleport-panel", label: "Teleport", icon: "mdi-run-fast" },
    ],
  });

  assert.equal(modal.currentPinned, true);

  modal.modelValue = "general-panel";
  assert.equal(modal.currentPinned, false);
  modal.pinnedPanels = [];
  assert.equal(modal.currentPinned, false);

  const template = readFileSync(
    new URL("../../cheat-engine/src/CheatModal.vue", import.meta.url),
    "utf8",
  );
  assert.match(template, /cheat-pinned-tabs/);
  assert.match(template, /cheat-pinned-tab__main/);
  assert.match(template, /@click="\$emit\('toggle-pin-panel', modelValue\)"/);
  assert.match(template, /PanelLoading/);
  assert.match(template, /PanelLoadError/);
});
