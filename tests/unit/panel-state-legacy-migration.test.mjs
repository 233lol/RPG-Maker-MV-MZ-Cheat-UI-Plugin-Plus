import test from "node:test";
import assert from "node:assert/strict";

import { KeyValueStorage } from "../../cheat-engine/www/cheat/js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../../cheat-engine/www/cheat/js/SettingsPath.js";

// PanelState 的 cache 是模块级的：每个用例用不同的 import query 拿一份新实例。
const values = new Map();
const listeners = new Map();
let throwForKeyPart = null;

globalThis.window = {
  addEventListener(type, handler) {
    listeners.set(type, handler);
  },
  removeEventListener(type) {
    listeners.delete(type);
  },
};

globalThis.localStorage = {
  getItem(key) {
    if (throwForKeyPart && key.includes(throwForKeyPart)) {
      throw new Error("storage read failed");
    }

    return values.has(key) ? values.get(key) : null;
  },
  setItem(key, value) {
    values.set(key, String(value));
  },
  removeItem(key) {
    values.delete(key);
  },
};

const storage = new KeyValueStorage(getCheatSettingsPath("panel-state.json"));

const originalWarn = console.warn;
let warnings = [];

function captureWarnings() {
  warnings = [];
  console.warn = (...args) => warnings.push(args);
}

function restoreWarnings() {
  console.warn = originalWarn;
}

async function importPanelState() {
  return import("../../cheat-engine/www/cheat/js/PanelState.js");
}

test("旧版 panels：按面板懒迁移、写回新 key 并清理旧数据", async () => {
  captureWarnings();

  try {
    storage.setItem(
      "panels",
      JSON.stringify({
        "legacy-alpha": { search: "old", page: 2 },
        "legacy-broken": 7,
        "legacy-beta": { page: 3 },
        corrupt: { search: "legacy" },
      }),
    );
    storage.setItem("panel:corrupt", "{not json");

    const mod = await importPanelState();

    assert.deepEqual(
      mod.loadPanelState("legacy-alpha", { search: "", page: 1 }),
      { search: "old", page: 2 },
    );
    assert.deepEqual(
      mod.loadPanelState("legacy-broken", { flag: false }),
      { flag: false },
      "非对象条目应回退默认值",
    );
    assert.deepEqual(mod.loadPanelState("legacy-beta", { page: 1 }), {
      page: 3,
    });
    assert.deepEqual(
      mod.loadPanelState("corrupt", { search: "" }),
      { search: "legacy" },
      "损坏的 panel: key 应回退到旧版 panels 数据",
    );
    assert.equal(warnings.length, 1);
    assert.match(String(warnings[0][0]), /读取面板状态 corrupt 失败/);

    assert.notEqual(
      storage.getItem("panels"),
      null,
      "迁移写入完成前不应删除旧数据",
    );

    mod.savePanelState("legacy-alpha", { search: "new", page: 4 });
    mod.flushPanelState();

    assert.deepEqual(JSON.parse(storage.getItem("panel:legacy-alpha")), {
      search: "new",
      page: 4,
    });
    assert.deepEqual(JSON.parse(storage.getItem("panel:legacy-beta")), {
      page: 3,
    });
    assert.equal(
      storage.getItem("panels"),
      null,
      "所有旧条目迁移后应清理 panels key",
    );
  } finally {
    restoreWarnings();
  }
});

test("读取单个面板失败：不重复告警并回退默认值", async () => {
  captureWarnings();

  try {
    const mod = await importPanelState();
    throwForKeyPart = ":panel:boom";

    assert.deepEqual(mod.loadPanelState("boom", { search: "" }), {
      search: "",
    });
    assert.deepEqual(warnings, []);
  } finally {
    throwForKeyPart = null;
    restoreWarnings();
  }
});

test("panelStateMixin：恢复状态、监听变化、卸载时落盘", async () => {
  captureWarnings();

  try {
    const mod = await importPanelState();
    const watched = [];
    let applied = null;
    let unsubscribed = false;

    const context = {
      panelStateId: "mixin-panel",
      getPanelStateSnapshot() {
        return { search: "", page: 1 };
      },
      applyPanelState(state) {
        applied = state;
      },
      $watch(source, callback, options) {
        watched.push({ source, callback, options });
        return () => {
          unsubscribed = true;
        };
      },
      $nextTick(callback) {
        callback();
      },
    };

    mod.panelStateMixin.mounted.call(context);

    assert.deepEqual(applied, { search: "", page: 1 });
    assert.equal(context.__restoringPanelState, false);
    assert.equal(watched.length, 1);
    assert.equal(watched[0].options.deep, true);
    assert.deepEqual(watched[0].source(), { search: "", page: 1 });

    watched[0].callback({ search: "typed", page: 2 });
    mod.flushPanelState();

    assert.deepEqual(JSON.parse(storage.getItem("panel:mixin-panel")), {
      search: "typed",
      page: 2,
    });

    mod.panelStateMixin.deactivated.call({});
    mod.savePanelState("mixin-deactivated", { page: 3 });
    mod.panelStateMixin.deactivated.call({});
    assert.deepEqual(JSON.parse(storage.getItem("panel:mixin-deactivated")), {
      page: 3,
    });

    mod.panelStateMixin.beforeUnmount.call(context);
    assert.equal(unsubscribed, true);
    assert.equal(context.__panelStateUnwatch, null);

    // 默认方法：snapshot 为空对象，apply 把字段写回组件。
    assert.deepEqual(
      mod.panelStateMixin.methods.getPanelStateSnapshot.call({}),
      {},
    );

    const target = {};
    mod.panelStateMixin.methods.applyPanelState.call(target, {
      search: "x",
    });
    assert.deepEqual(target, { search: "x" });
  } finally {
    restoreWarnings();
  }
});

test("空 panelId：读写都直接返回，不写存储", async () => {
  const mod = await importPanelState();
  const defaults = { search: "" };

  assert.deepEqual(mod.loadPanelState("", defaults), defaults);
  mod.savePanelState("", { search: "x" });
  mod.flushPanelState();

  assert.equal(storage.getItem("panel:"), null);
});
