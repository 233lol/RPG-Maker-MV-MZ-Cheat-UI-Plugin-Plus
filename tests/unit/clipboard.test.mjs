import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { copyText } from "../../cheat-engine/www/cheat/js/Clipboard.js";

const originalNavigator = Object.getOwnPropertyDescriptor(
  globalThis,
  "navigator",
);

function setNavigator(value) {
  Object.defineProperty(globalThis, "navigator", {
    value,
    configurable: true,
    writable: true,
  });
}

function fakeDocument(execResult = true) {
  const removed = [];

  return {
    removed,
    createElement() {
      return {
        style: {},
        setAttribute() {},
        select() {},
        value: "",
      };
    },
    body: {
      appendChild() {},
      removeChild(node) {
        removed.push(node);
      },
    },
    execCommand() {
      return execResult;
    },
  };
}

afterEach(() => {
  delete globalThis.nw;
  delete globalThis.document;

  if (originalNavigator) {
    Object.defineProperty(globalThis, "navigator", originalNavigator);
  } else {
    delete globalThis.navigator;
  }
});

test("copyText：空文本直接失败，不碰剪贴板", async () => {
  let called = false;

  globalThis.nw = {
    Clipboard: {
      get() {
        called = true;
        return { set() {} };
      },
    },
  };

  assert.equal(await copyText(""), false);
  assert.equal(await copyText(null), false);
  assert.equal(await copyText(undefined), false);
  assert.equal(called, false);
});

test("copyText：优先走 NW.js 剪贴板", async () => {
  const written = [];

  globalThis.nw = {
    Clipboard: {
      get() {
        return {
          set(text, type) {
            written.push([text, type]);
          },
        };
      },
    },
  };
  setNavigator({
    clipboard: { writeText: async () => assert.fail("不应回退") },
  });

  assert.equal(await copyText(123), true);
  assert.deepEqual(written, [["123", "text"]]);
});

test("copyText：NW.js 不可用 / 抛错时回退 navigator.clipboard", async () => {
  globalThis.nw = {
    Clipboard: {
      get() {
        throw new Error("blocked");
      },
    },
  };
  const written = [];

  setNavigator({
    clipboard: {
      async writeText(text) {
        written.push(text);
      },
    },
  });

  assert.equal(await copyText("hello"), true);
  assert.deepEqual(written, ["hello"]);

  setNavigator({ clipboard: {} });
  assert.equal(await copyText("hello"), false, "缺 writeText 时继续兜底");

  globalThis.nw = { Clipboard: { get: () => ({}) } };
  assert.equal(await copyText("hello"), false);
});

test("copyText：navigator.clipboard 拒绝时回退 textarea", async () => {
  setNavigator({
    clipboard: {
      async writeText() {
        throw new Error("denied");
      },
    },
  });
  const document = fakeDocument(true);
  globalThis.document = document;

  assert.equal(await copyText("fallback"), true);
  assert.equal(document.removed.length, 1);
});

test("copyText：execCommand 返回 false / DOM 抛错时返回 false", async () => {
  setNavigator({});
  globalThis.document = fakeDocument(false);

  assert.equal(await copyText("nope"), false);

  globalThis.document = {
    createElement() {
      throw new Error("blocked");
    },
  };

  assert.equal(await copyText("nope"), false);
});
