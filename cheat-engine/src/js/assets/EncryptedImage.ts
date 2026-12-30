// 可选素材的加密图片加载器。
//
// 游戏自带的 ImageManager 已经能处理 MV / MZ 的加密图片；但作弊界面里的
// 头像、档案立绘等“可选素材”如果交给 ImageManager，加载失败会被缓存成
// 错误位图，后续重试也不会恢复。这里按引擎的解密接口独立加载，超时或失败
// 只影响当前素材，不会污染游戏的图片缓存。

const IMAGE_TIMEOUT_MS = 8000;

type GameLike = any;

/**
 * 加载一张可能被 MV (`Decrypter`) 或 MZ (`Utils.decryptArrayBuffer`) 加密的图片。
 * 返回游戏的 Bitmap；调用方负责在 `isReady()` 为 true 后绘制。
 */
export function loadEncryptedBitmap(
  game: GameLike,
  url: string,
  mv: boolean,
): Promise<any> {
  return new Promise((resolve, reject) => {
    if (!game || !url) {
      reject(new Error("Encrypted image unavailable."));
      return;
    }

    let done = false;
    let objectUrl: string | null = null;

    const urls = game.URL || URL;
    const xhr = new game.XMLHttpRequest();
    const timer = setTimeout(() => finish(Error("Image timed out.")), IMAGE_TIMEOUT_MS);

    function finish(error?: any, bitmap?: any) {
      if (done) {
        return;
      }

      done = true;
      clearTimeout(timer);

      if (objectUrl && urls && typeof urls.revokeObjectURL === "function") {
        urls.revokeObjectURL(objectUrl);
      }

      xhr.onload = null;
      xhr.onerror = null;
      xhr.ontimeout = null;

      if (error) {
        try {
          xhr.abort();
        } catch (ignored) {
          // 已经结束 / 被中止的请求可以忽略。
        }

        reject(error);
        return;
      }

      resolve(bitmap);
    }

    try {
      xhr.open("GET", mv ? game.Decrypter.extToEncryptExt(url) : url + "_");
      xhr.responseType = "arraybuffer";
      xhr.timeout = IMAGE_TIMEOUT_MS;
      xhr.onerror = () => finish(Error("Encrypted image unavailable."));
      xhr.ontimeout = () => finish(Error("Encrypted image unavailable."));
      xhr.onload = () => {
        if (done) {
          return;
        }

        try {
          if (xhr.status >= 400) {
            throw Error("Encrypted image unavailable.");
          }

          const data = mv
            ? game.Decrypter.decryptArrayBuffer(xhr.response)
            : game.Utils.decryptArrayBuffer(xhr.response);

          objectUrl = urls.createObjectURL(
            new (game.Blob || Blob)([data], { type: "image/png" }),
          );

          const image = new game.Image();
          image.onerror = () => finish(Error("Image decode failed."));
          image.onload = () => {
            if (done) {
              return;
            }

            try {
              const width = image.naturalWidth || image.width;
              const height = image.naturalHeight || image.height;

              if (!width || !height) {
                throw Error("Empty image.");
              }

              const bitmap = new game.Bitmap(width, height);
              const ctx = bitmap.context || bitmap._context;

              if (!ctx) {
                throw Error("Image context unavailable.");
              }

              ctx.drawImage(image, 0, 0);

              if (typeof bitmap._setDirty === "function") {
                bitmap._setDirty();
              }

              finish(undefined, bitmap);
            } catch (error: any) {
              finish(error);
            }
          };
          image.src = objectUrl;
        } catch (error: any) {
          finish(error);
        }
      };
      xhr.send();
    } catch (error: any) {
      finish(error);
    }
  });
}

/**
 * 判断一张图片是否处于加密状态。返回 `null` 表示当前引擎没有可用的解密入口，
 * 调用方不需要尝试加密加载。
 */
export function encryptedImageState(
  game: GameLike,
  url: string,
): { mv: boolean; mz: boolean } | null {
  if (!game) {
    return null;
  }

  const decrypter = game.Decrypter;
  let mv = false;

  if (decrypter && decrypter.hasEncryptedImages) {
    try {
      mv = !(
        typeof decrypter.checkImgIgnore === "function" &&
        decrypter.checkImgIgnore(url)
      );
    } catch (error: any) {
      mv = true;
    }
  }

  const utils = game.Utils;
  let mz = false;

  if (utils) {
    try {
      mz = !!(
        typeof utils.hasEncryptedImages === "function"
          ? utils.hasEncryptedImages()
          : utils.hasEncryptedImages
      );
    } catch (error: any) {
      mz = false;
    }
  }

  if (!mv && !mz) {
    return null;
  }

  return { mv, mz };
}
