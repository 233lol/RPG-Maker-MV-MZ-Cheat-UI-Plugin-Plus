// 轻量确定性模糊测试工具：不依赖第三方库，失败时固定 seed + 迭代号可复现。
//
// 用法：
//   runFuzz({ name, check, gen: (rng) => input });
// 默认迭代次数 / seed 可用环境变量 FUZZ_ITERS / FUZZ_SEED 覆盖。
import fs from "node:fs";
import path from "node:path";

export const DEFAULT_FUZZ_SEED = 0x5eed1234;
export const DEFAULT_FUZZ_ITERATIONS = 250;
const FAILURE_DIR = path.resolve(".cache/fuzz-failures");

function parseSeed(value) {
  if (value === undefined || value === null || value === "") {
    return DEFAULT_FUZZ_SEED;
  }

  const parsed =
    typeof value === "number"
      ? value
      : /^0x[0-9a-f]+$/i.test(String(value))
        ? Number.parseInt(String(value), 16)
        : Number(value);

  return Number.isFinite(parsed) && parsed !== 0
    ? parsed >>> 0
    : DEFAULT_FUZZ_SEED;
}

function parseIterations(value, fallback) {
  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function fuzzSeed(override) {
  return parseSeed(override ?? process.env.FUZZ_SEED);
}

export function fuzzIterations(fallback = DEFAULT_FUZZ_ITERATIONS, override) {
  return parseIterations(override ?? process.env.FUZZ_ITERS, fallback);
}

// mulberry32：32 位状态、速度快、跨平台结果一致。
export function createRng(seed = DEFAULT_FUZZ_SEED) {
  let state = parseSeed(seed);

  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    uint32: () => Math.floor(next() * 0x100000000) >>> 0,
    bool: (probability = 0.5) => next() < probability,
    int(min, max) {
      const low = Math.ceil(Math.min(min, max));
      const high = Math.floor(Math.max(min, max));
      return low + Math.floor(next() * (high - low + 1));
    },
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
  };
}

function safeSerialize(value, seen = new WeakSet(), depth = 0) {
  if (depth > 8) {
    return "[max-depth]";
  }

  if (value === undefined) {
    return { $type: "undefined" };
  }

  if (typeof value === "number") {
    if (Number.isNaN(value)) {
      return { $type: "NaN" };
    }
    if (value === Infinity) {
      return { $type: "Infinity" };
    }
    if (value === -Infinity) {
      return { $type: "-Infinity" };
    }
    if (Object.is(value, -0)) {
      return { $type: "-0" };
    }
    return value;
  }

  if (typeof value === "bigint") {
    return { $type: "bigint", value: value.toString() };
  }

  if (
    typeof value === "string" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return value;
  }

  if (typeof value === "object") {
    if (seen.has(value)) {
      return "[circular]";
    }
    seen.add(value);

    try {
      if (Array.isArray(value)) {
        return value.map((item) => safeSerialize(item, seen, depth + 1));
      }

      const result = {};

      for (const key of Object.keys(value)) {
        Object.defineProperty(result, key, {
          value: safeSerialize(value[key], seen, depth + 1),
          enumerable: true,
          configurable: true,
          writable: true,
        });
      }

      return result;
    } finally {
      seen.delete(value);
    }
  }

  return { $type: typeof value, value: String(value) };
}

function writeFailureRecord(record) {
  try {
    fs.mkdirSync(FAILURE_DIR, { recursive: true });
    const fileName = `${record.slug}-${record.seed}-${record.iteration}.json`;
    const filePath = path.join(FAILURE_DIR, fileName);
    fs.writeFileSync(filePath, JSON.stringify(record, null, 2) + "\n");
    return filePath;
  } catch (error) {
    return null;
  }
}

function slugify(name) {
  return (
    String(name)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "case"
  );
}

/**
 * 用同一个种子多次生成输入并执行断言。失败时抛出带复现信息的错误，
 * 并把最小复现记录写到 .cache/fuzz-failures/。
 */
