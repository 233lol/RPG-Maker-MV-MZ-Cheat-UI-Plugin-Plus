import { Alert } from "./AlertHelper.js";
import { ConfirmDialog } from "./DialogHelper.js";
import { isChildCheatWindow } from "./WindowRole.js";
import { getAppRoot, isMZEngine } from "./SettingsPath.js";
import { t } from "./strings.js";

import {
  BACKUP_KIND_AUTO,
  BACKUP_KIND_MANUAL,
  MAX_IMPORT_BYTES,
  MAX_NAME_LENGTH,
  warnNoNwjs,
} from "./save-backup/constants.js";
import { SaveBackupCodec } from "./save-backup/codec.js";
import { SaveBackupFormat } from "./save-backup/format.js";
import { SaveBackupMetadata } from "./save-backup/metadata.js";
import { applyStaticMethods } from "./save-backup/mixin.js";
import { SaveBackupSettings } from "./save-backup/settings.js";
import { SaveBackupSlots } from "./save-backup/slots.js";
import { SaveBackupStore } from "./save-backup/store.js";
import { SaveBackupTransfer } from "./save-backup/transfer.js";

// DOM lib 自带同名 StorageManager（浏览器存储 API），与 RPG Maker 注入的
// StorageManager 全局冲突。调用时统一收窄成 any，避免 TS 把两者混在一起。
function getStorageManager() {
  return StorageManager as any;
}

/**
 * 存档时间机器入口。
 *
 * 具体实现按职责拆到 `save-backup/` 下：
 * - constants.js：常量与路径
 * - format.js：时间 / 大小格式化、快照 ID
 * - codec.js：MV LZString / MZ pako 编解码
 * - store.js：索引、元数据、载荷文件读写
 * - metadata.js：存档数据解析与校验
 * - transfer.js：导入 / 导出
 * - selection.js：按快照 id 过滤要导出的条目
 * - settings.js：设置与自动快照钩子
 *
 * 本文件保留环境探测、StorageManager 读写、快照列表 / 还原等核心流程，
 * 并通过 applyStaticMethods 把拆分模块的静态方法挂回 SaveBackupCheat，
 * 因此面板和测试继续调用 SaveBackupCheat.xxx() 即可。
 */
export class SaveBackupCheat {
  /* ------------------------------------------------------------------ 环境 */

  // 供面板在 FileReader 读取前先拦一次超大文件
  static getMaxImportBytes(this: any) {
    return MAX_IMPORT_BYTES;
  }

  static isLocalMode(this: any) {
    try {
      // 快照功能依赖文件系统：真正决定能否用的是 require("fs") 能不能拿到，
      // 而不是 Utils.isNwjs()（后者只说明跑在 nw.js 里）
      return typeof require === "function" && !!this.requireFs();
    } catch (error: any) {
      return false;
    }
  }

  // MZ 与 MV 的存档 API 不同：
  //   MV：savefileId -> fileN.rpgsave，StorageManager.saveToLocalFile(id, json) 内部 LZString
  //   MZ：saveName  -> fileN.rmmzsave，StorageManager.saveToLocalFile(name, zip) 要求 pako 压缩后的数据
  // 引擎判定统一走 SettingsPath.isMZEngine()，避免两处探测逻辑漂移。
  static isMZ(this: any) {
    return isMZEngine();
  }

  static getSaveName(this: any, slot: any) {
    slot = Number(slot);

    try {
      if (typeof DataManager !== "undefined") {
        if (typeof DataManager.makeSavename === "function") {
          return DataManager.makeSavename(slot);
        }
        if (typeof DataManager.makeSaveName === "function") {
          return DataManager.makeSaveName(slot);
        }
      }
    } catch (error: any) {
      // 退回引擎默认命名
    }

    return `file${slot}`;
  }

  static maxSavefiles(this: any) {
    try {
      if (typeof DataManager === "undefined") {
        return 0;
      }

      const max =
        typeof DataManager.maxSavefiles === "function"
          ? DataManager.maxSavefiles()
          : DataManager._maxSavefiles;

      return Number.isFinite(max) && max > 0 ? max : 0;
    } catch (error: any) {
      return 0;
    }
  }

  // 已经读进内存的槽位。
  // 顺序很重要：$gameSystem._savefileId 只有部分游戏 / 插件会写，
  // 而 DataManager._lastAccessedId 是引擎自己在存档 / 读档时维护的，
  // 两个都拿不到才返回 -1（未知）。
  static getLoadedSlot(this: any) {
    const isUsableSlot = (value: any) => Number.isInteger(value) && value > 0;

    try {
      const fromSystem = Number($gameSystem && $gameSystem._savefileId);
      if (isUsableSlot(fromSystem)) {
        return fromSystem;
      }
    } catch (error: any) {
      // $gameSystem 还没初始化，继续往下试
    }

    try {
      const lastAccessed = Number(
        typeof DataManager !== "undefined" ? DataManager._lastAccessedId : NaN,
      );
      if (isUsableSlot(lastAccessed)) {
        return lastAccessed;
      }
    } catch (error: any) {
      // 忽略，走匿名分支
    }

    return -1;
  }

