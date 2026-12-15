import test from "node:test";
import assert from "node:assert/strict";

import { watchListMixin } from "../../cheat-engine/www/cheat/js/WatchListMixin.js";
import { WatchService } from "../../cheat-engine/www/cheat/js/WatchService.js";

function makePanel(overrides = {}) {
  return {
    ...watchListMixin.data(),
    ...watchListMixin.methods,
    ...overrides,
  };
}

test("watchListMixin：刷新 / 查询 / 切换 / 订阅 / 卸载", () => {
  WatchService.clear();
  let changes = 0;
  const panel = makePanel({
    onWatchListChanged() {
      changes += 1;
    },
  });

  try {
    watchListMixin.created.call(panel);
    assert.deepEqual(panel.watchKeys, []);

    assert.equal(panel.isWatched("switch", 1), false);
    assert.equal(panel.toggleWatch("switch", 1), true);
    assert.equal(panel.isWatched("switch", 1), true);
    assert.deepEqual(panel.watchKeys, ["switch:1"]);

    panel.toggleWatch("actor", 2, { field: "hp" });
    assert.equal(panel.isWatched("actor", 2, { field: "hp" }), true);

    WatchService.clear();
    assert.deepEqual(panel.watchKeys, []);
    assert.ok(changes >= 2);

    watchListMixin.beforeUnmount.call(panel);
    assert.equal(panel.__unsubscribeWatchList, null);

    WatchService.toggle("switch", 9);
    assert.equal(panel.isWatched("switch", 9), false);
  } finally {
    WatchService.clear();
  }
});

test("watchListMixin：没有监听器时 created 也能安全刷新", () => {
  WatchService.clear();
  const panel = makePanel();

  try {
    assert.equal(panel.isWatched("switch", 1), false);
    watchListMixin.created.call(panel);
    assert.deepEqual(panel.watchKeys, []);
    watchListMixin.beforeUnmount.call(panel);
  } finally {
    WatchService.clear();
  }
});
