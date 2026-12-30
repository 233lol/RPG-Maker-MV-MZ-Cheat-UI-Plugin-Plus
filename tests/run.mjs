import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  NwGame,
  backupCheatSettings,
  backupSaveGlobals,
  detectGameType,
  installCheat,
  resolveNwExecutable,
} from "./lib/nw.mjs";
import { createRunner } from "./lib/runner.mjs";
import { installTestApi } from "./specs/helpers.mjs";
import { registerCore } from "./specs/core.mjs";
import { registerRealGame } from "./specs/real-game.mjs";
import { registerGameplay } from "./specs/gameplay.mjs";
import { registerGlobalVariable } from "./specs/global-variable.mjs";
import { registerShortcutPanel } from "./specs/shortcut-panel.mjs";
import { registerStability } from "./specs/stability.mjs";
import { registerSaveBackup } from "./specs/save-backup.mjs";
import { registerActorEditor } from "./specs/actor-editor.mjs";
import { registerSettingsLocale } from "./specs/settings-locale.mjs";
import { registerInputGuard } from "./specs/input-guard.mjs";
import { registerMapEvent } from "./specs/map-event.mjs";
import { registerFeatureTools } from "./specs/feature-tools.mjs";
import { registerDatabaseEditor } from "./specs/database-editor.mjs";
import { registerMessageLog } from "./specs/message-log.mjs";
import { registerEventAnalyzer } from "./specs/event-analyzer.mjs";
import { registerNewFeatures } from "./specs/new-features.mjs";
import { registerSnapshot } from "./specs/snapshot.mjs";
import { registerSaveSlots } from "./specs/save-slots.mjs";
import { registerSaveRecall } from "./specs/save-recall.mjs";
import { registerWatcherPanel } from "./specs/watcher.mjs";
import { registerTroopPanel } from "./specs/troop-panel.mjs";
import { registerCrossWindow } from "./specs/cross-window.mjs";
import { registerTouch } from "./specs/touch.mjs";
import { registerPackaging } from "./specs/packaging.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

