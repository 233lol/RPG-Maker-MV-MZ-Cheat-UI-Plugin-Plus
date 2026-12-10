import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const srcRoot = path.join(repoRoot, "cheat-engine", "src");

// Vendor 类型桩（libs/*.d.ts）与构建期生成的 version.ts 不算运行时源码。
const IGNORED_PREFIXES = ["libs/"];
const IGNORED_FILES = new Set(["version.ts"]);

function collectFiles(dir) {
  const files = [];

  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);

    if (statSync(full).isDirectory()) {
      files.push(...collectFiles(full));
    } else {
      files.push(full);
    }
  }

  return files;
}

function relativeToSrc(file) {
  return path.relative(srcRoot, file).split(path.sep).join("/");
}

function isRuntimeSource(file) {
  const rel = relativeToSrc(file);

  return (
    !IGNORED_FILES.has(rel) &&
    !IGNORED_PREFIXES.some((prefix) => rel.startsWith(prefix)) &&
    !rel.endsWith(".d.ts") &&
    !rel.endsWith(".d.mts")
  );
}

test("源码类型覆盖：运行时源码全部是 .ts / .vue", () => {
  const offenders = collectFiles(srcRoot)
    .filter(isRuntimeSource)
    .filter((file) => !file.endsWith(".ts") && !file.endsWith(".vue"))
    .map(relativeToSrc);

  assert.deepEqual(
    offenders,
    [],
    `以下运行时源码不是 .ts / .vue：\n${offenders.join("\n")}`,
  );

  assert.ok(
    collectFiles(srcRoot).filter(isRuntimeSource).length > 0,
    "没有扫描到任何运行时源码",
  );
});

test("源码类型覆盖：tsconfig 是纯 TS 配置且包含环境声明", () => {
  const tsconfig = JSON.parse(
    readFileSync(path.join(repoRoot, "tsconfig.json"), "utf8"),
  );

  assert.ok(
    tsconfig.include.includes("types/**/*.d.ts"),
    "tsconfig.json 需要包含 types/**/*.d.ts",
  );
  assert.ok(
    tsconfig.include.includes("cheat-engine/src/**/*.ts"),
    "tsconfig.json 需要包含 src 下的 TypeScript 源码",
  );
  assert.notEqual(
    tsconfig.compilerOptions.allowJs,
    true,
    "源码已全部迁移为 TS，不应再通过 allowJs 混入 JS",
  );
  assert.equal(
    tsconfig.compilerOptions.noEmit,
    true,
    "类型检查与产物构建分离：tsc 只做 noEmit 检查",
  );

  const vueTsconfig = JSON.parse(
    readFileSync(path.join(repoRoot, "tsconfig.vue.json"), "utf8"),
  );

  assert.ok(
    vueTsconfig.include.includes("cheat-engine/src/**/*.vue"),
    "tsconfig.vue.json 需要包含 .vue，供 vue-tsc 检查脚本与模板",
  );
  assert.ok(
    vueTsconfig.exclude.includes("types/vue-shims.d.ts"),
    "vue-tsc 配置必须排除 *.vue 宽松声明，否则会绕过组件类型检查",
  );
});
