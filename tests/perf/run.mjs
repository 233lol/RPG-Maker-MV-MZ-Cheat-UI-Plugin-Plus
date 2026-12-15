// 运行纯 JS 逻辑性能基准用例（不含 Vue / Vuetify 渲染与 DOM 布局）。
// 真实浏览器点击面板的耗时见 tests/perf/browser.mjs。
//
// 用法：
//   node tests/perf/run.mjs
//   node tests/perf/run.mjs --filter=search
//   node tests/perf/run.mjs --json
//
// 预算默认按单次操作耗时判断，可用 PERF_BUDGET_SCALE=1.5 放宽
// （例如在很慢的 CI 机器上），或用 PERF_SAMPLES=9 增加采样轮数。

import { perfCases } from "./cases.mjs";

const DEFAULT_BUDGET_SCALE = 1;
const DEFAULT_SAMPLES = 7;

function parseArgs(argv) {
  const args = { json: false, filter: "" };

  for (const arg of argv) {
    if (arg === "--json") {
      args.json = true;
    } else if (arg.startsWith("--filter=")) {
      args.filter = arg.slice("--filter=".length).toLowerCase();
    } else if (arg === "--help" || arg === "-h") {
      console.log(`用法: node tests/perf/run.mjs [选项]

选项:
  --filter=<文本>  只运行 id / 标题包含该文本的用例
  --json           以 JSON 输出结果
  --help           显示帮助

环境变量:
  PERF_BUDGET_SCALE  预算倍率，默认 1
  PERF_SAMPLES       采样轮数，默认 ${DEFAULT_SAMPLES}`);
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  return args;
}

function positiveNumber(value, fallback) {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function measure(caseDef, ctx, samples) {
  const iterations = Math.max(1, Number(caseDef.iterations) || 1);
  const durations = [];
  let lastResult;

  for (let sample = 0; sample < samples; sample++) {
    const startedAt = process.hrtime.bigint();

    for (let index = 0; index < iterations; index++) {
      lastResult = caseDef.run(ctx);
    }

    const elapsedNs = Number(process.hrtime.bigint() - startedAt);

    durations.push(elapsedNs / 1_000_000 / iterations);
  }

  const sorted = durations.slice().sort((left, right) => left - right);
  const median = sorted[Math.floor(sorted.length / 2)];
  const p95 =
    sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1)];
  const max = sorted[sorted.length - 1];

  return { lastResult, median, p95, max };
}

function formatMs(value) {
  if (value >= 10) return `${value.toFixed(2)} ms`;
  if (value >= 1) return `${value.toFixed(3)} ms`;
  if (value >= 0.001) return `${value.toFixed(4)} ms`;
  return `${(value * 1000).toFixed(2)} µs`;
}

function formatOps(value) {
  if (value >= 1000) return `${Math.round(value).toLocaleString("en-US")}/s`;
  if (value >= 1) return `${value.toFixed(1)}/s`;
  return `${(value * 1000).toFixed(0)}/ms`;
}

async function runCase(caseDef, options) {
  const { samples, budgetScale } = options;
  const startedAt = Date.now();
  let ctx = null;
  let result = {
    id: caseDef.id,
    title: caseDef.title,
    iterations: Math.max(1, Number(caseDef.iterations) || 1),
    budgetMs: caseDef.budgetMs,
    status: "failed",
  };

  try {
    ctx = await caseDef.setup();

    for (let index = 0; index < 2; index++) {
      caseDef.run(ctx);
    }

    const verifyResult = caseDef.run(ctx);

    if (typeof caseDef.verify === "function") {
      caseDef.verify(verifyResult, ctx);
    }

    const measured = measure(caseDef, ctx, samples);
    const median = measured.median;
    const budget = caseDef.budgetMs * budgetScale;
    const passed = median <= budget;

    result = {
      ...result,
      status: passed ? "passed" : "failed",
      medianMs: Number(median.toFixed(6)),
      p95Ms: Number(measured.p95.toFixed(6)),
      maxMs: Number(measured.max.toFixed(6)),
      budgetMs: Number(budget.toFixed(6)),
      opsPerSecond: Math.round(1000 / median),
      error: passed
        ? null
        : `median ${formatMs(median)} exceeds budget ${formatMs(budget)}`,
    };
  } catch (error) {
    result.error = error && error.stack ? error.stack : String(error);
  } finally {
    if (ctx && typeof caseDef.teardown === "function") {
      try {
        await caseDef.teardown(ctx);
      } catch (error) {
        if (!result.error) {
          result.error = `teardown failed: ${
            error && error.stack ? error.stack : String(error)
          }`;
        }
        result.status = "failed";
      }
    }
  }

  result.durationMs = Date.now() - startedAt;

  return result;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const budgetScale = positiveNumber(
    process.env.PERF_BUDGET_SCALE,
    DEFAULT_BUDGET_SCALE,
  );
  const samples = Math.max(
    1,
    Math.floor(positiveNumber(process.env.PERF_SAMPLES, DEFAULT_SAMPLES)),
  );
  const cases = perfCases.filter((caseDef) => {
    if (!args.filter) return true;

    return `${caseDef.id} ${caseDef.title}`.toLowerCase().includes(args.filter);
  });

  if (cases.length === 0) {
    console.error(`没有匹配的性能用例: ${args.filter}`);
    process.exit(1);
  }

  if (!args.json) {
    console.log(
      `性能基准：${cases.length} 个用例，${samples} 轮采样，预算倍率 ${budgetScale}`,
    );
    console.log("Node:", process.version);
    console.log("");
  }

  const results = [];

  for (const caseDef of cases) {
    const result = await runCase(caseDef, { samples, budgetScale });

    results.push(result);

    if (!args.json) {
      const mark = result.status === "passed" ? "PASS" : "FAIL";
      const speed = result.opsPerSecond ? formatOps(result.opsPerSecond) : "-";
      const median = result.medianMs ? formatMs(result.medianMs) : "-";
      const budget = result.budgetMs ? formatMs(result.budgetMs) : "-";

      console.log(`[${mark}] ${caseDef.title} (${caseDef.id})`);
      console.log(
        `       单次 ${median}  预算 ${budget}  吞吐 ${speed}  p95 ${
          result.p95Ms ? formatMs(result.p95Ms) : "-"
        }  倍数 x${caseDef.iterations}`,
      );

      if (result.error) {
        console.log(`       ${result.error.split("\n")[0]}`);
      }
    }
  }

  const failed = results.filter((result) => result.status !== "passed");

  if (args.json) {
    console.log(
      JSON.stringify(
        {
          node: process.version,
          samples,
          budgetScale,
          total: results.length,
          passed: results.length - failed.length,
          failed: failed.length,
          results,
        },
        null,
        2,
      ),
    );
  } else {
    console.log("");
    console.log(
      `结果：${results.length - failed.length}/${results.length} 通过` +
        (failed.length > 0
          ? `，失败：${failed.map((result) => result.id).join(", ")}`
          : ""),
    );
  }

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

await main();
