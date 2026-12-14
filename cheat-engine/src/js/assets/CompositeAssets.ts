// KCDev（以及同类插件）的合成素材支持。
//
// 这些素材不是磁盘上的单张文件，而是由插件在运行时把多张图片叠成一张脸图 /
// 立绘。直接用 ImageManager 按名字加载会得到 404，所以这里优先使用插件已经
// 生成好的缓存位图；没有缓存时，按同样的图层顺序自行合成一张脸图。

export type CompositeAsset = {
  type: string;
  name: string;
};

export type CompositeSource = {
  layers: any[];
  bitmap: any;
  type: string;
};

type LayerLoader = (name: string, seen: Set<string>) => Promise<any>;

/**
 * 找到 KCDev 合成素材的描述。返回 null 表示这是普通磁盘素材。
 */
export function compositeSource(
  game: any,
  asset: CompositeAsset,
): CompositeSource | null {
  const kc = game && game.KCDev && game.KCDev.CompositeBitmaps;

  if (!kc || !asset || !asset.name) {
    return null;
  }

  const layers =
    asset.type === "face"
      ? kc.faceLayers
      : asset.type === "character"
        ? kc.tvCharLayers
        : asset.type === "picture"
          ? kc.picLayers
          : null;

  if (!layers || !layers[asset.name]) {
    return null;
  }

  const prefix =
    asset.type === "face"
      ? kc.FACE_PREFIX
      : asset.type === "character"
        ? kc.TOP_VIEW_PREFIX
        : kc.PICTURE_PREFIX;

  let bitmap = null;

  try {
    const entry =
      kc.cache && typeof kc.cache.get === "function"
        ? kc.cache.get(String(prefix || "") + asset.name)
        : null;
    bitmap = (entry && entry.bitmap) || null;
  } catch (error: any) {
    bitmap = null;
  }

  return {
    layers: layers[asset.name],
    bitmap,
    type: asset.type,
  };
}

/**
 * 把一张合成脸图的所有图层画到 4x2 的脸图纸上。
 *
 * - `index >= 0` 的图层按脸图格子坐标重复绘制；
 * - `index < 0` 的图层视为整张底图，直接铺满画布。
 *
 * 返回对象与 Bitmap 兼容（`canvas` / `width` / `height` / `isReady`），
 * 可以直接交给界面的绘制函数。
 */
export async function composeOptionalFace(
  game: any,
  source: CompositeSource,
  loadLayer: LayerLoader,
  seen: Set<string> = new Set(),
): Promise<any> {
  if (!source || !Array.isArray(source.layers) || source.layers.length === 0) {
    return null;
  }

  const layers = source.layers;
  const loaded = await Promise.all(
    layers.map(async (info: any) => ({
      info,
      bitmap: await loadLayer(String((info && info.filename) || ""), seen),
    })),
  );

  const faceWidth = Number(game && game.ImageManager && game.ImageManager.faceWidth) || 144;
  const faceHeight = Number(game && game.ImageManager && game.ImageManager.faceHeight) || 144;

  let width = faceWidth * 4;
  let height = faceHeight * 2;

  loaded.forEach(({ info, bitmap }) => {
    const image = bitmapCanvas(bitmap);

    if (image && Number(info && info.index) < 0) {
      width = Math.max(width, Number(image.width) || 0);
      height = Math.max(height, Number(image.height) || 0);
    }
  });

  // 8 MP 上限：合成图只用于界面预览，避免异常数据把内存打满。
  if (width * height > 8388608) {
    throw Error("Composite face exceeds preview size limit.");
  }

  const doc = (game && game.document) || (typeof document !== "undefined" ? document : null);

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

  let painted = false;

  loaded.forEach(({ info, bitmap }) => {
    const image = bitmapCanvas(bitmap);

    if (!image) {
      return;
    }

    const rawIndex = Number(info && info.index);

    if (rawIndex < 0) {
      ctx.drawImage(image, 0, 0);
    } else {
      const index = Math.max(0, Math.trunc(rawIndex) || 0);

      for (let y = 0; y < height; y += faceHeight) {
        for (let x = 0; x < width; x += faceWidth) {
          ctx.drawImage(
            image,
            (index % 4) * faceWidth,
            Math.floor(index / 4) * faceHeight,
            faceWidth,
            faceHeight,
            x,
            y,
            faceWidth,
            faceHeight,
          );
        }
      }
    }

    painted = true;
  });

  if (!painted) {
    return null;
  }

  return {
    canvas,
    width,
    height,
    isReady: () => true,
  };
}

function bitmapCanvas(bitmap: any): any {
  if (!bitmap) {
    return null;
  }

  return bitmap.canvas || bitmap._canvas || bitmap._image || null;
}