export function runFuzz({
  name,
  seed = fuzzSeed(),
  iterations = fuzzIterations(),
  gen,
  check,
}) {
  const resolvedSeed = parseSeed(seed);
  const resolvedIterations = parseIterations(
    iterations,
    DEFAULT_FUZZ_ITERATIONS,
  );
  const rng = createRng(resolvedSeed);

  for (let iteration = 0; iteration < resolvedIterations; iteration++) {
    const input = gen(rng, iteration);

    try {
      check(input, { rng, iteration, seed: resolvedSeed });
    } catch (error) {
      const message = error && error.message ? error.message : String(error);
      const serialized = safeSerialize(input);
      const record = {
        name,
        slug: slugify(name),
        seed: resolvedSeed,
        iteration,
        iterations: resolvedIterations,
        input: serialized,
        error: message,
        stack: error && error.stack ? String(error.stack) : "",
      };
      const saved = writeFailureRecord(record);
      const inputText = JSON.stringify(serialized);
      const clipped =
        inputText.length > 8000 ? inputText.slice(0, 8000) + "…" : inputText;

      const details =
        `${name} failed at seed=${resolvedSeed} iteration=${iteration}\n` +
        `input: ${clipped}\n` +
        `repro: FUZZ_SEED=${resolvedSeed} FUZZ_ITERS=${iteration + 1} pnpm run test:fuzz\n` +
        (saved ? `saved: ${saved}\n` : "") +
        `cause: ${message}`;

      const wrapped = new Error(details, { cause: error });
      wrapped.stack =
        details + "\n" + (error && error.stack ? error.stack : "");
      throw wrapped;
    }
  }
}

/* ------------------------------------------------------------------ 生成器 */

const PLAIN_CHARS =
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const CONTROL_CHARS = [
  "\x00",
  "\x01",
  "\x08",
  "\x0b",
  "\x1b",
  "\n",
  "\r",
  "\t",
  "\x7f",
  "\u2028",
  "\u2029",
];
const EVIL_TOKENS = [
  "\\",
  "\\\\",
  "\\V[1]",
  "\\V[0]",
  "\\V[999999999999999999999]",
  "\\N[2]",
  "\\N<Bob>",
  "\\P[1]",
  "\\C[0]",
  "\\C[31]",
  "\\C[-1]",
  "\\I[5]",
  "\\AF[2]",
  "\\PF[1]",
  "\\FS[1]",
  "\\G",
  "\\$",
  "\\!",
  "\\|",
  "\\^",
  "\\.",
  "\\<",
  "\\>",
  "\\{",
  "\\}",
  "\\ActorName[2]",
  "\\Var[1]",
  "\\PartyName[1]",
  "\\Currency",
  "\\Face[Custom,3]",
  "\\Icon[7]",
  "\\ItemName[1]",
  "\\SkillName[1]",
  "\\StateName[1]",
  "\\EnemyName[1]",
  "\\TroopName[1]",
  "\\Class[1]",
  "[icon 12]",
  "[icon 0]",
  "[icon 999999999]",
  "\x1bV[1]",
  "\x1bN[2]",
  "\x1bI[3]",
  "\x1b}Harold\x1b{",
  "\x1b>",
  "\x1b<",
  "\x1bC[1]",
  "\x1bV[0]",
  "\x1bN<Speaker>",
  "\\N<",
  "\\V[",
  "\\C[",
];
const UNICODE_CHARS = [
  "你",
  "好",
  "😀",
  "é",
  "ß",
  "Ω",
  "\u0301",
  "\ud800",
  "\udfff",
  "\u200b",
];
const DANGEROUS_KEYS = [
  "__proto__",
  "constructor",
  "prototype",
  "",
  "0",
  "1",
  "kind",
  "version",
  "data",
];

export function genString(rng, { maxLength = 48, evil = true } = {}) {
  const limit = Math.max(0, maxLength);
  const chunks = [];
  let length = 0;
  const pieces = rng.int(0, 6);

  for (let i = 0; i < pieces && length < limit; i++) {
    const mode = rng.int(0, 9);
    let chunk = "";

    if (evil && mode <= 2) {
      chunk = rng.pick(EVIL_TOKENS);
      if (chunk.includes("{")) {
        chunk = chunk.replace("{", "Harold");
      }
    } else if (mode === 3) {
      chunk = rng.pick(CONTROL_CHARS);
    } else if (mode === 4) {
      chunk = rng.pick(UNICODE_CHARS);
    } else if (mode === 5) {
      chunk = " ".repeat(rng.int(1, 4));
    } else {
      const count = rng.int(1, 12);
      for (let j = 0; j < count; j++) {
        chunk += rng.pick(PLAIN_CHARS);
      }
    }

    chunks.push(chunk.slice(0, limit - length));
    length += chunks[chunks.length - 1].length;
  }

  return chunks.join("");
}

