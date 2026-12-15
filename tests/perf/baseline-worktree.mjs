// 为性能对比创建临时 git worktree，并在其中构建旧版本。
// 忽略的 vendor 产物 / node_modules 从当前仓库复制或链接过去。

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import os from "node:os";
import path from "node:path";

export function gitOutput(cwd, args) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function copyIfMissing(source, target) {
  if (existsSync(target) || !existsSync(source)) {
    return;
  }

  mkdirSync(path.dirname(target), { recursive: true });
  cpSync(source, target);
}

export function prepareBaselineWorktree(
  repoRoot,
  ref,
  { buildMode = "test", copyFiles = [] } = {},
) {
  const target = path.join(
    os.tmpdir(),
    `cheat-perf-baseline-${process.pid}-${Date.now()}`,
  );

  gitOutput(repoRoot, ["worktree", "add", "--detach", target, ref]);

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

    for (const relativePath of [
      "cheat-engine/src/version.ts",
      "cheat-engine/www/cheat/css/vuetify.css",
      "cheat-engine/www/cheat/css/materialdesignicons.css",
      "cheat-engine/www/cheat/fonts/materialdesignicons-webfont.woff2",
    ]) {
      copyIfMissing(
        path.join(repoRoot, relativePath),
        path.join(target, relativePath),
      );
    }

    const buildArgs = [
      "tools/build-cheat.mjs",
      ...(buildMode === "prod" ? [] : [buildMode]),
    ];

    try {
      execFileSync(process.execPath, buildArgs, {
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

    for (const relativePath of copyFiles) {
      const source = path.join(repoRoot, relativePath);
      const destination = path.join(target, relativePath);

      mkdirSync(path.dirname(destination), { recursive: true });
      cpSync(source, destination);
    }
  } catch (error) {
    cleanupWorktree(repoRoot, target);
    throw error;
  }

  return target;
}

export function cleanupWorktree(repoRoot, target) {
  try {
    gitOutput(repoRoot, ["worktree", "remove", "--force", target]);
  } catch (error) {
    try {
      rmSync(target, { recursive: true, force: true });
      gitOutput(repoRoot, ["worktree", "prune"]);
    } catch (cleanupError) {
      // 清理失败不覆盖原始错误
    }
  }
}
