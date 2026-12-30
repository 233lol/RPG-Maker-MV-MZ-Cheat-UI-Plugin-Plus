// 战斗素材容错：敌群 / 角色引用的图片文件缺失时，进入战斗前先把占位位图
// 放进游戏的 ImageManager 缓存，避免 Sprite 加载缺失文件时触发
// Loading Error / 控制台报错，同时保证战斗仍能正常开始。

export interface BattleAssetDescriptor {
  folder: string;
  name: string;
  hue?: number;
}

interface PathModule {
  join(...parts: string[]): string;
  dirname(value: string): string;
  basename(value: string): string;
  resolve(...parts: string[]): string;
}

interface FsModule {
  readdirSync?: (path: string) => string[];
  existsSync?: (path: string) => boolean;
}

interface UrlModule {
  fileURLToPath?: (url: string) => string;
}

function safeCall(fn: (() => any) | null | undefined, fallback: any = null) {
  if (typeof fn !== "function") {
    return fallback;
  }

  try {
    return fn();
  } catch (error: any) {
    return fallback;
  }
}

function getRequire(game: any): ((name: string) => any) | null {
  const local = game && game.require;

  if (typeof local === "function") {
    return local;
  }

  const globalRequire = (globalThis as any).require;

  return typeof globalRequire === "function" ? globalRequire : null;
}

function getBaseHref(game: any): string {
  return String(
    (game && game.location && game.location.href) ||
      (game && game.document && game.document.baseURI) ||
      (typeof document !== "undefined" && document.baseURI) ||
      (typeof window !== "undefined" &&
        window.location &&
        window.location.href) ||
      "",
  );
}

