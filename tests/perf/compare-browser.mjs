// 真实浏览器里的优化前后点击性能对比。
//
// 会在临时 git worktree 中构建优化前版本，分别启动 preview + 无头 Chromium，
// 用 tests/perf/browser.mjs 测量真实点击面板到下一帧绘制的耗时和 DOM 节点数。

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  cleanupWorktree,
  gitOutput,
  prepareBaselineWorktree,
} from "./baseline-worktree.mjs";
import { padDisplay, truncateDisplay } from "./format.mjs";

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
      console.log(`用法: node tests/perf/compare-browser.mjs [选项]

选项:
  --baseline=<git-ref>  对比的优化前提交，默认 ${DEFAULT_BASELINE}
  --filter=<文本>       只运行匹配的面板用例
  --json                输出 JSON

环境变量:
  CHROME_PATH           指定 Chromium / Chrome 可执行文件
  PERF_SAMPLES          每个面板采样轮数，默认 5`);
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  return args;
}

function git(args) {
  return gitOutput(repoRoot, args);
}

function runBrowser(cwd, filter) {
  const args = ["tests/perf/browser.mjs", "--json"];

  if (filter) {
    args.push(`--filter=${filter}`);
  }

  const result = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 20 * 1024 * 1024,
    env: process.env,
  });
  const output = result.stdout || "";
  const start = output.indexOf("{");
  const end = output.lastIndexOf("}");

  if (start < 0 || end < start) {
    const detail = [output, result.stderr].filter(Boolean).join("\n");
    throw new Error(
      `运行 ${cwd} 的浏览器性能用例失败:\n${detail || result.error}`,
    );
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
    `${padDisplay("面板", 38)} ${padDisplay("点击→下一帧(前)", 17, "right")} ${padDisplay("点击→下一帧(后)", 17, "right")} ${padDisplay("加速", 8, "right")}  ${padDisplay("DOM(前 → 后)", 17)}`,
  );
  log("-".repeat(104));

  for (const current of currentResults) {
    const baseline = baselineById.get(current.id);
    const title = padDisplay(truncateDisplay(current.title, 34), 38);

    if (
      !baseline ||
      typeof baseline.frameMs !== "number" ||
      typeof current.frameMs !== "number" ||
      !baseline.id
    ) {
      rows.push({
        id: current.id,
        title: current.title,
        baselineFrameMs: null,
        currentFrameMs: current.frameMs ?? null,
        baselineRenderMs: null,
        currentRenderMs: current.renderMs ?? null,
        baselineDomNodes: null,
        currentDomNodes: current.domNodes ?? null,
        speedup: null,
        currentStatus: current.status,
        status: "failed",
        error: baseline ? baseline.error : "优化前版本缺少该用例",
      });
      log(`${title} ${padDisplay("FAILED", 17, "right")}`);
      continue;
    }

    const speedup = baseline.frameMs / current.frameMs;
    const currentFailed = current.status !== "passed";

    rows.push({
      id: current.id,
      title: current.title,
      baselineFrameMs: baseline.frameMs,
      currentFrameMs: current.frameMs,
      baselineRenderMs: baseline.renderMs,
      currentRenderMs: current.renderMs,
      baselineDomNodes: baseline.domNodes,
      currentDomNodes: current.domNodes,
      speedup: Number(speedup.toFixed(2)),
      currentStatus: current.status,
      status: currentFailed ? "failed" : "passed",
      error: current.error || null,
    });
    log(
      `${title} ${padDisplay(`${baseline.frameMs.toFixed(1)} ms`, 17, "right")} ${padDisplay(
        `${current.frameMs.toFixed(1)} ms`,
        17,
        "right",
      )} ${padDisplay(`x${speedup.toFixed(1)}`, 8, "right")}  ${padDisplay(
        `${baseline.domNodes} → ${current.domNodes}`,
        17,
      )}${currentFailed ? " FAIL" : ""}`,
    );
  }

  log("");
  log("点击→下一帧包含 Vue 渲染、样式布局和浏览器绘制；DOM 为面板内节点数。");

  return rows;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const baselineCommit = git(["rev-parse", "--short", args.baseline]);
  let baselineDir = null;

  try {
    if (!args.json) {
      console.log("正在运行真实浏览器优化前后对比...\n");
    }

    baselineDir = prepareBaselineWorktree(repoRoot, args.baseline, {
      buildMode: "prod",
      copyFiles: ["tests/perf/browser.mjs"],
    });

    const currentResults = runBrowser(repoRoot, args.filter);
    const baselineResults = runBrowser(baselineDir, args.filter);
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
