import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

import { downloadText } from "../../cheat-engine/www/cheat/js/FileTransfer.js";

const originals = {
  document: Object.getOwnPropertyDescriptor(globalThis, "document"),
  Blob: Object.getOwnPropertyDescriptor(globalThis, "Blob"),
  URL: Object.getOwnPropertyDescriptor(globalThis, "URL"),
  setTimeout: globalThis.setTimeout,
};

function restore(name) {
  const descriptor = originals[name];

  if (descriptor) {
    Object.defineProperty(globalThis, name, descriptor);
  } else {
    delete globalThis[name];
  }
}

afterEach(() => {
  restore("document");
  restore("Blob");
  restore("URL");
  globalThis.setTimeout = originals.setTimeout;
  delete globalThis.window;
});

function fakeEnvironment({ clickError = false, blobError = false } = {}) {
  const calls = [];
  const link = {
    href: "",
    download: "",
    click() {
      calls.push(["click", this.download]);
      if (clickError) throw new Error("click blocked");
    },
  };

  globalThis.Blob = class FakeBlob {
    constructor(parts, options) {
      if (blobError) throw new Error("blob failed");
      this.parts = parts;
      this.type = options?.type;
      calls.push(["blob", parts, options]);
    }
  };
  globalThis.URL = {
    createObjectURL() {
      calls.push(["create"]);
      return "blob:test-url";
    },
    revokeObjectURL(url) {
      calls.push(["revoke", url]);
    },
  };
  globalThis.document = {
    createElement(tag) {
      calls.push(["create", tag]);
      return link;
    },
    body: {
      appendChild(node) {
        calls.push(["append", node.download]);
      },
      removeChild(node) {
        calls.push(["remove", node.download]);
      },
    },
  };
  globalThis.setTimeout = (callback, delay) => {
    calls.push(["timeout", delay]);
    callback();
    return 1;
  };

  return { calls, link };
}

test("downloadText：没有 document / Blob / URL 时返回 false", () => {
  delete globalThis.document;
  assert.equal(downloadText("a.txt", "text"), false);

  globalThis.document = { createElement() {} };
  delete globalThis.Blob;
  assert.equal(downloadText("a.txt", "text"), false);

  globalThis.Blob = class {};
  delete globalThis.URL;
  assert.equal(downloadText("a.txt", "text"), false);

  globalThis.URL = {};
  assert.equal(downloadText("a.txt", "text"), false);
});

test("downloadText：创建链接下载并延迟释放 object URL", () => {
  const { calls, link } = fakeEnvironment();

  assert.equal(downloadText("log.txt", "hello"), true);
  assert.equal(link.href, "blob:test-url");
  assert.equal(link.download, "log.txt");
  assert.deepEqual(calls[0], [
    "blob",
    ["hello"],
    { type: "text/plain;charset=utf-8" },
  ]);
  assert.deepEqual(calls.at(-2), ["timeout", 1000]);
  assert.deepEqual(calls.at(-1), ["revoke", "blob:test-url"]);
  assert.equal(
    calls.some(([name, node]) => name === "remove" && node === "log.txt"),
    true,
  );
});

test("downloadText：支持自定义 MIME 与空文本", () => {
  const { calls } = fakeEnvironment();

  assert.equal(downloadText("data.json", "", "application/json"), true);
  assert.deepEqual(calls[0], ["blob", [""], { type: "application/json" }]);
});

test("downloadText：点击或 Blob 抛错时降级为 false 并记录警告", () => {
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args);

  try {
    fakeEnvironment({ clickError: true });
    assert.equal(downloadText("a.txt", "text"), false);

    fakeEnvironment({ blobError: true });
    assert.equal(downloadText("a.txt", "text"), false);
    assert.equal(warnings.length >= 2, true);
  } finally {
    console.warn = originalWarn;
  }
});
