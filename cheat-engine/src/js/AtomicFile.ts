// 原子写文件：先写同目录临时文件，fsync 后再 rename 覆盖目标。
// rename 保证「可见性」原子，fsync 保证断电后数据块与目录项都已落盘。
// 崩溃 / 断电时最多留下一个临时文件，不会把原文件写成半截 JSON。

// rename 之后再 fsync 父目录，确保目录项本身也持久化。
// Windows 不允许以只读方式打开目录，失败时直接忽略。
function syncDirectory(fs: any, dir: string): void {
  let fd: any = null;

  try {
    fd = fs.openSync(dir, "r");
    fs.fsyncSync(fd);
  } catch (error: any) {
    // 部分文件系统 / 平台不支持目录 fsync
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (error: any) {
        // ignore
      }
    }
  }
}

// 每个目录最多每小时扫描一次，避免 save-backups 里文件很多时
// 每次写索引都 readdir 一遍。
const lastCleanupByDir = new Map<string, number>();
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

// 清理进程崩溃后遗留的旧临时文件（只删一天前的同名 *.tmp，
// 不碰其它进程正在写入的新临时文件）。
function cleanupStaleTempFiles(fs: any, path: any, filePath: string): void {
  const dir = path.dirname(filePath);
  const now = Date.now();

  if ((lastCleanupByDir.get(dir) || 0) > now - CLEANUP_INTERVAL_MS) {
    return;
  }

  lastCleanupByDir.set(dir, now);

  const prefix = `${path.basename(filePath)}.`;
  const cutoff = now - 24 * 60 * 60 * 1000;
  let names: string[];

  try {
    names = fs.readdirSync(dir);
  } catch (error: any) {
    return;
  }

  for (const name of names) {
    if (!name.startsWith(prefix) || !name.endsWith(".tmp")) {
      continue;
    }

    const fullPath = path.join(dir, name);

    try {
      if (fs.statSync(fullPath).mtimeMs < cutoff) {
        fs.unlinkSync(fullPath);
      }
    } catch (error: any) {
      // 文件已被别人清掉 / 没有权限，忽略
    }
  }
}

// Windows 上杀毒 / 搜索索引会短暂占用目标文件，rename 可能返回
// EPERM / EACCES / EBUSY。短暂重试几次，避免整次设置 / 快照写入失败。
const RENAME_RETRYABLE = new Set(["EPERM", "EACCES", "EBUSY"]);
const RENAME_ATTEMPTS = 5;

function sleepSync(ms: number): void {
  const until = Date.now() + ms;

  while (Date.now() < until) {
    // busy wait：只会在 rename 短暂失败时执行，总共不超过 ~150ms。
  }
}

function renameWithRetry(fs: any, source: string, target: string): void {
  let lastError: any = null;

  for (let attempt = 0; attempt < RENAME_ATTEMPTS; attempt++) {
    try {
      fs.renameSync(source, target);
      return;
    } catch (error: any) {
      lastError = error;

      if (!RENAME_RETRYABLE.has(error && error.code)) {
        throw error;
      }

      if (attempt < RENAME_ATTEMPTS - 1) {
        sleepSync(10 * (attempt + 1));
      }
    }
  }

  throw lastError;
}

export function writeTextAtomic(
  filePath: string,
  text: string,
  encoding = "utf-8",
): void {
  const fs = require("fs");
  const path = require("path");
  const dir = path.dirname(filePath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  cleanupStaleTempFiles(fs, path, filePath);

  const tmpFile = `${filePath}.${process.pid}.${Date.now()}.${String(
    Math.random(),
  ).slice(2, 8)}.tmp`;

  let fd: any = null;

  try {
    // wx：排他创建，避免两个写入者撞到同一个临时文件
    fd = fs.openSync(tmpFile, "wx");
    fs.writeFileSync(fd, text, encoding);

    try {
      fs.fsyncSync(fd);
    } catch (error: any) {
      // 某些文件系统不支持 fsync，继续完成 rename
    }

    fs.closeSync(fd);
    fd = null;
    renameWithRetry(fs, tmpFile, filePath);
    syncDirectory(fs, dir);
  } catch (error: any) {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (closeError) {
        // ignore
      }
    }

    try {
      if (fs.existsSync(tmpFile)) {
        fs.unlinkSync(tmpFile);
      }
    } catch (cleanupError) {
      // 清不掉临时文件不影响主流程
    }

    throw error;
  }
}

export function writeJsonAtomic(filePath: string, value: any, space = 2): void {
  writeTextAtomic(filePath, JSON.stringify(value, null, space), "utf-8");
}
