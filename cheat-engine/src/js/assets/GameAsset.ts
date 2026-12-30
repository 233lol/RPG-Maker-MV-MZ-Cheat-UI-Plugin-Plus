// 游戏自带美术资源（图标 / 头像 / 行走图 / 战斗图）的只读描述。
//
// 组件只拿到描述对象，真正的 Bitmap 由 ImageManager 加载；这里不缓存、
// 不修改引擎数据，方便预览页和单元测试替换全局 ImageManager。

export type GameAssetType =
  | "icon"
  | "face"
  | "character"
  | "battler"
  | "enemy"
  | "picture";

export type GameAssetDescriptor = {
  type: GameAssetType;
  name: string;
  index?: number;
  hue?: number;
  sideView?: boolean;
};

export type GameAssetRect = { sx: number; sy: number; sw: number; sh: number };

const TABLES: Record<string, string> = {
  item: "$dataItems",
  weapon: "$dataWeapons",
  armor: "$dataArmors",
  skill: "$dataSkills",
  state: "$dataStates",
};

const ICON_SIZE = 32;
const ICON_COLUMNS = 16;
const FACE_COLUMNS = 4;

function valueOf(record: any, key: string, fallback: any): any {
  if (!record) {
    return fallback;
  }

  if (typeof record[key] === "function") {
    const value = record[key]();

    return value === undefined || value === null ? fallback : value;
  }

  return record[key] === undefined || record[key] === null
    ? fallback
    : record[key];
}

function actorRecord(game: any, id: number): any {
  const live = game && game.$gameActors && game.$gameActors._data;
  const data = game && game.$dataActors;

  return (
    (live && live[id]) || (data && data[id]) || null
  );
}

function enemyRecord(game: any, id: number): any {
  const rows = game && game.$dataEnemies;

  return rows && rows[id] ? rows[id] : null;
}

function isSideView(game: any): boolean {
  try {
    return !!(
      game &&
      game.$gameSystem &&
      typeof game.$gameSystem.isSideView === "function" &&
      game.$gameSystem.isSideView()
    );
  } catch (error: any) {
    return false;
  }
}

/**
 * 把一个数据库记录 / 角色转换成 Assets 描述。
 */
export function describeGameAsset(
  game: any,
  kind: string,
  id: number,
): GameAssetDescriptor | null {
  const recordId = Number(id);

  if (!game || !Number.isInteger(recordId) || recordId <= 0) {
    return null;
  }

  if (kind === "actor" || kind === "actorSprite") {
    const actor = actorRecord(game, recordId);

    if (!actor) {
      return null;
    }

    const faceName = String(valueOf(actor, "faceName", ""));
    const characterName = String(valueOf(actor, "characterName", ""));

    if (kind === "actor" && faceName) {
      return {
        type: "face",
        name: faceName,
        index: Number(valueOf(actor, "faceIndex", 0)) || 0,
      };
    }

    if (!characterName) {
      return null;
    }

    return {
      type: "character",
      name: characterName,
      index: Number(valueOf(actor, "characterIndex", 0)) || 0,
    };
  }

  if (kind === "battler") {
    const actor = actorRecord(game, recordId);
    const data = game.$dataActors && game.$dataActors[recordId];
    const name = String(
      valueOf(actor, "battlerName", (data && data.battlerName) || ""),
    );

    return name ? { type: "battler", name } : null;
  }

  if (kind === "enemy") {
    const record = enemyRecord(game, recordId);
    const name = record ? String(record.battlerName || "") : "";

    return name
      ? {
          type: "enemy",
          name,
          hue: Number(record.battlerHue) || 0,
          sideView: isSideView(game),
        }
      : null;
  }

  const table = TABLES[kind];
  const rows = table ? game[table] : null;
  const record = rows && rows[recordId];

  return record
    ? { type: "icon", name: "IconSet", index: Number(record.iconIndex) || 0 }
    : null;
}

/**
 * 源矩形：图标 / 脸图 / 行走图按网格切分，战斗图使用整张图。
 */
