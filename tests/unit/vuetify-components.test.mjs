import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { components } from "../../cheat-engine/www/cheat/libs/vuetify.js";

// Vuetify vendor 现在只打包源码里实际出现的组件（见 tools/vuetify-entry.js）。
// 这个测试扫描模板和 render 函数，防止新增 `<v-xxx>` 后忘记同步 vendor 入口，
// 导致运行时只渲染出一个未注册的自定义元素。
const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const srcRoot = path.join(repoRoot, "cheat-engine", "src");

function collectRuntimeFiles(dir) {
  const files = [];

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);

    if (statSync(full).isDirectory()) {
      if (entry === "libs") continue;
      files.push(...collectRuntimeFiles(full));
    } else if (full.endsWith(".vue") || full.endsWith(".ts")) {
      files.push(full);
    }
  }

  return files;
}

function pascalCase(tag) {
  return `V${tag
    .slice(2)
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")}`;
}

function collectUsedComponents() {
  const used = new Set();

  for (const file of collectRuntimeFiles(srcRoot)) {
    const source = readFileSync(file, "utf8");

    for (const match of source.matchAll(/<v-([a-z0-9-]+)/g)) {
      used.add(pascalCase(`v-${match[1]}`));
    }

    for (const match of source.matchAll(/\bcomponents\.(V[A-Za-z0-9]+)/g)) {
      used.add(match[1]);
    }
  }

  return used;
}

test("Vuetify vendor 包含模板 / render 函数用到的全部组件", () => {
  const used = collectUsedComponents();
  const missing = [...used].filter((name) => !components[name]).sort();

  assert.deepEqual(
    missing,
    [],
    `以下组件没有在 tools/vuetify-entry.js 中导出：\n${missing.join("\n")}`,
  );
});
