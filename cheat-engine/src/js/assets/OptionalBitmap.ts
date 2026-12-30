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
const EXTENSION_PROBE_TIMEOUT_MS = 1500;
// 素材文件不常变动；同一张缺失头像被多个角色 / 多个格子引用时只探测一次。
const MAX_EXISTENCE_CACHE = 256;

const ASSET_FOLDERS: Record<string, string> = {
  face: "faces",
  character: "characters",
  battler: "sv_actors",
  icon: "system",
  picture: "pictures",
  tileset: "tilesets",
};

function assetFolder(asset: GameAssetDescriptor): string {
  // 侧视战斗的敌人战斗图在 img/sv_enemies，正视战斗在 img/enemies。
  // 真实 MV 工程常常只带其中一套目录，选错目录会探测失败并回退成占位图。
  if (asset.type === "enemy") {
    return asset.sideView ? "sv_enemies" : "enemies";
  }

  return ASSET_FOLDERS[asset.type] || "";
}

const cache = new Map<string, Promise<any>>();
interface AssetFileProbe {
  exists: boolean;
  plainPng: boolean;
}

const existenceCache = new Map<string, AssetFileProbe | null>();
const directoryCache = new Map<string, Promise<Set<string> | null>>();
const diskDirectoryCache = new Map<string, string[] | null>();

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
  directoryCache.clear();
  diskDirectoryCache.clear();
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
  // ImageManager / Bitmap.load 失败会重试 3 次后调用
  // Graphics.printLoadingError，把整个游戏切到「Loading Error / Retry」。
  // 可选素材（数据库里引用但磁盘上不存在的头像、插件代理文件等）绝不能走
  // 这条路：能读到文件系统时先确认文件，缺失直接回退占位；否则用下面的
  // 独立加载器，失败只返回 null。
  const fileInfo = await probeAssetFileInfo(game, asset);

  if (fileInfo && !fileInfo.exists) {
    return null;
  }

  const url = assetImageUrl(game, asset);

  // 相对地址（浏览器预览的 mock ImageManager、非标准环境）保持原路径；
  // 其它绝对地址（file: / http: / https: / chrome-extension: …）一律走
  // 独立加载器，避免 ImageManager 失败时触发引擎的 Loading Error。
  if (!url || !isAbsoluteUrl(url)) {
    return loadFromImageManager(game, asset);
  }

  // 游戏启用了图片加密且只存在加密文件（.png_ / .rpgmvp）时，不要请求
  // 不存在的 .png，否则浏览器会记录一条 ERR_FILE_NOT_FOUND 控制台报错。
  if (
    fileInfo &&
    fileInfo.exists &&
    !fileInfo.plainPng &&
    encryptedImageState(game, url)
  ) {
    return loadEncryptedFallback(game, asset);
  }

  const direct = await loadPlainBitmap(game, url, asset);

  if (direct) {
    return direct;
  }

  return loadEncryptedFallback(game, asset);
}

