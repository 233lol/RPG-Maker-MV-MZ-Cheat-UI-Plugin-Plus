// @ts-check
// Build the standalone Go installer:
//   1. pack the production cheat/ build into installer/assets/payload.zip,
//   2. embed it via go:embed and compile the binary.
//
// Usage:
//   node tools/build-installer.mjs                       # build for this platform
//   node tools/build-installer.mjs --test                # generate payload + go test
//   node tools/build-installer.mjs --all                 # Windows/Linux/macOS (amd64 + arm64)
//   node tools/build-installer.mjs --target windows      # cross-compile Windows
//   node tools/build-installer.mjs --targets linux/amd64,darwin/arm64
//   node tools/build-installer.mjs --target linux --arch arm64 --out cheat-installer-linux-arm64
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { zipSync } from "fflate";
import { collectDirEntries } from "./pack-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const installerDir = path.join(root, "installer");
const payloadPath = path.join(installerDir, "assets", "payload.zip");
const cheatDir = path.join(root, "cheat-engine", "www", "cheat");
const args = process.argv.slice(2);

const REQUIRED_ARTIFACTS = [
  "init/import.js",
  "init/setup.js",
  "chunks/shared.js",
  "libs/vue.js",
  "libs/vuetify.js",
  "css/main.css",
  "css/vuetify.css",
  "css/materialdesignicons.css",
];

// Desktop targets for RPG Maker MV/MZ games. CGO is disabled, so these are
// static binaries that do not need a toolchain on the target machine.
const ALL_TARGETS = [
  { goos: "windows", goarch: "amd64" },
  { goos: "windows", goarch: "arm64" },
  { goos: "linux", goarch: "amd64" },
  { goos: "linux", goarch: "arm64" },
  { goos: "darwin", goarch: "amd64" },
  { goos: "darwin", goarch: "arm64" },
];

/** @param {string} name */
function option(name) {
  const index = args.indexOf(name);

  return index >= 0 ? args[index + 1] : undefined;
}

/** @param {string} message */
function fail(message) {
  console.error(`[installer] ${message}`);
  process.exit(1);
}

function ensureCheatBuild() {
  const missing = REQUIRED_ARTIFACTS.filter(
    (file) => !existsSync(path.join(cheatDir, file)),
  );

  if (missing.length > 0) {
    fail(
      "缺少生产版构建产物，请先运行 `pnpm i && make`（或 `pnpm run build:installer`）：\n" +
        missing.map((file) => `  - cheat-engine/www/cheat/${file}`).join("\n"),
    );
  }
}

function readVersion() {
  const versionFile = path.join(root, "cheat-engine", "src", "version.ts");
  let version = "dev";
  let commit = "unknown";

  if (existsSync(versionFile)) {
    const text = readFileSync(versionFile, "utf8");
    version = /RPGSEMVER\s*=\s*"([^"]+)"/.exec(text)?.[1] ?? version;
    commit = /RPGVERSION\s*=\s*"([^"]+)"/.exec(text)?.[1] ?? commit;
  }

  return { version, commit };
}

function buildPayload() {
  const entries = collectDirEntries(cheatDir, "cheat/");

  mkdirSync(path.dirname(payloadPath), { recursive: true });
  writeFileSync(payloadPath, zipSync(entries, { level: 9 }));
  console.log(
    `[installer] payload: ${Object.keys(entries).length} files, ` +
      `${(statSync(payloadPath).size / 1024).toFixed(1)} KiB`,
  );
}

/** @param {string[]} goArgs @param {Record<string, string>} env */
function runGo(goArgs, env = {}) {
  try {
    execFileSync("go", goArgs, {
      cwd: installerDir,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT") {
      fail("找不到 go 命令，请安装 Go 1.22+ 后重试。");
    }

    throw error;
  }
}

function hostTarget() {
  let goos = process.env.GOOS;
  let goarch = process.env.GOARCH;

  if (!goos) {
    goos =
      process.platform === "win32"
        ? "windows"
        : process.platform === "darwin"
          ? "darwin"
          : process.platform;
  }

  if (!goarch) {
    goarch =
      process.arch === "x64"
        ? "amd64"
        : process.arch === "ia32"
          ? "386"
          : process.arch;
  }

  return { goos, goarch };
}

/** @param {string} value */
function parseTargets(value) {
  return value.split(",").map((part) => {
    const [goos, goarch, extra] = part.trim().split("/");

    if (!goos || !goarch || extra) {
      fail(`非法目标 "${part}"，格式应为 os/arch（例如 linux/arm64）`);
    }

    return { goos, goarch };
  });
}

function selectTargets() {
  if (args.includes("--all")) {
    return { targets: ALL_TARGETS.slice(), named: true };
  }

  const list = option("--targets");

  if (list) {
    return { targets: parseTargets(list), named: true };
  }

  const host = hostTarget();

  return {
    targets: [
      {
        goos: option("--target") || host.goos,
        goarch: option("--arch") || host.goarch,
      },
    ],
    named: false,
  };
}

/**
 * @param {{ goos: string, goarch: string }} target
 * @param {boolean} named
 */
function outputPath(target, named) {
  const explicit = option("--out");

  if (explicit) {
    return path.resolve(root, explicit);
  }

  const extension = target.goos === "windows" ? ".exe" : "";
  const name = named
    ? `cheat-installer-${target.goos}-${target.goarch}${extension}`
    : `cheat-installer${extension}`;

  return path.join(root, name);
}

ensureCheatBuild();
buildPayload();

if (args.includes("--test")) {
  runGo(["test", "./..."]);
  console.log("[installer] go test passed");
  process.exit(0);
}

const { version, commit } = readVersion();
const { targets, named } = selectTargets();

if (option("--out") && targets.length > 1) {
  fail("--out 只能用于单个目标；多目标请使用默认文件名");
}

const uniqueTargets = [];
const seen = new Set();

for (const target of targets) {
  const key = `${target.goos}/${target.goarch}`;
  if (!seen.has(key)) {
    seen.add(key);
    uniqueTargets.push(target);
  }
}

const ldflags = `-s -w -X main.version=${version} -X main.commit=${commit}`;

for (const target of uniqueTargets) {
  const outPath = outputPath(target, named);

  runGo(["build", "-trimpath", "-ldflags", ldflags, "-o", outPath, "."], {
    GOOS: target.goos,
    GOARCH: target.goarch,
    CGO_ENABLED: "0",
  });
  console.log(
    `[installer] built ${path.relative(root, outPath)} ` +
      `(${(statSync(outPath).size / 1024 / 1024).toFixed(1)} MiB, ` +
      `${target.goos}/${target.goarch})`,
  );
}

if (uniqueTargets.length > 1) {
  console.log(`[installer] built ${uniqueTargets.length} targets`);
}
