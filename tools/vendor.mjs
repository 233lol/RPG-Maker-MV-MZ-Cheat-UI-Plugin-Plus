// 按当前构建模式（prod / dev）生成 vendor 产物；模式没变且产物齐全时跳过。
//
// Makefile 的 ui-vendor 是 phony 依赖，保证 `make` 每次都会检查一次；
// 这里通过时间戳与模式标记决定是否真的重新跑 shiki / vue / vuetify / assets，
// 避免日常反复构建时重复生成 1MB 左右的 vendor 文件。
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// 缺少 node_modules 时先给出可执行的提示，而不是让 esbuild / vueloader 的
// ERR_MODULE_NOT_FOUND 直接冒到 make 输出里。
const require = createRequire(import.meta.url);
const REQUIRED_PACKAGES = [
  "esbuild",
  "vue",
  "vuetify",
  "@vue/compiler-sfc",
  "@shikijs/core",
  "subset-font",
];
const missingPackages = REQUIRED_PACKAGES.filter((name) => {
  try {
    require.resolve(name);
    return false;
  } catch (error) {
    return true;
  }
});

if (missingPackages.length > 0) {
  console.error(`[vendor] 缺少依赖：${missingPackages.join(", ")}`);
  console.error("请先运行 `pnpm install`，再重新执行 make。");
  process.exit(1);
}
const mode = process.argv[2] === "dev" ? "dev" : "prod";
const stampFile = path.join(root, "cheat-engine", ".vendor-mode");
const libs = path.join(root, "cheat-engine", "www", "cheat", "libs");
const css = path.join(root, "cheat-engine", "www", "cheat", "css");
const fonts = path.join(root, "cheat-engine", "www", "cheat", "fonts");

const requiredFiles = [
  path.join(libs, "shiki.bundle.mjs"),
  path.join(libs, "vue.js"),
  path.join(libs, "vuetify.js"),
  path.join(css, "vuetify.css"),
  path.join(css, "materialdesignicons.css"),
  path.join(fonts, "materialdesignicons-webfont.woff2"),
];

// 这些输入变化时必须重新生成 vendor，即使模式没变。
const inputs = [
  "tools/build-shiki.mjs",
  "tools/shiki.bundle.ts",
  "tools/copy-vue.mjs",
  "tools/build-vuetify.mjs",
  "tools/vuetify-entry.js",
  "tools/copy-vendor-assets.mjs",
  "package.json",
  "pnpm-lock.yaml",
].map((file) => path.join(root, file));

function isNewerThan(file, stamp) {
  try {
    return statSync(file).mtimeMs > statSync(stamp).mtimeMs;
  } catch (error) {
    return true;
  }
}

function fingerprint() {
  return requiredFiles
    .map((file) => {
      try {
        const stat = statSync(file);
        return `${path.relative(root, file)}:${stat.size}:${stat.mtimeMs}`;
      } catch (error) {
        return `${path.relative(root, file)}:missing`;
      }
    })
    .join("\n");
}

function isUpToDate() {
  if (!existsSync(stampFile)) {
    return false;
  }

  let saved;

  try {
    saved = JSON.parse(readFileSync(stampFile, "utf8"));
  } catch (error) {
    return false;
  }

  if (!saved || saved.mode !== mode || saved.fingerprint !== fingerprint()) {
    return false;
  }

  return !inputs.some((file) => isNewerThan(file, stampFile));
}

function run(script, args = []) {
  execFileSync(process.execPath, [path.join(root, "tools", script), ...args], {
    cwd: root,
    stdio: "inherit",
  });
}

if (isUpToDate()) {
  console.log(`[vendor] ${mode} artifacts up to date`);
  process.exit(0);
}

const modeArgs = mode === "dev" ? ["dev"] : [];

run("build-shiki.mjs", modeArgs);
run("copy-vue.mjs", modeArgs);
run("build-vuetify.mjs", modeArgs);
run("copy-vendor-assets.mjs", modeArgs);

writeFileSync(
  stampFile,
  `${JSON.stringify({ mode, fingerprint: fingerprint() }, null, 2)}\n`,
);
console.log(`[vendor] ${mode} artifacts rebuilt`);
