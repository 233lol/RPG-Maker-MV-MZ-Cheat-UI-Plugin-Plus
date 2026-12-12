import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  createPreviewServer,
  parseArgs,
  resolveRequestPath,
} from "../../tools/preview-server.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

test("preview-server.parseArgs：端口 / 主机参数", () => {
  assert.deepEqual(parseArgs([]), { port: 8080, host: "127.0.0.1" });
  assert.deepEqual(parseArgs(["--port", "9000"]), {
    port: 9000,
    host: "127.0.0.1",
  });
  assert.deepEqual(parseArgs(["-p", "9010", "--host", "0.0.0.0"]), {
    port: 9010,
    host: "0.0.0.0",
  });
  assert.deepEqual(parseArgs(["--port=9020", "--host=192.168.0.2"]), {
    port: 9020,
    host: "192.168.0.2",
  });

  // 非法端口保持默认值
  assert.equal(parseArgs(["--port", "0"]).port, 8080);
  assert.equal(parseArgs(["--port", "70000"]).port, 8080);
  assert.equal(parseArgs(["--port=abc"]).port, 8080);
  assert.equal(parseArgs(["--host"]).host, "127.0.0.1");
});

test("preview-server.resolveRequestPath：目录补斜杠、文件与越界路径", () => {
  assert.deepEqual(resolveRequestPath("/preview", repoRoot), {
    redirect: "/preview/",
  });
  assert.deepEqual(resolveRequestPath("/preview?x=1", repoRoot), {
    redirect: "/preview/",
  });

  const index = resolveRequestPath("/preview/", repoRoot);
  assert.ok(index && "filePath" in index);
  assert.equal(index.filePath, path.join(repoRoot, "preview", "index.html"));

  const css = resolveRequestPath("/preview/preview.css", repoRoot);
  assert.ok(css && "filePath" in css);
  assert.equal(css.filePath, path.join(repoRoot, "preview", "preview.css"));

  // 没有结尾斜杠时，相对资源应该 404（由重定向修复，而不是静默成功）
  assert.equal(resolveRequestPath("/preview.css", repoRoot), null);
  // 越界 / 不存在 / 非法编码
  assert.equal(resolveRequestPath("/../package.json", repoRoot), null);
  assert.equal(resolveRequestPath("/nope", repoRoot), null);
  assert.equal(resolveRequestPath("/%E0%A4%A", repoRoot), null);
  // 根目录没有 index.html
  assert.equal(resolveRequestPath("/", repoRoot), null);

  // 只允许 preview/ 与打包后的 cheat/，仓库其它文件不对外提供
  assert.equal(resolveRequestPath("/package.json", repoRoot), null);
  assert.equal(resolveRequestPath("/.git/config", repoRoot), null);
  assert.equal(
    resolveRequestPath("/cheat-engine/src/MainComponent.vue", repoRoot),
    null,
  );
  const lib = resolveRequestPath(
    "/cheat-engine/www/cheat/libs/vue.js",
    repoRoot,
  );
  assert.ok(lib && "filePath" in lib);
});

test("preview-server：拒绝指向仓库外的软链", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "preview-symlink-"));

  try {
    const root = path.join(temp, "root");
    const preview = path.join(root, "preview");
    fs.mkdirSync(preview, { recursive: true });
    const outside = path.join(temp, "secret.txt");
    fs.writeFileSync(outside, "secret");

    try {
      fs.symlinkSync(outside, path.join(preview, "leak.txt"));
    } catch (error) {
      t.skip("当前环境不允许创建符号链接");
      return;
    }

    assert.equal(resolveRequestPath("/preview/leak.txt", root), null);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("preview-server：/preview 重定向到 /preview/ 后资源可加载", async () => {
  const server = createPreviewServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const origin = `http://127.0.0.1:${address.port}`;

  try {
    const redirect = await fetch(`${origin}/preview`, { redirect: "manual" });
    assert.equal(redirect.status, 302);
    assert.equal(redirect.headers.get("location"), "/preview/");

    const page = await fetch(`${origin}/preview/`);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-type") || "", /text\/html/);
    assert.match(await page.text(), /preview\.js/);

    const script = await fetch(`${origin}/preview/preview.js`);
    assert.equal(script.status, 200);
    assert.match(script.headers.get("content-type") || "", /text\/javascript/);

    const css = await fetch(`${origin}/preview/preview.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get("content-type") || "", /text\/css/);

    const missing = await fetch(`${origin}/preview/nope.css`);
    assert.equal(missing.status, 404);

    const outside = await fetch(`${origin}/package.json`);
    assert.equal(outside.status, 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
