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

  save(rows: MessageLogRow[], limit: number) {
    try {
      const { fs, path } = this.__dependencies();
      const keep = Math.max(1, Math.trunc(limit) || 1);
      // 紧凑 JSON：消息记录最多 5000 条，缩进格式化会让写入体积接近翻倍，
      // 而每次新消息都会触发一次整文件落盘。
      const payload = JSON.stringify(rows.slice(-keep));
      const dir = path.dirname(this.filePath);

      fs.mkdirSync(dir, { recursive: true });

      const tmpFile = `${this.filePath}.${process.pid}.${this.now()}.tmp`;
      fs.writeFileSync(tmpFile, payload, "utf-8");
      fs.renameSync(tmpFile, this.filePath);
    } catch (error: any) {
      console.warn("[cheat plugin] 写入消息记录文件失败", error);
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
