// @ts-check
// 把 cheat-engine/src 下的 TS / Vue 单文件组件逐文件转译到 cheat-engine/www/cheat。
//
// - `.ts` 由 esbuild 转译；
// - `.vue` 由 @vue/compiler-sfc 编译为「Options API + render 函数」，模板不再以
//   字符串形式进入运行时（因此可以搭配 Vue runtime-only 构建）；
// - 输出中的 `.vue` import 一律改写为 `.js`，保证运行时仍按普通 ESM 加载。
//
// 不使用 bundle：运行时由 NW.js 直接加载 ESM，逐文件输出可以保持
// 相对 import、动态 import()、standalone.html 与 main.js 里的入口路径
// 与迁移前完全一致。打包（tools/pack.mjs）仍然只读取 www/cheat。
//
// 用法：
//   node tools/build-cheat.mjs          # 生产构建（压缩、无 sourcemap）
//   node tools/build-cheat.mjs dev      # 开发构建（不压缩、内联 sourcemap）
//   node tools/build-cheat.mjs test     # 测试构建（不压缩、无 sourcemap，保留覆盖率注释）
//   node tools/build-cheat.mjs clean    # 只清理生成物（保留 libs/）
import * as esbuild from "esbuild";
import {
  compileScript,
  compileTemplate,
  parse,
  rewriteDefault,
} from "@vue/compiler-sfc";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "cheat-engine", "src");
const outDir = path.join(root, "cheat-engine", "www", "cheat");

const mode = process.argv[2] || "prod";
const dev = mode === "dev";
// 单测 / 覆盖率需要未压缩的代码和 node:coverage 注释；产物行为与生产构建一致。
const test = mode === "test";
const minify = !dev && !test;

/** @param {string} dir */
function walk(dir) {
  /** @type {string[]} */
  const files = [];

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...walk(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }

  return files;
}

// 跳过 .d.ts / .d.mts 类型声明；.vue 单独处理。
/** @param {string} file */
function isTypeScriptSource(file) {
  return /\.ts$/.test(file) && !/\.d\.(ts|mts)$/.test(file);
}

/** @param {string} file */
function isVueSource(file) {
  return file.endsWith(".vue");
}

// www/cheat 下除 libs/（vendor 产物）以外所有 .js / .js.map 都是本脚本生成的。
// 每次构建前清空，避免源码改名 / 删除后留下过期文件被一起打进 zip。
/** @param {string} dir */
function cleanOutput(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (path.relative(outDir, full) === "libs") {
        continue;
      }

      cleanOutput(full);
    } else if (/\.js(\.map)?$/.test(entry.name)) {
      rmSync(full, { force: true });
    }
  }
}

function toPosix(value) {
  return value.split(path.sep).join("/");
}

/**
 * 把单个 `.vue` 编译成 Options API 组件 + render 函数，返回两段代码。
 *
 * render / hoisted 常量属于构建产物，装配时用 node:coverage disable 包起来，
 * 避免覆盖率统计把模板渲染算进未覆盖行。
 *
 * @param {string} file 绝对路径
 * @param {string} rel 相对仓库根目录的路径（用于报错 / sourcefile）
 * @param {string} outPath 输出绝对路径
 * @returns {{ script: string, template: string | null }}
 */
