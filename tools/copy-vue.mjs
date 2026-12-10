import { copyFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(__dirname, "..");

// 组件模板全部由 @vue/compiler-sfc 在构建期编译成 render 函数，因此使用
// runtime-only 构建（不含模板编译器，体积更小）。
// 排查问题时可执行 `pnpm run vendor:vue:dev` 换成开发构建，
// 以获得组件告警与 Vue Devtools 支持。
const useDev = process.argv[2] === "dev";
const file = useDev
  ? "vue.runtime.esm-browser.js"
  : "vue.runtime.esm-browser.prod.js";
const src = resolve(projectRoot, "node_modules/vue/dist", file);
const dest = resolve(projectRoot, "cheat-engine/www/cheat/libs/vue.js");

copyFileSync(src, dest);
console.log(`Copied ${file} -> ${dest}`);
