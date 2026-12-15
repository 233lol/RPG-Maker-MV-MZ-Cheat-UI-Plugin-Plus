/**
 * 快照索引 / 元数据 / 载荷文件的读写。
 */

import { writeJsonAtomic, writeTextAtomic } from "../AtomicFile.js";
import { getBackupDir, getIndexFile } from "./constants.js";
import { t } from "../strings.js";

// 索引是 read-modify-write 的共享文件：游戏窗口的自动快照和独立窗口的
// 手动快照可能同时读同一份 index.json。原子写只保证单次写入不会写坏，
// 不保证两个上下文不会互相覆盖。这里用同目录锁文件把整个 RMW 序列串起来。
const INDEX_LOCK_FILE = ".index.lock";
const INDEX_LOCK_STALE_MS = 10_000;
const INDEX_LOCK_TIMEOUT_MS = 2_000;
const INDEX_LOCK_RETRY_MS = 5;

let indexLockDepth = 0;

function sleepSync(ms: number): void {
  const until = Date.now() + ms;

  // 锁竞争很少发生，临界区只有一次索引读写；这里用很短的空转等待，
  // 避免引入异步 API 把整个存档流程改成 async。
  while (Date.now() < until) {
    // busy wait
  }
}

export class SaveBackupStore {
  /* ----------------------------------------------------------- 索引读写 */

  static readIndex(this: SaveBackupApi) {
    const fs = this.requireFs();
    let data: any[] = [];
    let indexBroken = false;

    try {
      if (fs.existsSync(getIndexFile())) {
        const parsed = JSON.parse(fs.readFileSync(getIndexFile(), "utf-8"));
        if (Array.isArray(parsed)) {
          data = parsed;
        } else {
          console.warn("[cheat plugin] 快照索引结构异常，尝试从元数据重建");
          indexBroken = true;
        }
      } else {
        // 索引被误删时也从元数据恢复；目录不存在时重建会直接返回空数组。
        indexBroken = true;
      }
    } catch (error: any) {
      // 索引损坏不能连累存档本身：先尝试从每个快照的 <id>.json 重建，
      // 否则下一次写入会用空索引把磁盘上所有快照「甩出」列表。
      console.warn("[cheat plugin] 读取快照索引失败，尝试重建", error);
      indexBroken = true;
    }

    if (indexBroken) {
      const rebuilt = this.rebuildIndexFromMetas();

      if (rebuilt.length > 0) {
        console.warn(
          `[cheat plugin] 已从 ${rebuilt.length} 份快照元数据重建索引`,
        );

        try {
          this.writeIndex(rebuilt);
        } catch (error: any) {
          console.warn("[cheat plugin] 写回重建后的索引失败", error);
        }
      }

      return rebuilt;
    }

    const valid = data.filter(
      (item) =>
        item &&
        typeof item === "object" &&
        this.isValidSnapshotId(item.id) &&
        Number.isInteger(item.slot) &&
        item.slot >= 1,
    );

    if (valid.length !== data.length) {
      // 只丢弃坏条目不值得整份重建，但可以从 meta 里把能恢复的补回来，
      // 避免下一次 writeIndex 把它们永久删掉。
      const known = new Set(valid.map((item) => item.id));

      for (const meta of this.rebuildIndexFromMetas()) {
        if (!known.has(meta.id)) {
          valid.push(meta);
          known.add(meta.id);
        }
      }
    }

    return valid;
  }

  // 从 <id>.json 元数据重建索引。读取时不反向调用 readMeta/readIndex，
  // 避免递归；损坏的元数据直接跳过。
  static rebuildIndexFromMetas(this: SaveBackupApi) {
    const fs = this.requireFs();
    const path = require("path");
    const dir = getBackupDir();

    if (!fs.existsSync(dir)) {
      return [];
    }

    let names;

    try {
      names = fs.readdirSync(dir);
    } catch (error: any) {
      console.warn("[cheat plugin] 扫描快照目录失败", error);
      return [];
    }

    const indexName = path.basename(getIndexFile());
    const entries: any[] = [];
    const seen = new Set();

    for (const name of names) {
      if (!name.endsWith(".json") || name === indexName) {
        continue;
      }

      const id = name.slice(0, -".json".length);

      if (!this.isValidSnapshotId(id) || seen.has(id)) {
        continue;
      }

      let meta;

      try {
        meta = JSON.parse(fs.readFileSync(path.join(dir, name), "utf-8"));
      } catch (error: any) {
        continue;
      }

      if (!meta || typeof meta !== "object" || meta.id !== id) {
        continue;
      }

      const slot = Number(meta.slot);

      if (!Number.isInteger(slot) || slot < 1) {
        continue;
      }

      seen.add(id);
      entries.push({ ...meta, id: id, slot: slot });
    }

    return entries;
  }

