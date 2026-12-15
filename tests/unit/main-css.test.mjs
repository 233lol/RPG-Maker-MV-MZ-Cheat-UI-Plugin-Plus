import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// main.css 是手写样式表，少一个 `}` 会让后面所有规则被当成 CSS 嵌套规则，
// 只在某个父选择器命中时才生效（例如数据库编辑器 / TCG 卡片整段失效）。
// 这里做括号配平、作用域隔离和设计令牌完整性检查。
const RAW_CSS = readFileSync(
  new URL("../../cheat-engine/www/cheat/css/main.css", import.meta.url),
  "utf8",
);
const CSS = RAW_CSS.replace(/\/\*[\s\S]*?\*\//g, "")
  .replace(/"(?:\\.|[^"\\])*"/g, '""')
  .replace(/'(?:\\.|[^'\\])*'/g, "''");

function scanBraces(source) {
  let depth = 0;
  let line = 1;
  let firstNegativeLine = null;

  for (const char of source) {
    if (char === "\n") {
      line += 1;
    } else if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;

      if (depth < 0 && firstNegativeLine === null) {
        firstNegativeLine = line;
      }
    }
  }

  return { depth, firstNegativeLine };
}

// 取出顶层规则的 selector / at-rule 头。@media / @keyframes 内部的规则不参与
// 顶层选择器检查（当前实现里它们也没有全局元素选择器）。
function topLevelHeaders(source) {
  const headers = [];
  let depth = 0;
  let header = "";

  for (const char of source) {
    if (char === "{") {
      if (depth === 0) {
        headers.push(header.trim().replace(/\s+/g, " "));
      }
      depth += 1;
      header = "";
    } else if (char === "}") {
      depth -= 1;
      header = "";
    } else if (depth === 0) {
      header += char;
    }
  }

  return headers.filter(Boolean);
}

function splitSelectors(header) {
  if (header.startsWith("@")) {
    return [];
  }

  return header.split(",").map((part) => part.trim());
}

// 运行时由 Appearance / CheatModal 通过 JS 写入的变量，不需要在 :root 声明。
const RUNTIME_TOKENS = new Set([
  "--cheat-window-opacity",
  "--cheat-window-idle-opacity",
  "--cheat-game-font",
]);

test("main.css 的括号必须配平", () => {
  const { depth, firstNegativeLine } = scanBraces(CSS);

  assert.equal(
    firstNegativeLine,
    null,
    `第 ${firstNegativeLine} 行出现多余的 }`,
  );
  assert.equal(depth, 0, `main.css 缺少 ${depth} 个 }`);
});

test("main.css 不使用会泄漏到游戏页面的全局元素选择器", () => {
  const offenders = [];

  for (const header of topLevelHeaders(CSS)) {
    for (const selector of splitSelectors(header)) {
      const normalized = selector.replace(/\s+/g, " ");

      if (/(^|[\s>+~])(body|html)(?![-\w])/.test(normalized)) {
        offenders.push(selector);
        continue;
      }

      if (/(^|[\s>+~*])\*(?![=])/.test(normalized)) {
        // `*` 只允许作为 #app 的后代选择器（例如 #app *::-webkit-scrollbar）。
        const starIndex = normalized.indexOf("*");
        const prefix = normalized.slice(0, starIndex).trim();

        if (!/(^|,)\s*#app$/.test(prefix)) {
          offenders.push(selector);
        }
      }
    }
  }

  assert.deepEqual(offenders, []);
});

test("滚动条规则限定在作弊界面根节点内", () => {
  const declarations = CSS.match(/(?:^|\})\s*([^{}]+)\{([^{}]*)\}/g) || [];
  const scrollbarRules = declarations.filter((rule) =>
    /scrollbar-(?:color|width)/.test(rule),
  );

  assert.ok(scrollbarRules.length > 0);

  for (const rule of scrollbarRules) {
    const selector = rule.slice(0, rule.indexOf("{"));

    assert.equal(
      /(^|,)\s*(\*|body|html)(?![-\w])/.test(selector.replace(/\s+/g, " ")),
      false,
      `滚动条规则泄漏到全局: ${selector.trim()}`,
    );
  }

  assert.equal(/(^|[^\w-])body\s*::-webkit-scrollbar/.test(CSS), false);
});

test("设计令牌只在 :root 定义一次，且引用的 --cheat-* 变量都有定义", () => {
  const rootBlocks = [...CSS.matchAll(/:root\s*\{([^}]*)\}/g)];

  assert.equal(rootBlocks.length, 1, "设计令牌应集中在一个 :root 块中");

  const defined = new Set(
    [...rootBlocks[0][1].matchAll(/(--cheat-[a-z0-9-]+)\s*:/g)].map(
      (match) => match[1],
    ),
  );
  const missing = new Set();

  for (const match of CSS.matchAll(/var\((--cheat-[a-z0-9-]+)/g)) {
    const name = match[1];

    if (!defined.has(name) && !RUNTIME_TOKENS.has(name)) {
      missing.add(name);
    }
  }

  assert.deepEqual([...missing], []);

  // 旧版曾引用未定义的 --cheat-info / --cheat-accent，导致血条颜色透明。
  for (const name of [
    "--cheat-info",
    "--cheat-accent",
    "--cheat-focus",
    "--cheat-scrollbar-thumb",
  ]) {
    assert.equal(defined.has(name), true, `${name} 未定义`);
  }
});
