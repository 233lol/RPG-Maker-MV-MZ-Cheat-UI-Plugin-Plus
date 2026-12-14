// 界面可选素材（头像 / 行走图 / 战斗图 / 图标）的统一加载入口。
//
// 依次尝试：
// 1. KCDev 等插件的合成素材（缓存位图或按图层现场合成）；
// 2. 游戏 ImageManager（与游戏内表现一致，包含引擎自己的加密支持）；
// 3. 加密图片兜底（ImageManager 加载失败时按引擎解密接口单独读取）。
//
// 加载失败只返回 null，不向游戏的 ImageManager 缓存写入错误位图。

import { compositeSource, composeOptionalFace } from "./CompositeAssets.js";
import { encryptedImageState, loadEncryptedBitmap } from "./EncryptedImage.js";
import {
  loadGameAssetBitmap,
  type GameAssetDescriptor,
} from "./GameAsset.js";

const MAX_CACHE = 64;
const MAX_COMPOSITE_DEPTH = 8;
const READY_TIMEOUT_MS = 8000;
// 素材文件不常变动；同一张缺失头像被多个角色 / 多个格子引用时只探测一次。
const MAX_EXISTENCE_CACHE = 256;

const ASSET_FOLDERS: Record<string, string> = {
  face: "faces",
  character: "characters",
  battler: "sv_actors",
  enemy: "enemies",
  icon: "system",
  picture: "pictures",
  tileset: "tilesets",
};

const cache = new Map<string, Promise<any>>();
const existenceCache = new Map<string, boolean | null>();

function cacheKey(asset: GameAssetDescriptor): string {
  return [
    asset.type,
    asset.name,
    asset.index || 0,
    asset.hue || 0,
    asset.sideView ? 1 : 0,
  ].join(":");
}

/**
 * 加载可选素材，返回与 Bitmap 兼容的对象（或 null）。
 * 同一个素材重复渲染时复用同一个 Promise。
 */
export function loadOptionalAssetBitmap(
  game: any,
  asset: GameAssetDescriptor,
): Promise<any> {
  if (!game || !asset || !asset.name) {
    return Promise.resolve(null);
  }

  const key = cacheKey(asset);
  const cached = cache.get(key);

  if (cached) {
    return cached;
  }

  const pending = resolveAsset(game, asset, new Set<string>());

  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next();

    if (!oldest.done) {
      cache.delete(oldest.value);
    }
  }

  cache.set(key, pending);

  return pending;
}

/** 测试 / 切换游戏后清空缓存。 */
export function clearOptionalAssetCache(): void {
  cache.clear();
  existenceCache.clear();
}

async function resolveAsset(
  game: any,
  asset: GameAssetDescriptor,
  seen: Set<string>,
): Promise<any> {
  const source = compositeSource(game, asset);

  if (source) {
    if (source.bitmap) {
      return waitForBitmap(source.bitmap);
    }

    if (asset.type !== "face") {
      return null;
    }

    if (seen.has(asset.name) || seen.size >= MAX_COMPOSITE_DEPTH) {
      return null;
    }

    const next = new Set(seen);
    next.add(asset.name);

    return composeOptionalFace(
      game,
      source,
      (name: string, _seen: Set<string>) => loadFaceLayer(game, name, next),
      next,
    );
  }

  return resolveNormalAsset(game, asset);
}

async function loadFaceLayer(
  game: any,
  name: string,
  seen: Set<string>,
): Promise<any> {
  if (!name || seen.has(name) || seen.size >= MAX_COMPOSITE_DEPTH) {
    return null;
  }

  const asset: GameAssetDescriptor = { type: "face", name };
  const source = compositeSource(game, asset);

  if (!source) {
    return resolveNormalAsset(game, asset);
  }

  if (source.bitmap) {
    return waitForBitmap(source.bitmap);
  }

  const next = new Set(seen);
  next.add(name);

  return composeOptionalFace(
    game,
    source,
    (layer: string, _seen: Set<string>) => loadFaceLayer(game, layer, next),
    next,
  );
}

async function resolveNormalAsset(
  game: any,
  asset: GameAssetDescriptor,
): Promise<any> {
  // 可选素材缺失时不要让 ImageManager 真去请求文件：NW.js 会把 404 打进
  // 控制台，角色面板一次点击就刷一屏；游戏本身可能从不绘制这些头像
  // （未使用角色、KC 合成头像的代理文件等）。能读文件系统时先确认存在，
  // 读不到（浏览器预览 / 非 NW.js）时保持原来的加载路径。
  if (hasAssetFile(game, asset) === false) {
    return null;
  }

  const manager =
    (game && game.ImageManager) || (globalThis as any).ImageManager;
  const bitmap = loadGameAssetBitmap(manager, asset);

  if (!bitmap) {
    return null;
  }

  const ready = await waitForBitmap(bitmap);

  if (ready) {
    return ready;
  }

  return loadEncryptedFallback(game, asset);
}