  // 快照 ID 会直接拼进文件路径，必须挡住 ../、绝对路径、盘符等写法。
  static isValidSnapshotId(this: SaveBackupApi, id: any) {
    return (
      typeof id === "string" &&
      id.length > 0 &&
      id !== "." &&
      id !== ".." &&
      /^[A-Za-z0-9._-]+$/.test(id)
    );
  }

  static assertSnapshotId(this: SaveBackupApi, id: any) {
    if (!this.isValidSnapshotId(id)) {
      throw new Error(t("saveBackup.snapshotIdInvalid"));
    }

    return id;
  }

  // saveExt 会被直接拼进文件路径，必须限制成 ".rmmzsave" / ".rpgsave"
  // 这种单段扩展名，挡住被篡改 meta 里的 "/../../"。
  static isSafeSaveExt(this: SaveBackupApi, extension: any) {
    return (
      typeof extension === "string" && /^\.[A-Za-z0-9]{1,16}$/.test(extension)
    );
  }

  // 手工改过 index.json 时 payloadFile 可能指向快照目录以外。
  // 读取 / 删除 / 展示前都必须确认目标仍在 save-backups/ 内。
  static isPathInsideBackupDir(this: SaveBackupApi, file: any) {
    try {
      if (typeof file !== "string" || file.length === 0) {
        return false;
      }

      const path = require("path");
      const base = path.resolve(getBackupDir());
      const target = path.resolve(file);

      return target === base || target.startsWith(base + path.sep);
    } catch (error: any) {
      return false;
    }
  }

  // 在索引锁内执行 task。同一模块实例内可重入：createSnapshot 已经持锁时，
  // 它内部调用的 pruneAutoBackups / writeIndex 会直接执行，不会重复加锁。
  // 等待超时后记录警告并继续无锁执行，避免因为一个残留锁文件把存档卡死。
  static withIndexLock<T>(this: SaveBackupApi, task: () => T): T {
    if (indexLockDepth > 0) {
      indexLockDepth++;

      try {
        return task();
      } finally {
        indexLockDepth--;
      }
    }

    let fs;
    let lockFile;

    try {
      fs = this.requireFs();
      const path = require("path");
      const dir = this.ensureBackupDir();
      lockFile = path.join(dir, INDEX_LOCK_FILE);
    } catch (error: any) {
      return task();
    }

    const started = Date.now();
    let lockFd: any = null;

    while (lockFd === null) {
      try {
        lockFd = fs.openSync(lockFile, "wx");
        break;
      } catch (error: any) {
        // 锁文件残留（进程崩溃 / 断电）：超过 stale 时间就直接清掉。
        try {
          if (
            Date.now() - fs.statSync(lockFile).mtimeMs >
            INDEX_LOCK_STALE_MS
          ) {
            fs.unlinkSync(lockFile);
            continue;
          }
        } catch (statError: any) {
          // 锁刚好被释放，立即重试
          continue;
        }

        if (Date.now() - started >= INDEX_LOCK_TIMEOUT_MS) {
          console.warn("[cheat plugin] 等待快照索引锁超时，继续无锁写入");
          break;
        }

        sleepSync(INDEX_LOCK_RETRY_MS);
      }
    }

    indexLockDepth = 1;

    try {
      if (lockFd !== null) {
        // 写入 pid / 时间，便于排查是谁留下的锁。
        try {
          fs.writeFileSync(lockFd, `${process.pid}:${Date.now()}`);
        } catch (error: any) {
          // 写不进锁内容不影响加锁本身
        }
      }

      return task();
    } finally {
      indexLockDepth = 0;

      if (lockFd !== null) {
        try {
          fs.closeSync(lockFd);
        } catch (error: any) {
          // ignore
        }

        try {
          fs.unlinkSync(lockFile);
        } catch (error: any) {
          // ignore
        }
      }
    }
  }

  static writeIndex(this: SaveBackupApi, entries: any) {
    this.withIndexLock(() => {
      this.ensureBackupDir();

      const data = Array.isArray(entries) ? entries : [];

      writeJsonAtomic(getIndexFile(), data);
    });
  }

  static getMetaPath(this: SaveBackupApi, id: any) {
    return `${getBackupDir()}/${this.assertSnapshotId(id)}.json`;
  }

  static getSnapshotCodec(this: SaveBackupApi) {
    if (this.isMZ()) {
      return this.getPako() ? "pako" : "base64";
    }

    return this.getLZString() ? "lzstring" : "base64";
  }

