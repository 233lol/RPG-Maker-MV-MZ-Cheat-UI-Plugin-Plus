import test from "node:test";
import assert from "node:assert/strict";

import {
  cancelTcgCardClose,
  closeTcgCard,
  flipTcgCard,
  focusTcgCard,
  getTcgCardState,
  isTcgCardPinned,
  openTcgCard,
  scheduleTcgCardClose,
  setTcgCardSide,
  subscribeTcgCard,
} from "../../cheat-engine/www/cheat/js/tcg/TcgCardController.js";

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

test("subscribeTcgCard：立即推送当前状态并可取消订阅", () => {
  const seen = [];
  const stop = subscribeTcgCard((state) => seen.push(state));

  assert.equal(seen.length, 1);
  assert.equal(seen[0], null);

  openTcgCard({ kind: "item", recordId: 3, label: "Potion" });
  assert.equal(seen.length, 2);
  assert.equal(seen[1].kind, "item");
  assert.equal(seen[1].recordId, 3);
  assert.equal(seen[1].label, "Potion");
  assert.equal(seen[1].side, "front");
  assert.equal(seen[1].pinned, false);

  stop();
  openTcgCard({ kind: "item", recordId: 4 });
  assert.equal(seen.length, 2);

  const noop = subscribeTcgCard(null);
  noop();

  closeTcgCard();
});

test("openTcgCard / closeTcgCard：状态切换与关闭动画", async () => {
  openTcgCard({ kind: "skill", recordId: 1, pinned: true, anchor: { id: 1 } });

  const opened = getTcgCardState();
  assert.equal(opened.pinned, true);
  assert.equal(opened.anchor.id, 1);
  assert.equal(isTcgCardPinned(), true);

  closeTcgCard();
  assert.equal(getTcgCardState().closing, true);
  closeTcgCard();
  assert.equal(getTcgCardState().closing, true);

  await wait(180);
  assert.equal(getTcgCardState(), null);
  assert.equal(isTcgCardPinned(), false);

  openTcgCard(null);
  openTcgCard({ kind: "", recordId: 1 });
  assert.equal(getTcgCardState(), null);
});

test("setTcgCardSide / flipTcgCard：翻面与非法参数", () => {
  openTcgCard({ kind: "weapon", recordId: 2 });
  assert.equal(getTcgCardState().side, "front");

  setTcgCardSide("front");
  assert.equal(getTcgCardState().side, "front");

  setTcgCardSide("invalid");
  assert.equal(getTcgCardState().side, "front");

  setTcgCardSide("back");
  assert.equal(getTcgCardState().side, "back");

  flipTcgCard();
  assert.equal(getTcgCardState().side, "front");

  flipTcgCard();
  assert.equal(getTcgCardState().side, "back");

  closeTcgCard();
  flipTcgCard();
  setTcgCardSide("front");
  assert.equal(getTcgCardState().side, "front");
});

test("focusTcgCard：固定卡片并递增焦点令牌", () => {
  openTcgCard({ kind: "armor", recordId: 1 });
  focusTcgCard();
  assert.equal(getTcgCardState().pinned, true);
  assert.equal(getTcgCardState().focusToken, 1);

  focusTcgCard();
  assert.equal(getTcgCardState().focusToken, 2);

  closeTcgCard();
  focusTcgCard();
  assert.equal(getTcgCardState().focusToken, 3);
});

test("scheduleTcgCardClose / cancelTcgCardClose：延迟关闭可取消", async () => {
  openTcgCard({ kind: "item", recordId: 5 });
  scheduleTcgCardClose(40);
  cancelTcgCardClose();
  await wait(70);
  assert.ok(getTcgCardState());
  assert.equal(getTcgCardState().closing, false);

  scheduleTcgCardClose(-5);
  await wait(180);
  assert.equal(getTcgCardState(), null);

  // 没有卡片时调度关闭是安全的
  scheduleTcgCardClose(10);
  cancelTcgCardClose();
  closeTcgCard();
  assert.equal(getTcgCardState(), null);
});

test("订阅者抛错不会影响其它监听器，并写入控制台", () => {
  const originalError = console.error;
  const logged = [];
  const seen = [];

  console.error = (...args) => logged.push(args);
  try {
    const stopBad = subscribeTcgCard(() => {
      throw new Error("broken listener");
    });
    const stopGood = subscribeTcgCard((state) => seen.push(state));

    openTcgCard({ kind: "class", recordId: 1 });

    stopBad();
    stopGood();
  } finally {
    console.error = originalError;
  }

  assert.equal(logged.length, 2);
  assert.ok(String(logged[0][0]).includes("TCG card layer failed"));
  assert.equal(seen.length, 2);

  closeTcgCard();
});
