import test from "node:test";
import assert from "node:assert/strict";

import {
  bottomScrollTop,
  isNearBottom,
  readMessageLogViewState,
  recordMessageLogScroll,
  resetMessageLogViewState,
  resolveMessageLogScrollTop,
  writeMessageLogViewState,
} from "../../cheat-engine/www/cheat/js/message/MessageLogScroll.js";
import { parseMessageTextParts } from "../../cheat-engine/www/cheat/js/message/MessageParts.js";
import MessageIcon, {
  iconSourceRect,
} from "../../cheat-engine/www/cheat/components/MessageIcon.js";
import MessagePortrait, {
  containRect,
  faceSourceRect,
} from "../../cheat-engine/www/cheat/components/MessagePortrait.js";
import MessageTextContent from "../../cheat-engine/www/cheat/components/MessageTextContent.js";

test("消息滚动：底部判定、恢复位置与状态重置", () => {
  resetMessageLogViewState();
  assert.deepEqual(readMessageLogViewState(), {
    scrollTop: 0,
    followLatest: true,
    known: false,
  });

  assert.equal(isNearBottom(null), true);
  assert.equal(
    isNearBottom({ scrollTop: 0, clientHeight: 100, scrollHeight: 100 }),
    true,
  );
  assert.equal(
    isNearBottom({ scrollTop: 10, clientHeight: 100, scrollHeight: 300 }),
    false,
  );
  assert.equal(
    isNearBottom({ scrollTop: 170, clientHeight: 100, scrollHeight: 300 }, 30),
    true,
  );

  assert.equal(bottomScrollTop(null), 0);
  assert.equal(
    bottomScrollTop({ scrollTop: 0, clientHeight: 100, scrollHeight: 300 }),
    200,
  );

  const recorded = recordMessageLogScroll({
    scrollTop: 120,
    clientHeight: 100,
    scrollHeight: 300,
  });

  assert.deepEqual(recorded, {
    scrollTop: 120,
    followLatest: false,
    known: true,
  });

  assert.equal(
    resolveMessageLogScrollTop(recorded, {
      scrollTop: 0,
      clientHeight: 100,
      scrollHeight: 300,
    }),
    120,
  );

  writeMessageLogViewState({ followLatest: true });
  assert.equal(
    resolveMessageLogScrollTop(readMessageLogViewState(), {
      scrollTop: 0,
      clientHeight: 100,
      scrollHeight: 300,
    }),
    200,
  );

  resetMessageLogViewState();
  assert.equal(readMessageLogViewState().known, false);
});

test("消息文本分段：文本与图标交替", () => {
  assert.deepEqual(parseMessageTextParts(""), []);
  assert.deepEqual(parseMessageTextParts("hello"), [{ text: "hello" }]);
  assert.deepEqual(parseMessageTextParts("[icon 3]Hi[icon 4]"), [
    { icon: 3 },
    { text: "Hi" },
    { icon: 4 },
  ]);
  assert.deepEqual(parseMessageTextParts(null), []);
});

test("图标 / 头像：源矩形与等比缩放", () => {
  assert.deepEqual(iconSourceRect(0), { sx: 0, sy: 0, sw: 32, sh: 32 });
  assert.deepEqual(iconSourceRect(17), { sx: 32, sy: 32, sw: 32, sh: 32 });
  assert.deepEqual(iconSourceRect(-3), { sx: 0, sy: 0, sw: 32, sh: 32 });

  assert.deepEqual(faceSourceRect(0), { sx: 0, sy: 0, sw: 144, sh: 144 });
  assert.deepEqual(faceSourceRect(5), { sx: 144, sy: 144, sw: 144, sh: 144 });

  assert.deepEqual(containRect(0, 0, 56), { dx: 0, dy: 0, dw: 56, dh: 56 });
  assert.deepEqual(containRect(100, 50, 50), {
    dx: 0,
    dy: 12.5,
    dw: 50,
    dh: 25,
  });
});

test("组件声明：默认值与文本分段 computed", () => {
  assert.equal(MessageIcon.props.size.default, 22);
  assert.equal(MessagePortrait.props.faceIndex.default, 0);
  assert.equal(MessageTextContent.props.text.default, "");

  const parts = MessageTextContent.computed.parts.call({ text: "[icon 1]a" });
  assert.deepEqual(parts, [{ icon: 1 }, { text: "a" }]);
});
