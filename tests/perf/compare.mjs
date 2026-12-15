// 对比优化前后性能：在当前工作区和一个临时 git worktree 中分别运行
// compare-cases.mjs，输出单次操作中位数与加速倍数。
//
// 用法：
//   node tests/perf/compare.mjs
//   node tests/perf/compare.mjs --baseline=4e71ddd^
//   node tests/perf/compare.mjs --filter=troop
//   node tests/perf/compare.mjs --json

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const DEFAULT_BASELINE = "4e71ddd^";

function parseArgs(argv) {
  const args = {
    baseline: DEFAULT_BASELINE,
    filter: "",
    json: false,
  };

  for (const arg of argv) {
    if (arg === "--json") {
      args.json = true;
    } else if (arg.startsWith("--baseline=")) {
      args.baseline = arg.slice("--baseline=".length);
    } else if (arg.startsWith("--filter=")) {
      args.filter = arg.slice("--filter=".length);
    } else if (arg === "--help" || arg === "-h") {
      console.log(`用法: node tests/perf/compare.mjs [选项]

选项:
  --baseline=<git-ref>  对比的优化前提交，默认 ${DEFAULT_BASELINE}
  --filter=<文本>       只运行匹配的用例
  --json                输出 JSON

环境变量:
  PERF_SAMPLES          每个用例采样轮数，默认 15`);
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  return args;
}

function git(args, cwd = repoRoot) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function runCompareCases(cwd, filter) {
  const args = ["tests/perf/compare-cases.mjs", "--json"];

  if (filter) {
    args.push(`--filter=${filter}`);
  }

  let output;

  try {
    output = execFileSync(process.execPath, args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 20 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
      env: process.env,
    });
  } catch (error) {
    const detail = [error.stdout, error.stderr].filter(Boolean).join("\n");
    throw new Error(`运行 ${cwd} 的性能用例失败:\n${detail || error.message}`, {
      cause: error,
    });
  }

  const start = output.indexOf("{");
  const end = output.lastIndexOf("}");

  if (start < 0 || end < start) {
    throw new Error(`性能用例没有输出 JSON:\n${output}`);
  }

  return JSON.parse(output.slice(start, end + 1)).results;
}

function copyIfMissing(source, target) {
  if (existsSync(target) || !existsSync(source)) {
    return;
  }

  mkdirSync(path.dirname(target), { recursive: true });
  cpSync(source, target);
}

function prepareBaselineWorktree(ref) {
  const target = path.join(
    os.tmpdir(),
    `cheat-perf-baseline-${process.pid}-${Date.now()}`,
  );

  git(["worktree", "add", "--detach", target, ref]);

  try {
    const modulesSource = path.join(repoRoot, "node_modules");
    const modulesTarget = path.join(target, "node_modules");

    if (existsSync(modulesSource)) {
      symlinkSync(
        modulesSource,
        modulesTarget,
        process.platform === "win32" ? "junction" : "dir",
      );
    }

    const cheatRoot = path.join(repoRoot, "cheat-engine", "www", "cheat");
    const baselineCheatRoot = path.join(target, "cheat-engine", "www", "cheat");

    // 构建产物 / vendor 文件在 git 里被忽略，复制当前仓库已经生成的版本。
    const libsSource = path.join(cheatRoot, "libs");
    const libsTarget = path.join(baselineCheatRoot, "libs");

    if (existsSync(libsSource)) {
      cpSync(libsSource, libsTarget, { recursive: true, force: true });
    }

    for (const [relativeSource, relativeTarget] of [
      ["cheat-engine/src/version.ts", "cheat-engine/src/version.ts"],
      [
        "cheat-engine/www/cheat/css/vuetify.css",
        "cheat-engine/www/cheat/css/vuetify.css",
      ],
      [
        "cheat-engine/www/cheat/css/materialdesignicons.css",
        "cheat-engine/www/cheat/css/materialdesignicons.css",
      ],
      [
        "cheat-engine/www/cheat/fonts/materialdesignicons-webfont.woff2",
        "cheat-engine/www/cheat/fonts/materialdesignicons-webfont.woff2",
      ],
    ]) {
      copyIfMissing(
        path.join(repoRoot, relativeSource),
        path.join(target, relativeTarget),
      );
    }

    try {
      execFileSync(process.execPath, ["tools/build-cheat.mjs", "test"], {
        cwd: target,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch (error) {
      const detail = [error.stdout, error.stderr].filter(Boolean).join("\n");
      throw new Error(`构建优化前版本失败:\n${detail || error.message}`, {
        cause: error,
      });
    }

    const perfTarget = path.join(target, "tests", "perf");

    mkdirSync(perfTarget, { recursive: true });
    cpSync(
      path.join(repoRoot, "tests", "perf", "compare-cases.mjs"),
      path.join(perfTarget, "compare-cases.mjs"),
    );
  } catch (error) {
    cleanupWorktree(target);
    throw error;
  }

  return target;
}

function cleanupWorktree(target) {
  try {
    git(["worktree", "remove", "--force", target]);
  } catch (error) {
    try {
      rmSync(target, { recursive: true, force: true });
      git(["worktree", "prune"]);
    } catch (cleanupError) {
      // 清理失败不覆盖原始错误
    }
  }
}

function formatMs(value) {
  if (value >= 10) return `${value.toFixed(2)} ms`;
  if (value >= 1) return `${value.toFixed(3)} ms`;
  if (value >= 0.001) return `${value.toFixed(4)} ms`;
  return `${(value * 1000).toFixed(2)} µs`;
}

function charDisplayWidth(char) {
  const code = char.codePointAt(0);

  if (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  ) {
    return 2;
  }

  return 1;
}

function displayWidth(text) {
  let width = 0;

  for (const char of text) {
    width += charDisplayWidth(char);
  }

  return width;
}

function padDisplay(text, width, align = "left") {
  const padding = " ".repeat(Math.max(0, width - displayWidth(text)));

  return align === "right" ? `${padding}${text}` : `${text}${padding}`;
}

function truncateDisplay(text, maxWidth) {
  if (displayWidth(text) <= maxWidth) {
    return text;
  }

  let result = "";
  let width = 0;

  for (const char of text) {
    const next = charDisplayWidth(char);

    if (width + next > maxWidth - 1) break;

    result += char;
    width += next;
  }

  return `${result}…`;
}

function printTable(baselineResults, currentResults, baselineRef, silent) {
  const baselineById = new Map(
    baselineResults.map((result) => [result.id, result]),
  );
  const rows = [];
  const log = (...values) => {
    if (!silent) console.log(...values);
  };

  log(
    `优化前提交: ${baselineRef} (${git(["rev-parse", "--short", baselineRef])})`,
  );
  log(`当前提交:   ${git(["rev-parse", "--short", "HEAD"])}`);
  log("");
  log(
    `${padDisplay("用例", 44)} ${padDisplay("优化前", 11, "right")} ${padDisplay(
      "优化后",
      11,
      "right",
    )} ${padDisplay("加速", 9, "right")}`,
  );
  log("-".repeat(80));

  for (const current of currentResults) {
    const baseline = baselineById.get(current.id);
    const title = truncateDisplay(current.title, 40);
    const prefix = padDisplay(title, 44);

    if (!baseline || baseline.status !== "passed") {
      rows.push({
        id: current.id,
        title: current.title,
        baselineMs: null,
        currentMs: current.medianMs ?? null,
        speedup: null,
        status: "failed",
        error: baseline && baseline.error,
      });
      log(
        `${prefix} ${padDisplay("FAILED", 11, "right")} ${padDisplay(
          formatMs(current.medianMs || 0),
          11,
          "right",
        )} ${padDisplay("-", 9, "right")}`,
      );
      continue;
    }

    if (current.status !== "passed") {
      rows.push({
        id: current.id,
        title: current.title,
        baselineMs: baseline.medianMs,
        currentMs: null,
        speedup: null,
        status: "failed",
        error: current.error,
      });
      log(
        `${prefix} ${padDisplay(
          formatMs(baseline.medianMs),
          11,
          "right",
        )} ${padDisplay("FAILED", 11, "right")} ${padDisplay("-", 9, "right")}`,
      );
      continue;
    }

    const speedup = baseline.medianMs / current.medianMs;

    rows.push({
      id: current.id,
      title: current.title,
      baselineMs: baseline.medianMs,
      currentMs: current.medianMs,
      speedup: Number(speedup.toFixed(2)),
      status: "passed",
      error: null,
    });
    log(
      `${prefix} ${padDisplay(
        formatMs(baseline.medianMs),
        11,
        "right",
      )} ${padDisplay(
        formatMs(current.medianMs),
        11,
        "right",
      )} ${padDisplay(`x${speedup.toFixed(1)}`, 9, "right")}`,
    );
  }

  log("");
  log("数值为单次操作中位数；加速倍数 = 优化前耗时 / 优化后耗时。");

  return rows;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baselineCommit = git(["rev-parse", "--short", args.baseline]);
  let baselineDir = null;

  try {
    baselineDir = prepareBaselineWorktree(args.baseline);

    if (!args.json) {
      console.log("正在运行优化后与优化前的对比基准...\n");
    }

    const currentResults = runCompareCases(repoRoot, args.filter);
    const baselineResults = runCompareCases(baselineDir, args.filter);
    const rows = printTable(
      baselineResults,
      currentResults,
      args.baseline,
      args.json,
    );

    if (args.json) {
      console.log(
        JSON.stringify(
          {
            baseline: baselineCommit,
            current: git(["rev-parse", "--short", "HEAD"]),
            results: rows,
          },
          null,
          2,
        ),
      );
    }

    if (rows.some((row) => row.status !== "passed")) {
      process.exitCode = 1;
    }
  } finally {
    if (baselineDir) {
      cleanupWorktree(baselineDir);
    }
  }
}

await main();
