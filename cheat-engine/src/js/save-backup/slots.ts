/**
 * 存档槽管理：复制 / 删除 / 单槽导入导出。
 *
 * 所有会覆盖或删除已有存档的操作都先通过 backupCurrentSave() 留一份自动
 * 快照；备份失败时中止，保证玩家始终有回退路径。
 */

import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";
import { MAX_IMPORT_BYTES } from "./constants.js";

export const SLOT_EXPORT_FORMAT = "cheat-save-slot";
export const SLOT_EXPORT_VERSION = 1;

function normalizeSlot(this: SaveBackupApi, slot: any, label?: string): number {
  const value = Number(slot);

  if (!Number.isInteger(value) || value < 1) {
    throw new Error(
      label
        ? t("saveSlots.slotInvalidLabeled", { label })
        : t("saveSlots.slotInvalid"),
    );
  }

  const maxSavefiles = Number(this.maxSavefiles()) || 0;

  if (maxSavefiles > 0 && value > maxSavefiles) {
    throw new Error(t("saveSlots.slotTooLarge", { max: maxSavefiles }));
  }

  return value;
}

function assertBackupSucceeded(backup: any, failKey: TranslationKey): void {
  if (backup && backup.status === "failed") {
    throw new Error(t(failKey));
  }
}

function textByteLength(text: string): number {
  try {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(text).length;
    }
  } catch (error: any) {
    // 退回字符数
  }

  return text.length;
}

export class SaveBackupSlots {
  static exportSlotText(this: SaveBackupApi, slot: any) {
    const normalized = normalizeSlot.call(this, slot);

    if (!this.isLocalMode()) {
      throw new Error(t("saveSlots.unavailable"));
    }

    const jsonText = this.readSaveText(normalized);

    if (jsonText === null) {
      throw new Error(t("saveSlots.sourceMissing", { slot: normalized }));
    }

    this.validateSaveText(jsonText, t("saveSlots.exportedSaveData"));
    const meta = this.parseSaveMeta(normalized, jsonText);
    const payload = {
      format: SLOT_EXPORT_FORMAT,
      version: SLOT_EXPORT_VERSION,
      exportedAt: Date.now(),
      slot: normalized,
      meta: meta,
      data: jsonText,
    };

    return JSON.stringify(payload);
  }

