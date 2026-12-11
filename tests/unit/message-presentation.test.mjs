import test from "node:test";
import assert from "node:assert/strict";

import {
  captureMessageStyle,
  messageTextStyle,
} from "../../cheat-engine/www/cheat/js/message/MessagePresentation.js";

test("captureMessageStyle：没有消息窗口 / contents 时返回空字符串", () => {
  assert.equal(captureMessageStyle(null), "");
  assert.equal(captureMessageStyle({}), "");
  assert.equal(captureMessageStyle({ contents: null }), "");
});

test("captureMessageStyle：只序列化白名单里的基础类型字段", () => {
  const serialized = captureMessageStyle({
    contents: {
      fontFace: "GameFont",
      fontSize: 28,
      fontBold: true,
      fontItalic: false,
      textColor: "#fff",
      outlineColor: "black",
      outlineWidth: 2,
      ignored: "value",
      nested: { a: 1 },
      undefinedValue: undefined,
      nullValue: null,
    },
  });

  assert.deepEqual(JSON.parse(serialized), {
    fontFace: "GameFont",
    fontSize: 28,
    fontBold: true,
    fontItalic: false,
    textColor: "#fff",
    outlineColor: "black",
    outlineWidth: 2,
  });
});

test("messageTextStyle：空值、超长、非法 JSON 与非对象返回空样式", () => {
  assert.deepEqual(messageTextStyle(""), {});
  assert.deepEqual(messageTextStyle(null), {});
  assert.deepEqual(messageTextStyle("x".repeat(2049)), {});
  assert.deepEqual(messageTextStyle("{not json"), {});
  assert.deepEqual(messageTextStyle("null"), {});
  assert.deepEqual(messageTextStyle("[]"), {});
  assert.deepEqual(messageTextStyle('"text"'), {});
});

test("messageTextStyle：字体、字号、粗体与斜体", () => {
  assert.deepEqual(
    messageTextStyle(
      JSON.stringify({
        fontFace: "GameFont",
        fontSize: 20,
        fontBold: true,
        fontItalic: true,
      }),
    ),
    {
      fontFamily: "GameFont",
      fontSize: "20px",
      fontWeight: "700",
      fontStyle: "italic",
    },
  );

  assert.deepEqual(
    messageTextStyle(
      JSON.stringify({
        fontFace: "bad;font",
        fontSize: 999,
        fontBold: false,
        fontItalic: false,
      }),
    ),
    {
      fontSize: "40px",
      fontWeight: "400",
      fontStyle: "normal",
    },
  );

  assert.deepEqual(
    messageTextStyle(
      JSON.stringify({
        fontFace: "x".repeat(257),
        fontSize: "20",
      }),
    ),
    {},
  );

  assert.deepEqual(
    messageTextStyle(JSON.stringify({ fontSize: Number.NaN })),
    {},
  );
  assert.deepEqual(messageTextStyle(JSON.stringify({ fontSize: 5 })), {
    fontSize: "12px",
  });
});

test("messageTextStyle：文字颜色与描边白名单", () => {
  assert.deepEqual(
    messageTextStyle(
      JSON.stringify({
        textColor: "#ff0000",
        outlineColor: "rgba(0, 0, 0, 0.5)",
      }),
    ),
    {
      color: "#ff0000",
    },
  );

  assert.deepEqual(
    messageTextStyle(JSON.stringify({ textColor: "expression(alert(1))" })),
    {},
  );
  assert.deepEqual(
    messageTextStyle(JSON.stringify({ textColor: "x".repeat(101) })),
    {},
  );
  assert.deepEqual(messageTextStyle(JSON.stringify({ textColor: 123 })), {});

  const outlined = messageTextStyle(
    JSON.stringify({ outlineColor: "#000", outlineWidth: 2 }),
  );

  assert.equal(outlined.textShadow.split(",").length, 8);
  assert.match(outlined.textShadow, /-1px -1px 0 #000/);
  assert.match(outlined.textShadow, /1px 1px 0 #000/);

  // 描边宽度会收敛到 0..3；为 0 时不产生阴影。
  assert.equal(
    messageTextStyle(JSON.stringify({ outlineColor: "#000", outlineWidth: 0 }))
      .textShadow,
    undefined,
  );
  assert.equal(
    messageTextStyle(
      JSON.stringify({ outlineColor: "bad color", outlineWidth: 2 }),
    ).textShadow,
    undefined,
  );
  assert.match(
    messageTextStyle(
      JSON.stringify({ outlineColor: "#000", outlineWidth: 999 }),
    ).textShadow,
    /3px 3px 0 #000/,
  );
});
