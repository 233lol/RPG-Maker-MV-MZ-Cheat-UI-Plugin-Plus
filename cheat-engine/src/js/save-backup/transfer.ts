/**
 * 快照集合的导入 / 导出。
 */

import { writeTextAtomic } from "../AtomicFile.js";
import { t } from "../strings.js";
import { filterBackupsForExport } from "./selection.js";
import {
  BACKUP_KIND_AUTO,
  BACKUP_KIND_MANUAL,
  IMPORT_EXPORT_FORMAT,
  IMPORT_EXPORT_VERSION,
  MAX_IMPORT_BACKUPS,
  MAX_IMPORT_BYTES,
  MAX_NAME_LENGTH,
  warnNoNwjs,
} from "./constants.js";

export class SaveBackupTransfer {
  /* --------------------------------------------------------- 导入 / 导出 */

  // 导出到快照目录下的一个 json 文件（含快照的原始数据），返回值供界面展示路径。
  // ids 为空时导出全部；指定 ids 时只导出选中的快照。
  static exportBackups(this: SaveBackupApi, ids = null) {
    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    const path = require("path");
    const dir = this.ensureBackupDir();

    const entries = filterBackupsForExport(this.readIndex(), ids);

    if (ids !== null && ids !== undefined && entries.length === 0) {
      throw new Error(t("saveBackup.exportSelectedEmpty"));
    }

    const stamp = this.formatFileTimestamp(Date.now());
    const file = path.join(dir, `cheat-save-backups-${stamp}.json`);
    const payload = {
      format: IMPORT_EXPORT_FORMAT,
      version: IMPORT_EXPORT_VERSION,
      exportedAt: Date.now(),
      gameVersion: this.getGameVersion(),
      backups: entries.map((entry) => {
        let data: any = null;

        try {
          data = this.readPayload(entry);
        } catch (error: any) {
          console.warn("[cheat plugin] 导出时读取快照失败", entry.id, error);
        }

        return { meta: entry, data: data };
      }),
    };

    // 导出文件可能很大，写一半崩溃时用原子写至少不会留下损坏的 JSON
    writeTextAtomic(file, JSON.stringify(payload), "utf-8");

    return file;
  }

  static exportAll(this: SaveBackupApi) {
    return this.exportBackups();
  }

  static exportSelected(this: SaveBackupApi, ids: any) {
    return this.exportBackups(ids);
  }

  // 返回 { added, skipped }；不覆盖已有快照，避免导入把现有记录冲掉
  //
  // 解析 / 校验 / 写 payload 都在索引锁外完成，最后只锁住「读索引 + 合并」
  // 这一小段。大文件导入时另一个窗口的自动快照不必等整个压缩过程。
  static importFromJson(this: SaveBackupApi, text: any) {
    return this.importFromJsonUnlocked(text);
  }

