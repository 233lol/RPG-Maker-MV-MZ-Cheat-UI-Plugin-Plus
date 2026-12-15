import test from "node:test";
import assert from "node:assert/strict";

import {
  PollingTimer,
  stopPollingTimer,
} from "../../cheat-engine/www/cheat/js/PollingTimer.js";

function makeScope() {
  const intervals = new Map();
  let nextId = 1;

  return {
    intervals,
    setInterval(callback, delay) {
      const id = nextId++;
      intervals.set(id, { callback, delay });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    },
  };
}

function makeDocument(visibilityState = "visible") {
  const listeners = new Set();

  return {
    visibilityState,
    hidden: visibilityState === "hidden",
    listeners,
    addEventListener(type, listener) {
      if (type === "visibilitychange") listeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === "visibilitychange") listeners.delete(listener);
    },
    setVisibility(next) {
      this.visibilityState = next;
      this.hidden = next === "hidden";
      for (const listener of this.listeners) listener();
    },
  };
}

test("PollingTimer：启动幂等、按间隔执行回调、停止清理", () => {
  const scope = makeScope();
  let runs = 0;
  const timer = new PollingTimer(() => runs++, 500, { scope });

  timer.start();
  timer.start();
  assert.equal(timer.active, true);
  assert.equal(scope.intervals.size, 1);
  assert.equal([...scope.intervals.values()][0].delay, 500);

  [...scope.intervals.values()][0].callback();
  assert.equal(runs, 1);

  timer.stop();
  timer.stop();
  assert.equal(timer.active, false);
  assert.equal(scope.intervals.size, 0);
});

test("PollingTimer：document 隐藏时暂停，恢复后立即刷新一次", () => {
  const scope = makeScope();
  const doc = makeDocument("visible");
  let runs = 0;
  const timer = new PollingTimer(() => runs++, 500, { scope, document: doc });

  timer.start();
  assert.equal(scope.intervals.size, 1);
  assert.equal(doc.listeners.size, 1);

  doc.setVisibility("hidden");
  assert.equal(scope.intervals.size, 0);
  assert.equal(timer.active, false);

  doc.setVisibility("visible");
  assert.equal(scope.intervals.size, 1);
  assert.equal(runs, 1, "回到前台后应立即刷新一次");
  assert.equal(timer.active, true);

  timer.stop();
  assert.equal(doc.listeners.size, 0);
  assert.equal(scope.intervals.size, 0);
});

test("PollingTimer：隐藏状态下启动不会创建定时器，可见后再启动", () => {
  const scope = makeScope();
  const doc = makeDocument("hidden");
  let runs = 0;
  const timer = new PollingTimer(() => runs++, 500, { scope, document: doc });

  timer.start();
  assert.equal(scope.intervals.size, 0);
  assert.equal(timer.active, false);

  doc.setVisibility("visible");
  assert.equal(scope.intervals.size, 1);
  assert.equal(runs, 1);

  timer.stop();
});

test("PollingTimer：runOnResume=false 时不额外刷新，回调异常不会打断轮询", () => {
  const scope = makeScope();
  const doc = makeDocument("visible");
  let runs = 0;
  const originalWarn = console.warn;
  const warnings = [];
  console.warn = (...args) => warnings.push(args);

  const timer = new PollingTimer(
    () => {
      runs++;
      throw new Error("boom");
    },
    500,
    { scope, document: doc, runOnResume: false },
  );

  try {
    timer.start();
    doc.setVisibility("hidden");
    doc.setVisibility("visible");
    assert.equal(runs, 0, "runOnResume=false 时恢复不应立即执行");

    [...scope.intervals.values()][0].callback();
    assert.equal(runs, 1);
    assert.equal(warnings.length, 1);
    assert.equal(timer.active, true);
  } finally {
    timer.stop();
    console.warn = originalWarn;
  }
});

test("PollingTimer：没有 document 时始终按固定间隔运行", () => {
  const scope = makeScope();
  let runs = 0;
  const timer = new PollingTimer(() => runs++, 1000, {
    scope,
    document: null,
  });

  timer.start();
  assert.equal(scope.intervals.size, 1);
  [...scope.intervals.values()][0].callback();
  assert.equal(runs, 1);
  timer.stop();
  assert.equal(scope.intervals.size, 0);
});

test("stopPollingTimer：兼容裸 interval id 与空值", () => {
  const originalClearInterval = globalThis.clearInterval;
  const cleared = [];
  globalThis.clearInterval = (id) => cleared.push(id);

  try {
    assert.equal(stopPollingTimer(7), null);
    assert.deepEqual(cleared, [7]);
    assert.equal(stopPollingTimer(null), null);
    assert.equal(stopPollingTimer(undefined), null);
  } finally {
    globalThis.clearInterval = originalClearInterval;
  }
});

test("PollingTimer：未启动 / 已停止的可见性事件与监听异常", () => {
  const scope = makeScope();
  const doc = makeDocument("visible");
  const timer = new PollingTimer(() => {}, 0, { scope, document: doc });

  // 未启动时触发可见性事件直接返回；间隔非法回退到 1ms
  timer.onVisibilityChange();
  timer.start();
  assert.equal([...scope.intervals.values()][0].delay, 1);

  timer.stop();
  // stop 后监听已移除，手动调用也要因未启动而忽略
  timer.onVisibilityChange();
  assert.equal(scope.intervals.size, 0);

  // addEventListener / removeEventListener 抛错或缺失都安全
  const docs = [
    {
      visibilityState: "visible",
      addEventListener() {
        throw new Error("add failed");
      },
      removeEventListener() {
        throw new Error("remove failed");
      },
    },
    { visibilityState: "visible" },
    {
      get visibilityState() {
        throw new Error("visibility unavailable");
      },
      addEventListener() {},
      removeEventListener() {
        throw new Error("remove failed");
      },
    },
  ];

  for (const testDoc of docs) {
    const testScope = makeScope();
    const testTimer = new PollingTimer(() => {}, 100, {
      scope: testScope,
      document: testDoc,
    });

    assert.doesNotThrow(() => testTimer.start());
    assert.equal(testScope.intervals.size, 1);
    assert.doesNotThrow(() => testTimer.stop());
    assert.equal(testScope.intervals.size, 0);
  }
});

test("PollingTimer：scope 缺少 clearInterval 时回退全局 clearInterval", () => {
  const originalClearInterval = globalThis.clearInterval;
  const cleared = [];
  globalThis.clearInterval = (id) => cleared.push(id);

  try {
    const scope = {
      setInterval() {
        return 55;
      },
    };
    const timer = new PollingTimer(() => {}, 100, { scope, document: null });
    timer.start();
    assert.equal(timer.active, true);
    timer.stop();
    assert.equal(timer.active, false);
    assert.deepEqual(cleared, [55]);
  } finally {
    globalThis.clearInterval = originalClearInterval;
  }
});

test("stopPollingTimer：也接受 PollingTimer 实例", () => {
  const scope = makeScope();
  const timer = new PollingTimer(() => {}, 500, { scope, document: null });
  timer.start();
  assert.equal(scope.intervals.size, 1);
  assert.equal(stopPollingTimer(timer), null);
  assert.equal(scope.intervals.size, 0);
  assert.equal(timer.active, false);
});