async function loadEncryptedFallback(
  game: any,
  asset: GameAssetDescriptor,
): Promise<any> {
  const url = assetImageUrl(game, asset);

  if (!url) {
    return null;
  }

  const state = encryptedImageState(game, url);

  if (!state) {
    return null;
  }

  try {
    const bitmap = await loadEncryptedBitmap(game, url, state.mv);

    if (asset.hue && bitmap && typeof bitmap.rotateHue === "function") {
      bitmap.rotateHue(asset.hue);
    }

    return bitmap;
  } catch (error: any) {
    return null;
  }
}

function assetImageUrl(game: any, asset: GameAssetDescriptor): string | null {
  const folder = ASSET_FOLDERS[asset.type];

  if (!folder) {
    return null;
  }

  const name = asset.type === "icon" ? "IconSet" : asset.name;

  if (!name || /(^|\/)\.\.(\/|$)|[:\\]/.test(name)) {
    return null;
  }

  const encoded = name
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/");

  const relative = `img/${folder}/${encoded}.png`;
  const base = game && game.location && game.location.href;

  if (base) {
    try {
      return new URL(relative, base).href;
    } catch (error: any) {
      // 非标准 URL 环境下退回相对路径。
    }
  }

  return relative;
}

/**
 * 判断素材文件是否存在于游戏目录。
 *
 * 返回 `null` 表示无法判断（浏览器预览、非 NW.js、目录读取失败），调用方按
 * 原逻辑加载；只有确认「目录可读且没有同名文件」时才返回 `false`，避免因为
 * 路径解析错误把正常头像全部屏蔽。
 */
function hasAssetFile(game: any, asset: GameAssetDescriptor): boolean | null {
  try {
    const url = assetImageUrl(game, asset);

    if (!url) {
      return null;
    }

    const cached = existenceCache.get(url);

    if (cached !== undefined) {
      return cached;
    }

    const exists = probeAssetFile(game, url);

    if (existenceCache.size >= MAX_EXISTENCE_CACHE) {
      existenceCache.clear();
    }

    existenceCache.set(url, exists);

    return exists;
  } catch (error: any) {
    return null;
  }
}

function probeAssetFile(game: any, url: string): boolean | null {
  try {
    if (!/^file:/i.test(url)) {
      return null;
    }

    const requireFn = game && game.require;

    if (typeof requireFn !== "function") {
      return null;
    }

    const fs = requireFn("fs");
    const pathModule = requireFn("path");

    if (
      !fs ||
      typeof fs.readdirSync !== "function" ||
      !pathModule ||
      typeof pathModule.dirname !== "function" ||
      typeof pathModule.basename !== "function"
    ) {
      return null;
    }

    const filePath = filePathFromUrl(url, requireFn);

    if (!filePath) {
      return null;
    }

    const base = pathModule
      .basename(filePath)
      .replace(/\.png$/i, "")
      .toLowerCase();

    if (!base) {
      return null;
    }

    let entries: any;

    try {
      entries = fs.readdirSync(pathModule.dirname(filePath));
    } catch (error: any) {
      // 目录都不存在时可能是路径解析问题，不能据此认定素材缺失。
      return null;
    }

    if (!Array.isArray(entries)) {
      return null;
    }

    // 同时接受 png / rpgmvp / png_ 等加密扩展名，按文件名前缀匹配。
    return entries.some((entry) =>
      String(entry).toLowerCase().startsWith(base + "."),
    );
  } catch (error: any) {
    return null;
  }
}

function filePathFromUrl(url: string, requireFn: any): string {
  try {
    const urlModule = requireFn("url");

    if (urlModule && typeof urlModule.fileURLToPath === "function") {
      return urlModule.fileURLToPath(url);
    }
  } catch (error: any) {
    // 没有 url 模块时退回手工解码。
  }

  try {
    const raw = decodeURIComponent(url.replace(/^file:\/\//i, ""));

    return /^\/[A-Za-z]:[\\/]/.test(raw) ? raw.slice(1) : raw;
  } catch (error: any) {
    return "";
  }
}

function waitForBitmap(bitmap: any, timeoutMs = READY_TIMEOUT_MS): Promise<any> {
  return new Promise((resolve) => {
    if (!bitmap) {
      resolve(null);
      return;
    }

    const started = Date.now();

    const check = () => {
      try {
        if (typeof bitmap.isError === "function" && bitmap.isError()) {
          resolve(null);
          return;
        }

        if (
          typeof bitmap.isReady !== "function" ||
          bitmap.isReady()
        ) {
          resolve(bitmap);
          return;
        }
      } catch (error: any) {
        resolve(null);
        return;
      }

      if (Date.now() - started >= timeoutMs) {
        resolve(null);
        return;
      }

      setTimeout(check, 50);
    };

    check();
  });
}
