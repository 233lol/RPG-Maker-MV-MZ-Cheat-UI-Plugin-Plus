import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// MDI 图标是从 @mdi/font 里子集化出来的。源码里写了一个不存在的图标名
// （例如拼写错误或较新版本才有的名字）时，构建不会报错，运行时只会渲染成
// 空白方框。这里直接对照字体包里的图标表，提前把问题挡在 CI。
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const sourceRoot = path.join(repoRoot, "cheat-engine", "src");
const mdiCss = path.join(
  repoRoot,
  "node_modules",
  "@mdi",
  "font",
  "css",
  "materialdesignicons.min.css",
);

const TOOL_CLASS_RE =
  /^mdi-(?:18px|24px|36px|48px|dark|light|spin|pulse|set|rotate-|flip-)/;

function collectSourceFiles(dir) {
  const files = [];

  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);

    if (statSync(full).isDirectory()) {
      if (name === "libs") {
        continue;
      }

      files.push(...collectSourceFiles(full));
    } else if (name.endsWith(".ts") || name.endsWith(".vue")) {
      if (!name.endsWith(".d.ts")) {
        files.push(full);
      }
    }
  }

  return files;
}

test("源码引用的 MDI 图标都存在于 @mdi/font", () => {
  const known = new Set();
  const css = readFileSync(mdiCss, "utf8");

  for (const match of css.matchAll(/\.(mdi-[a-z0-9-]+)::before/g)) {
    known.add(match[1]);
  }

  const used = new Map();

  for (const file of collectSourceFiles(sourceRoot)) {
    const source = readFileSync(file, "utf8");

    for (const match of source.matchAll(/mdi-[a-z0-9-]+/g)) {
      const icon = match[0];

      if (TOOL_CLASS_RE.test(icon)) {
        continue;
      }

      const list = used.get(icon) || [];
      list.push(path.relative(repoRoot, file));
      used.set(icon, list);
    }
  }

  const unknown = [...used.keys()].filter((icon) => !known.has(icon)).sort();

  assert.deepEqual(
    unknown,
    [],
    `以下图标在 @mdi/font@${getMdiVersion()} 中不存在：${unknown
      .map(
        (icon) => `\n  - ${icon}（${[...new Set(used.get(icon))].join(", ")}）`,
      )
      .join("")}`,
  );
});

function getMdiVersion() {
  try {
    return JSON.parse(
      readFileSync(
        path.join(repoRoot, "node_modules", "@mdi", "font", "package.json"),
        "utf8",
      ),
    ).version;
  } catch (error) {
    return "unknown";
  }
}
