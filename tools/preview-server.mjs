// @ts-check
// 零依赖静态服务器：只用于 `pnpm preview` 手动查看 UI。
//
// 只监听 127.0.0.1，默认端口 8080；ES module 需要 HTTP 协议，所以不能
// 直接双击 preview/index.html。用法：
//   pnpm preview
//   pnpm preview --port 9000
import { createReadStream, statSync } from "node:fs";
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
 */
function parseArgs(argv) {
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

/**
 * @param {string} urlPath
 * @returns {string | null}
 */
function resolveFile(urlPath) {
  let decoded;

  try {
    decoded = decodeURIComponent(urlPath.split("?")[0]);
  } catch (error) {
    return null;
  }

  const candidate = path.resolve(ROOT, `.${decoded}`);

  if (candidate !== ROOT && !candidate.startsWith(ROOT + path.sep)) {
    return null;
  }

  try {
    const stat = statSync(candidate);

    if (stat.isDirectory()) {
      return resolveFile(`${decoded.replace(/\/?$/, "/")}index.html`);
    }

    return stat.isFile() ? candidate : null;
  } catch (error) {
    return null;
  }
}

const server = createServer((request, response) => {
  const filePath = resolveFile(request.url || "/");

  if (!filePath) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("404 Not Found");
    return;
  }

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

const options = parseArgs(process.argv.slice(2));
const previewUrl = `http://${options.host}:${options.port}/preview/`;

server.listen(options.port, options.host, () => {
  console.log(`Cheat UI Preview: ${previewUrl}`);
  console.log("按 Ctrl+C 停止。预览只展示界面，不连接真实游戏。");
});
