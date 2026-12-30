// @ts-check
// 下载并准备仓库根目录的无头 e2e 测试游戏：
//   mv/www/  <- yancharkin/game_jams 的 GameDev: The Beginning（固定 commit，稀疏检出）
//   mz/      <- J10Official/Hitori 的 itch-build-2026-10-21 发布包（校验 SHA-256）
//
// 下载物会缓存到 .cache/test-games/，本地后续运行直接复用；已准备好的 mv/ mz/
// 也会跳过。CI 每次都是全新工作目录，因此会重新下载。
//
// 用法：
//   node tools/fetch-test-games.mjs [all|mv|mz]
//   node tools/fetch-test-games.mjs mv --mv hp-bar     # 更小的 HP Bar 冒烟游戏
//   HTTPS_PROXY=http://127.0.0.1:7890 node tools/fetch-test-games.mjs
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  cpSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);

const MV_REPOSITORY = "https://github.com/yancharkin/game_jams.git";
const MV_COMMIT = "a3c3ec739071ca285045025f9b619d17877a7193";
const MV_GAMES = {
  gamedev: {
    label: "GameDev: The Beginning",
    directory: "[igmc_2017]_gamedev_the_beginning",
  },
  "hp-bar": {
    label: "HP Bar",
    directory: "[ld_40]_hp_bar",
  },
};

const MZ_GAME = {
  label: "Hitori",
  url: "https://github.com/J10Official/Hitori/releases/download/itch-build-2026-10-21/Hitori.zip",
  fileName: "Hitori-itch-build-2026-10-21.zip",
  sha256: "b41b10969a61795b085f94213e3efde48cd368ca19a4c5bfc130b8a2c92c7397",
};

const MARKER = ".test-game-source.json";

function parseArgs(argv) {
  const options = {
    target: "all",
    mvVariant: process.env.TEST_GAME_MV || "gamedev",
    cache:
      process.env.TEST_GAME_CACHE || path.join(root, ".cache", "test-games"),
    proxy: null,
    force: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "all" || arg === "mv" || arg === "mz") {
      options.target = arg;
    } else if (arg === "--mv") {
      options.mvVariant = argv[++i];
    } else if (arg === "--cache") {
      options.cache = argv[++i];
    } else if (arg === "--proxy") {
      options.proxy = argv[++i];
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  if (!MV_GAMES[options.mvVariant]) {
    throw new Error(
      `未知 MV 测试游戏 "${options.mvVariant}"，可选: ${Object.keys(MV_GAMES).join(", ")}`,
    );
  }

  return options;
}

function printHelp() {
  console.log(`用法: node tools/fetch-test-games.mjs [all|mv|mz] [选项]

选项:
  --mv <gamedev|hp-bar>  选择 MV 测试游戏（默认 gamedev；HP Bar 更小，适合冒烟）
  --cache <dir>          下载缓存目录（默认 .cache/test-games）
  --proxy <url>          HTTP(S) 代理，例如 http://127.0.0.1:7890
  --force                忽略已有缓存 / 已准备好的游戏目录，重新下载并覆盖
  --help                 显示帮助

环境变量:
  TEST_GAME_MV           等价于 --mv
  TEST_GAME_CACHE        等价于 --cache
  TEST_GAME_PROXY        代理地址（也支持 HTTPS_PROXY / HTTP_PROXY / ALL_PROXY）`);
}

function resolveProxy(cliProxy) {
  const value =
    cliProxy ||
    process.env.TEST_GAME_PROXY ||
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy ||
    process.env.ALL_PROXY ||
    process.env.all_proxy;

  if (!value) return null;

  const url = new URL(value);

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`不支持的代理协议: ${url.protocol}`);
  }

  return url;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function proxyAuthHeader(proxy) {
  if (!proxy.username) return null;

  const credentials = `${decodeURIComponent(proxy.username)}:${decodeURIComponent(proxy.password)}`;
  return `Basic ${Buffer.from(credentials).toString("base64")}`;
}

