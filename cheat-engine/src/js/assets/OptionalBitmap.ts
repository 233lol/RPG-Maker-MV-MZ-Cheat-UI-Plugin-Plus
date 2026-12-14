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
  // 游戏本身可能从不绘制这些可选素材（未使用角色、合成头像的代理文件等），
  // 但 RPG Maker 的 Bitmap 加载失败会调用 Graphics.printError，直接切到
  // 游戏的「Loading Error / Retry」画面。因此：
  //   1. 能读文件系统（NW.js）时先确认文件存在，缺失直接回退占位；
  //   2. 无法探测（浏览器 / 本地服务器）时不走 ImageManager，改用独立加载器，
  //      失败只返回 null，不触发引擎的全局错误界面。
  const exists = hasAssetFile(game, asset);

  if (exists === false) {
    return null;
  }

  if (exists === null) {
    const url = assetImageUrl(game, asset);

    // 只有拿到绝对地址（file: / http:）时才用独立加载器。相对地址（浏览器
    // 预览的 mock ImageManager、非标准环境）保持原来的 ImageManager 路径。
    if (url && /^(file|https?):/i.test(url)) {
      const direct = await loadPlainBitmap(game, url, asset);

      if (direct) {
        return direct;
      }

      return loadEncryptedFallback(game, asset);
    }
  }

  return loadFromImageManager(game, asset);
}

async function loadFromImageManager(
  game: any,
  asset: GameAssetDescriptor,
): Promise<any> {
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

/**
 * 不经过 ImageManager 的普通图片加载（浏览器 / 本地服务器环境）。
 *
 * 返回与 Bitmap 兼容的画布对象；失败时只 resolve(null)，不会触发游戏的
 * 加载错误画面，也不会污染 ImageManager 的缓存。
 */
function loadPlainBitmap(
  game: any,
  url: string,
  asset: GameAssetDescriptor,
): Promise<any> {
  return new Promise((resolve) => {
    try {
      const ImageCtor =
        (game && game.Image) ||
        (typeof Image !== "undefined" ? (Image as any) : null);
      const doc =
        (game && game.document) ||
        (typeof document !== "undefined" ? document : null);

      if (!ImageCtor) {
        resolve(null);
        return;
      }

      const image = new ImageCtor();
      let settled = false;

      const finish = (value: any) => {
        if (settled) {
          return;
        }

        settled = true;
        image.onload = null;
        image.onerror = null;
        resolve(value);
      };

      image.onload = () => {
        try {
          const width = Number(image.naturalWidth || image.width) || 0;
          const height = Number(image.naturalHeight || image.height) || 0;

          if (width <= 0 || height <= 0) {
            finish(null);
            return;
          }

          const bitmap = createBitmap(game, doc, image, width, height, asset);

          finish(bitmap);
        } catch (error: any) {
          finish(null);
        }
      };
      image.onerror = () => finish(null);
      image.src = url;
    } catch (error: any) {
      resolve(null);
    }
  });
}

/**
 * 优先用游戏的 Bitmap（保留 rotateHue 等引擎行为），没有时退回普通画布对象。
 */
function createBitmap(
  game: any,
  doc: any,
  image: any,
  width: number,
  height: number,
  asset: GameAssetDescriptor,
): any {
  try {
    if (game && typeof game.Bitmap === "function") {
      const bitmap = new game.Bitmap(width, height);
      const ctx = bitmap.context || bitmap._context;

      if (ctx) {
        ctx.drawImage(image, 0, 0);

        if (asset.hue && typeof bitmap.rotateHue === "function") {
          bitmap.rotateHue(asset.hue);
        }

        return bitmap;
      }
    }
  } catch (error: any) {
    // 退回普通画布对象。
  }

  if (!doc) {
    return null;
  }

  const canvas = doc.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return null;
  }

  ctx.drawImage(image, 0, 0);

  return { canvas, width, height, isReady: () => true };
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
