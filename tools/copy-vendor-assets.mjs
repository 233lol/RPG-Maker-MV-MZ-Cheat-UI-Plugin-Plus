import {
  copyFileSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  rmSync,
} from "fs";
import { resolve, dirname, extname } from "path";
import { fileURLToPath } from "url";
import subsetFont from "subset-font";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");
const destCss = resolve(root, "cheat-engine/www/cheat/css");
const destFonts = resolve(root, "cheat-engine/www/cheat/fonts");

// 与 vue / shiki / vuetify 一致：默认拷生产（压缩）版 CSS，
// `pnpm run vendor:assets:dev` / `make dev` 切换为可读的开发版。
// 未压缩的 vuetify.css / materialdesignicons.css 比 min 版大 30% / 20%，
// 下载与 CSS 解析都是纯开销，生产包没必要带。
const useDev = process.argv[2] === "dev";
const mode = useDev ? "dev" : "prod";

// Vuetify CSS
const vuetifyFile = useDev ? "vuetify.css" : "vuetify.min.css";
const vuetifySrc = resolve(root, "node_modules/vuetify/dist", vuetifyFile);
const vuetifyDest = resolve(destCss, "vuetify.css");
copyFileSync(vuetifySrc, vuetifyDest);
console.log(`Copied ${vuetifyFile} (${mode}) -> ${vuetifyDest}`);

// Material Design Icons CSS
//
// 两件事：
//  1. 去掉 sourceMappingURL 注释 —— 对应的 .map 不会被打包，留着只会让
//     DevTools 打开时白发一次 404 请求。
//  2. 只保留源码里真正用到的图标规则。全量 MDI 有 7447 条 `.mdi-xxx::before`
//     规则 / 340KB，而本项目的面板一共只用 100 个左右。CSS 是无条件全量解析的，
//     这些多余规则会在游戏启动时白白付出解析和选择器匹配开销，并伴随整个
//     游戏会话（这张表是被 import.js 注入游戏 <head> 的）。
const mdiFile = useDev
  ? "materialdesignicons.css"
  : "materialdesignicons.min.css";
const mdiSrc = resolve(root, "node_modules/@mdi/font/css", mdiFile);
const mdiDest = resolve(destCss, "materialdesignicons.css");
let mdiCss = readFileSync(mdiSrc, "utf8");

mdiCss = mdiCss.replace(/\/\*#\s*sourceMappingURL=[^*]*\*\/\s*$/, "");

// 只扫本项目源码 + 已构建的 vendor：
// - cheat-engine/src 里的模板字符串决定实际用到的图标；
// - libs/vuetify.js 里的默认图标别名（$close / $checkboxOn / …）也必须计入。
// Makefile 的 ui-vendor 顺序是 shiki → vue → vuetify → assets，所以到这一步
// vuetify.js 一定已经构建好了。
const cheatDirForScan = resolve(root, "cheat-engine/src");
const libsDirForScan = resolve(root, "cheat-engine/www/cheat/libs");

function collectUsedMdiIcons(dir, used = new Set(), stats = { files: 0 }) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);

    if (entry.isDirectory()) {
      collectUsedMdiIcons(full, used, stats);
      continue;
    }

    if (![".js", ".mjs", ".ts", ".vue"].includes(extname(entry.name))) continue;

    const text = readFileSync(full, "utf8");
    stats.files++;
    for (const m of text.matchAll(/mdi-[a-z0-9-]+/g)) {
      used.add(m[0]);
    }
  }

  return { used, files: stats.files };
}

const vuetifyBundle = resolve(libsDirForScan, "vuetify.js");
if (!existsSync(vuetifyBundle)) {
  console.warn(
    "WARNING: libs/vuetify.js not found — Vuetify 的内置 mdi-* 图标不会被计入，" +
      "VCheckbox/VSelect/VDialog 等控件的图标可能变空白。先跑 vendor:vuetify。",
  );
}
const sourceIcons = collectUsedMdiIcons(cheatDirForScan);
const libIcons = collectUsedMdiIcons(libsDirForScan);
const usedMdi = new Set([...sourceIcons.used, ...libIcons.used]);
const mdiScannedFiles = sourceIcons.files + libIcons.files;

// 只匹配「单选择器 + 只有 content 声明」的图标规则；.mdi-18px / .mdi-dark /
// .mdi-rotate-90 / @keyframes 这类工具规则没有 content，全部保留。
// 捕获组必须带上 `mdi-` 前缀，才能和扫描出来的图标名（mdi-close）对上。
const MDI_ICON_RULE =
  /\.(mdi-[a-z0-9-]+)::before\s*\{\s*content:\s*"\\([0-9a-fA-F]+)"\s*;?\s*\}/g;