/**
 * 发起一次 GET 请求；设置代理时对 HTTPS 目标使用 CONNECT 隧道。
 * @param {string} targetUrl
 * @param {URL | null} proxy
 * @returns {Promise<import("node:http").IncomingMessage>}
 */
function requestUrl(targetUrl, proxy) {
  const url = new URL(targetUrl);
  const headers = {
    Host: url.host,
    "User-Agent": "rpg-maker-cheat-test-games/1.0",
    Accept: "*/*",
  };

  if (proxy && url.protocol === "https:") {
    return new Promise((resolve, reject) => {
      const proxyHeaders = { Host: `${url.hostname}:${url.port || 443}` };
      const auth = proxyAuthHeader(proxy);
      if (auth) proxyHeaders["Proxy-Authorization"] = auth;

      const connect = http.request({
        host: proxy.hostname,
        port: proxy.port || 80,
        method: "CONNECT",
        path: `${url.hostname}:${url.port || 443}`,
        headers: proxyHeaders,
      });

      connect.once("connect", (response, socket, head) => {
        if (response.statusCode !== 200) {
          socket.destroy();
          reject(
            new Error(`代理 CONNECT 失败: HTTP ${response.statusCode ?? "?"}`),
          );
          return;
        }

        if (head.length > 0) socket.unshift(head);

        const request = https.request(
          {
            hostname: url.hostname,
            port: url.port || 443,
            path: `${url.pathname}${url.search}`,
            method: "GET",
            headers,
            createConnection: () =>
              tls.connect({
                socket,
                servername: url.hostname,
              }),
            agent: false,
          },
          resolve,
        );

        request.once("error", reject);
        request.end();
      });

      connect.once("error", reject);
      connect.end();
    });
  }

  if (proxy) {
    return new Promise((resolve, reject) => {
      const request = http.request(
        {
          host: proxy.hostname,
          port: proxy.port || 80,
          method: "GET",
          path: targetUrl,
          headers,
        },
        resolve,
      );

      request.once("error", reject);
      request.end();
    });
  }

  const client = url.protocol === "https:" ? https : http;

  return new Promise((resolve, reject) => {
    const request = client.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers,
      },
      resolve,
    );

    request.once("error", reject);
    request.end();
  });
}

async function sha256File(filePath) {
  const hash = createHash("sha256");
  await pipeline(
    createReadStream(filePath),
    new Transform({
      transform(chunk, encoding, callback) {
        hash.update(chunk);
        callback();
      },
    }),
  );
  return hash.digest("hex");
}

/**
 * 优先用系统 curl 下载（对本地 HTTP 代理支持成熟、速度快）；找不到 curl
 * 时返回 false，由下面的纯 Node 实现兜底。
 * @param {string} url
 * @param {string} dest
 * @param {URL | null} proxy
 * @returns {boolean}
 */
function downloadWithCurl(url, dest, proxy) {
  const curlArgs = [
    "-fL",
    "--silent",
    "--show-error",
    "--retry",
    "3",
    "--retry-delay",
    "2",
    "--connect-timeout",
    "30",
    "-o",
    dest,
  ];

  if (proxy) {
    curlArgs.push("--proxy", proxy.href);
  }

  curlArgs.push(url);
  const result = spawnSync("curl", curlArgs, {
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
  });

  if (result.error) {
    if (/** @type {NodeJS.ErrnoException} */ (result.error).code === "ENOENT") {
      return false;
    }

    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(
      `curl 下载失败（exit ${result.status}）: ${(result.stderr || "").trim()}`,
    );
  }

  return true;
}

/**
 * 下载文件到 dest，跟随重定向并校验 SHA-256。
 * @param {string} url
 * @param {string} dest
 * @param {{ proxy: URL | null, expectedSha256?: string, label: string }} options
 */
