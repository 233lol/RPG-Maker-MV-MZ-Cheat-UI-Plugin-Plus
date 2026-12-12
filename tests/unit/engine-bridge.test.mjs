import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  callEngine,
  registerEngineHandler,
} from "../../cheat-engine/www/cheat/js/EngineBridge.js";

afterEach(() => {
  delete globalThis.window;
});

test("EngineBridge：游戏窗口注册后可直接调用，并通过 window 暴露给子窗口", () => {
  globalThis.window = {};

  const calls = [];
  const registered = registerEngineHandler("test.add", (a, b) => {
    calls.push([a, b]);
    return a + b;
  });

  assert.equal(registered, true);
  assert.equal(callEngine("test.add", 2, 3), 5);
  assert.deepEqual(calls, [[2, 3]]);
  assert.equal(
    typeof globalThis.window.__CHEAT_ENGINE_BRIDGE__.call,
    "function",
  );
  assert.equal(
    globalThis.window.__CHEAT_ENGINE_BRIDGE__.call("test.add", 4, 5),
    9,
  );
});

test("EngineBridge：子窗口不注册本地 handler，调用转发给 opener", () => {
  const calls = [];
  globalThis.window = {
    __CHEAT_STANDALONE__: true,
    opener: {
      __CHEAT_ENGINE_BRIDGE__: {
        call(name, ...args) {
          calls.push([name, ...args]);
          return 42;
        },
      },
    },
  };

  assert.equal(
    registerEngineHandler("test.blocked", () => {
      throw new Error("子窗口不应该注册 handler");
    }),
    false,
  );

  assert.equal(callEngine("test.blocked", "a", 1), 42);
  assert.deepEqual(calls, [["test.blocked", "a", 1]]);
});

test("EngineBridge：opener 缺少桥或调用抛错时安全返回", () => {
  globalThis.window = { __CHEAT_MAP_WINDOW__: true, opener: null };
  assert.equal(callEngine("test.missing"), undefined);

  globalThis.window = {
    __CHEAT_MAP_WINDOW__: true,
    opener: {
      __CHEAT_ENGINE_BRIDGE__: {
        call() {
          throw new Error("opener boom");
        },
      },
    },
  };

  const originalWarn = console.warn;
  console.warn = () => {};

  try {
    assert.equal(callEngine("test.boom"), undefined);
  } finally {
    console.warn = originalWarn;
  }
});

test("EngineBridge：非法 handler / 未知动作 / handler 抛错都安全返回", () => {
  globalThis.window = {};
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    assert.equal(
      registerEngineHandler("", () => 1),
      false,
    );
    assert.equal(registerEngineHandler("test.invalid", null), false);
    assert.equal(callEngine("test.unknown"), undefined);

    assert.equal(
      registerEngineHandler("test.throws", () => {
        throw new Error("handler boom");
      }),
      true,
    );
    assert.equal(
      globalThis.window.__CHEAT_ENGINE_BRIDGE__.call("test.unknown"),
      undefined,
    );
    assert.equal(callEngine("test.throws"), undefined);
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("执行引擎动作")),
    );
  } finally {
    console.warn = originalWarn;
  }
});

test("EngineBridge：没有窗口或 window 不可写时注册失败", () => {
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  try {
    delete globalThis.window;
    assert.equal(
      registerEngineHandler("test.no-window", () => 1),
      false,
    );

    globalThis.window = Object.freeze({});
    assert.equal(
      registerEngineHandler("test.frozen", () => 1),
      false,
    );
    assert.ok(
      warnings.some((entry) => String(entry[0]).includes("注册引擎桥失败")),
    );
  } finally {
    console.warn = originalWarn;
  }
});