  static importFromJsonUnlocked(this: SaveBackupApi, text: any) {
    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    const textValue = String(text ?? "");
    // 用 TextEncoder 而不是 Buffer：NW.js、浏览器与 node --test 都可用，
    // 也不需要为了一个字节数引入 Node 类型声明。
    const byteLength =
      typeof TextEncoder !== "undefined"
        ? new TextEncoder().encode(textValue).length
        : textValue.length;

    if (byteLength > MAX_IMPORT_BYTES) {
      throw new Error(
        t("saveBackup.importTooLarge", {
          size: Math.ceil(byteLength / 1024 / 1024),
          max: MAX_IMPORT_BYTES / 1024 / 1024,
        }),
      );
    }

    let parsed;

    try {
      parsed = JSON.parse(textValue);
    } catch (error: any) {
      throw new Error(t("saveBackup.invalidJsonFile"), { cause: error });
    }

    if (
      !parsed ||
      parsed.format !== IMPORT_EXPORT_FORMAT ||
      !Array.isArray(parsed.backups)
    ) {
      throw new Error(t("saveBackup.notPluginFile"));
    }

    if (parsed.version !== IMPORT_EXPORT_VERSION) {
      throw new Error(
        t("saveBackup.unsupportedVersion", {
          version: parsed.version,
          current: IMPORT_EXPORT_VERSION,
        }),
      );
    }

    if (parsed.backups.length > MAX_IMPORT_BACKUPS) {
      throw new Error(
        t("saveBackup.tooManyBackups", {
          count: parsed.backups.length,
          max: MAX_IMPORT_BACKUPS,
        }),
      );
    }

    // 先读一次索引生成不冲突的 id；同时确保索引文件存在 —— 否则下面写
    // payload 元数据后，合并阶段的 readIndex 会把它们当成「索引丢失后从
    // 元数据重建」的既有条目，从而把本次导入全部跳过。
    const knownIds = new Set<string>();

    this.withIndexLock(() => {
      const entries = this.readIndex();

      for (const entry of entries) {
        knownIds.add(String(entry.id));
      }

      this.writeIndex(entries);
    });

    const prepared: any[] = [];
    const autoSlots = new Set();
    let skipped = 0;
    let failure: any = null;

    try {
      for (const item of parsed.backups) {
        if (!item || !item.meta || typeof item.data !== "string") {
          skipped++;
          continue;
        }

        const slot = Number(item.meta.slot);
        if (!Number.isInteger(slot) || slot < 1) {
          skipped++;
          continue;
        }

        // 导入文件可能来自别处 / 被手工改坏，校验不过就跳过这一条，
        // 不要写出一份读档必崩的快照。
        try {
          this.validateSaveText(
            item.data,
            t("saveBackup.importedSnapshotData"),
          );
        } catch (error: any) {
          console.warn("[cheat plugin] 跳过无效的导入快照", slot, error);
          skipped++;
          continue;
        }

        const id = this.generateId(
          item.meta.kind === BACKUP_KIND_AUTO
            ? BACKUP_KIND_AUTO
            : BACKUP_KIND_MANUAL,
          slot,
          knownIds,
        );

        knownIds.add(id);

        const meta: any = {
          id: id,
          slot: slot,
          kind:
            item.meta.kind === BACKUP_KIND_AUTO
              ? BACKUP_KIND_AUTO
              : BACKUP_KIND_MANUAL,
          createdAt: Number(item.meta.createdAt) || Date.now(),
          label: String(item.meta.label || "").slice(0, MAX_NAME_LENGTH),
          sizeBytes: this.getTextByteLength(item.data),
          codec: this.getSnapshotCodec(),
          saveExt: this.getPayloadExtension(this.getSnapshotCodec()),
          mapId: Number(item.meta.mapId) || 0,
          mapName: String(item.meta.mapName || ""),
          // 兼容旧版本导出的文件（只有 saveTime 字符串）
          savefileTime: Number(item.meta.savefileTime) || 0,
          savefileTimeText: String(
            item.meta.savefileTimeText || item.meta.saveTime || "",
          ),
          playtimeFrames: Number(item.meta.playtimeFrames) || 0,
          playtime: String(item.meta.playtime || ""),
          gameVersion: String(item.meta.gameVersion || ""),
          importedAt: Date.now(),
          // 导入快照不能证明「当前存档已经留过自动快照」，还原前的去重
          // 必须忽略它，否则可能跳过覆盖前的安全备份。
          imported: true,
        };

        // 保留自动快照的存档次数，导入后仍能参与去重
        const saveCount = Number(item.meta.saveCount);

        if (Number.isFinite(saveCount)) {
          meta.saveCount = saveCount;
        }

        this.writePayload(meta, item.data);

        prepared.push({
          ...meta,
          payloadFile: meta.payloadFile,
        });

        if (meta.kind === BACKUP_KIND_AUTO) {
          autoSlots.add(slot);
        }
      }
    } catch (error: any) {
      // 中途某条写入失败时，已经成功的 payload 也要登记进索引，否则会变成
      // 永远找不到的孤儿文件；等合并完再把异常抛给调用方。
      failure = error;
    }

    let added = 0;

    try {
      this.withIndexLock(() => {
        const entries = this.readIndex();
        const existingIds = new Set(entries.map((entry) => entry.id));

        for (const entry of prepared) {
          if (existingIds.has(entry.id)) {
            // 另一个窗口刚好生成了同一个 id（概率极低）：跳过而不是覆盖。
            skipped++;
            continue;
          }

          existingIds.add(entry.id);
          entries.push(entry);
          added++;
        }

        this.writeIndex(entries);
      });
    } catch (error: any) {
      console.warn("[cheat plugin] 写入导入后的索引失败", error);
    }

    // 导入的自动快照同样要受每个槽位的 autoKeep 上限约束，否则可以借
    // 导入文件把某个槽位堆到任意份数。
    for (const slot of autoSlots) {
      try {
        this.pruneAutoBackups(slot);
      } catch (error: any) {
        console.warn("[cheat plugin] 裁剪导入的自动快照失败", slot, error);
      }
    }

    if (failure) {
      throw failure;
    }

    return { added: added, skipped: skipped };
  }
}