async function downloadFile(url, dest, { proxy, expectedSha256, label }) {
  mkdirSync(path.dirname(dest), { recursive: true });

  const tempPath = `${dest}.tmp-${process.pid}`;
  const attempts = 3;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const startedAt = Date.now();

      if (!downloadWithCurl(url, tempPath, proxy)) {
        let currentUrl = url;

        for (let redirects = 0; ; redirects++) {
          if (redirects > 10) throw new Error("下载重定向次数过多");

          const response = await requestUrl(currentUrl, proxy);
          const status = response.statusCode || 0;

          if ([301, 302, 303, 307, 308].includes(status)) {
            const location = response.headers.location;
            response.resume();

            if (!location) throw new Error(`重定向缺少 Location: ${status}`);
            currentUrl = new URL(location, currentUrl).href;
            continue;
          }

          if (status !== 200) {
            response.resume();
            throw new Error(`HTTP ${status}`);
          }

          const total = Number.parseInt(
            String(response.headers["content-length"] || "0"),
            10,
          );
          let received = 0;
          let lastReport = 0;

          const progress = new Transform({
            transform(chunk, encoding, callback) {
              received += chunk.length;
              const now = Date.now();

              if (now - lastReport >= 3000) {
                lastReport = now;
                const elapsed = (now - startedAt) / 1000;
                const speed = received / elapsed / 1024 / 1024;
                const amount =
                  total > 0
                    ? `${((received / total) * 100).toFixed(1)}%`
                    : `${(received / 1024 / 1024).toFixed(1)} MiB`;
                console.log(
                  `[games] 下载 ${label}: ${amount} (${speed.toFixed(1)} MiB/s)`,
                );
              }

              callback(null, chunk);
            },
          });

          await pipeline(response, progress, createWriteStream(tempPath));
          break;
        }
      }

      if (expectedSha256) {
        const actual = await sha256File(tempPath);

        if (actual !== expectedSha256) {
          throw new Error(
            `SHA-256 不匹配: 期望 ${expectedSha256}，实际 ${actual}`,
          );
        }
      }

      rmSync(dest, { force: true });
      renameSync(tempPath, dest);
      const size = statSync(dest).size;
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
      console.log(
        `[games] 下载完成: ${label} (${(size / 1024 / 1024).toFixed(1)} MiB, ${elapsed}s)`,
      );
      return;
    } catch (error) {
      rmSync(tempPath, { force: true });

      if (attempt === attempts) throw error;

      console.warn(
        `[games] 下载 ${label} 失败（${attempt}/${attempts}）: ${error instanceof Error ? error.message : String(error)}，重试...`,
      );
      await sleep(1000 * attempt);
    }
  }
}

function readJson(filePath) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    return null;
  }
}

function writeJson(filePath, value) {
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function writeMarker(gameDir, source) {
  writeJson(path.join(gameDir, MARKER), source);
}

function readMarker(gameDir) {
  return readJson(path.join(gameDir, MARKER));
}

function runGit(gitArgs, cwd, env) {
  const result = spawnSync("git", gitArgs, {
    cwd,
    env,
    encoding: "utf8",
    stdio: ["ignore", "ignore", "pipe"],
  });

  if (result.error) throw result.error;

  if (result.status !== 0) {
    throw new Error(
      `git ${gitArgs.join(" ")} 失败（exit ${result.status}）:\n${result.stderr || ""}`,
    );
  }
}

async function withRetries(label, fn) {
  const attempts = 3;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt === attempts) throw error;

      console.warn(
        `[games] ${label} 失败（${attempt}/${attempts}）: ${error instanceof Error ? error.message : String(error)}，重试...`,
      );
      await sleep(1000 * attempt);
    }
  }
}

function gitEnvironment(proxy) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: "0" };

  if (!proxy) return env;

  const value = proxy.href;

  for (const key of [
    "https_proxy",
    "http_proxy",
    "HTTPS_PROXY",
    "HTTP_PROXY",
  ]) {
    env[key] = value;
  }

  return env;
}

function cacheForMv(cacheDir, variant) {
  return path.join(cacheDir, `mv-${variant}`);
}

