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
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "cheat-engine", "src");
const outDir = path.join(root, "cheat-engine", "www", "cheat");

const mode = process.argv[2] || "prod";
const dev = mode === "dev";
// 单测 / 覆盖率需要未压缩的代码和 node:coverage 注释；产物行为与生产构建一致。
const test = mode === "test";
// 生产构建会由 bundleProduction() 统一压缩；逐文件阶段保持未压缩，
// 避免同一份代码被压缩两次，也避免 Vue SFC 在预压缩时还要合并 script/template。
const bundleProductionMode = !dev && !test;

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
    // 逐文件产物只作为 bundle 输入（生产）或调试 / 测试产物（dev / test），
    // 不需要在这里压缩；charset=utf8 避免把中 / 日文案转成 \uXXXX 后体积翻倍。
    minify: false,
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

  // 逐文件阶段不压缩，分开 transform 不会改标识符；生产构建随后由
  // bundleProduction() 统一压缩，dev / test 则直接运行这份可读代码。
  // 模板代码单独包在 node:coverage 注释里，避免覆盖率把编译生成的 render
  // 函数算进去。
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

  mkdirSync(path.dirname(outPath), { recursive: true });
  writeFileSync(outPath, code);
}

rewriteVueImports(outDir);

/**
 * 生产构建的外置依赖：NW.js 提供 require，vue / vuetify / shiki 保持独立文件。
 * esbuild 不会按输出位置重写 external 的相对路径，统一按 libsBaseDir 计算。
 *
 * @param {string} libsBaseDir 最终会 import libs 的目录（init/ 或 chunks/）
 */
function bundleExternalPlugin(libsBaseDir) {
  return {
    name: "cheat-bundle-externals",
    setup(build) {
      build.onResolve({ filter: /^(fs|path|nw\.gui)$/ }, (args) => ({
        path: args.path,
        external: true,
      }));
      build.onResolve({ filter: /[\\/]libs[\\/][^\\/]+$/ }, (args) => ({
        path: toPosix(
          path.relative(libsBaseDir, path.resolve(args.resolveDir, args.path)),
        ),
        external: true,
      }));
      // version.js 必须保持独立：e2e / 外部脚本会直接 import 它，
      // 不能因为合并共享 chunk 而连带执行整套 UI 运行时。
      build.onResolve({ filter: /(^|[\\/])version\.js$/ }, (args) => ({
        path: toPosix(
          path.relative(libsBaseDir, path.resolve(args.resolveDir, args.path)),
        ),
        external: true,
      }));
      // 独立窗口入口在运行时再加载 setup，避免复制整份 UI。
      build.onResolve({ filter: /(^|[\\/])setup\.js$/ }, (args) => {
        if (
          ["standalone.js", "map-window.js"].includes(
            path.basename(args.importer),
          )
        ) {
          return { path: args.path, external: true };
        }
        return undefined;
      });
      // 代理全局必须早于 shared chunk 执行：独立窗口入口只静态导入这一份
      // 小模块，并在其中安装代理后再动态加载 setup / 面板。
      build.onResolve({ filter: /(^|[\\/])OpenerGlobals\.js$/ }, (args) => {
        if (
          !["standalone.js", "map-window.js"].includes(
            path.basename(args.importer),
          )
        ) {
          return undefined;
        }

        let relative = toPosix(
          path.relative(libsBaseDir, path.resolve(args.resolveDir, args.path)),
        );

        if (!relative.startsWith(".")) {
          relative = `./${relative}`;
        }

        return { path: relative, external: true };
      });
    },
  };
}

/**
 * esbuild 的 code splitting 会为每个共享模块单独生成 chunks/chunk-*.js。
 * 面板一多，零碎共享文件就会膨胀；这里把共享 chunk 合并成一个
 * chunks/shared.js，同时保留每个面板自己的 chunk 按需加载。
 *
 * 合并方式：给共享 chunk 的导出名加唯一前缀，再用 esbuild 重新打包成一个
 * 模块，最后把 setup / 面板 chunk 里的 import 改到 shared.js。
 */
