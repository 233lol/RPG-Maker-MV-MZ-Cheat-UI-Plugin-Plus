// 对比优化前后性能：在当前工作区和一个临时 git worktree 中分别运行
// compare-cases.mjs，输出单次操作中位数与加速倍数。
//
// 用法：
//   node tests/perf/compare.mjs
//   node tests/perf/compare.mjs --baseline=4e71ddd^
//   node tests/perf/compare.mjs --filter=troop
//   node tests/perf/compare.mjs --json

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanupWorktree,
  gitOutput,
  prepareBaselineWorktree,
} from "./baseline-worktree.mjs";
import { formatMs, padDisplay, truncateDisplay } from "./format.mjs";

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
  return gitOutput(cwd, args);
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
    baselineDir = prepareBaselineWorktree(repoRoot, args.baseline, {
      buildMode: "test",
      copyFiles: ["tests/perf/compare-cases.mjs"],
    });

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
      cleanupWorktree(repoRoot, baselineDir);
    }
  }
}

await main();
