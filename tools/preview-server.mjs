// @ts-check
// 零依赖静态服务器：只用于 `pnpm preview` 手动查看 UI。
//
// 只监听 127.0.0.1，默认端口 8080；ES module 需要 HTTP 协议，所以不能
// 直接双击 preview/index.html。用法：
//   pnpm preview
//   pnpm preview --port 9000
//   pnpm preview --port 9000 --host 0.0.0.0   # 允许局域网访问
import { createReadStream, realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
};

/**
 * @param {string[]} argv
 * @returns {{ port: number, host: string }}
 */
export function parseArgs(argv) {
  const options = { port: 8080, host: "127.0.0.1" };

  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index];

    if (arg === "--port" || arg === "-p") {
      const value = Number(argv[index + 1]);

      if (Number.isInteger(value) && value > 0 && value < 65536) {
        options.port = value;
        index++;
      }
    } else if (arg.startsWith("--port=")) {
      const value = Number(arg.slice("--port=".length));

      if (Number.isInteger(value) && value > 0 && value < 65536) {
        options.port = value;
      }
    } else if (arg === "--host") {
      const value = argv[index + 1];

      if (typeof value === "string" && value) {
        options.host = value;
        index++;
      }
    } else if (arg.startsWith("--host=")) {
      options.host = arg.slice("--host=".length) || options.host;
    }
  }

  return options;
}

// 预览只需要这两棵目录；允许整个仓库（尤其是 --host 0.0.0.0 时）会把
// .git/config、node_modules、测试游戏和源码一起暴露给局域网。
const ALLOWED_PREFIXES = ["/preview/", "/cheat-engine/www/cheat/"];

function isAllowedPath(decoded) {
  if (decoded === "/preview") {
    return true;
  }

  return ALLOWED_PREFIXES.some((prefix) => decoded.startsWith(prefix));
}

/**
 * 把请求路径解析成「文件」或「目录补斜杠重定向」。
 *
 * 目录必须带结尾斜杠，否则 `./preview.css` 这类相对路径会被浏览器解析到
 * 上一层（例如 /preview -> /preview.css），样式和脚本都会 404。
 *
 * @param {string} urlPath
 * @param {string} [root]
 * @returns {{ redirect: string } | { filePath: string } | null}
 */
export function resolveRequestPath(urlPath, root = ROOT) {
  let decoded;

  try {
    decoded = decodeURIComponent(String(urlPath || "/").split("?")[0]);
  } catch (error) {
    return null;
  }

  if (!decoded.startsWith("/")) {
    decoded = `/${decoded}`;
  }

  if (!isAllowedPath(decoded)) {
    return null;
  }

  const candidate = path.resolve(root, `.${decoded}`);

  if (candidate !== root && !candidate.startsWith(root + path.sep)) {
    return null;
  }

  try {
    // 软链可能把「允许的目录」指向仓库外；对最终目标再做一次 realpath
    // 校验，而不是只看 URL 解析后的路径。
    const realRoot = realpathSync(root);
    const realCandidate = realpathSync(candidate);

    if (
      realCandidate !== realRoot &&
      !realCandidate.startsWith(realRoot + path.sep)
    ) {
      return null;
    }

    const stat = statSync(realCandidate);

    if (stat.isDirectory()) {
      if (!decoded.endsWith("/")) {
        return { redirect: `${decoded}/` };
      }

      return resolveRequestPath(`${decoded}index.html`, root);
    }

    return stat.isFile() ? { filePath: realCandidate } : null;
  } catch (error) {
    return null;
  }
}

/**
 * @param {import("node:http").ServerResponse} response
 * @param {number} status
 * @param {Record<string, string>} headers
 * @param {string} body
 */
function sendText(response, status, headers, body) {
  response.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(body);
}

export function createPreviewServer() {
  return createServer((request, response) => {
    const resolved = resolveRequestPath(request.url || "/");

    if (!resolved) {
      sendText(response, 404, {}, "404 Not Found");
      return;
    }

    if ("redirect" in resolved) {
      response.writeHead(302, {
        Location: resolved.redirect,
        "Cache-Control": "no-store",
      });
      response.end();
      return;
    }

    const filePath = resolved.filePath;
    const type =
      MIME_TYPES[path.extname(filePath).toLowerCase()] ||
      "application/octet-stream";

    response.writeHead(200, {
      "Content-Type": type,
      "Cache-Control": "no-store",
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    createReadStream(filePath)
      .on("error", () => {
        response.destroy();
      })
      .pipe(response);
  });
}

/**
 * @param {{ port?: number, host?: string }} [options]
 */
export function startPreviewServer(options = parseArgs([])) {
  const port = options.port || 8080;
  const host = options.host || "127.0.0.1";
  const server = createPreviewServer();

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      const displayHost =
        host === "0.0.0.0" || host === "::" ? "127.0.0.1" : host;

      console.log(`Cheat UI Preview: http://${displayHost}:${port}/preview/`);

      if (displayHost !== host) {
        console.log(`局域网访问: http://<本机IP>:${port}/preview/`);
      }

      console.log("按 Ctrl+C 停止。预览只展示界面，不连接真实游戏。");
      resolve(server);
    });
  });
}

const isMain =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  startPreviewServer(parseArgs(process.argv.slice(2)));
}