function isAbsoluteUrl(url: string): boolean {
  return /^[a-z][a-z0-9+.-]*:/i.test(url);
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
  const folder = assetFolder(asset);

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
async function probeAssetFileInfo(
  game: any,
  asset: GameAssetDescriptor,
): Promise<AssetFileProbe | null> {
  try {
    const url = assetImageUrl(game, asset);

    if (!url) {
      return null;
    }

    const cached = existenceCache.get(url);

    if (cached !== undefined) {
      return cached;
    }

    let info: AssetFileProbe | null = null;

    if (/^file:/i.test(url)) {
      info = probeAssetFile(game, url);
    } else if (/^chrome-extension:/i.test(url)) {
      // NW.js 游戏页也是 chrome-extension:// 协议，优先用 Node fs 同步探测，
      // 避免 Chrome 扩展 API 不可用时退回 Image 加载缺失文件刷控制台报错。
      info = probeNwExtensionAsset(game, url);

      if (info === null) {
        info = await probeExtensionAsset(game, url);
      }
    }

    if (existenceCache.size >= MAX_EXISTENCE_CACHE) {
      existenceCache.clear();
    }

    existenceCache.set(url, info);

    return info;
  } catch (error: any) {
    return null;
  }
}

/**
 * Chrome 扩展页面里游戏资源就在扩展包内，可以用 chrome.runtime 的
 * getPackageDirectoryEntry 先确认文件是否存在，避免浏览器对缺失文件打
 * 网络错误日志。目录看不到（虚拟文件系统 / 权限不足）时返回 null，
 * 交回普通加载流程。
 */
async function probeExtensionAsset(
  game: any,
  url: string,
): Promise<AssetFileProbe | null> {
  try {
    const chromeApi =
      (game && game.chrome) || (globalThis as any).chrome || null;
    const runtime = chromeApi && chromeApi.runtime;

    if (
      !runtime ||
      typeof runtime.getPackageDirectoryEntry !== "function"
    ) {
      return null;
    }

    const parsed = new URL(url);
    const pathname = decodeURIComponent(parsed.pathname).replace(/^\/+/, "");
    const slash = pathname.lastIndexOf("/");
    const dirPath = slash > 0 ? pathname.slice(0, slash) : "";
    const fileName = pathname
      .slice(slash + 1)
      .replace(/\.png$/i, "")
      .toLowerCase();

    if (!dirPath || !fileName) {
      return null;
    }

    // 同一目录里的素材（敌人编辑器一次渲染几百行）只列一次目录。
    const names = await readExtensionDirectory(runtime, dirPath);

    if (!names) {
      return null;
    }

    // 同时接受 png / rpgmvp / png_ 等加密扩展名。
    return {
      exists: ["png", "rpgmvp", "png_"].some((ext) =>
        names.has(`${fileName}.${ext}`),
      ),
      plainPng: names.has(`${fileName}.png`),
    };
  } catch (error: any) {
    return null;
  }
}

function resolveNwAppRoots(game: any, requireFn: any): string[] {
  const roots: string[] = [];
  const add = (value: unknown) => {
    if (typeof value === "string" && value.trim() && !roots.includes(value)) {
      roots.push(value);
    }
  };

  try {
    add(game && game.nw && game.nw.App && game.nw.App.startPath);
  } catch (error: any) {
    // ignore
  }

  try {
    const nwGlobal = (globalThis as any).nw;
    add(nwGlobal && nwGlobal.App && nwGlobal.App.startPath);
  } catch (error: any) {
    // ignore
  }

  if (requireFn) {
    try {
      const proc = requireFn("process");

      if (proc && typeof proc.cwd === "function") {
        add(proc.cwd());
      }
    } catch (error: any) {
      // ignore
    }
  }

  return roots;
}

/**
 * NW.js 的 chrome-extension:// 页面直接用 Node fs 探测文件。
 * 返回 null 表示无法判断（例如普通网页或没有 require）。
 */
function probeNwExtensionAsset(
  game: any,
  url: string,
): AssetFileProbe | null {
  try {
    const requireFn =
      (game && game.require) || (globalThis as any).require;

    if (typeof requireFn !== "function") {
      return null;
    }

    const fs = requireFn("fs");
    const pathModule = requireFn("path");

    if (
      !fs ||
      typeof fs.readdirSync !== "function" ||
      !pathModule ||
      typeof pathModule.join !== "function" ||
      typeof pathModule.dirname !== "function" ||
      typeof pathModule.basename !== "function"
    ) {
      return null;
    }

    const parsed = new URL(url);
    const pathname = decodeURIComponent(parsed.pathname).replace(/^\/+/, "");
    const segments = pathname
      .split("/")
      .filter((segment) => !!segment && segment !== "." && segment !== "..");

    if (segments.length === 0) {
      return null;
    }

    const roots = resolveNwAppRoots(game, requireFn);

    if (roots.length === 0) {
      return null;
    }

    const relativeCandidates = [segments];

    // MV 的 package.json 在 www/ 内时地址是 /www/index.html，而
    // nw.App.startPath 可能指向 www 目录本身，两种路径都尝试。
    if (String(segments[0]).toLowerCase() === "www") {
      relativeCandidates.push(segments.slice(1));
    }

    for (const root of roots) {
      for (const relative of relativeCandidates) {
        if (relative.length === 0) {
          continue;
        }

        const filePath = pathModule.join(root, ...relative);
        const base = pathModule
          .basename(filePath)
          .replace(/\.png$/i, "")
          .toLowerCase();

        if (!base) {
          continue;
        }

        const entries = readDiskDirectory(
          fs,
          pathModule.dirname(filePath),
        );

        if (entries) {
          // 同时兼容 png / rpgmvp / png_ 等扩展名。
          const lower = entries.map((entry) => entry.toLowerCase());

          return {
            exists: lower.some((entry) => entry.startsWith(base + ".")),
            plainPng: lower.includes(base + ".png"),
          };
        }
      }
    }

    return null;
  } catch (error: any) {
    return null;
  }
}

function readExtensionDirectory(
  runtime: any,
  dirPath: string,
): Promise<Set<string> | null> {
  const cached = directoryCache.get(dirPath);

  if (cached) {
    return cached;
  }

  const pending = new Promise<Set<string> | null>((resolve) => {
    let settled = false;
    let timer: any = null;

    const finish = (value: Set<string> | null) => {
      if (settled) {
        return;
      }

      settled = true;

      if (timer) {
        clearTimeout(timer);
        timer = null;
      }

      resolve(value);
    };

    timer = setTimeout(
      () => finish(null),
      EXTENSION_PROBE_TIMEOUT_MS,
    );

    const readAll = (dir: any) => {
      try {
        if (!dir || typeof dir.createReader !== "function") {
          finish(null);
          return;
        }

        const reader = dir.createReader();
        const names = new Set<string>();
        let batches = 0;

        const readBatch = () => {
          batches += 1;

          if (batches > 200) {
            finish(names);
            return;
          }

          try {
            reader.readEntries(
              (entries: any[]) => {
                if (!entries || entries.length === 0) {
                  finish(names);
                  return;
                }

                for (const entry of entries) {
                  if (entry && entry.name) {
                    names.add(String(entry.name).toLowerCase());
                  }
                }

                readBatch();
              },
              () => finish(names),
            );
          } catch (error: any) {
            finish(null);
          }
        };

        readBatch();
      } catch (error: any) {
        finish(null);
      }
    };

    try {
      runtime.getPackageDirectoryEntry((root: any) => {
        if (!root || typeof root.getDirectory !== "function") {
          finish(null);
          return;
        }

        try {
          root.getDirectory(
            dirPath,
            { create: false },
            readAll,
            // 目录不存在既可能是素材缺失，也可能是游戏资源不在扩展包内
            // （虚拟文件系统），此时不屏蔽加载。
            () => finish(null),
          );
        } catch (error: any) {
          finish(null);
        }
      });
    } catch (error: any) {
      finish(null);
    }
  });

  if (directoryCache.size >= MAX_EXISTENCE_CACHE) {
    directoryCache.clear();
  }

  directoryCache.set(dirPath, pending);

  return pending;
}

function probeAssetFile(game: any, url: string): AssetFileProbe | null {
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

    const entries = readDiskDirectory(fs, pathModule.dirname(filePath));

    if (!entries) {
      return null;
    }

    // 同时接受 png / rpgmvp / png_ 等加密扩展名，按文件名前缀匹配。
    const lower = entries.map((entry) => entry.toLowerCase());

    return {
      exists: lower.some((entry) => entry.startsWith(base + ".")),
      plainPng: lower.includes(base + ".png"),
    };
  } catch (error: any) {
    return null;
  }
}

function readDiskDirectory(fs: any, dirPath: string): string[] | null {
  const key = String(dirPath);
  const cached = diskDirectoryCache.get(key);

  if (cached !== undefined) {
    return cached;
  }

  let entries: string[] | null = null;

  try {
    const list = fs.readdirSync(dirPath);

    entries = Array.isArray(list)
      ? list.map((entry: any) => String(entry))
      : null;
  } catch (error: any) {
    // 目录都不存在时可能是路径解析问题，不能据此认定素材缺失。
    entries = null;
  }

  if (diskDirectoryCache.size >= MAX_EXISTENCE_CACHE) {
    diskDirectoryCache.clear();
  }

  diskDirectoryCache.set(key, entries);

  return entries;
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
