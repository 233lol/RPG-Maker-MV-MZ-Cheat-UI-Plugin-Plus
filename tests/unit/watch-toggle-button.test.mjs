import test from "node:test";
import assert from "node:assert/strict";

import WatchToggleButton from "../../cheat-engine/www/cheat/components/WatchToggleButton.js";
import { t } from "../../cheat-engine/www/cheat/js/strings.js";

test("WatchToggleButton：props 默认值与切换文案", () => {
  assert.equal(WatchToggleButton.props.watched.default, false);
  assert.equal(WatchToggleButton.props.disabled.default, false);
  assert.equal(WatchToggleButton.props.size.default, "x-small");
  assert.deepEqual(WatchToggleButton.emits, ["toggle"]);

  assert.equal(
    WatchToggleButton.computed.label.call({ watched: true }),
    t("watch.toggleOff"),
  );
  assert.equal(
    WatchToggleButton.computed.label.call({ watched: false }),
    t("watch.toggleOn"),
  );
});
