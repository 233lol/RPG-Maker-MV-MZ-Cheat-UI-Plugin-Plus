import test from "node:test";
import assert from "node:assert/strict";

import MinimapHost from "../../cheat-engine/www/cheat/components/MinimapHost.js";
import { writeMinimapSettings } from "../../cheat-engine/www/cheat/js/map/MinimapSettings.js";

test("MinimapHost：默认关闭，并按设置变化挂载 / 卸载", () => {
  const data = MinimapHost.data.call({});
  assert.equal(data.enabled, false);
  assert.equal(data.unsubscribe, null);

  const panel = { enabled: false, unsubscribe: null };
  MinimapHost.created.call(panel);

  writeMinimapSettings({ enabled: true });
  assert.equal(panel.enabled, true);

  MinimapHost.beforeUnmount.call(panel);
  assert.equal(panel.unsubscribe, null);

  writeMinimapSettings({ enabled: false });
  assert.equal(panel.enabled, true, "取消订阅后不再跟随设置变化");

  // 没有订阅函数时卸载也不报错
  assert.doesNotThrow(() => MinimapHost.beforeUnmount.call({}));
});
