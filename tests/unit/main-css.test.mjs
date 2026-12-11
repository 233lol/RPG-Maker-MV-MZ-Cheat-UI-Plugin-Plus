import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// main.css 是手写样式表，少一个 `}` 会让后面所有规则被当成 CSS 嵌套规则，
// 只在某个父选择器命中时才生效（例如数据库编辑器 / TCG 卡片整段失效）。
// 这里只做括号配平检查，避免再次出现“样式静默消失”的问题。
const CSS = readFileSync(
  new URL("../../cheat-engine/www/cheat/css/main.css", import.meta.url),
  "utf8",
)
  .replace(/\/\*[\s\S]*?\*\//g, "")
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

test("main.css 的括号必须配平", () => {
  const { depth, firstNegativeLine } = scanBraces(CSS);

  assert.equal(
    firstNegativeLine,
    null,
    `第 ${firstNegativeLine} 行出现多余的 }`,
  );
  assert.equal(depth, 0, `main.css 缺少 ${depth} 个 }`);
});