function parseArgs(argv) {
  const args = {
    mode: "all",
    skipPackaging: false,
    nwPath: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "mv" || arg === "mz" || arg === "all") {
      args.mode = arg;
    } else if (arg === "--skip-packaging") {
      args.skipPackaging = true;
    } else if (arg === "--nw") {
      args.nwPath = argv[++i];
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  return args;
}

function printHelp() {
  console.log(`用法: node tests/run.mjs [mv|mz|all] [选项]

选项:
  --skip-packaging   不运行压缩包结构测试
  --nw <path>        指定 nw.js 可执行文件（默认自动查找 nwjs-sdk）
  --help             显示帮助

环境变量:
  NWJS_PATH          nw.js 可执行文件路径（与 --nw 等价）
  NW_TEST_GPU=1      使用真实 GPU（默认使用 SwiftShader 软件 WebGL）
  NWJS_ARGS          额外传给 nw.js 的参数
  NW_TEST_KEEP_PROFILE=1  测试结束后保留临时用户目录`);
}

function reexecUnderXvfbIfNeeded() {
  if (process.platform !== "linux") return false;
  if (process.env.DISPLAY || process.env.WAYLAND_DISPLAY) return false;
  if (process.env.NW_TEST_XVFB === "1") return false;

  const result = spawnSync(
    "xvfb-run",
    [
      "-a",
      process.execPath,
      fileURLToPath(import.meta.url),
      ...process.argv.slice(2),
    ],
    {
      stdio: "inherit",
      env: { ...process.env, NW_TEST_XVFB: "1" },
    },
  );

  if (result.error) {
    if (result.error.code === "ENOENT") {
      console.error(
        "当前 Linux 环境没有显示服务器，也没有找到 xvfb-run。\n" +
          "请安装 xvfb（例如 sudo apt-get install -y xvfb），或在有显示的环境运行。",
      );
      process.exit(1);
    }

    throw result.error;
  }

  process.exit(result.status === null ? 1 : result.status);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  // 无显示器的 Linux 上 NW.js 无法创建窗口；自动用 xvfb-run 重新执行自身。
  reexecUnderXvfbIfNeeded();

  const nwPath = args.nwPath || resolveNwExecutable();

  console.log(`nw.js: ${nwPath}`);

  const gameDirs = [];

  for (const type of ["mv", "mz"]) {
    if (args.mode !== "all" && args.mode !== type) continue;

    const gameDir = path.join(repoRoot, type);

    try {
      const detected = detectGameType(gameDir);
      if (detected !== type) {
        throw new Error(`目录 ${type} 实际检测为 ${detected}`);
      }
      gameDirs.push({ type, gameDir });
    } catch (error) {
      console.error(
        `跳过 ${type}: ${error.message}\n` +
          `请把用于测试的游戏放到 ${gameDir}（MV 需要 www/index.html，MZ 需要 index.html）`,
      );
    }
  }

  if (gameDirs.length === 0) {
    console.error("没有可测试的游戏目录。");
    process.exit(1);
  }

  let totalPassed = 0;
  let totalFailed = 0;

  for (const { type, gameDir } of gameDirs) {
    console.log(`\n准备测试 ${type.toUpperCase()}: ${gameDir}`);

    installCheat(repoRoot, gameDir, type);
    const settingsBackup = backupCheatSettings(gameDir, type);
    const globalsBackup = backupSaveGlobals(gameDir, type);
    const game = new NwGame({ repoRoot, gameDir, type, nwPath });
    const runner = createRunner(`${type.toUpperCase()} 无头测试`);
    const state = {};

    try {
      await game.start();
      await game.evaluate(installTestApi);
      await game.waitFor(
        () => window.__cheatTest && window.__cheatTest.main(),
        {
          timeout: 10000,
          label: "测试 API 安装",
        },
      );

      // 界面默认语言会跟随系统 navigator.language；e2e 断言以简体中文为基准，
      // 在英文环境的 CI 上统一固定成 zh-CN，并持久化给后续打开的独立窗口。
      await game.evaluate(async () => {
        const strings = await import(
          new URL("cheat/init/setup.js", document.baseURI).href
        );

        if (strings.getLocale() === "zh-CN") {
          return;
        }

        try {
          const localeService = await import(
            new URL("cheat/js/LocaleService.js", document.baseURI).href
          );
          localeService.saveLocale("zh-CN");
        } catch (error) {
          // 生产 bundle 没有独立 LocaleService 文件时忽略，仅切换当前窗口
        }

        await strings.setLocale("zh-CN");
        await new Promise((resolve) => setTimeout(resolve, 100));
      });

      registerCore({ test: runner.test, page: game, type, state });
      registerRealGame({ test: runner.test, page: game, type, state });
      registerGameplay({ test: runner.test, page: game, type, state });
      registerGlobalVariable({ test: runner.test, page: game, type, state });
      registerShortcutPanel({ test: runner.test, page: game, type, state });
      registerStability({ test: runner.test, page: game, type, state });
      registerSaveBackup({ test: runner.test, page: game, type, state });
      registerActorEditor({ test: runner.test, page: game, type, state });
      registerSettingsLocale({ test: runner.test, page: game, type, state });
      registerInputGuard({ test: runner.test, page: game, type, state });
      registerMapEvent({ test: runner.test, page: game, type, state });
      registerFeatureTools({ test: runner.test, page: game, type, state });
      registerDatabaseEditor({ test: runner.test, page: game, type, state });
      registerMessageLog({ test: runner.test, page: game, type, state });
      registerEventAnalyzer({ test: runner.test, page: game, type, state });
      registerNewFeatures({ test: runner.test, page: game, type, state });
      registerSnapshot({ test: runner.test, page: game, type, state });
      registerSaveSlots({ test: runner.test, page: game, type, state });
      registerSaveRecall({ test: runner.test, page: game, type, state });
      registerWatcherPanel({ test: runner.test, page: game, type, state });
      registerTroopPanel({ test: runner.test, page: game, type, state });
      registerCrossWindow({ test: runner.test, page: game, type, state });
      // 触屏用例会切换 CDP 触摸模拟，放在最后，避免影响前面的键鼠用例。
      registerTouch({ test: runner.test, page: game, type, state });

      runner.test("整个 e2e 过程没有作弊脚本异常", async () => {
        const errors = game.getCheatErrors();

        if (errors.length > 0) {
          throw new Error(`作弊脚本产生异常:\n${errors.join("\n")}`);
        }
      });

      const result = await runner.run();
      totalPassed += result.passed;
      totalFailed += result.failed;

      const errors = game.getPageErrors();

      if (errors.exceptions.length > 0) {
        console.log("\n页面未捕获异常（供排查）:");
        for (const exception of errors.exceptions) {
          console.log(`  - ${String(exception).split(/\r?\n/)[0]}`);
        }
      }

      if (errors.consoleErrors.length > 0) {
        console.log("\n页面 console.error（供排查）:");
        for (const error of errors.consoleErrors.slice(0, 10)) {
          console.log(`  - ${String(error).split(/\r?\n/)[0]}`);
        }
      }
    } catch (error) {
      totalFailed += 1;
      console.error(`\n[FAIL] ${type.toUpperCase()} 启动 / 运行失败`);
      console.error(error && error.stack ? error.stack : String(error));

      const errors = game.getPageErrors();

      if (errors.exceptions.length > 0) {
        console.error("\n页面未捕获异常:");
        for (const exception of errors.exceptions) {
          console.error(String(exception));
        }
      }

      if (errors.consoleErrors.length > 0) {
        console.error("\n页面 console.error:");
        for (const error of errors.consoleErrors.slice(0, 20)) {
          console.error(String(error));
        }
      }

      if (errors.output.length > 0) {
        console.error("\nnw.js 输出（最后 40 行）:");
        console.error(errors.output.slice(-40).join("\n"));
      }
    } finally {
      await game.close();
      settingsBackup.restore();
      globalsBackup.restore();
    }
  }

  if (!args.skipPackaging) {
    const runner = createRunner("压缩包结构测试");

    registerPackaging({ test: runner.test, repoRoot });

    const result = await runner.run();
    totalPassed += result.passed;
    totalFailed += result.failed;
  }

  console.log(
    `\n=== 总计: ${totalPassed} 通过, ${totalFailed} 失败, ${totalPassed + totalFailed} 项 ===`,
  );

  process.exit(totalFailed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