export function assetSourceRect(
  descriptor: GameAssetDescriptor,
  imageWidth: number,
  imageHeight: number,
): GameAssetRect {
  const width = Math.max(0, Math.trunc(Number(imageWidth) || 0));
  const height = Math.max(0, Math.trunc(Number(imageHeight) || 0));

  if (descriptor.type === "icon") {
    const index = Math.max(0, Math.trunc(Number(descriptor.index) || 0));
    // MZ 允许通过 $dataSystem.iconSize 自定义图标尺寸；原版图标表固定 16 列，
    // 所以用实际图片宽度 / 16 计算格子大小，标准 512px 正好是 32px。
    const size =
      width > 0 && width % ICON_COLUMNS === 0
        ? width / ICON_COLUMNS
        : ICON_SIZE;

    return {
      sx: (index % ICON_COLUMNS) * size,
      sy: Math.floor(index / ICON_COLUMNS) * size,
      sw: size,
      sh: size,
    };
  }

  if (descriptor.type === "face") {
    const index = Math.max(0, Math.trunc(Number(descriptor.index) || 0));

    // 标准脸图 4x2、每格 144px；合成脸图尺寸可能不同，仍按 4x2 切。
    if (width > 0 && height > 0 && Math.abs(width / height - 2) < 0.05) {
      const cellWidth = width / FACE_COLUMNS;
      const cellHeight = height / 2;

      return {
        sx: (index % FACE_COLUMNS) * cellWidth,
        sy: Math.floor(index / FACE_COLUMNS) * cellHeight,
        sw: cellWidth,
        sh: cellHeight,
      };
    }

    if (width > 0 && height > 0) {
      return { sx: 0, sy: 0, sw: width, sh: height };
    }

    return {
      sx: (index % FACE_COLUMNS) * 144,
      sy: Math.floor(index / FACE_COLUMNS) * 144,
      sw: 144,
      sh: 144,
    };
  }

  if (descriptor.type === "character") {
    if (width <= 0 || height <= 0) {
      return { sx: 0, sy: 0, sw: 48, sh: 48 };
    }

    const big = /^[!$]*\$/.test(descriptor.name);
    const columns = big ? 3 : 12;
    const rows = big ? 4 : 8;
    const cellWidth = width / columns;
    const cellHeight = height / rows;
    const index = big
      ? 0
      : Math.max(0, Math.min(7, Math.trunc(Number(descriptor.index) || 0)));
    const pattern = 1;
    const direction = 0;

    return {
      sx: ((big ? 0 : (index % 4) * 3) + pattern) * cellWidth,
      sy: ((big ? 0 : Math.floor(index / 4) * 4) + direction) * cellHeight,
      sw: cellWidth,
      sh: cellHeight,
    };
  }

  return {
    sx: 0,
    sy: 0,
    sw: width || 1,
    sh: height || 1,
  };
}

/**
 * 选择对应的 ImageManager 加载函数；缺失时返回 null，组件降级为占位图标。
 */
export function loadGameAssetBitmap(
  manager: any,
  descriptor: GameAssetDescriptor,
): any {
  if (!manager) {
    return null;
  }

  try {
    if (descriptor.type === "icon") {
      return typeof manager.loadSystem === "function"
        ? manager.loadSystem("IconSet")
        : null;
    }

    if (descriptor.type === "face") {
      return typeof manager.loadFace === "function"
        ? manager.loadFace(descriptor.name)
        : null;
    }

    if (descriptor.type === "character") {
      return typeof manager.loadCharacter === "function"
        ? manager.loadCharacter(descriptor.name)
        : null;
    }

    if (descriptor.type === "battler") {
      return typeof manager.loadSvActor === "function"
        ? manager.loadSvActor(descriptor.name)
        : null;
    }

    if (descriptor.type === "enemy") {
      if (descriptor.sideView && typeof manager.loadSvEnemy === "function") {
        return manager.loadSvEnemy(descriptor.name, descriptor.hue || 0);
      }

      return typeof manager.loadEnemy === "function"
        ? manager.loadEnemy(descriptor.name, descriptor.hue || 0)
        : null;
    }

    if (descriptor.type === "picture") {
      return typeof manager.loadPicture === "function"
        ? manager.loadPicture(descriptor.name)
        : null;
    }
  } catch (error: any) {
    return null;
  }

  return null;
}