function genNumber(rng) {
  const picks = [
    () => rng.int(-10, 1000),
    () => rng.int(-1000000, 1000000),
    () => (rng.next() - 0.5) * 1000,
    () => (rng.bool() ? -1 : 1) * (10 ** rng.int(0, 12) + rng.next()),
    () => 0,
    () => -0,
  ];

  return rng.pick(picks)();
}

function genKey(rng) {
  if (rng.bool(0.2)) {
    return rng.pick(DANGEROUS_KEYS);
  }

  return rng.bool(0.6)
    ? genString(rng, { maxLength: 16 })
    : `k${rng.int(0, 9)}`;
}

function assignKey(target, key, value) {
  if (key === "__proto__" || key === "constructor" || key === "prototype") {
    Object.defineProperty(target, key, {
      value,
      enumerable: true,
      configurable: true,
      writable: true,
    });
  } else {
    target[key] = value;
  }
}

export function genJsonValue(rng, options = {}) {
  const { maxDepth = 3, extras = false, depth = 0 } = options;

  if (depth >= maxDepth || rng.bool(depth === 0 ? 0.25 : 0.45)) {
    const choices = [
      () => null,
      () => rng.bool(),
      () => genNumber(rng),
      () => genString(rng),
    ];

    if (extras) {
      choices.push(
        () => undefined,
        () => NaN,
        () => Infinity,
        () => -Infinity,
        () => BigInt(rng.int(0, 255)),
      );
    }

    return rng.pick(choices)();
  }

  if (rng.bool(0.4)) {
    const length = rng.int(0, 6);
    const array = [];

    for (let i = 0; i < length; i++) {
      array.push(genJsonValue(rng, { ...options, depth: depth + 1 }));
    }

    return array;
  }

  const object = {};
  const count = rng.int(0, 6);

  for (let i = 0; i < count; i++) {
    assignKey(
      object,
      genKey(rng),
      genJsonValue(rng, { ...options, depth: depth + 1 }),
    );
  }

  return object;
}

const EVENT_CODES = [
  0, 101, 102, 111, 112, 117, 121, 122, 123, 230, 301, 401, 402, 403, 404, 405,
  408, 411, 412, 413, 601, 602, 603, 604, 9999,
];

function genEventParameters(rng) {
  const parameterCount = rng.int(0, 4);
  const parameters = [];

  for (let i = 0; i < parameterCount; i++) {
    const mode = rng.int(0, 5);

    if (mode === 0) {
      parameters.push(genString(rng, { maxLength: 24 }));
    } else if (mode === 1) {
      parameters.push(rng.int(-10, 100));
    } else if (mode === 2) {
      const choices = [];
      const count = rng.int(0, 4);

      for (let j = 0; j < count; j++) {
        choices.push(genString(rng, { maxLength: 16 }));
      }

      parameters.push(choices);
    } else if (mode === 3) {
      parameters.push(rng.bool());
    } else if (mode === 4) {
      parameters.push(null);
    } else {
      parameters.push(genJsonValue(rng, { maxDepth: 2 }));
    }
  }

  return parameters;
}

export function genCommandList(rng, { maxLength = 40 } = {}) {
  const length = rng.int(0, Math.max(0, maxLength));
  const list = [];
  let indent = 0;

  for (let i = 0; i < length; i++) {
    if (rng.bool(0.03)) {
      list.push(null);
      continue;
    }

    const code = rng.bool(0.75) ? rng.pick(EVENT_CODES) : rng.int(-5, 700);

    if (rng.bool(0.55)) {
      indent = Math.max(0, indent + rng.int(-1, 1));
    } else if (rng.bool(0.05)) {
      indent = rng.int(0, 300);
    }

    list.push({
      code,
      indent,
      parameters: genEventParameters(rng),
    });
  }

  return list;
}
