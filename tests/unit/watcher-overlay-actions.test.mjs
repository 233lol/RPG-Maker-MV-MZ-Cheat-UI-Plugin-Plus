import test from "node:test";
import assert from "node:assert/strict";

import WatcherOverlay from "../../cheat-engine/www/cheat/components/WatcherOverlay.js";
import { GeneralCheat } from "../../cheat-engine/www/cheat/js/CheatHelper.js";
import { WatchService } from "../../cheat-engine/www/cheat/js/WatchService.js";

function makePanel(overrides = {}) {
  return {
    ...WatcherOverlay.data.call({}),
    ...WatcherOverlay.methods,
    $el: {
      getBoundingClientRect: () => ({
        left: 10,
        top: 20,
        width: 100,
        height: 50,
      }),
    },
    ...overrides,
  };
}

test("WatcherOverlay：打开面板 / 折叠 / 位置夹取 / 拖动 / 键盘微调", () => {
  const originalWindow = globalThis.window;
  const originalOpen = GeneralCheat.openCheatModal;
  const calls = [];
  const listeners = {};
  const fakeWindow = {
    innerWidth: 500,
    innerHeight: 400,
    addEventListener(name, listener) {
      listeners[name] = listener;
    },
    removeEventListener(name) {
      delete listeners[name];
    },
  };

  globalThis.window = fakeWindow;
  GeneralCheat.openCheatModal = (component, props) => {
    calls.push([component, props]);
  };

  const panel = makePanel({
    settings: {
      enabled: true,
      opacity: 0.8,
      x: null,
      y: null,
      interactive: true,
      collapsed: false,
    },
  });

  try {
    WatcherOverlay.methods.openPanel.call(panel);
    WatcherOverlay.methods.openPanel.call(panel, { key: "switch:1" });
    assert.deepEqual(calls, [
      ["watcher-panel", null],
      ["watcher-panel", { focusKey: "switch:1" }],
    ]);

    WatcherOverlay.methods.toggleCollapsed.call(panel);
    assert.equal(panel.settings.collapsed, true);

    assert.deepEqual(
      WatcherOverlay.methods.clampPosition.call(panel, -10, 999),
      { x: 0, y: 350 },
    );

    assert.deepEqual(
      WatcherOverlay.computed.overlayStyle.call({
        settings: { ...panel.settings, x: 30, y: 40 },
        dragPosition: { x: 50, y: 60 },
      }),
      { opacity: "0.9", left: "50px", top: "60px" },
    );
    assert.deepEqual(
      WatcherOverlay.computed.overlayStyle.call({
        settings: { ...panel.settings, x: 30, y: 40 },
        dragPosition: null,
      }),
      { opacity: "0.9", left: "30px", top: "40px" },
    );

    const preventDefault = () => {
      preventDefault.called = true;
    };

    WatcherOverlay.methods.startDrag.call(panel, {
      button: 0,
      clientX: 30,
      clientY: 40,
      target: { closest: () => null },
      preventDefault,
    });
    assert.equal(preventDefault.called, true);
    assert.deepEqual(panel.dragPosition, { x: 10, y: 20 });

    listeners.pointermove({ clientX: 50, clientY: 60 });
    assert.deepEqual(panel.dragPosition, { x: 30, y: 40 });

    listeners.pointerup();
    assert.equal(panel.dragPosition, null);
    assert.equal(panel.settings.x, 30);
    assert.equal(panel.settings.y, 40);

    WatcherOverlay.methods.startDrag.call(panel, {
      button: 0,
      target: { closest: () => ({}) },
    });
    assert.equal(panel.dragPosition, null);

    let keyPrevented = false;

    panel.settings = { ...panel.settings, x: 100, y: 100 };
    WatcherOverlay.methods.onHandleKey.call(panel, {
      key: "ArrowRight",
      shiftKey: false,
      preventDefault: () => {
        keyPrevented = true;
      },
    });
    assert.equal(keyPrevented, true);
    assert.equal(panel.settings.x, 116);

    WatcherOverlay.methods.onHandleKey.call(panel, {
      key: "ArrowDown",
      shiftKey: true,
      preventDefault() {},
    });
    assert.equal(panel.settings.y, 164);

    assert.doesNotThrow(() =>
      WatcherOverlay.methods.onHandleKey.call(panel, {
        key: "Enter",
        preventDefault() {},
      }),
    );

    WatcherOverlay.methods.stopDrag.call(panel);
    assert.equal(panel.dragCleanup, null);
  } finally {
    GeneralCheat.openCheatModal = originalOpen;
    globalThis.window = originalWindow;
    WatchService.writeOverlaySettings({
      x: null,
      y: null,
      collapsed: false,
      interactive: true,
    });
  }
});

test("WatcherOverlay：拖动 / 键盘微调的边界情况", () => {
  const originalWindow = globalThis.window;
  const panel = makePanel({
    settings: {
      enabled: true,
      opacity: 0.9,
      x: null,
      y: null,
      interactive: true,
      collapsed: false,
    },
  });

  try {
    assert.doesNotThrow(() =>
      WatcherOverlay.methods.startDrag.call(panel, null),
    );
    assert.doesNotThrow(() =>
      WatcherOverlay.methods.startDrag.call(panel, { button: 1 }),
    );

    const noElement = makePanel({ $el: null });
    assert.doesNotThrow(() =>
      WatcherOverlay.methods.startDrag.call(noElement, {
        button: 0,
        target: { closest: () => null },
      }),
    );

    globalThis.window = null;
    assert.deepEqual(WatcherOverlay.methods.clampPosition.call(panel, -5, -8), {
      x: 0,
      y: 0,
    });

    globalThis.window = {
      innerWidth: 500,
      innerHeight: 400,
      addEventListener() {},
      removeEventListener() {},
    };

    panel.settings = { ...panel.settings, x: null, y: null };
    WatcherOverlay.methods.onHandleKey.call(panel, {
      key: "ArrowLeft",
      preventDefault() {},
    });
    assert.equal(panel.settings.x, 0);
  } finally {
    globalThis.window = originalWindow;
    WatchService.writeOverlaySettings({
      x: null,
      y: null,
      collapsed: false,
      interactive: true,
    });
  }
});