  // 引擎自己的存档头读取：json 尾部带 {system:{_playtime,_savefileId},...} 摘要，
  // 不需要解压整个存档。菜单里的「读取」列表用的就是它，所以展示值与游戏一致，
  // 而且对 pako 等其他压缩方式的游戏同样有效（读不出完整 JSON 也能读头）。
  static readSavefileInfo(this: any, slot: any) {
    if (typeof DataManager === "undefined") {
      return null;
    }

    try {
      // MV: loadSavefileInfo(savefileId)；MZ: savefileInfo(savefileId)
      // 两者都直接读 global 存档头，不需要解压整份存档。
      let info: any = null;

      if (typeof DataManager.loadSavefileInfo === "function") {
        info = DataManager.loadSavefileInfo(Number(slot));
      } else if (typeof DataManager.savefileInfo === "function") {
        info = DataManager.savefileInfo(Number(slot));
      }

      if (!info || typeof info !== "object") {
        return null;
      }

      // MZ 的存档头里 playtime 已经是 "HH:MM:SS" 字符串；MV 是帧数。
      const playtimeValue = info.playtime;
      const playtime = Number(playtimeValue);
      const timestamp = Number(info.timestamp);

      return {
        playtimeFrames: Number.isFinite(playtime) ? playtime : 0,
        playtimeText:
          typeof playtimeValue === "string"
            ? playtimeValue
            : Number.isFinite(playtime)
              ? this.formatFrames(playtime)
              : "",
        timestamp: Number.isFinite(timestamp) ? timestamp : 0,
        timestampText: Number.isFinite(timestamp)
          ? this.formatDateTime(timestamp)
          : "",
      };
    } catch (error: any) {
      console.warn(
        "[cheat plugin] DataManager.loadSavefileInfo 读取失败",
        error,
      );
      return null;
    }
  }

  static getPlaytimeText(this: any) {
    try {
      if (!$gameSystem) {
        return "";
      }

      return $gameSystem.playtimeText();
    } catch (error: any) {
      return "";
    }
  }

  /* ------------------------------------------------------- StorageManager */