function metadataForMv(cacheDir, variant) {
  return path.join(cacheDir, `mv-${variant}.json`);
}

function mvCacheValid(cacheDir, variant, game) {
  const cache = cacheForMv(cacheDir, variant);
  const metadata = readJson(metadataForMv(cacheDir, variant));

  return (
    metadata &&
    metadata.commit === MV_COMMIT &&
    metadata.directory === game.directory &&
    existsSync(path.join(cache, "index.html")) &&
    existsSync(path.join(cache, "js")) &&
    existsSync(path.join(cache, "data"))
  );
}

async function cacheMvGame(cacheDir, variant, proxy) {
  const game = MV_GAMES[variant];
  const cache = cacheForMv(cacheDir, variant);
  const temp = path.join(
    cacheDir,
    `.tmp-mv-${variant}-${process.pid}-${Date.now()}`,
  );
  const env = gitEnvironment(proxy);

  try {
    await withRetries(`稀疏检出 ${game.label}`, async () => {
      rmSync(temp, { recursive: true, force: true });
      mkdirSync(temp, { recursive: true });

      runGit(["init", "-q"], temp, env);
      runGit(["remote", "add", "origin", MV_REPOSITORY], temp, env);
      runGit(
        ["fetch", "--depth=1", "--filter=blob:none", "origin", MV_COMMIT],
        temp,
        env,
      );
      runGit(["sparse-checkout", "init", "--cone"], temp, env);
      runGit(
        ["sparse-checkout", "set", "--skip-checks", game.directory],
        temp,
        env,
      );
      runGit(
        ["-c", "advice.detachedHead=false", "checkout", "FETCH_HEAD"],
        temp,
        env,
      );
    });

    const source = path.join(temp, game.directory);

    if (
      !existsSync(path.join(source, "index.html")) ||
      !existsSync(path.join(source, "js")) ||
      !existsSync(path.join(source, "data"))
    ) {
      throw new Error(`稀疏检出结果不完整: ${source}`);
    }

    rmSync(path.join(source, ".git"), { recursive: true, force: true });
    rmSync(cache, { recursive: true, force: true });
    renameSync(source, cache);
    writeJson(metadataForMv(cacheDir, variant), {
      repository: MV_REPOSITORY,
      commit: MV_COMMIT,
      directory: game.directory,
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }

  return cache;
}

function safeArchivePath(destDir, entryName) {
  const normalized = entryName.replace(/\\/g, "/");
  const target = path.resolve(destDir, normalized);
  const resolvedDest = path.resolve(destDir);

  if (
    target !== resolvedDest &&
    !target.startsWith(`${resolvedDest}${path.sep}`)
  ) {
    throw new Error(`压缩包包含非法路径: ${entryName}`);
  }

  return target;
}

async function extractZip(zipPath, destDir) {
  const { Unzip, UnzipInflate } = await import("fflate");
  const unzip = new Unzip();

  unzip.register(UnzipInflate);
  rmSync(destDir, { recursive: true, force: true });
  mkdirSync(destDir, { recursive: true });

  const state = { error: null, fd: null };

  unzip.onfile = (file) => {
    try {
      const name = file.name.replace(/\\/g, "/");

      if (name.endsWith("/")) {
        mkdirSync(safeArchivePath(destDir, name), { recursive: true });
        file.ondata = () => {};
        file.start();
        return;
      }

      const target = safeArchivePath(destDir, name);
      mkdirSync(path.dirname(target), { recursive: true });
      const fd = openSync(target, "w");
      state.fd = fd;

      file.ondata = (error, chunk, final) => {
        if (error) {
          state.error = error;
          closeSync(fd);
          state.fd = null;
          return;
        }

        if (chunk && chunk.length > 0) writeSync(fd, chunk);

        if (final) {
          closeSync(fd);
          state.fd = null;
        }
      };

      file.start();
    } catch (error) {
      state.error = error instanceof Error ? error : new Error(String(error));
    }
  };

  for await (const chunk of createReadStream(zipPath)) {
    if (state.error) throw state.error;
    unzip.push(chunk, false);
  }

  unzip.push(new Uint8Array(0), true);

  if (state.fd !== null) {
    closeSync(state.fd);
    state.fd = null;
  }

  if (state.error) throw state.error;
}

function findMzWebRoot(extractDir) {
  const candidates = [];

  function visit(dir, depth) {
    if (depth > 4) return;

    if (
      existsSync(path.join(dir, "index.html")) &&
      existsSync(path.join(dir, "js")) &&
      existsSync(path.join(dir, "data"))
    ) {
      candidates.push({ dir, depth });
    }

    let entries;

    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      return;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name === "node_modules") continue;
      if (entry.name.startsWith(".")) continue;
      visit(path.join(dir, entry.name), depth + 1);
    }
  }

  visit(extractDir, 0);
  candidates.sort((a, b) => a.depth - b.depth);
  return candidates[0]?.dir ?? null;
}

