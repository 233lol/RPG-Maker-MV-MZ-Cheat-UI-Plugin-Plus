import { getCheatSettingsPath } from "../SettingsPath.js";

export interface MessageLogRow {
  id: number;
  text: string;
  rawText: string;
  type: string;
  speaker: string;
  speakerDisplay: string;
  textStyle: string;
  faceName: string;
  faceIndex: number;
  actorId: number;
  speakerIcon: number;
  pictureName: string;
  mapId: number;
  mapName: string;
  timestamp: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function integer(value: unknown): number {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

export function normalizePersistedRow(value: unknown): MessageLogRow | null {
  if (!isPlainObject(value) || typeof value.text !== "string") {
    return null;
  }

  const id = Number(value.id);

  if (!Number.isFinite(id)) {
    return null;
  }

  return {
    id: Math.trunc(id),
    text: value.text,
    rawText: text(value.rawText),
    type: text(value.type) || "message",
    speaker: text(value.speaker),
    speakerDisplay: text(value.speakerDisplay),
    textStyle: text(value.textStyle),
    faceName: text(value.faceName),
    faceIndex: integer(value.faceIndex),
    actorId: integer(value.actorId),
    speakerIcon: integer(value.speakerIcon),
    pictureName: text(value.pictureName),
    mapId: integer(value.mapId),
    mapName: text(value.mapName),
    timestamp: text(value.timestamp),
  };
}

export class MessageLogStorage {
  // 构造函数里赋值的实例字段；declare 只做类型声明，不产生运行时字段。
  declare filePath: string;
  declare getFs: () => any;
  declare getPath: () => any;
  declare now: () => number;
  declare writeToken: number;
  declare directoryReady: boolean;

  constructor(
    filePath: string,
    dependencies: {
      getFs?: () => any;
      getPath?: () => any;
      now?: () => number;
    } = {},
  ) {
    this.filePath = filePath;
    this.getFs =
      dependencies.getFs ||
      (() => {
        return require("fs");
      });
    this.getPath =
      dependencies.getPath ||
      (() => {
        return require("path");
      });
    this.now = dependencies.now || (() => Date.now());
    this.writeToken = 0;
    this.directoryReady = false;
  }

  __dependencies(): { fs: any; path: any } {
    return { fs: this.getFs(), path: this.getPath() };
  }

  isAvailable(): boolean {
    try {
      this.__dependencies();
      return true;
    } catch (error: any) {
      return false;
    }
  }

  load(limit: number): MessageLogRow[] {
    try {
      const { fs } = this.__dependencies();

      if (!fs.existsSync(this.filePath)) {
        return [];
      }

      const raw = fs.readFileSync(this.filePath, "utf-8");
      const parsed = JSON.parse(raw);

      if (!Array.isArray(parsed)) {
        this.__quarantine();
        return [];
      }

      const rows = parsed
        .map((row) => normalizePersistedRow(row))
        .filter((row) => !!row);

      return rows.slice(-Math.max(1, Math.trunc(limit) || 1));
    } catch (error: any) {
      console.warn("[cheat plugin] 读取消息记录文件失败，已忽略", error);
      this.__quarantine();
      return [];
    }
  }

  save(rows: MessageLogRow[], limit: number, options: any = {}) {
    try {
      const { fs, path } = this.__dependencies();
      const keep = Math.max(1, Math.trunc(limit) || 1);
      // 紧凑 JSON：消息记录最多 5000 条，缩进格式化会让写入体积接近翻倍，
      // 而每次新消息都会触发一次整文件落盘。
      const payload = JSON.stringify(rows.slice(-keep));
      const dir = path.dirname(this.filePath);

      // 目录通常只在第一次写时创建；每 800ms 的防抖写不必重复系统调用。
      if (!this.directoryReady) {
        fs.mkdirSync(dir, { recursive: true });
        this.directoryReady = true;
      }

      const token = ++this.writeToken;
      const tmpFile = `${this.filePath}.${process.pid}.${this.now()}.${token}.tmp`;

      if (!options || !options.async) {
        fs.writeFileSync(tmpFile, payload, "utf-8");
        fs.renameSync(tmpFile, this.filePath);
        return null;
      }

      // 常驻游玩时的落盘不阻塞主线程；beforeunload 仍走同步路径。
      return new Promise<void>((resolve) => {
        fs.writeFile(tmpFile, payload, "utf-8", (writeError: any) => {
          if (writeError) {
            console.warn("[cheat plugin] 写入消息记录文件失败", writeError);
            // 目录可能被外部删掉：下次写重新创建。
            this.directoryReady = false;
            try {
              fs.unlinkSync(tmpFile);
            } catch (error: any) {
              // ignore
            }
            resolve();
            return;
          }

          if (token !== this.writeToken) {
            // 已经有更新的写入（同步 flush 或更新的防抖写）；不要用旧快照覆盖它。
            try {
              fs.unlinkSync(tmpFile);
            } catch (error: any) {
              // ignore
            }
            resolve();
            return;
          }

          fs.rename(tmpFile, this.filePath, (renameError: any) => {
            if (renameError) {
              console.warn("[cheat plugin] 写入消息记录文件失败", renameError);
              this.directoryReady = false;
              try {
                fs.unlinkSync(tmpFile);
              } catch (error: any) {
                // ignore
              }
            }

            resolve();
          });
        });
      });
    } catch (error: any) {
      console.warn("[cheat plugin] 写入消息记录文件失败", error);
      this.directoryReady = false;
      return null;
    }
  }

  clear() {
    try {
      const { fs } = this.__dependencies();

      if (fs.existsSync(this.filePath)) {
        fs.unlinkSync(this.filePath);
      }
    } catch (error: any) {
      console.warn("[cheat plugin] 清空消息记录文件失败", error);
    }
  }

  __quarantine() {
    try {
      const { fs } = this.__dependencies();

      if (!fs.existsSync(this.filePath)) {
        return;
      }

      fs.renameSync(this.filePath, `${this.filePath}.corrupt-${this.now()}`);
    } catch (error: any) {
      // 备份失败不影响主流程
    }
  }
}

export function createMessageLogStorage() {
  return new MessageLogStorage(getCheatSettingsPath("message-log.json"));
}