  static getPayloadExtension(this: SaveBackupApi, codec: string | null = null) {
    const resolvedCodec = codec ?? this.getSnapshotCodec();
    return resolvedCodec === "pako" ? ".rmmzsave" : ".rpgsave";
  }

  static getPayloadPath(this: SaveBackupApi, id: any, meta: any = null) {
    const safeId = this.assertSnapshotId(id);
    const codec =
      (meta && meta.codec) ||
      (meta && meta.saveExt === ".rmmzsave" ? "pako" : null) ||
      this.getSnapshotCodec();
    const extension =
      meta && this.isSafeSaveExt(meta.saveExt)
        ? meta.saveExt
        : this.getPayloadExtension(codec);

    return `${getBackupDir()}/${safeId}${extension}`;
  }

  // 旧索引可能没有 payloadFile（或者扩展名与当前引擎不同），读取时按候选顺序探测。
  static findPayloadPath(this: SaveBackupApi, meta: any) {
    const fs = this.requireFs();

    if (!meta || !this.isValidSnapshotId(meta.id)) {
      return null;
    }

    if (meta.payloadFile) {
      if (this.isPathInsideBackupDir(meta.payloadFile)) {
        if (fs.existsSync(meta.payloadFile)) {
          return meta.payloadFile;
        }
      } else {
        console.warn(
          "[cheat plugin] 忽略指向快照目录外的 payloadFile",
          meta.payloadFile,
        );
      }
    }

    const candidates: any[] = [];
    const add = (file: any) => {
      if (file && !candidates.includes(file)) candidates.push(file);
    };

    add(this.getPayloadPath(meta.id, meta));
    add(this.getPayloadPath(meta.id, { codec: "pako", saveExt: ".rmmzsave" }));
    add(
      this.getPayloadPath(meta.id, { codec: "lzstring", saveExt: ".rpgsave" }),
    );

    for (const file of candidates) {
      if (fs.existsSync(file)) {
        return file;
      }
    }

    return candidates[0] || null;
  }

  static ensureBackupDir(this: SaveBackupApi) {
    const fs = this.requireFs();
    const path = require("path");
    const dir = path.dirname(getIndexFile());

    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    return dir;
  }

  static writeMeta(this: SaveBackupApi, meta: any) {
    writeJsonAtomic(this.getMetaPath(meta.id), meta);
  }

  static readMeta(this: SaveBackupApi, id: any) {
    const fs = this.requireFs();
    let file;
    let meta: any = null;

    try {
      file = this.getMetaPath(id);
      if (fs.existsSync(file)) {
        meta = JSON.parse(fs.readFileSync(file, "utf-8"));
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 读取快照元数据失败", error);
    }

    if (!meta || typeof meta !== "object" || typeof meta.id !== "string") {
      // 元数据丢了也要能还原：用索引里的信息重建一份最小元数据
      const entry = this.readIndex().find((item) => item.id === id);
      if (!entry) {
        return null;
      }

      meta = { ...entry, recovered: true };
    }

    return meta;
  }

  static writePayload(this: SaveBackupApi, meta: any, jsonText: any) {
    if (!meta.codec) {
      meta.codec = this.getSnapshotCodec();
    }
    if (!meta.saveExt) {
      meta.saveExt = this.getPayloadExtension(meta.codec);
    }

    const payloadFile = this.getPayloadPath(meta.id, meta);

    const encoded = this.encodePayloadText(jsonText, meta.codec);
    if (!encoded) {
      throw new Error(t("saveBackup.compressFailed"));
    }

    writeTextAtomic(payloadFile, encoded, "utf-8");

    meta.payloadFile = payloadFile;
    meta.payloadSize = encoded.length;
    this.writeMeta(meta);
  }

  // 返回快照载荷解压后的明文 JSON 文本，直接可以交给 writeSaveText
  static readPayload(this: SaveBackupApi, meta: any) {
    const fs = this.requireFs();
    const payloadFile = this.findPayloadPath(meta);

    if (!payloadFile || !fs.existsSync(payloadFile)) {
      throw new Error(t("saveBackup.payloadMissing"));
    }

    const raw = fs.readFileSync(payloadFile, "utf-8");
    const codec =
      meta.codec || (payloadFile.endsWith(".rmmzsave") ? "pako" : null);

    const jsonText = this.decodePayloadText(raw, codec);

    if (typeof jsonText !== "string" || jsonText.length === 0) {
      throw new Error(t("saveBackup.payloadDecodeFailed"));
    }

    return jsonText;
  }
}