const metadataForMz = (cacheDir) => path.join(cacheDir, "mz-hitori.json");
const extractForMz = (cacheDir) => path.join(cacheDir, "mz-hitori");

function mzCacheValid(cacheDir) {
  const cache = extractForMz(cacheDir);
  const metadata = readJson(metadataForMz(cacheDir));

  return (
    metadata &&
    metadata.sha256 === MZ_GAME.sha256 &&
    existsSync(path.join(cache, "index.html")) &&
    existsSync(path.join(cache, "js")) &&
    existsSync(path.join(cache, "data"))
  );
}

async function cacheMzGame(cacheDir, proxy, force) {
  const zipPath = path.join(cacheDir, MZ_GAME.fileName);
  let zipReady = false;

  if (!force && existsSync(zipPath)) {
    const cachedHash = await sha256File(zipPath);

    if (cachedHash === MZ_GAME.sha256) {
      zipReady = true;
      console.log(`[games] 复用缓存压缩包: ${path.relative(root, zipPath)}`);
    } else {
      console.warn(
        `[games] 缓存压缩包 SHA-256 不匹配，重新下载: ${path.relative(root, zipPath)}`,
      );
    }
  }

  if (!zipReady) {
    console.log(`[games] 下载 ${MZ_GAME.label} ...`);
    await downloadFile(MZ_GAME.url, zipPath, {
      proxy,
      expectedSha256: MZ_GAME.sha256,
      label: MZ_GAME.label,
    });
  }

  const cache = extractForMz(cacheDir);

  if (!force && mzCacheValid(cacheDir)) {
    console.log(`[games] 复用缓存目录: ${path.relative(root, cache)}`);
    return cache;
  }

  console.log(`[games] 解压 ${MZ_GAME.label} ...`);
  const temp = path.join(cacheDir, `.tmp-mz-${process.pid}-${Date.now()}`);

  try {
    await extractZip(zipPath, temp);
    const webRoot = findMzWebRoot(temp);

    if (!webRoot) {
      throw new Error("压缩包里找不到 MZ 网页根目录（含 index.html/js/data）");
    }

    const moved = path.join(cacheDir, `.mz-root-${process.pid}-${Date.now()}`);
    rmSync(moved, { recursive: true, force: true });
    renameSync(webRoot, moved);
    rmSync(cache, { recursive: true, force: true });
    renameSync(moved, cache);
    writeJson(metadataForMz(cacheDir), {
      url: MZ_GAME.url,
      fileName: MZ_GAME.fileName,
      sha256: MZ_GAME.sha256,
    });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }

  return cache;
}