  static parseSlotImport(this: SaveBackupApi, text: any) {
    const textValue = String(text ?? "");

    if (!textValue.trim()) {
      throw new Error(t("saveBackup.invalidJsonFile"));
    }

    if (textByteLength(textValue) > MAX_IMPORT_BYTES) {
      throw new Error(
        t("saveBackup.importTooLarge", {
          size: Math.ceil(textByteLength(textValue) / 1024 / 1024),
          max: MAX_IMPORT_BYTES / 1024 / 1024,
        }),
      );
    }

    let parsed: any;

    try {
      parsed = JSON.parse(textValue);
    } catch (error: any) {
      throw new Error(t("saveBackup.invalidJsonFile"));
    }

    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed) &&
      parsed.format === SLOT_EXPORT_FORMAT
    ) {
      if (parsed.version !== SLOT_EXPORT_VERSION) {
        throw new Error(
          t("saveBackup.unsupportedVersion", {
            version: parsed.version,
            current: SLOT_EXPORT_VERSION,
          }),
        );
      }

      const jsonText = typeof parsed.data === "string" ? parsed.data : "";

      this.validateSaveText(jsonText, t("saveSlots.importedSaveData"));

      const sourceSlot = Number(parsed.slot);
      const meta =
        parsed.meta && typeof parsed.meta === "object" ? parsed.meta : null;

      return {
        jsonText: jsonText,
        sourceSlot:
          Number.isInteger(sourceSlot) && sourceSlot >= 1 ? sourceSlot : 0,
        meta: meta,
      };
    }

    // 也接受未经包装的 RPG Maker 明文存档 JSON，方便用户手工备份的文件。
    this.validateSaveText(textValue, t("saveSlots.importedSaveData"));

    return { jsonText: textValue, sourceSlot: 0, meta: null };
  }

  static copySaveSlot(this: SaveBackupApi, sourceSlot: any, targetSlot: any) {
    if (!this.isLocalMode()) {
      throw new Error(t("saveSlots.unavailable"));
    }

    const source = normalizeSlot.call(this, sourceSlot);
    const target = normalizeSlot.call(this, targetSlot);

    if (source === target) {
      throw new Error(t("saveSlots.sameSlot"));
    }

    if (!this.hasSave(source)) {
      throw new Error(t("saveSlots.sourceMissing", { slot: source }));
    }

    const jsonText = this.readSaveText(source);

    if (jsonText === null) {
      throw new Error(t("saveSlots.sourceMissing", { slot: source }));
    }

    this.validateSaveText(jsonText, t("saveSlots.sourceData"));

    let backup: any = { status: "skipped", reason: "no-save" };

    if (this.hasSave(target)) {
      backup = this.backupCurrentSave(target);
      assertBackupSucceeded(backup, "saveSlots.backupAborted");
    }

    this.writeSaveText(target, jsonText);
    this.updateGlobalInfoAfterRestore(target, source, jsonText);

    return {
      sourceSlot: source,
      targetSlot: target,
      backup: backup,
    };
  }

  static importSaveSlot(this: SaveBackupApi, text: any, targetSlot: any) {
    if (!this.isLocalMode()) {
      throw new Error(t("saveSlots.unavailable"));
    }

    const target = normalizeSlot.call(this, targetSlot);
    const parsed = this.parseSlotImport(text);

    let backup: any = { status: "skipped", reason: "no-save" };

    if (this.hasSave(target)) {
      backup = this.backupCurrentSave(target);
      assertBackupSucceeded(backup, "saveSlots.backupAborted");
    }

    this.writeSaveText(target, parsed.jsonText);
    this.updateGlobalInfoAfterRestore(
      target,
      parsed.sourceSlot || target,
      parsed.jsonText,
    );

    return {
      slot: target,
      sourceSlot: parsed.sourceSlot,
      backup: backup,
      meta: parsed.meta,
    };
  }

  static deleteSaveSlot(this: SaveBackupApi, slot: any) {
    if (!this.isLocalMode()) {
      throw new Error(t("saveSlots.unavailable"));
    }

    const normalized = normalizeSlot.call(this, slot);

    if (!this.hasSave(normalized)) {
      throw new Error(t("saveSlots.sourceMissing", { slot: normalized }));
    }

    const backup = this.backupCurrentSave(normalized);
    assertBackupSucceeded(backup, "saveSlots.deleteBackupAborted");

    const filePath = this.getSaveFilePath(normalized);

    if (!filePath) {
      throw new Error(t("saveBackup.unknownSavePath"));
    }

    const fs = this.requireFs();

    try {
      if (typeof fs.existsSync === "function" && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    } catch (error: any) {
      throw new Error(t("saveSlots.deleteFailed", { message: error.message }));
    }

    this.removeGlobalInfoSlot(normalized);

    return { slot: normalized, backup: backup, filePath: filePath };
  }

  static removeGlobalInfoSlot(this: SaveBackupApi, slot: any) {
    const normalized = Number(slot);

    if (!Number.isInteger(normalized) || normalized < 1) {
      return;
    }

    try {
      if (
        typeof DataManager === "undefined" ||
        !DataManager ||
        typeof DataManager !== "object"
      ) {
        return;
      }

      if (this.isMZ()) {
        let all = Array.isArray(DataManager._globalInfo)
          ? DataManager._globalInfo
          : this.readMZGlobalInfo();

        if (!Array.isArray(all)) {
          return;
        }

        all[normalized] = null;
        DataManager._globalInfo = all;

        if (typeof DataManager.saveGlobalInfo === "function") {
          const result = DataManager.saveGlobalInfo();

          if (result && typeof result.catch === "function") {
            result.catch((error: any) => {
              console.warn(
                "[cheat plugin] 从 MZ global 索引移除存档失败",
                error,
              );
            });
          }
        }

        return;
      }

      if (typeof DataManager.loadGlobalInfo !== "function") {
        return;
      }

      const all = DataManager.loadGlobalInfo() || [];

      if (!Array.isArray(all)) {
        return;
      }

      all[normalized] = null;

      if (typeof DataManager.saveGlobalInfo === "function") {
        DataManager.saveGlobalInfo(all);
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 更新 global 存档索引失败", error);
    }
  }
}
