import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

const values = new Map();

const gameWindow = {
  addEventListener() {},
  removeEventListener() {},
  dispatchEvent() {},
  $dataSystem: {
    switches: ["", "Switch A", "Switch B"],
    variables: ["", "Variable A"],
  },
  $gameSwitches: { value: (id) => id === 1 },
  $gameVariables: { value: (id) => (id === 1 ? 42 : 0) },
};

globalThis.window = gameWindow;
globalThis.localStorage = {
  getItem(key) {
    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  },
};

const { default: WatcherOverlay } =
  await import("../../cheat-engine/www/cheat/components/WatcherOverlay.js");
const { WatchService } =
  await import("../../cheat-engine/www/cheat/js/WatchService.js");
const { t } = await import("../../cheat-engine/www/cheat/js/strings.js");

function makePanel(extra = {}) {
  return {
    settings: { enabled: false, opacity: 0.8 },
    rows: [],
    timer: null,
    unsubscribe: null,
    lastSnapshot: "",
    ...WatcherOverlay.methods,
    ...extra,
  };
}

beforeEach(() => {
  WatchService.clear();
  WatchService.writeOverlaySettings({ enabled: false, opacity: 0.8 });
});

test("WatcherOverlay.data / computed / props", () => {
  const data = WatcherOverlay.data.call({});
  assert.deepEqual(data.rows, []);
  assert.equal(data.timer, null);
  assert.equal(data.unsubscribe, null);
  assert.equal(data.lastSnapshot, "");
  assert.equal(typeof data.settings.enabled, "boolean");

  const visible = (enabled, hideWhileModal, rows) =>
    WatcherOverlay.computed.visible.call({
      settings: { enabled, opacity: 0.8 },
      hideWhileModal,
      rows,
    });

  assert.equal(visible(true, false, [{}]), true);
  assert.equal(visible(false, false, [{}]), false);
  assert.equal(visible(true, true, [{}]), false);
  assert.equal(visible(true, false, []), false);

  assert.deepEqual(
    WatcherOverlay.computed.overlayStyle.call({ settings: { opacity: 0.5 } }),
    { opacity: "0.5", left: "8px", top: "8px" },
  );
  assert.equal(WatcherOverlay.props.hideWhileModal.default, false);
});

test("WatcherOverlay.startTimer / stopTimer：只启动一个定时器", () => {
  const originalSetInterval = globalThis.setInterval;
  const originalClearInterval = globalThis.clearInterval;
  const timers = new Map();
  let nextId = 1;
  let refreshed = 0;

  globalThis.setInterval = (callback, delay) => {
    const id = nextId++;
    timers.set(id, { callback, delay });
    return id;
  };
  globalThis.clearInterval = (id) => timers.delete(id);

  try {
    const panel = makePanel({
      refresh() {
        refreshed += 1;
      },
    });

    WatcherOverlay.methods.startTimer.call(panel);
    WatcherOverlay.methods.startTimer.call(panel);
    assert.equal(timers.size, 1);
    assert.equal([...timers.values()][0].delay, 500);

    [...timers.values()][0].callback();
    assert.equal(refreshed, 1);

    WatcherOverlay.methods.stopTimer.call(panel);
    WatcherOverlay.methods.stopTimer.call(panel);
    assert.equal(timers.size, 0);
    assert.equal(panel.timer, null);
  } finally {
    globalThis.setInterval = originalSetInterval;
    globalThis.clearInterval = originalClearInterval;
  }
});

test("WatcherOverlay.refresh：关闭时清空，开启时读取监视行并去重", () => {
  const panel = makePanel();

  // 关闭状态且有旧行：清空行与快照
  panel.rows = [{ key: "switch:1" }];
  panel.lastSnapshot = "switch:1=true";
  WatcherOverlay.methods.refresh.call(panel);
  assert.deepEqual(panel.rows, []);
  assert.equal(panel.lastSnapshot, "");

  // 关闭且本来为空：直接返回
  assert.doesNotThrow(() => WatcherOverlay.methods.refresh.call(panel));

  // 开启但没有监视项：快照为空，保持空数组
  panel.settings = { enabled: true, opacity: 0.8 };
  panel.lastSnapshot = "old";
  WatcherOverlay.methods.refresh.call(panel);
  assert.deepEqual(panel.rows, []);
  assert.equal(panel.lastSnapshot, "");

  WatchService.toggle("switch", 1);
  WatchService.toggle("variable", 1);
  WatcherOverlay.methods.refresh.call(panel);

  assert.deepEqual(
    panel.rows.map((row) => [row.key, row.name, row.valueText]),
    [
      ["switch:1", "Switch A", t("watch.on")],
      ["variable:1", "Variable A", "42"],
    ],
  );
  const firstRows = panel.rows;
  assert.equal(
    panel.lastSnapshot,
    `switch:1=Switch A=${t("watch.on")}\u0000variable:1=Variable A=42`,
  );

  // 值没变时复用同一个数组，避免整段重渲染
  WatcherOverlay.methods.refresh.call(panel);
  assert.equal(panel.rows, firstRows);
});

test("WatcherOverlay 生命周期：created 订阅设置，activated / beforeUnmount 清理", () => {
  const panel = makePanel({
    refresh() {
      this.refreshed = (this.refreshed || 0) + 1;
    },
    startTimer() {
      this.started = (this.started || 0) + 1;
    },
    stopTimer() {
      this.stopped = (this.stopped || 0) + 1;
    },
  });

  WatcherOverlay.created.call(panel);
  assert.equal(panel.refreshed, 1);
  assert.equal(typeof panel.unsubscribe, "function");

  WatchService.writeOverlaySettings({ enabled: true, opacity: 0.5 });
  assert.equal(panel.settings.enabled, true);
  assert.equal(panel.settings.opacity, 0.5);

  WatcherOverlay.mounted.call(panel);
  WatcherOverlay.activated.call(panel);
  assert.equal(panel.started, 2);
  assert.equal(panel.refreshed, 3);

  WatcherOverlay.deactivated.call(panel);
  assert.equal(panel.stopped, 1);

  const unsubscribe = panel.unsubscribe;
  let unsubscribed = 0;
  panel.unsubscribe = () => {
    unsubscribed += 1;
  };
  WatcherOverlay.beforeUnmount.call(panel);
  assert.equal(panel.stopped, 2);
  assert.equal(unsubscribed, 1);
  assert.equal(panel.unsubscribe, null);

  unsubscribe();
});