function installMvGame(cacheDir, variant, options) {
  const game = MV_GAMES[variant];
  const targetRoot = path.join(root, "mv");
  const targetWeb = path.join(targetRoot, "www");
  const marker = readMarker(targetRoot);
  const valid =
    existsSync(path.join(targetWeb, "index.html")) &&
    existsSync(path.join(targetRoot, "package.json"));

  if (valid && !options.force) {
    if (!marker || marker.variant === variant) {
      console.log(
        `[games] 复用已存在的 ${path.relative(root, targetWeb)}/` +
          (marker && marker.variant ? `（${game.label}）` : ""),
      );
      return;
    }
  }

  const cache = cacheForMv(cacheDir, variant);
  const innerPackage = readJson(path.join(cache, "package.json")) || {};
  const innerWindow =
    innerPackage.window && typeof innerPackage.window === "object"
      ? { ...innerPackage.window }
      : {};

  delete innerWindow.icon;

  rmSync(targetRoot, { recursive: true, force: true });
  mkdirSync(targetWeb, { recursive: true });
  cpSync(cache, targetWeb, { recursive: true });
  // 仓库里的 GameDev 是纯 HTML5 目录（package.json 在 www/ 内），而
  // 无头测试用根目录 package.json 启动 NW.js 并临时写 show: false。
  writeJson(path.join(targetRoot, "package.json"), {
    name: `${variant}-mv-test-game`,
    main: "www/index.html",
    window: { ...innerWindow, show: false },
  });
  writeMarker(targetRoot, {
    engine: "mv",
    variant,
    label: game.label,
    repository: MV_REPOSITORY,
    commit: MV_COMMIT,
    directory: game.directory,
  });
  console.log(
    `[games] 已准备 MV 测试游戏 → ${path.relative(root, targetWeb)}/`,
  );
}

function installMzGame(cacheDir, options) {
  const target = path.join(root, "mz");
  const marker = readMarker(target);
  const valid = existsSync(path.join(target, "index.html"));

  if (valid && !options.force) {
    if (!marker || marker.variant === "hitori") {
      console.log(
        `[games] 复用已存在的 ${path.relative(root, target)}/` +
          (marker && marker.variant ? `（${MZ_GAME.label}）` : ""),
      );
      return;
    }
  }

  const cache = extractForMz(cacheDir);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(cache, target, { recursive: true });
  writeMarker(target, {
    engine: "mz",
    variant: "hitori",
    label: MZ_GAME.label,
    url: MZ_GAME.url,
    sha256: MZ_GAME.sha256,
  });
  console.log(`[games] 已准备 MZ 测试游戏 → ${path.relative(root, target)}/`);
}

async function main() {
  const options = parseArgs(args);
  const proxy = resolveProxy(options.proxy);
  const cacheDir = path.resolve(root, options.cache);

  mkdirSync(cacheDir, { recursive: true });

  if (proxy) {
    console.log(`[games] 使用代理 ${proxy.href}`);
  }

  if (options.target === "all" || options.target === "mv") {
    const variant = options.mvVariant;
    const game = MV_GAMES[variant];
    const targetWeb = path.join(root, "mv", "www");
    const marker = readMarker(path.join(root, "mv"));
    const alreadyPrepared =
      !options.force &&
      existsSync(path.join(targetWeb, "index.html")) &&
      existsSync(path.join(root, "mv", "package.json")) &&
      (!marker || marker.variant === variant);

    if (
      !alreadyPrepared &&
      (!mvCacheValid(cacheDir, variant, game) || options.force)
    ) {
      console.log(
        `[games] 稀疏检出 ${game.label} @ ${MV_COMMIT.slice(0, 12)} ...`,
      );
      await cacheMvGame(cacheDir, variant, proxy);
    } else if (!alreadyPrepared) {
      console.log(
        `[games] 复用缓存目录: ${path.relative(root, cacheForMv(cacheDir, variant))}`,
      );
    }

    installMvGame(cacheDir, variant, options);
  }

  if (options.target === "all" || options.target === "mz") {
    const target = path.join(root, "mz");
    const marker = readMarker(target);
    const alreadyPrepared =
      !options.force &&
      existsSync(path.join(target, "index.html")) &&
      (!marker || marker.variant === "hitori");

    if (!alreadyPrepared) {
      await cacheMzGame(cacheDir, proxy, options.force);
    }

    installMzGame(cacheDir, options);
  }

  console.log("[games] 完成");
}

main().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