async function mergeSharedChunks(buildResult) {
  /** @param {{ path: string }} file */
  const relative = (file) => toPosix(path.relative(outDir, file.path));
  const isSharedChunk = (file) =>
    /^chunks\/chunk-[^/]+\.js$/.test(relative(file));
  const sharedChunks = buildResult.outputFiles.filter(isSharedChunk);
  const otherFiles = buildResult.outputFiles.filter(
    (file) => !isSharedChunk(file),
  );

  if (sharedChunks.length <= 1) {
    return buildResult.outputFiles;
  }

  const tempDir = mkdtempSync(path.join(os.tmpdir(), "cheat-shared-"));

  try {
    /** @type {Map<string, string>} */
    const prefixes = new Map();
    const entryLines = [];

    sharedChunks.forEach((file, index) => {
      const name = path.basename(file.path);
      writeFileSync(path.join(tempDir, name), file.contents);

      const meta =
        buildResult.metafile?.outputs[toPosix(path.relative(root, file.path))];
      const exportNames = meta?.exports || [];
      const prefix = `s${index}_`;
      prefixes.set(path.resolve(file.path), prefix);

      if (exportNames.length === 0) {
        entryLines.push(`import "./${name}";`);
      } else {
        entryLines.push(
          `export { ${exportNames
            .map((exportName) => `${exportName} as ${prefix}${exportName}`)
            .join(", ")} } from "./${name}";`,
        );
      }
    });

    const sharedEntry = path.join(tempDir, "_shared.js");
    writeFileSync(sharedEntry, entryLines.join("\n"));

    const merged = await esbuild.build({
      absWorkingDir: root,
      entryPoints: [sharedEntry],
      outfile: path.join(tempDir, "shared.js"),
      bundle: true,
      splitting: false,
      format: "esm",
      target: "es2020",
      minify: true,
      charset: "utf8",
      write: false,
      platform: "neutral",
      logOverride: {
        "unsupported-require-call": "silent",
        "direct-eval": "silent",
      },
      logLevel: "warning",
      plugins: [
        bundleExternalPlugin(tempDir),
        // 共享 chunk 里可能包含按需加载的动态 chunk（例如 locale 的
        // en-<hash>.js）。这些文件不在 tempDir 里，重新打包时必须保持
        // 外部引用，否则 esbuild 会报 Could not resolve；稍后由
        // renameHashedChunks 统一改写成稳定的 en.js。
        {
          name: "keep-external-split-chunks",
          setup(build) {
            build.onResolve({ filter: /^\.\/[^/]+\.js$/ }, (args) => {
              if (args.kind !== "dynamic-import") {
                return undefined;
              }

              const target = path.resolve(args.resolveDir, args.path);

              return existsSync(target)
                ? undefined
                : { path: args.path, external: true };
            });
          },
        },
      ],
    });

    const sharedText = merged.outputFiles[0].text;
    const sharedChunkPaths = new Set(
      sharedChunks.map((file) => path.resolve(file.path)),
    );
    const files = [];

    for (const file of otherFiles) {
      const relativePath = relative(file);
      const sharedRelative = toPosix(
        path.posix.relative(
          path.posix.dirname(relativePath),
          "chunks/shared.js",
        ),
      );
      const sharedSpecifier = sharedRelative.startsWith(".")
        ? sharedRelative
        : `./${sharedRelative}`;

      let text = Buffer.from(file.contents).toString("utf8");

      // 只处理命名 import；当前 esbuild 产物对共享 chunk 都是这种形式。
      text = text.replace(
        /(\bimport\s*\{)([^}]*)(\}\s*from\s*["'])([^"']+)(["'])/g,
        (match, head, clause, middle, target, tail) => {
          const resolved = path.resolve(path.dirname(file.path), target);

          if (!sharedChunkPaths.has(resolved)) {
            return match;
          }

          const prefix = prefixes.get(resolved);
          const names = clause
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part) => {
              const imported = part.match(/^([^ ]+)(?:\s+as\s+(.+))?$/);

              if (!imported) {
                throw new Error(
                  `[build-cheat] 无法解析 ${relativePath} 的共享 import: ${part}`,
                );
              }

              return `${prefix}${imported[1]} as ${imported[2] || imported[1]}`;
            });

          return `${head}${names.join(",")}${middle}${sharedSpecifier}${tail}`;
        },
      );

      // 无导出的共享 chunk 以副作用 import 形式出现，改指向合并后的 shared.js。
      text = text.replace(
        /(\bimport\s*["'])([^"']+)(["'])/g,
        (match, head, target, tail) => {
          const resolved = path.resolve(path.dirname(file.path), target);

          return sharedChunkPaths.has(resolved)
            ? `${head}${sharedSpecifier}${tail}`
            : match;
        },
      );

      if (
        /(\bfrom\s*|\bimport\s*\()\s*["'][^"']*chunk-[^"']*["']/.test(text) ||
        /\bimport\s*["'][^"']*chunk-[^"']*["']/.test(text)
      ) {
        throw new Error(
          `[build-cheat] ${relativePath} 仍引用未合并的共享 chunk`,
        );
      }

      files.push({ path: file.path, contents: Buffer.from(text) });
    }

    files.push({
      path: path.join(outDir, "chunks", "shared.js"),
      contents: Buffer.from(sharedText),
    });

    return files;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

/**
 * 最终产物使用稳定文件名（chunks/GeneralPanel.js），避免升级后旧 hash
 * 文件残留。esbuild 内部的 chunk 仍然带 hash，以便区分共享 chunk；
 * 这里在写盘前统一去掉 -<hash> 并改写 dynamic import。
 *
 * @param {{ path: string, contents: Uint8Array | Buffer }[]} files
 */
function renameHashedChunks(files) {
  /** @type {Map<string, string>} */
  const renamed = new Map();

  for (const file of files) {
    const relativePath = toPosix(path.relative(outDir, file.path));

    if (!relativePath.startsWith("chunks/")) {
      continue;
    }

    const dir = path.posix.dirname(relativePath);
    const base = path.posix.basename(relativePath);
    const stable = base.replace(/-[A-Z0-9]{8}(\.js)$/, "$1");

    if (stable === base) {
      continue;
    }

    renamed.set(
      path.resolve(file.path),
      path.join(outDir, ...dir.split("/"), stable),
    );
  }

  if (renamed.size === 0) {
    return files;
  }

  const finalPaths = new Set(files.map((file) => path.resolve(file.path)));

  for (const [oldPath, newPath] of renamed) {
    finalPaths.delete(oldPath);

    if (finalPaths.has(path.resolve(newPath))) {
      throw new Error(
        `[build-cheat] 面板 chunk 去除 hash 后重名: ${path.relative(
          outDir,
          newPath,
        )}`,
      );
    }

    finalPaths.add(path.resolve(newPath));
  }

  return files.map((file) => {
    let text = Buffer.from(file.contents).toString("utf8");

    text = text.replace(
      /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])([^"']+)\2/g,
      (match, head, quote, specifier) => {
        if (!specifier.startsWith(".")) {
          return match;
        }

        const target = path.resolve(path.dirname(file.path), specifier);
        const newTarget = renamed.get(target);

        if (!newTarget) {
          return match;
        }

        let next = toPosix(path.relative(path.dirname(file.path), newTarget));

        if (!next.startsWith(".")) {
          next = `./${next}`;
        }

        return `${head}${quote}${next}${quote}`;
      },
    );

    return {
      path: renamed.get(path.resolve(file.path)) || file.path,
      contents: Buffer.from(text),
    };
  });
}

/**
 * 生产构建按面板拆分：
 *   - init/setup.js / init/standalone.js / init/map-window.js 三个 ESM 入口
 *   - chunks/<Panel>-<hash>.js：每个面板一个 chunk，首次打开时加载
 *   - chunks/shared.js：所有面板共用的 js / components 模块
 *   - init/import.js 与 version.js 不参与 bundle，保留逐文件构建产物
 *
 * import.js 被 MV / MZ 以 classic <script> 加载，产物里不能出现 import /
 * export。参与 bundle 时 esbuild 会把源码里的 `typeof require` 改写成从
 * shared chunk 导入的 require shim，运行时就报
 * "Cannot use import statement outside a module"。
 *
 * dev / test 仍逐文件输出，方便调试、单测直接 import 和覆盖率统计。
 */
async function bundleProduction() {
  const classicImportPath = path.join(outDir, "init", "import.js");
  const openerGlobalsPath = path.join(outDir, "init", "OpenerGlobals.js");
  // 必须在 cleanOutput 之前读取逐文件转译产物。
  const classicImport = readFileSync(classicImportPath);
  // 代理模块必须保持独立：它要被独立窗口入口静态导入，并且不能反过来
  // 依赖 shared chunk（否则 shared 里的顶层代码会先于代理安装执行）。
  const openerGlobals = readFileSync(openerGlobalsPath);

  const result = await esbuild.build({
    absWorkingDir: root,
    entryPoints: [
      "init/setup.js",
      "init/standalone.js",
      "init/map-window.js",
    ].map((rel) => path.join(outDir, rel)),
    outdir: outDir,
    outbase: "cheat-engine/www/cheat",
    bundle: true,
    splitting: true,
    metafile: true,
    format: "esm",
    target: "es2020",
    minify: true,
    charset: "utf8",
    sourcemap: false,
    write: false,
    platform: "neutral",
    entryNames: "[dir]/[name]",
    chunkNames: "chunks/[name]-[hash]",
    logOverride: {
      "unsupported-require-call": "silent",
      // 界面里的 REPL 和 GameState 会直接 eval，属于有意为之。
      "direct-eval": "silent",
    },
    logLevel: "warning",
    plugins: [bundleExternalPlugin(path.join(outDir, "init"))],
  });

  const files = renameHashedChunks(await mergeSharedChunks(result));

  // import.js / OpenerGlobals.js 保持独立；version.js 不参与 bundle。
  files.push(
    { path: classicImportPath, contents: classicImport },
    { path: openerGlobalsPath, contents: openerGlobals },
    {
      path: path.join(outDir, "version.js"),
      contents: readFileSync(path.join(outDir, "version.js")),
    },
  );

  // 先清掉逐文件产物，再只写回 bundle 结果；libs/ 由 cleanOutput 保留。
  cleanOutput(outDir);

  for (const file of files) {
    mkdirSync(path.dirname(file.path), { recursive: true });
    writeFileSync(file.path, file.contents);
  }

  return files.length;
}

const bundledFileCount = bundleProductionMode ? await bundleProduction() : 0;

console.log(
  `[build-cheat] ${tsFiles.length} 个 TS + ${vueFiles.length} 个 Vue -> cheat-engine/www/cheat (${mode})${
    bundledFileCount ? `，生成 ${bundledFileCount} 个 JS 文件` : ""
  }`,
);