let mdiTotal = 0;
let mdiKept = 0;
const mdiCodePoints = new Set();
const knownMdi = new Set();
{
  let out = "";
  let cursor = 0;

  for (const m of mdiCss.matchAll(MDI_ICON_RULE)) {
    out += mdiCss.slice(cursor, m.index);
    mdiTotal++;
    knownMdi.add(m[1]);
    if (usedMdi.has(m[1])) {
      out += m[0];
      mdiKept++;
      const codePoint = Number.parseInt(m[2], 16);
      if (Number.isFinite(codePoint)) {
        mdiCodePoints.add(codePoint);
      }
    }
    cursor = m.index + m[0].length;
  }

  out += mdiCss.slice(cursor);
  mdiCss = out;
}

// 源码里写了字体包中不存在的图标时，构建仍然会成功，但运行时只会显示
// 空白方框。这里显式告警，避免再出现 mdi-chart-radar 这种拼写。
const MDI_TOOL_CLASS_RE =
  /^mdi-(?:18px|24px|36px|48px|dark|light|spin|pulse|set|rotate-|flip-)/;
const unknownMdi = [...usedMdi]
  .filter((name) => !knownMdi.has(name) && !MDI_TOOL_CLASS_RE.test(name))
  .sort();

if (unknownMdi.length > 0) {
  console.warn(
    `WARNING: 以下 mdi 图标在 @mdi/font 中不存在，运行时会是空白：${unknownMdi.join(", ")}`,
  );
}

// Strip non-woff2 font formats, keep only woff2
mdiCss = mdiCss.replace(/@font-face\s*\{[\s\S]*?\}/, (match) => {
  const woff2 = match.match(/url\([^)]*?\.woff2[^)]*\)\s*format\s*\([^)]*\)/);
  const family = match.match(/font-family\s*:\s*([^;]+);/);
  const fam = family ? family[1].trim() : '"Material Design Icons"';
  const url = woff2
    ? woff2[0]
    : 'url("../fonts/materialdesignicons-webfont.woff2") format("woff2")';
  return (
    "@font-face {\n  font-family: " +
    fam +
    ";\n  src: " +
    url +
    ";\n  font-weight: normal;\n  font-style: normal;\n}"
  );
});
writeFileSync(mdiDest, mdiCss);

const mdiPct = ((1 - mdiKept / mdiTotal) * 100).toFixed(1);
console.log(
  `Copied ${mdiFile} (woff2 only, kept ${mdiKept}/${mdiTotal} icons, dropped ${mdiPct}%, ` +
    `${usedMdi.size} referenced in ${mdiScannedFiles} files, ${mode}) -> ${mdiDest}`,
);

// Material Design Icons Fonts (woff2 only)
const mdiFontsSrc = resolve(root, "node_modules/@mdi/font/fonts");
if (existsSync(mdiFontsSrc)) {
  if (!existsSync(destFonts)) mkdirSync(destFonts, { recursive: true });
  // Remove old non-woff2 mdi font files
  for (const file of readdirSync(destFonts)) {
    if (
      file.startsWith("materialdesignicons-webfont.") &&
      extname(file) !== ".woff2"
    ) {
      rmSync(resolve(destFonts, file), { force: true });
    }
  }
  // 只把用到的图标字形打进 woff2。全量字体约 400KB，而界面实际只用
  // 100 多个图标；subset-font 使用 harfbuzz 的 wasm 实现，跨平台且不依赖 Python。
  const fontName = "materialdesignicons-webfont.woff2";
  const fontSrc = resolve(mdiFontsSrc, fontName);
  const fontDest = resolve(destFonts, fontName);
  const codePoints = [...mdiCodePoints].sort((a, b) => a - b);

  if (existsSync(fontSrc) && codePoints.length > 0) {
    try {
      const subset = await subsetFont(
        readFileSync(fontSrc),
        String.fromCodePoint(...codePoints),
        { targetFormat: "woff2" },
      );
      writeFileSync(fontDest, subset);
      console.log(
        `Subset ${fontName}: ${codePoints.length} icons -> ${destFonts}`,
      );
    } catch (error) {
      console.warn(
        `WARNING: 字体子集化失败，回退为完整 woff2：${error.message}`,
      );
      copyFileSync(fontSrc, fontDest);
      console.log(`Copied .woff2 from @mdi/font/fonts -> ${destFonts}`);
    }
  } else {
    // 没有解析到图标码点时保持可用性优先，直接复制完整字体。
    for (const file of readdirSync(mdiFontsSrc)) {
      if (extname(file) === ".woff2") {
        copyFileSync(resolve(mdiFontsSrc, file), resolve(destFonts, file));
      }
    }
    console.log(`Copied .woff2 from @mdi/font/fonts -> ${destFonts}`);
  }
}