function filePathFromHref(
  href: string,
  requireFn: ((name: string) => any) | null,
): string {
  if (!/^file:/i.test(href)) {
    return "";
  }

  if (requireFn) {
    try {
      const urlModule: UrlModule | null = requireFn("url");

      if (urlModule && typeof urlModule.fileURLToPath === "function") {
        return urlModule.fileURLToPath(href);
      }
    } catch (error: any) {
      // 缺少 url 模块时退回手工解析
    }
  }

  try {
    const raw = decodeURIComponent(href.replace(/^file:\/\//i, ""));

    return /^\/[A-Za-z]:[\\/]/.test(raw) ? raw.slice(1) : raw;
  } catch (error: any) {
    return "";
  }
}

function loadNodeModules(requireFn: ((name: string) => any) | null) {
  if (!requireFn) {
    return null;
  }

  try {
    const fs: FsModule | null = requireFn("fs");
    const pathModule: PathModule | null = requireFn("path");

    if (
      !fs ||
      !pathModule ||
      typeof pathModule.join !== "function" ||
      typeof pathModule.dirname !== "function" ||
      typeof pathModule.basename !== "function"
    ) {
      return null;
    }

    return { fs, path: pathModule };
  } catch (error: any) {
    return null;
  }
}

function resolveRootDirectory(
  game: any,
  requireFn: ((name: string) => any) | null,
  pathModule: PathModule,
): string {
  const href = getBaseHref(game);

  if (/^file:/i.test(href)) {
    const indexPath = filePathFromHref(href, requireFn);

    return indexPath ? pathModule.dirname(indexPath) : "";
  }

  if (/^chrome-extension:/i.test(href)) {
    const candidates: unknown[] = [];

    try {
      candidates.push(game && game.nw && game.nw.App && game.nw.App.startPath);
    } catch (error: any) {
      // ignore
    }

    try {
      const nwGlobal = (globalThis as any).nw;
      candidates.push(nwGlobal && nwGlobal.App && nwGlobal.App.startPath);
    } catch (error: any) {
      // ignore
    }

    if (requireFn) {
      try {
        const proc = requireFn("process");

        if (proc && typeof proc.cwd === "function") {
          candidates.push(proc.cwd());
        }
      } catch (error: any) {
        // ignore
      }
    }

    try {
      if (
        typeof process !== "undefined" &&
        process &&
        typeof process.cwd === "function"
      ) {
        candidates.push(process.cwd());
      }
    } catch (error: any) {
      // ignore
    }

    for (const candidate of candidates) {
      if (candidate) {
        return String(candidate);
      }
    }
  }

  return "";
}

function resolveAssetDirectories(
  game: any,
  folder: string,
  requireFn: ((name: string) => any) | null,
  pathModule: PathModule,
): string[] {
  const root = resolveRootDirectory(game, requireFn, pathModule);

  if (!root) {
    return [];
  }

  const directories: string[] = [];
  const add = (dir: string) => {
    const resolved = pathModule.resolve(dir);

    if (!directories.includes(resolved)) {
      directories.push(resolved);
    }
  };
  const href = getBaseHref(game);

  // MV 的 NW.js package.json 在游戏根目录、页面在 www/ 下，
  // startPath 可能是游戏根目录（此时资源在 <root>/www/img）或 www 目录本身。
  if (/^chrome-extension:/i.test(href) && /\/www\//i.test(href)) {
    add(pathModule.resolve(root, "www", "img", folder));
  }

  add(pathModule.resolve(root, "img", folder));

  if (/^chrome-extension:/i.test(href) && !/\/www\//i.test(href)) {
    add(pathModule.resolve(root, "www", "img", folder));
  }

  return directories;
}

interface AssetProbeContext {
  game: any;
  requireFn: ((name: string) => any) | null;
  fs: FsModule;
  path: PathModule;
  directoryCache: Map<string, string[] | null>;
}

function readDirectory(
  context: AssetProbeContext,
  directory: string,
): string[] | null {
  const cached = context.directoryCache.get(directory);

  if (cached !== undefined) {
    return cached;
  }

  let entries: string[] | null = null;

  try {
    if (typeof context.fs.readdirSync === "function") {
      const list = context.fs.readdirSync(directory);

      entries = Array.isArray(list) ? list.map((item) => String(item)) : null;
    }
  } catch (error: any) {
    entries = null;
  }

  context.directoryCache.set(directory, entries);

  return entries;
}

function assetNameIsSafe(name: string): boolean {
  return !!name && !/(^|\/)\.\.(\/|$)|[:\\]/.test(name);
}

/**
 * 判断素材文件是否存在。
 * true 存在；false 目录可读且明确不存在；null 无法判断（保持游戏原逻辑）。
 */
function assetFileExists(
  context: AssetProbeContext,
  folder: string,
  name: string,
): boolean | null {
  if (!assetNameIsSafe(name)) {
    return null;
  }

  const directories = resolveAssetDirectories(
    context.game,
    folder,
    context.requireFn,
    context.path,
  );

  if (directories.length === 0) {
    return null;
  }

  const normalizedName = name.replace(/\\/g, "/");
  const nameParts = normalizedName.split("/");
  const fileName = context.path.basename(normalizedName);
  const base = fileName.replace(/\.png$/i, "").toLowerCase();

  if (!base) {
    return null;
  }

  let readableDirectory = false;

  for (const directory of directories) {
    const filePath = context.path.join(directory, ...nameParts);
    const entries = readDirectory(context, context.path.dirname(filePath));

    if (entries) {
      readableDirectory = true;

      // 同时兼容普通 png / MZ 加密 .png_ / MV 加密 .rpgmvp 等扩展名。
      if (entries.some((entry) => entry.toLowerCase().startsWith(base + "."))) {
        return true;
      }
    }
  }

  if (readableDirectory) {
    return false;
  }

  // 没有目录列表接口时，退回到显式的候选文件名探测。
  if (typeof context.fs.existsSync === "function") {
    let checked = false;

    for (const directory of directories) {
      const filePath = context.path.join(directory, ...nameParts);
      const dir = context.path.dirname(filePath);

      for (const ext of ["png", "png_", "rpgmvp", "rpgmvo"]) {
        checked = true;

        try {
          if (
            context.fs.existsSync(
              context.path.join(
                dir,
                `${fileName.replace(/\.png$/i, "")}.${ext}`,
              ),
            )
          ) {
            return true;
          }
        } catch (error: any) {
          // 忽略单个路径的探测异常
        }
      }
    }

    if (checked) {
      return false;
    }
  }

  return null;
}

function addAsset(
  rows: BattleAssetDescriptor[],
  seen: Set<string>,
  folder: string,
  name: unknown,
  hue = 0,
): void {
  const value = String(name || "").trim();

  if (!value) {
    return;
  }

  const key = `${folder}:${value}:${Number(hue) || 0}`;

  if (seen.has(key)) {
    return;
  }

  seen.add(key);
  rows.push({ folder, name: value, hue: Number(hue) || 0 });
}

function readActorAssetInfo(
  game: any,
  actor: any,
): { faceName: string; battlerName: string } {
  const actorId = Number(
    safeCall(
      actor && typeof actor.actorId === "function"
        ? () => actor.actorId()
        : null,
      actor && actor._actorId,
    ),
  );
  const dataActor =
    actorId > 0 && game && game.$dataActors ? game.$dataActors[actorId] : null;

  const faceName = String(
    safeCall(
      actor && typeof actor.faceName === "function"
        ? () => actor.faceName()
        : null,
      actor && actor._faceName !== undefined
        ? actor._faceName
        : (dataActor && dataActor.faceName) || "",
    ) || "",
  );
  const battlerName = String(
    safeCall(
      actor && typeof actor.battlerName === "function"
        ? () => actor.battlerName()
        : null,
      actor && actor._battlerName !== undefined
        ? actor._battlerName
        : (dataActor && dataActor.battlerName) || "",
    ) || "",
  );

  return { faceName, battlerName };
}

/**
 * 收集一场战斗会直接加载的图片素材：敌群成员战斗图、队伍角色头像 / 战斗图、
 * 战场背景与战斗系统图片。
 */
export function collectBattleAssetDescriptors(
  game: any,
  enemyIds: unknown,
): BattleAssetDescriptor[] {
  const rows: BattleAssetDescriptor[] = [];
  const seen = new Set<string>();
  const ids = Array.isArray(enemyIds) ? enemyIds : [];

  if (!game) {
    return rows;
  }

  const sideView = !!safeCall(
    game.$gameSystem && typeof game.$gameSystem.isSideView === "function"
      ? () => game.$gameSystem.isSideView()
      : null,
    false,
  );
  const dataEnemies = Array.isArray(game.$dataEnemies) ? game.$dataEnemies : [];

  for (const rawId of ids) {
    const id = Number(rawId);
    const enemy = Number.isInteger(id) && id > 0 ? dataEnemies[id] : null;

    if (!enemy) {
      continue;
    }

    addAsset(
      rows,
      seen,
      sideView ? "sv_enemies" : "enemies",
      enemy.battlerName,
      Number(enemy.battlerHue) || 0,
    );
  }

  let members: any[] = [];

  try {
    if (game.$gameParty && typeof game.$gameParty.members === "function") {
      const list = game.$gameParty.members();
      members = Array.isArray(list) ? list : [];
    }
  } catch (error: any) {
    members = [];
  }

  for (const actor of members) {
    const info = readActorAssetInfo(game, actor);

    if (info.faceName) {
      addAsset(rows, seen, "faces", info.faceName);
    }

    if (sideView && info.battlerName) {
      addAsset(rows, seen, "sv_actors", info.battlerName);
    }
  }

  const system = game.$gameSystem || null;
  const battleback1 = safeCall(
    system && typeof system.battleback1Name === "function"
      ? () => system.battleback1Name()
      : null,
    "",
  );
  const battleback2 = safeCall(
    system && typeof system.battleback2Name === "function"
      ? () => system.battleback2Name()
      : null,
    "",
  );

  addAsset(rows, seen, "battlebacks1", battleback1);
  addAsset(rows, seen, "battlebacks2", battleback2);

  for (const name of ["Shadow2", "Weapons1", "Weapons2", "Weapons3"]) {
    addAsset(rows, seen, "system", name);
  }

  return rows;
}

function createEmptyBitmap(game: any): any {
  const BitmapCtor =
    (game && typeof game.Bitmap === "function" && game.Bitmap) ||
    (typeof globalThis !== "undefined" &&
      typeof (globalThis as any).Bitmap === "function" &&
      (globalThis as any).Bitmap) ||
    null;

  if (!BitmapCtor) {
    return null;
  }

  try {
    const bitmap = new BitmapCtor(1, 1);

    if (bitmap && typeof bitmap.isReady !== "function") {
      bitmap.isReady = () => true;
    }

    if (bitmap && typeof bitmap.isError !== "function") {
      bitmap.isError = () => false;
    }

    return bitmap;
  } catch (error: any) {
    return null;
  }
}

function injectEmptyBitmap(game: any, asset: BattleAssetDescriptor): boolean {
  const manager =
    (game && game.ImageManager) ||
    (typeof globalThis !== "undefined"
      ? (globalThis as any).ImageManager
      : null);

  if (!manager) {
    return false;
  }

  const bitmap = createEmptyBitmap(game);

  if (!bitmap) {
    return false;
  }

  try {
    const folder = `img/${asset.folder}/`;

    if (manager._cache && typeof manager._cache === "object") {
      // MZ：ImageManager._cache 以完整 url（含 .png）为 key。
      const encoded = encodeURIComponent(asset.name).replace(/%2F/g, "/");
      const url = folder + encoded + ".png";
      const cache = url.includes("/system/")
        ? manager._system || (manager._system = {})
        : manager._cache;
      const existing = cache[url];

      if (existing && !(existing.isError && existing.isError())) {
        return false;
      }

      cache[url] = bitmap;
      return true;
    }

    if (manager._imageCache && typeof manager._imageCache === "object") {
      // MV：ImageManager._imageCache 以 path + ':' + hue 为 key。
      const path = folder + encodeURIComponent(asset.name) + ".png";
      const hue = Number(asset.hue) || 0;
      const key =
        typeof manager._generateCacheKey === "function"
          ? manager._generateCacheKey(path, hue)
          : `${path}:${hue}`;
      const existing =
        typeof manager._imageCache.get === "function"
          ? manager._imageCache.get(key)
          : null;

      if (existing && !(existing.isError && existing.isError())) {
        return false;
      }

      if (typeof manager._imageCache.add === "function") {
        manager._imageCache.add(key, bitmap);
        return true;
      }

      const items = manager._imageCache._items;

      if (items && typeof items === "object") {
        items[key] = { bitmap, touch: Date.now(), key };
        return true;
      }
    }
  } catch (error: any) {
    return false;
  }

  return false;
}

/**
 * 进入战斗前检查并补齐缺失的战斗图片。返回实际替换的素材列表。
 * 无法判断文件是否存在（例如非 file:// 环境）时不改动游戏逻辑。
 */
export function prepareBattleAssets(
  game: any,
  enemyIds: unknown,
): BattleAssetDescriptor[] {
  const descriptors = collectBattleAssetDescriptors(game, enemyIds);

  if (descriptors.length === 0) {
    return [];
  }

  const requireFn = getRequire(game);
  const modules = loadNodeModules(requireFn);

  if (!modules) {
    return [];
  }

  const context: AssetProbeContext = {
    game,
    requireFn,
    fs: modules.fs,
    path: modules.path,
    directoryCache: new Map<string, string[] | null>(),
  };
  const missing: BattleAssetDescriptor[] = [];

  for (const descriptor of descriptors) {
    if (
      assetFileExists(context, descriptor.folder, descriptor.name) !== false
    ) {
      continue;
    }

    if (injectEmptyBitmap(game, descriptor)) {
      missing.push(descriptor);
    }
  }

  return missing;
}

export function prepareTroopBattleAssets(
  game: any,
  troopId: number,
): BattleAssetDescriptor[] {
  const id = Number(troopId);
  const troops = game && game.$dataTroops;
  const troop =
    Array.isArray(troops) || (troops && typeof troops === "object")
      ? troops[id]
      : null;

  if (!troop || !Array.isArray(troop.members)) {
    return [];
  }

  const enemyIds = troop.members
    .map((member: any) => Number(member && member.enemyId))
    .filter((enemyId: number) => Number.isInteger(enemyId) && enemyId > 0);

  return prepareBattleAssets(game, enemyIds);
}
