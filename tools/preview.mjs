// @ts-check
// `pnpm preview` 的入口：按模式重新生成 vendor + 业务代码，再启动静态预览服务器。
//
// 之前 preview 固定使用 dev 构建，和 `make` 的生产版本可能不一致。这里支持
// `--prod` 切换，并确保 Vue / Vuetify / Shiki / CSS 也使用同一模式，避免
// 预览看到的是「生产业务代码 + 开发 vendor」的混合结果。
//
// 用法：
//   pnpm preview                 # 开发构建预览（默认）
//   pnpm preview --prod          # 生产构建预览
//   pnpm preview --prod --port 9000
//   pnpm preview --host 0.0.0.0 --port 9000
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, startPreviewServer } from "./preview-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * @param {string[]} argv
 */
function parsePreviewArgs(argv) {
  /** @type {"dev" | "prod"} */
  let mode = "dev";
  /** @type {string[]} */
  const serverArgs = [];
  let help = false;

  for (const arg of argv) {
    if (arg === "--prod" || arg === "--production") {
      mode = "prod";
    } else if (arg === "--dev") {
      mode = "dev";
    } else if (arg === "--help" || arg === "-h") {
      help = true;
    } else {
      serverArgs.push(arg);
    }
  }

  return { mode, serverArgs, help };
}

/**
 * @param {string} script
 * @param {string[]} [args]
 */
function run(script, args = []) {
  execFileSync(process.execPath, [path.join(root, "tools", script), ...args], {
    cwd: root,
    stdio: "inherit",
  });
}

const { mode, serverArgs, help } = parsePreviewArgs(process.argv.slice(2));

if (help) {
  console.log(`用法: pnpm preview [--prod] [--port <端口>] [--host <地址>]

--prod    使用生产构建预览（默认 dev）
--port    预览服务器端口，默认 8080
--host    监听地址，默认 127.0.0.1（0.0.0.0 允许局域网访问）`);
  process.exit(0);
}

const modeArgs = mode === "dev" ? ["dev"] : [];

run("ensure-cheat-artifacts.mjs");
// 与 Makefile 的 ui-vendor 保持一致：vendor 也按当前模式重新生成。
run("build-shiki.mjs", modeArgs);
run("copy-vue.mjs", modeArgs);
run("build-vuetify.mjs", modeArgs);
run("copy-vendor-assets.mjs", modeArgs);
run("build-cheat.mjs", modeArgs);

console.log(
  `[preview] 使用${mode === "prod" ? "生产" : "开发"}构建（vendor + 业务代码）`,
);

await startPreviewServer(parseArgs(serverArgs));