  static hasSave(this: any, slot: any) {
    slot = Number(slot);
    if (!Number.isInteger(slot) || slot < 1) {
      return false;
    }

    try {
      // MZ 的 DataManager.savefileExists / MV 的 StorageManager.localFileExists
      // 对参数语义不同（MZ 用 saveName，MV 用 savefileId），优先用引擎自己的
      // DataManager 接口，避免把槽号当成文件名。
      if (
        typeof DataManager !== "undefined" &&
        typeof DataManager.savefileExists === "function"
      ) {
        return !!DataManager.savefileExists(slot);
      }

      if (this.isLocalMode()) {
        if (typeof getStorageManager().localFileExists === "function") {
          return !!getStorageManager().localFileExists(slot);
        }
        return this.readSaveText(slot) !== null;
      }

      if (typeof getStorageManager().webStorageExists === "function") {
        return !!getStorageManager().webStorageExists(slot);
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 检查存档是否存在失败", error);
    }

    return false;
  }

  // 取回存档的 JSON 文本；不存在返回 null，压缩方式不认识时抛错。
  //
  // 读盘时解码一次成明文 JSON；写入快照时再按当前引擎的 codec 压缩，
  // 这样快照文件能直接改名成 .rpgsave / .rmmzsave，也不会把 base64
  // 再包一层导致体积翻倍。
  static readSaveText(this: any, slot: any) {
    slot = Number(slot);
    if (!Number.isInteger(slot) || slot < 1) {
      return null;
    }

    try {
      if (this.isLocalMode()) {
        const filePath = this.getSaveFilePath(slot);
        const fs = this.requireFs();

        if (!filePath || !fs.existsSync(filePath)) {
          return null;
        }

        return this.decodeEngineSaveText(
          fs.readFileSync(filePath, { encoding: "utf8" }),
        );
      }

      // 浏览器 / 手机：MV 的 web storage 返回已解压的 JSON；MZ 没有同步 API，
      // 且快照功能本来就依赖文件系统，这里直接返回 null。
      if (this.isMZ()) {
        return null;
      }

      return getStorageManager().loadFromWebStorage(slot);
    } catch (error: any) {
      console.warn("[cheat plugin] 读取存档数据失败", error);
      return null;
    }
  }

  // 把引擎存档文件内容解成明文 JSON：
  //   MV  ：LZString base64（个别游戏 / 旧版本是裸 base64 或明文）
  //   MZ  ：pako 压缩后的二进制字符串
  // 解码实现复用 save-backup/codec.js：按 JSON 特征依次尝试明文 / pako /
  // LZString / 裸 base64，只有解出来确实像 JSON 才认。
  static decodeEngineSaveText(this: any, raw: any) {
    if (raw === null || raw === undefined || raw === "") {
      return null;
    }

    const text = this.decodePayloadText(raw, null, t("saveBackup.saveData"));

    if (text === null) {
      console.warn("[cheat plugin] 无法识别的存档压缩格式，快照元数据将不完整");
    }

    return text;
  }

  // jsonText 必须是 readSaveText / readPayload 得到的明文 JSON 文本
  static writeSaveText(this: any, slot: any, jsonText: any) {
    slot = Number(slot);
    if (!Number.isInteger(slot) || slot < 1) {
      throw new Error(t("saveBackup.invalidSlot"));
    }

    if (typeof jsonText !== "string" || jsonText.length === 0) {
      throw new Error(t("saveBackup.emptySaveData"));
    }

    // MV 的 saveToLocalFile 是同步的，继续交给引擎。
    // MZ 的 saveToLocalFile 返回 Promise（内部先 copy 再 write），
    // 旧代码忽略返回值，写盘失败也会被当成还原成功。这里改成同步原子写：
    // 先写同目录临时文件，再 rename 覆盖，失败会直接抛给调用方。
    if (this.isLocalMode()) {
      if (this.isMZ()) {
        // 与快照文件同一套编码实现（codec.js），避免两边压缩参数漂移
        const zip = this.encodePayloadText(jsonText, "pako");

        if (zip === null) {
          throw new Error(t("saveBackup.pakoMissing"));
        }

        const filePath = this.getSaveFilePath(slot);

        if (!filePath) {
          throw new Error(t("saveBackup.unknownSavePath"));
        }

        const fs = this.requireFs();
        const tmpFile = `${filePath}.cheat-${process.pid}-${Date.now()}.tmp`;

        try {
          // 与 Snapshot 载荷保持一致：pako 的 binary string 按 utf-8 写入
          fs.writeFileSync(tmpFile, zip, "utf-8");
          fs.renameSync(tmpFile, filePath);
        } catch (error: any) {
          try {
            if (fs.existsSync(tmpFile)) {
              fs.unlinkSync(tmpFile);
            }
          } catch (cleanupError) {
            // 清不掉临时文件不影响主流程
          }

          throw error;
        }

        return;
      }

      getStorageManager().saveToLocalFile(slot, jsonText);
      return;
    }

    if (this.isMZ()) {
      throw new Error(t("saveBackup.browserUnsupported"));
    }

    getStorageManager().saveToWebStorage(slot, jsonText);
  }

  // 快照数据文件在磁盘上是否存在（用于「文件丢失」提示，不读内容）
  static isSnapshotPresent(this: any, entry: any) {
    if (!entry) {
      return false;
    }

    try {
      const fs = this.requireFs();
      const payloadFile = this.findPayloadPath(entry);
      return !!(payloadFile && fs.existsSync(payloadFile));
    } catch (error: any) {
      return false;
    }
  }

  static getSaveFilePath(this: any, slot: any) {
    if (!this.isLocalMode()) {
      return null;
    }

    const storage = getStorageManager();
    const saveName = this.getSaveName(slot);

    // MZ：saveName 由 DataManager.makeSavename(slot) 生成（VisuMZ SaveCore 等
    // 插件会按 FilenameFmt 改写），filePath(saveName) 再附加扩展名
    // （VisuMZ SaveCore 按 ExtensionFmt 改写）。不要把槽号直接传给
    // localFilePath / filePath，否则自定义命名和扩展名都会失效。
    if (this.isMZ()) {
      try {
        if (typeof storage.filePath === "function") {
          const filePath = storage.filePath(saveName);
          if (typeof filePath === "string" && filePath.length > 0) {
            return filePath;
          }
        }
      } catch (error: any) {
        console.warn("[cheat plugin] StorageManager.filePath 调用失败", error);
      }

      try {
        const path = require("path");
        const base = getAppRoot();
        return path.join(base, "save", `${saveName}.rmmzsave`);
      } catch (error: any) {
        return null;
      }
    }

    // MV：localFilePath(savefileId) 直接给出 fileN.rpgsave 的绝对路径
    try {
      if (typeof storage.localFilePath === "function") {
        const filePath = storage.localFilePath(slot);
        if (typeof filePath === "string" && filePath.length > 0) {
          return filePath;
        }
      }
    } catch (error: any) {
      console.warn(
        "[cheat plugin] StorageManager.localFilePath 调用失败",
        error,
      );
    }

    // 兜底：<游戏根>/www/save/fileN.rpgsave。
    // localFileDirectoryPath 内部用 process.mainModule（新版 nw.js 已移除该字段），
    // 部分游戏在这里会抛错，所以必须留这条路径。
    try {
      const path = require("path");
      // 不能直接用 process.cwd()：快捷方式 / 启动器可能把 cwd 指到别处。
      const base = getAppRoot();
      return path.join(base, "www", "save", `${saveName}.rpgsave`);
    } catch (error: any) {
      return null;
    }
  }

  /* ------------------------------------------------------------- 快照 */

  static listBackups(this: any) {
    if (!this.isLocalMode()) {
      return [];
    }

    try {
      const fs = this.requireFs();

      return this.readIndex()
        .map((entry: any) => {
          const payloadFile = this.findPayloadPath(entry);
          // 统一用记录里的快照大小，避免把磁盘上可能残留的孤儿文件算进来
          const size = Number(entry.sizeBytes) || 0;
          const playtimeFrames = Number(entry.playtimeFrames) || 0;
          const playtimeText =
            entry.playtime || this.formatFrames(playtimeFrames) || "";
          // findPayloadPath 已经探测过候选路径；这里只确认它真的存在，
          // 不再调用 isSnapshotPresent 重复探测一遍。
          const present = !!(payloadFile && fs.existsSync(payloadFile));

          return {
            ...entry,
            payloadFile: payloadFile,
            exists: present,
            size: size,
            sizeText: present
              ? this.formatBytes(size)
              : t("saveBackup.fileMissing"),
            createdText: this.formatTime(entry.createdAt),
            relativeText: this.formatRelative(entry.createdAt),
            kindText:
              entry.kind === BACKUP_KIND_AUTO
                ? t("saveBackup.kindAuto")
                : t("saveBackup.kindManual"),
            // 存档头里的时间优先，其次退回快照里记的字符串
            savefileTimeText: this.getSaveTimeText(entry),
            playtimeText: playtimeText,
          };
        })
        .sort((a: any, b: any) => {
          const diff = Number(b.createdAt) - Number(a.createdAt);
          return diff !== 0 ? diff : String(b.id).localeCompare(String(a.id));
        });
    } catch (error: any) {
      console.warn("[cheat plugin] 列出快照失败", error);
      return [];
    }
  }

  // 用引擎存档头把「同一槽位」快照缺失的时长 / 存档时间补上。
  //
  // 用途：早期版本建的快照没记这两个字段，若该槽位现在还是那个存档
  // （游戏里读的就是它），用存档头的值补进去是准确的 —— 比永远显示
  // 「未记录」有用得多。地图名没法从存档头补，下面会再从快照自身的载荷读取。
  //
  // 两种「补不到」要区分开：
  //   a. 存档头临时读不到（磁盘忙 / 槽位刚被删）→ 下次还能再试；
  //   b. 存档头明确没有时长（老版本 MV 的存档本来就不写 _playtime）→
  //      打上 backfillChecked 标记，避免每次刷新都白写一遍元数据文件。
  // 只改元数据、绝不碰快照数据本身。
  static backfillFromSavefileInfo(this: any) {
    if (!this.isLocalMode()) {
      return 0;
    }

    return this.withIndexLock(() => this.backfillFromSavefileInfoUnlocked());
  }

  static backfillFromSavefileInfoUnlocked(this: any) {
    const fs = this.requireFs();
    const entries = this.readIndex();
    const infoCache = new Map();
    const sameSaveCache = new Map();
    let patched = 0;

    // 当前槽位的存档是否就是快照拍的那一份。文件 mtime 与快照创建时间
    // 相差太大说明之后又存过档，此时用当前存档头回填会把旧快照的时间
    // 永久改成新存档的时间。
    const isLikelySameSave = (slot: any, entryTime: any) => {
      const cacheKey = `${slot}:${entryTime}`;

      if (sameSaveCache.has(cacheKey)) {
        return sameSaveCache.get(cacheKey);
      }

      let same = false;

      try {
        const savePath = this.getSaveFilePath(slot);

        if (savePath && fs.existsSync(savePath) && entryTime > 0) {
          same = Math.abs(fs.statSync(savePath).mtimeMs - entryTime) <= 5000;
        }
      } catch (error: any) {
        same = false;
      }

      sameSaveCache.set(cacheKey, same);
      return same;
    };

    for (const entry of entries) {
      if (entry.backfillChecked) {
        continue;
      }

      const hasPlaytime = Number(entry.playtimeFrames) > 0 || !!entry.playtime;
      const hasSaveTime =
        Number(entry.savefileTime) > 0 || !!entry.savefileTimeText;

      if (hasPlaytime && hasSaveTime) {
        continue;
      }

      const slot = Number(entry.slot);
      if (!Number.isInteger(slot) || slot < 1) {
        continue;
      }

      if (!infoCache.has(slot)) {
        infoCache.set(slot, this.readSavefileInfo(slot));
      }

      const info = infoCache.get(slot);
      if (!info) {
        continue;
      }

      // 只有当前存档与快照创建时间吻合时才认为是同一份存档
      if (!isLikelySameSave(slot, Number(entry.createdAt) || 0)) {
        continue;
      }

      if (!hasPlaytime && info.playtimeFrames > 0) {
        entry.playtimeFrames = info.playtimeFrames;
        entry.playtime = info.playtimeText;
      }

      if (!hasSaveTime && info.timestamp > 0) {
        entry.savefileTime = info.timestamp;
        entry.savefileTimeText = info.timestampText;
      }

      // 存档头里确实没有时长 / 时间：记下来别再反复尝试
      entry.backfillChecked = true;

      try {
        const meta = this.readMeta(entry.id);
        if (meta) {
          meta.playtimeFrames = entry.playtimeFrames;
          meta.playtime = entry.playtime;
          meta.savefileTime = entry.savefileTime;
          meta.savefileTimeText = entry.savefileTimeText;
          meta.backfillChecked = true;
          this.writeMeta(meta);
        }
      } catch (error: any) {
        // 只读设置目录 / 磁盘满时不要让整个面板初始化失败
        console.warn("[cheat plugin] 回填快照元数据失败", entry.id, error);
      }

      patched++;
    }

    // 地图信息存档头里没有，只能从快照自己那份存档数据里读回来。
    // 老快照的载荷是「整个存档的解压结果」，地图名往往就在里面。
    if (this.backfillMapFromIndex(entries, infoCache)) {
      patched++;
    }

    if (patched > 0) {
      try {
        this.writeIndex(entries);
      } catch (error: any) {
        console.warn("[cheat plugin] 写回快照索引失败", error);
      }
    }

    return patched;
  }

  // 给缺地图信息 / 缺时长的快照补元数据（读自己的载荷，只写元数据）。
  //
  // 标记用 payloadBackfillChecked（旧版本叫 backfillMapChecked）：
  // 老版本只补过地图、没补过时长，如果沿用旧标记，这些快照的时长会永远补不上。
  static backfillMapFromIndex(this: any, entries: any, infoCache: any = null) {
    const fs = this.requireFs();
    const BACKFILL_FAILED_RETRY_MS = 24 * 60 * 60 * 1000;
    const now = Date.now();
    let anyChanged = false;

    for (const entry of entries) {
      const needsMap = !(Number(entry.mapId) > 0);
      const needsPlaytime =
        !(Number(entry.playtimeFrames) > 0) && !entry.playtime;

      if (
        (!needsMap && !needsPlaytime) ||
        entry.payloadBackfillChecked ||
        (Number(entry.payloadBackfillFailedAt) > 0 &&
          now - Number(entry.payloadBackfillFailedAt) <
            BACKFILL_FAILED_RETRY_MS)
      ) {
        continue;
      }

      const slot = Number(entry.slot);
      const payloadFile = this.findPayloadPath(entry);
      if (!Number.isInteger(slot) || slot < 1 || !payloadFile) {
        continue;
      }

      // 下面读的是快照自己的载荷，和当前槽位是否有存档 / 存档时间无关。
      // 旧实现要求槽位存档存在且 mtime 比快照新，导致「存档被删、只剩快照」
      // 这种最需要回填元数据的情况永远补不上。
      if (!fs.existsSync(payloadFile)) {
        this.markPayloadBackfillFailed(entry, now);
        anyChanged = true;
        continue;
      }

      let changed = false;

      try {
        const jsonText = this.readPayload(entry);
        const saveObject = this.parseAnySaveData(jsonText);

        if (!saveObject || typeof saveObject !== "object") {
          this.markPayloadBackfillFailed(entry, now);
          anyChanged = true;
          continue;
        }

        const mapId =
          Number(saveObject.map && saveObject.map._mapId) ||
          Number(
            saveObject.player &&
              saveObject.player.map &&
              saveObject.player.map._mapId,
          ) ||
          0;

        if (needsMap && mapId > 0) {
          entry.mapId = mapId;
          const mapInfo = this.getMapInfo(mapId);
          entry.mapName = mapInfo ? mapInfo.name : "";
          changed = true;
        }

        // 老版本 MV 的 Game_System 只有 _framesOnSave（没有 _playtime）。
        // 引擎自己的算法是 _framesOnSave + _frames，存档那一刻 _frames 归零，
        // 所以 _framesOnSave 就是该存档的游玩时长 —— global.rpgsave 里的
        // playtime 也正是这么算出来的。
        //
        // 只在没有任何时长记录、且存档头也没给出更长时长时才补：
        // 存档头是引擎权威值，_framesOnSave 只是近似（载入后再存档会偏小），
        // 不能让近似值把权威值覆盖掉。
        const framesOnSave = Number(
          saveObject.system && saveObject.system._framesOnSave,
        );
        const entryFrames = Number(entry.playtimeFrames) || 0;
        const entryHasPlaytime = entryFrames > 0 || !!entry.playtime;
        let headerInfo;

        if (infoCache && infoCache.has(slot)) {
          headerInfo = infoCache.get(slot);
        } else {
          headerInfo = this.readSavefileInfo(slot);

          if (infoCache) {
            infoCache.set(slot, headerInfo);
          }
        }

        const headerFrames = headerInfo ? headerInfo.playtimeFrames : 0;

        if (
          !entryHasPlaytime &&
          Number.isFinite(framesOnSave) &&
          framesOnSave > 0 &&
          framesOnSave >= headerFrames
        ) {
          entry.playtimeFrames = framesOnSave;
          entry.playtime = this.formatFrames(framesOnSave);
          changed = true;
        }

        // 成功读出快照内容后，无论有没有补到字段都记上标记：
        // 老快照可能本来就没有地图 / 时长，反复解压整份存档没有意义。
        entry.payloadBackfillChecked = true;
        delete entry.payloadBackfillFailedAt;
        anyChanged = true;

        const meta = this.readMeta(entry.id);
        if (meta) {
          if (changed) {
            meta.mapId = entry.mapId;
            meta.mapName = entry.mapName;
            meta.playtimeFrames = entry.playtimeFrames;
            meta.playtime = entry.playtime;
          }
          meta.payloadBackfillChecked = true;
          delete meta.payloadBackfillFailedAt;
          this.writeMeta(meta);
        }
      } catch (error: any) {
        // 解码失败时记下时间，24 小时内不再反复解压同一份坏载荷。
        this.markPayloadBackfillFailed(entry, now);
        anyChanged = true;
        console.warn(
          "[cheat plugin] 从快照数据回填元数据失败",
          entry.id,
          error,
        );
      }
    }

    return anyChanged;
  }

  static markPayloadBackfillFailed(this: any, entry: any, now = Date.now()) {
    entry.payloadBackfillFailedAt = now;

    try {
      const meta = this.readMeta(entry.id);

      if (meta) {
        meta.payloadBackfillFailedAt = now;
        this.writeMeta(meta);
      }
    } catch (error: any) {
      // 只影响下次是否重试，不影响面板加载
    }
  }

  static getStats(this: any) {
    if (!this.isLocalMode()) {
      return {
        count: 0,
        autoCount: 0,
        manualCount: 0,
        missingCount: 0,
        bytes: 0,
      };
    }

    // 直接读索引，不经过 listBackups：统计只关心记录本身，
    // 没必要为了数字去 stat 每个快照文件
    const entries = this.readIndex();
    let missingCount = 0;
    let bytes = 0;

    for (const entry of entries) {
      if (this.isSnapshotPresent(entry)) {
        bytes += Number(entry.sizeBytes) || 0;
      } else {
        missingCount++;
      }
    }

    return {
      count: entries.length,
      autoCount: entries.filter((item: any) => item.kind === BACKUP_KIND_AUTO)
        .length,
      manualCount: entries.filter(
        (item: any) => item.kind === BACKUP_KIND_MANUAL,
      ).length,
      missingCount: missingCount,
      // 文件已丢失的快照不应再计入占用
      bytes: bytes,
    };
  }

  static createSnapshot(
    this: any,
    slot: any,
    kind = BACKUP_KIND_MANUAL,
    label = "",
    options: any = {},
  ) {
    // 压缩 / 写 payload 可能很慢（MZ pako），放到索引锁外；只在读索引
    // 生成 id、合并索引和裁剪时短暂持锁。
    return this.createSnapshotUnlocked(slot, kind, label, options);
  }

  static createSnapshotUnlocked(
    this: any,
    slot: any,
    kind = BACKUP_KIND_MANUAL,
    label = "",
    options: any = {},
  ) {
    slot = Number(slot);

    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    if (!Number.isInteger(slot) || slot < 1) {
      throw new Error(t("saveBackup.invalidSlot"));
    }

    const text = this.readSaveText(slot);
    if (!text) {
      throw new Error(t("saveBackup.saveSlotUnreadable", { slot }));
    }

    const saveMeta = this.parseSaveMeta(slot, text);

    // 生成不冲突的 id，并确保索引文件存在：否则下面写 payload 元数据后，
    // 合并阶段的 readIndex 会把它当成「索引丢失后从元数据重建」的既有条目。
    const knownIds = new Set<string>();

    this.withIndexLock(() => {
      const entries = this.readIndex();

      for (const entry of entries) {
        knownIds.add(String(entry.id));
      }

      this.writeIndex(entries);
    });

    const codec = this.getSnapshotCodec();
    const meta: Record<string, any> = {
      id: this.generateId(kind, slot, knownIds),
      slot: slot,
      kind: kind,
      createdAt: Date.now(),
      label: String(label || "").slice(0, MAX_NAME_LENGTH),
      sizeBytes: this.getTextByteLength(text),
      // 快照载荷使用与当前引擎一致的编码，方便直接改名为存档文件
      codec: codec,
      saveExt: this.getPayloadExtension(codec),
      // 快照对应的存档信息：地图 / 时长 / 存档时间，来源见 parseSaveMeta
      mapId: saveMeta.mapId,
      mapName: saveMeta.mapName,
      savefileTime: saveMeta.savefileTime,
      savefileTimeText: saveMeta.savefileTimeText,
      playtimeFrames: saveMeta.playtimeFrames,
      playtime: saveMeta.playtime,
      gameVersion: this.getGameVersion(),
    };

    // 只有自动快照需要记「是内存档之后第几次自动快照」，手动快照不参与节流
    if (Number.isFinite(options.saveCount)) {
      meta.saveCount = Number(options.saveCount);
    }

    this.writePayload(meta, text);

    const entry = {
      id: meta.id,
      slot: meta.slot,
      kind: meta.kind,
      createdAt: meta.createdAt,
      label: meta.label,
      sizeBytes: meta.sizeBytes,
      codec: meta.codec,
      saveExt: meta.saveExt,
      mapId: meta.mapId,
      mapName: meta.mapName,
      savefileTime: meta.savefileTime,
      savefileTimeText: meta.savefileTimeText,
      playtimeFrames: meta.playtimeFrames,
      playtime: meta.playtime,
      gameVersion: meta.gameVersion,
      saveCount: meta.saveCount,
      payloadFile: meta.payloadFile,
    };

    this.withIndexLock(() => {
      const entries = this.readIndex();

      // 另一个窗口刚好生成了同一个 id（概率极低）：不要覆盖。
      if (!entries.some((item: any) => item.id === meta.id)) {
        entries.push(entry);
        this.writeIndex(entries);
      }
    });

    this.pruneAutoBackups(slot);

    return meta;
  }

  static getGameVersion(this: any) {
    try {
      const version = $dataSystem && $dataSystem.versionId;
      return typeof version === "string" || typeof version === "number"
        ? String(version)
        : "";
    } catch (error: any) {
      return "";
    }
  }

  // 每个槽只保留最近 N 份自动快照（N 取自设置），超出部分连磁盘文件一起删。
  // 按槽分别裁剪，手动快照永远不会被自动清理。
  static pruneAutoBackups(this: any, slot: any) {
    return this.withIndexLock(() => this.pruneAutoBackupsUnlocked(slot));
  }

  static pruneAutoBackupsUnlocked(this: any, slot: any) {
    const keepCount = this.getSettings().autoKeep;
    const all = this.readIndex();
    const autos = all
      .filter(
        (entry: any) => entry.slot === slot && entry.kind === BACKUP_KIND_AUTO,
      )
      .sort((a: any, b: any) => Number(b.createdAt) - Number(a.createdAt));

    const removable = autos.slice(keepCount);
    if (removable.length === 0) {
      return 0;
    }

    const removedIds = new Set(removable.map((entry: any) => entry.id));

    // 先删文件再写索引：中途失败最多留下孤儿文件，不会出现「索引指向空文件」
    for (const entry of removable) {
      this.removeSnapshotFiles(entry);
    }

    this.writeIndex(all.filter((entry: any) => !removedIds.has(entry.id)));

    return removable.length;
  }

  static removeSnapshotFiles(this: any, entry: any) {
    const fs = this.requireFs();
    const payloadFile = this.findPayloadPath(entry);
    const files = [payloadFile, this.getMetaPath(entry.id)];

    for (const file of files) {
      try {
        if (!file || !this.isPathInsideBackupDir(file)) {
          continue;
        }

        if (fs.existsSync(file)) {
          fs.unlinkSync(file);
        }
      } catch (error: any) {
        console.warn("[cheat plugin] 删除快照文件失败", file, error);
      }
    }
  }

  static renameBackup(this: any, id: any, newLabel: any) {
    return this.withIndexLock(() => this.renameBackupUnlocked(id, newLabel));
  }

  static renameBackupUnlocked(this: any, id: any, newLabel: any) {
    const label = String(newLabel || "")
      .trim()
      .slice(0, MAX_NAME_LENGTH);
    const entries = this.readIndex();
    const entry = entries.find((item: any) => item.id === id);

    if (!entry) {
      throw new Error(t("saveBackup.snapshotMissing"));
    }

    entry.label = label;

    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    this.writeIndex(entries);

    const meta = this.readMeta(id);
    if (meta) {
      meta.label = label;
      this.writeMeta(meta);
    }

    return label;
  }

  static deleteBackup(this: any, id: any) {
    return this.withIndexLock(() => this.deleteBackupUnlocked(id));
  }

  static deleteBackupUnlocked(this: any, id: any) {
    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    const entries = this.readIndex();
    const entry = entries.find((item: any) => item.id === id);

    if (!entry) {
      throw new Error(t("saveBackup.snapshotMissing"));
    }

    this.removeSnapshotFiles(entry);
    this.writeIndex(entries.filter((item: any) => item.id !== id));
  }

  static clearBackups(this: any, kind = null) {
    return this.withIndexLock(() => this.clearBackupsUnlocked(kind));
  }

  static clearBackupsUnlocked(this: any, kind = null) {
    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    const entries = this.readIndex();
    const targets = kind
      ? entries.filter((item: any) => item.kind === kind)
      : entries;

    for (const entry of targets) {
      this.removeSnapshotFiles(entry);
    }

    this.writeIndex(
      kind ? entries.filter((item: any) => item.kind !== kind) : [],
    );

    return targets.length;
  }

  /* ------------------------------------------------------------- 还原 */

  // 还原前给「将被覆盖的存档」留一份自动快照 —— 这是还原可回退的保证。
  // 但如果这份存档刚被留过快照（记录里的 saveCount 与当前一致），就不再重复留。
  //
  // 返回值必须是三态，调用方才能区分「不需要备份」「已有等价快照」和
  // 「备份失败」：以前统一返回 null，备份失败时还原仍会继续覆盖且谎报已备份。
  static backupCurrentSave(this: any, slot: any) {
    if (!this.hasSave(slot)) {
      return { status: "skipped", reason: "no-save" };
    }

    const saveCount = this.getSaveCount();
    const newest = this.findNewestAutoSnapshot(slot);

    // saveCount 为 0 时无法判断是否同一次存档，不去重，宁可多留一份。
    // 导入快照可能来自另一局 / 另一个游戏，即使 saveCount 相同也不能当作
    // 「当前存档已经留过档」，否则还原前会跳过覆盖前的安全备份。
    if (
      saveCount > 0 &&
      newest &&
      !newest.imported &&
      Number(newest.saveCount) === saveCount
    ) {
      return { status: "skipped", reason: "deduped", snapshot: newest };
    }

    try {
      const snapshot = this.createSnapshot(slot, BACKUP_KIND_AUTO, "", {
        saveCount: saveCount,
      });

      return { status: "created", snapshot: snapshot };
    } catch (error: any) {
      console.warn("[cheat plugin] 还原前自动快照失败", error);
      return { status: "failed", error: error };
    }
  }

  // 该槽位最近的一份自动快照（用来判断「当前存档是否已经留过档」）
  static findNewestAutoSnapshot(this: any, slot: any) {
    const key = Number(slot);

    if (!Number.isInteger(key) || key < 1) {
      return null;
    }

    const autos = this.readIndex()
      .filter(
        (entry: any) =>
          Number(entry.slot) === key && entry.kind === BACKUP_KIND_AUTO,
      )
      .sort((a: any, b: any) => Number(b.createdAt) - Number(a.createdAt));

    return autos.length > 0 ? autos[0] : null;
  }

  // MZ 的全局索引在 save/global.rmmzsave 里（pako 压缩的数组）。
  // DataManager.loadGlobalInfo() 是异步的，无法在同步的还原流程里等待，
  // 这里直接读文件补一份；文件不存在按空索引处理。
  static readMZGlobalInfo(this: any) {
    try {
      const storage = getStorageManager();
      let filePath =
        storage && typeof storage.filePath === "function"
          ? storage.filePath("global")
          : "";

      if (!filePath) {
        // 兜底目录与标准 MZ 一致；自定义扩展名仍以 StorageManager.filePath 为准。
        try {
          const path = require("path");
          filePath = path.join(getAppRoot(), "save", "global.rmmzsave");
        } catch (error: any) {
          return null;
        }
      }

      const fs = this.requireFs();

      if (!fs.existsSync(filePath)) {
        return [];
      }

      const text = this.decodeEngineSaveText(
        fs.readFileSync(filePath, { encoding: "utf8" }),
      );

      if (!text) {
        return null;
      }

      const parsed = JSON.parse(text);
      return Array.isArray(parsed) ? parsed : null;
    } catch (error: any) {
      console.warn(
        "[cheat plugin] 直接从 global 文件读取 MZ 存档索引失败",
        error,
      );
      return null;
    }
  }

  // 还原只是替换了磁盘上的 fileN 存档，游戏的读档列表读的是 global 索引。
  // 不更新索引会出现两种问题：
  //   1. 还原到空槽位后，读档列表里看不到这个新存档；
  //   2. 还原到已有槽位后，列表里的时长 / 头像 / 时间还是旧存档的。
  static updateGlobalInfoAfterRestore(
    this: any,
    slot: any,
    sourceSlot: any,
    jsonText: any,
  ) {
    try {
      const saveObject = this.parseAnySaveData(jsonText) || {};
      const system = saveObject.system || {};
      const rawFrames =
        system._framesOnSave !== undefined
          ? Number(system._framesOnSave)
          : system._playtime !== undefined
            ? Number(system._playtime)
            : NaN;
      const playtimeText = this.formatFrames(rawFrames) || "";
      const now = Date.now();

      // MZ：DataManager._globalInfo 是数组，savefileInfo(slot) 取条目
      if (this.isMZ()) {
        let all = DataManager._globalInfo;

        // 面板可能在全局索引加载前调用。MZ 的 loadGlobalInfo() 是异步的
        // 并且不返回数组（返回 undefined），`loadGlobalInfo() || _globalInfo`
        // 实际拿不到东西。这里直接解码 save/global.rmmzsave，并把结果写回
        // DataManager._globalInfo，后面 saveGlobalInfo() 才会保存合并后的数组。
        if (!Array.isArray(all)) {
          all = this.readMZGlobalInfo();
        }

        if (!Array.isArray(all)) {
          return;
        }

        DataManager._globalInfo = all;

        // 源槽位的存档可能已被删除；这时不能退回目标槽位被覆盖前的
        // 旧记录，否则角色 / 头像会继承与还原内容无关的元数据。
        const source = all[sourceSlot] || {};
        const next = { ...source };

        // 源槽位被删除 / 快照来自别处时 globalId 为空，MZ 的
        // isThisGameFile() 会把还原后的存档当成别的游戏，读档列表里不显示。
        next.globalId = next.globalId ?? DataManager._globalId;
        next.title = next.title || $dataSystem?.gameTitle || "";
        next.characters = next.characters || [];
        next.faces = next.faces || [];
        next.playtime = playtimeText || next.playtime || "";
        next.timestamp = now;
        all[slot] = next;

        const result = DataManager.saveGlobalInfo();
        if (result && typeof result.catch === "function") {
          result.catch((error: any) => {
            console.warn("[cheat plugin] 更新 MZ global 存档索引失败", error);
          });
        }

        return;
      }

      // MV：loadGlobalInfo / saveGlobalInfo 同步读写 global.rpgsave
      if (typeof DataManager.loadGlobalInfo !== "function") {
        return;
      }

      const all = DataManager.loadGlobalInfo() || [];
      // 同 MZ 分支：源槽位不存在时不要继承目标槽位的旧元数据
      const source = all[sourceSlot] || {};
      const next = { ...source };

      next.globalId = next.globalId ?? DataManager._globalId;
      next.title = next.title || $dataSystem?.gameTitle || "";
      next.characters = next.characters || [];
      next.faces = next.faces || [];
      next.playtime = playtimeText || next.playtime || "";
      next.timestamp = now;
      all[slot] = next;
      DataManager.saveGlobalInfo(all);
    } catch (error: any) {
      // 更新索引失败不能影响已经写好的存档
      console.warn("[cheat plugin] 更新 global 存档索引失败", error);
    }
  }

  // 还原快照。
  //
  // targetSlot 省略时写回快照自己的槽位（默认行为）；传入别的槽位就是
  // 「还原到自定义槽位」—— 用来把一份快照复制成另一个存档，原槽位不动。
  static restoreBackup(this: any, id: any, targetSlot = null) {
    const meta = this.readMeta(id);

    if (!meta) {
      throw new Error(t("saveBackup.snapshotMissing"));
    }

    const sourceSlot = Number(meta.slot);
    if (!Number.isInteger(sourceSlot) || sourceSlot < 1) {
      throw new Error(t("saveBackup.snapshotSlotInvalid"));
    }

    const slot =
      targetSlot === null || targetSlot === undefined
        ? sourceSlot
        : Number(targetSlot);

    if (!Number.isInteger(slot) || slot < 1) {
      throw new Error(t("saveBackup.targetInvalid"));
    }

    const maxSavefiles = this.maxSavefiles();
    if (maxSavefiles > 0 && slot > maxSavefiles) {
      throw new Error(t("saveBackup.targetTooLarge", { max: maxSavefiles }));
    }

    const isSameSlot = slot === sourceSlot;
    const jsonText = this.readPayload(meta);

    // 损坏 / 被替换的快照绝不能写回存档，先校验再备份。
    this.validateSaveText(jsonText);

    // 只在「会覆盖已有存档」时才留退路。写到空槽位不用备份，
    // 尤其不能去备份目标槽位 —— 那会凭空造出一份空快照。
    let backupResult: {
      status: string;
      reason?: string;
      snapshot?: any;
      error?: any;
    } = { status: "skipped", reason: "no-save" };

    if (this.hasSave(slot)) {
      backupResult = this.backupCurrentSave(slot);

      // 备份失败就不能继续覆盖：否则玩家唯一的回退路径也没了。
      if (backupResult.status === "failed") {
        throw new Error(t("saveBackup.restoreAborted"));
      }
    }

    this.writeSaveText(slot, jsonText);
    this.updateGlobalInfoAfterRestore(slot, sourceSlot, jsonText);
    this.touchBackup(id);

    // 覆盖的是内存里正在玩的那一份时，现在游玩的进度还没写盘，
    // 必须明确提示：先存档再读档，否则会看起来「还原没生效」。
    // 这里用对话框而不是 snackbar —— 这条提示错过就等于白还原一次。
    if (this.getLoadedSlot() === slot) {
      ConfirmDialog.show({
        width: 480,
        message: t("saveBackup.restoredDiskOnly", { slot }),
        actions: [
          {
            icon: "mdi-check",
            label: t("saveBackup.gotIt"),
            color: "green",
            action: ConfirmDialog.close,
          },
        ],
      });
    } else if (isSameSlot) {
      const backupNote =
        backupResult.status === "created"
          ? t("saveBackup.noteAutoBackup")
          : backupResult.reason === "deduped"
            ? t("saveBackup.noteUpToDate")
            : "";

      Alert.success(
        t("saveBackup.restoredSameSlot", { slot, note: backupNote }),
      );
    } else {
      Alert.success(
        t("saveBackup.restoredFromSlot", { slot, source: sourceSlot }),
      );
    }

    return {
      slot: slot,
      sourceSlot: sourceSlot,
      isSameSlot: isSameSlot,
      backup: backupResult,
    };
  }

  static touchBackup(this: any, id: any) {
    return this.withIndexLock(() => this.touchBackupUnlocked(id));
  }

  static touchBackupUnlocked(this: any, id: any) {
    try {
      const entries = this.readIndex();
      const entry = entries.find((item: any) => item.id === id);
      if (!entry) {
        return;
      }

      entry.restoredAt = Date.now();
      entry.restoreCount = (Number(entry.restoreCount) || 0) + 1;
      this.writeIndex(entries);

      const meta = this.readMeta(id);
      if (meta) {
        meta.restoredAt = entry.restoredAt;
        meta.restoreCount = entry.restoreCount;
        this.writeMeta(meta);
      }
    } catch (error: any) {
      // 统计信息写不进去不影响还原结果
      console.warn("[cheat plugin] 更新快照统计失败", error);
    }
  }

  /* --------------------------------------------------------- 复制到本地 */

  // 把「引擎真正在用的存档文件」复制一份到快照目录，方便手工备份 / 发给别人。
  // 这是唯一直接操作引擎存档路径的功能，失败不影响时间机器本身。
  static copySaveFileToLocal(this: any, slot: any) {
    if (!this.isLocalMode()) {
      throw new Error(warnNoNwjs());
    }

    const fs = this.requireFs();
    const path = require("path");
    const source = this.getSaveFilePath(slot);

    if (!source || !fs.existsSync(source)) {
      throw new Error(t("saveBackup.saveFileMissing", { slot }));
    }

    const stamp = this.formatFileTimestamp(Date.now());
    const sourceExtension = path.extname(source);
    const extension = /^\.[A-Za-z0-9._-]+$/.test(sourceExtension)
      ? sourceExtension
      : this.isMZ()
        ? ".rmmzsave"
        : ".rpgsave";
    const target = path.join(
      this.ensureBackupDir(),
      `save${slot}-${stamp}${extension}`,
    );

    fs.copyFileSync(source, target);

    return target;
  }
}

applyStaticMethods(SaveBackupCheat, SaveBackupFormat);
applyStaticMethods(SaveBackupCheat, SaveBackupCodec);
applyStaticMethods(SaveBackupCheat, SaveBackupStore);
applyStaticMethods(SaveBackupCheat, SaveBackupMetadata);
applyStaticMethods(SaveBackupCheat, SaveBackupTransfer);
applyStaticMethods(SaveBackupCheat, SaveBackupSettings);
applyStaticMethods(SaveBackupCheat, SaveBackupSlots);

// installSaveHook 来自 settings.js，applyStaticMethods 之后才挂到类上；
// TS 看不到这层运行时合并，这里按最终合并后的形状调用。
// 独立窗口里 installSaveHook 自身也会拒绝安装（见 save-backup/settings.js）。
if (!isChildCheatWindow()) {
  (SaveBackupCheat as any).installSaveHook();
}