function compileVue(file, rel, outPath) {
  const source = readFileSync(file, "utf8");
  const { descriptor, errors } = parse(source, { filename: rel });

  if (errors.length > 0) {
    throw new Error(`[build-cheat] ${rel} 解析失败:\n${errors.join("\n")}`);
  }

  if (descriptor.scriptSetup) {
    throw new Error(
      `[build-cheat] ${rel} 使用 <script setup>；当前统一使用 Options API <script lang="ts">`,
    );
  }

  if (descriptor.styles.length > 0) {
    throw new Error(
      `[build-cheat] ${rel} 含 <style>；样式统一放在 cheat/css/main.css`,
    );
  }

  if (!descriptor.script && !descriptor.template) {
    throw new Error(`[build-cheat] ${rel} 既没有 <script> 也没有 <template>`);
  }

  const id = createHash("sha256").update(rel).digest("hex").slice(0, 8);
  let scriptCode;

  if (descriptor.script) {
    const script = compileScript(descriptor, { id, isProd: !dev });
    scriptCode = rewriteDefault(script.content, "_sfc_main", ["typescript"]);
  } else {
    // 纯模板 SFC（例如工厂共享的视图）：默认导出一个空组件，仅挂 render。
    scriptCode = "const _sfc_main = {};";
  }

  // 模板编译产物从裸 "vue" 导入运行时 helper；换成相对路径的 vendor 构建。
  const vueImport = toPosix(
    path.relative(path.dirname(outPath), path.join(outDir, "libs", "vue.js")),
  );
  const vueSpecifier = vueImport.startsWith(".") ? vueImport : `./${vueImport}`;

  /** @param {string} code */
  const rewriteVueImport = (code) =>
    code.replace(/(\bfrom\s*["'])vue(["'])/g, `$1${vueSpecifier}$2`);

  scriptCode = rewriteVueImport(scriptCode);

  if (!descriptor.template) {
    return { script: scriptCode, template: null };
  }

  const template = compileTemplate({
    source: descriptor.template.content,
    filename: rel,
    id,
    isProd: !dev,
  });

  if (template.errors.length > 0) {
    throw new Error(
      `[build-cheat] ${rel} 模板编译失败:\n${template.errors.join("\n")}`,
    );
  }

  const templateCode = rewriteVueImport(
    template.code.replace(/\bexport function render\b/, "function render"),
  );

  return { script: scriptCode, template: templateCode };
}

// 源码里 import 的是 `./Foo.vue`（让 vue-tsc 能解析），运行时产物必须是
// `./Foo.js`（NW.js 直接加载普通 ESM）。
/** @param {string} dir */
function rewriteVueImports(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (path.relative(outDir, full) === "libs") {
        continue;
      }

      rewriteVueImports(full);
      continue;
    }

    if (!entry.name.endsWith(".js")) {
      continue;
    }

    const source = readFileSync(full, "utf8");
    const next = source
      .replace(/(\bfrom\s*["'][^"']+)\.vue(["'])/g, "$1.js$2")
      .replace(/(\bimport\s*\(\s*["'][^"']+)\.vue(["'])/g, "$1.js$2")
      .replace(/(\bimport\s*["'][^"']+)\.vue(["'])/g, "$1.js$2");

    if (next !== source) {
      writeFileSync(full, next);
    }
  }
}

if (!existsSync(srcDir)) {
  console.error(`[build-cheat] 源码目录不存在: ${srcDir}`);
  process.exit(1);
}

if (!existsSync(outDir)) {
  console.error(`[build-cheat] 输出目录不存在: ${outDir}`);
  process.exit(1);
}

cleanOutput(outDir);

if (mode === "clean") {
  console.log("[build-cheat] 已清理生成物");
  process.exit(0);
}

if (!existsSync(path.join(srcDir, "version.ts"))) {
  console.error(
    "[build-cheat] 缺少 src/version.ts，先运行 `node tools/ensure-cheat-artifacts.mjs` 或 `make`",
  );
  process.exit(1);
}

const allFiles = walk(srcDir);
const tsFiles = allFiles.filter(isTypeScriptSource);
const vueFiles = allFiles.filter(isVueSource);

if (tsFiles.length > 0) {
  await esbuild.build({
    absWorkingDir: root,
    entryPoints: tsFiles.map((file) => path.relative(root, file)),
    outbase: "cheat-engine/src",
    outdir: "cheat-engine/www/cheat",
    bundle: false,
    format: "esm",
    // 与 vendor 构建保持一致；NW.js 0.44（Chromium 91）可运行 ES2020。
    target: "es2020",
    // 生产构建压缩 JS，减少启动时的磁盘读取与解析开销；dev / test 保留可读
    // 代码。charset=utf8 避免把中 / 日文案转成 \uXXXX 后体积翻倍。
    minify,
    charset: "utf8",
    sourcemap: dev ? "inline" : false,
    // NW.js 暴露全局 require；这些警告只是 esbuild 提醒无法把 CJS 转成 ESM，
    // 输出里 require() 会原样保留，运行时由 NW.js 解析。
    logOverride: { "unsupported-require-call": "silent" },
    logLevel: "warning",
  });
}

for (const file of vueFiles) {
  const rel = path.relative(root, file);
  const relativeOut = path.relative(srcDir, file).replace(/\.vue$/, ".js");
  const outPath = path.join(outDir, relativeOut);

  const parts = compileVue(file, rel, outPath);
  let code;

  if (minify) {
    // 压缩会重命名顶层标识符；script / template 必须合并后一次性 transform，
    // 否则分开压缩再拼起来可能出现同名冲突。压缩产物不需要覆盖率注释。
    let source = parts.script + "\n";

    if (parts.template) {
      source += parts.template + "\n_sfc_main.render = render;\n";
    }

    source += "export default _sfc_main;\n";

    const transformed = await esbuild.transform(source, {
      loader: "ts",
      format: "esm",
      target: "es2020",
      minify: true,
      charset: "utf8",
      sourcemap: false,
      sourcefile: rel,
      logLevel: "warning",
    });

    code = transformed.code;
  } else {
    // dev / test 不压缩，分开 transform 不会改标识符；模板代码单独包在
    // node:coverage 注释里，避免覆盖率把编译生成的 render 函数算进去。
    const script = await esbuild.transform(parts.script, {
      loader: "ts",
      format: "esm",
      target: "es2020",
      charset: "utf8",
      sourcemap: false,
      sourcefile: rel,
      logLevel: "warning",
    });

    code = script.code;

    if (parts.template) {
      const template = await esbuild.transform(
        parts.template + "\n_sfc_main.render = render;",
        {
          loader: "js",
          format: "esm",
          target: "es2020",
          charset: "utf8",
          sourcemap: false,
          sourcefile: `${rel}?template`,
          logLevel: "warning",
        },
      );

      code +=
        "\n/* node:coverage disable */\n" +
        template.code +
        "\n/* node:coverage enable */\n";
    }

    code += "\nexport default _sfc_main;\n";
  }

  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, code);
}

rewriteVueImports(outDir);

/**
 * 生产构建把全部运行时模块合并成 4 个入口文件：
 *   - init/import.js（classic script）
 *   - init/setup.js（窗口骨架 + 全部面板）
 *   - init/standalone.js（独立窗口入口，运行时再 import setup.js）
 *   - version.js
 *
 * 这样 www/cheat 下不再保留 90+ 个 js/、panels/、components/ 文件。
 * dev / test 仍逐文件输出，方便调试、单测直接 import 和覆盖率统计。
 */
async function bundleProduction() {
  const result = await esbuild.build({
    absWorkingDir: root,
    entryPoints: [
      "init/import.js",
      "init/setup.js",
      "init/standalone.js",
      "version.js",
    ].map((rel) => path.join(outDir, rel)),
    outdir: outDir,
    outbase: "cheat-engine/www/cheat",
    bundle: true,
    // 不拆 chunk：面板动态 import 在压缩后内联进 setup.js，文件数最少。
    splitting: false,
    format: "esm",
    target: "es2020",
    minify: true,
    charset: "utf8",
    sourcemap: false,
    write: false,
    platform: "neutral",
    entryNames: "[dir]/[name]",
    logOverride: {
      "unsupported-require-call": "silent",
      // 界面里的 REPL 和 GameState 会直接 eval，属于有意为之。
      "direct-eval": "silent",
    },
    logLevel: "warning",
    plugins: [
      {
        name: "cheat-bundle-externals",
        setup(build) {
          // NW.js 运行时提供 require；vendor 文件保持独立，避免把
          // vue / vuetify / shiki 打进每个入口。
          build.onResolve({ filter: /^(fs|path|nw\.gui)$/ }, (args) => ({
            path: args.path,
            external: true,
          }));
          build.onResolve({ filter: /[\\/]libs[\\/][^\\/]+$/ }, (args) => ({
            // esbuild 不会按输出位置重写 external 的相对路径；统一按
            // init/setup.js（所有 UI 代码最终所在的入口）计算到 libs/ 的距离。
            path: toPosix(
              path.relative(
                path.join(outDir, "init"),
                path.resolve(args.resolveDir, args.path),
              ),
            ),
            external: true,
          }));
          // 独立窗口入口在运行时再加载合并后的 setup，避免复制整份 UI。
          build.onResolve({ filter: /(^|[\\/])setup\.js$/ }, (args) => {
            if (path.basename(args.importer) === "standalone.js") {
              return { path: args.path, external: true };
            }
            return undefined;
          });
        },
      },
    ],
  });

  // 先清掉逐文件产物，再只写回 bundle 结果；libs/ 由 cleanOutput 保留。
  cleanOutput(outDir);

  for (const file of result.outputFiles) {
    mkdirSync(path.dirname(file.path), { recursive: true });
    writeFileSync(file.path, file.contents);
  }

  return result.outputFiles.length;
}

const bundledFileCount = minify ? await bundleProduction() : 0;

console.log(
  `[build-cheat] ${tsFiles.length} 个 TS + ${vueFiles.length} 个 Vue -> cheat-engine/www/cheat (${mode})${
    bundledFileCount ? `，合并为 ${bundledFileCount} 个 JS 入口` : ""
  }`,
);
