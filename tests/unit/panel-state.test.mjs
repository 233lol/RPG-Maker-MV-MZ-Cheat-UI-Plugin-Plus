import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  flushPanelState,
  loadPanelState,
  savePanelState,
} from "../../cheat-engine/www/cheat/js/PanelState.js";
import {
  notifyGameDataChanged,
  subscribeGameData,
} from "../../cheat-engine/www/cheat/js/GameDataState.js";

const PANEL_STATE_MODULE = fileURLToPath(
  new URL("../../cheat-engine/www/cheat/js/PanelState.js", import.meta.url),
);

// 模拟一个独立窗口：每个 NW.js 窗口都是独立进程，用子进程 + 共享的
// 文件版 localStorage 才能真实复现「两个窗口各写各的面板 key」。
const WINDOW_SCRIPT = `
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const storeFile = process.env.PANEL_STATE_STORE;
const values = new Map(Object.entries(JSON.parse(fs.readFileSync(storeFile, "utf8"))));
const persist = () => fs.writeFileSync(storeFile, JSON.stringify(Object.fromEntries(values)));

globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.localStorage = {
  getItem: (key) => (values.has(key) ? values.get(key) : null),
  setItem: (key, value) => {
    values.set(key, String(value));
    persist();
  },
  removeItem: (key) => {
    values.delete(key);
    persist();
  },
};

const mod = await import(pathToFileURL(process.env.PANEL_STATE_MODULE).href);

if (process.env.PANEL_STATE_ACTION === "save") {
  mod.savePanelState(process.env.PANEL_STATE_ID, JSON.parse(process.env.PANEL_STATE_VALUE));
  mod.flushPanelState();
} else {
  const state = mod.loadPanelState(
    process.env.PANEL_STATE_ID,
    JSON.parse(process.env.PANEL_STATE_VALUE),
  );
  process.stdout.write(JSON.stringify(state));
}
`;

function runWindow(storeFile, env) {
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "--eval", WINDOW_SCRIPT],
    {
      env: {
        ...process.env,
        PANEL_STATE_STORE: storeFile,
        PANEL_STATE_MODULE,
        ...env,
      },
      encoding: "utf8",
    },
  );

  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

test("PanelState：无存储时返回默认值，并做深拷贝", () => {
  const defaults = {
    search: "",
    excludeNameless: true,
    pagination: { page: 1, itemsPerPage: 5 },
  };

  const state = loadPanelState("unit-test-panel", defaults);

  assert.deepEqual(state, defaults);
  assert.notEqual(state, defaults);
  assert.notEqual(state.pagination, defaults.pagination);
});

test("PanelState：保存后可以读回，并清理防抖定时器", () => {
  const panelId = "unit-test-panel-save";

  const defaults = {
    search: "",
    excludeNameless: true,
    pagination: { page: 1, itemsPerPage: 5 },
  };

  try {
    savePanelState(panelId, {
      search: "abc",
      excludeNameless: false,
      pagination: { page: 2, itemsPerPage: 10 },
    });

    assert.deepEqual(loadPanelState(panelId, defaults), {
      search: "abc",
      excludeNameless: false,
      pagination: { page: 2, itemsPerPage: 10 },
    });
  } finally {
    flushPanelState();
  }
});

test("PanelState：两个窗口只写各自的面板 key，不互相覆盖", () => {
  const dir = mkdtempSync(join(tmpdir(), "panel-state-windows-"));
  const storeFile = join(dir, "localStorage.json");

  writeFileSync(storeFile, "{}");

  try {
    runWindow(storeFile, {
      PANEL_STATE_ACTION: "save",
      PANEL_STATE_ID: "map-event",
      PANEL_STATE_VALUE: JSON.stringify({ search: "from-first" }),
    });

    runWindow(storeFile, {
      PANEL_STATE_ACTION: "save",
      PANEL_STATE_ID: "global-variables",
      PANEL_STATE_VALUE: JSON.stringify({ search: "from-second" }),
    });

    // 后写入的窗口仍然能看到前一个窗口的面板状态。
    assert.deepEqual(
      JSON.parse(
        runWindow(storeFile, {
          PANEL_STATE_ACTION: "load",
          PANEL_STATE_ID: "global-variables",
          PANEL_STATE_VALUE: JSON.stringify({ search: "" }),
        }),
      ),
      { search: "from-second" },
    );
    assert.deepEqual(
      JSON.parse(
        runWindow(storeFile, {
          PANEL_STATE_ACTION: "load",
          PANEL_STATE_ID: "map-event",
          PANEL_STATE_VALUE: JSON.stringify({ search: "" }),
        }),
      ),
      { search: "from-first" },
    );

    const stored = JSON.parse(readFileSync(storeFile, "utf8"));
    const panelKeys = Object.keys(stored)
      .filter((key) => key.includes(":panel:"))
      .map((key) => key.slice(key.indexOf(":panel:") + 1))
      .sort();

    assert.deepEqual(panelKeys, ["panel:global-variables", "panel:map-event"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("GameDataState：订阅、通知与取消订阅", () => {
  const reasons = [];
  const versions = [];
  const unsubscribe = subscribeGameData((reason, version) => {
    reasons.push(reason);
    versions.push(version);
  });

  try {
    notifyGameDataChanged("unit-test");
    notifyGameDataChanged("unit-test-2");

    assert.deepEqual(reasons, ["unit-test", "unit-test-2"]);
    assert.ok(versions[1] > versions[0], "版本号应随通知递增");
  } finally {
    unsubscribe();
  }

  notifyGameDataChanged("after-unsubscribe");
  assert.deepEqual(reasons, ["unit-test", "unit-test-2"]);
});
