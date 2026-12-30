// 真实行走图：复用游戏自己的 ImageManager 加载角色图，并计算当前帧。
//
// 这里只读取已经加载的位图；素材缺失 / 未就绪时返回 null，由 MapScene
// 回退到分类图钉。不会把游戏位图画进任何持久画布，也不会修改引擎状态。
import { finiteNumber } from "../Tools.js";
export interface CharacterSprite {
  image: any;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

function imageOf(bitmap: any): any {
  try {
    if (
      !bitmap ||
      (typeof bitmap.isReady === "function" && !bitmap.isReady())
    ) {
      return null;
    }

    return bitmap.canvas || bitmap._canvas || bitmap._image || null;
  } catch (error: any) {
    return null;
  }
}

/**
 * 读取 marker 对应的行走图帧。marker 需要 characterName，以及可选的
 * characterIndex / direction / pattern / characterHue。
 */
export function characterSprite(
  game: any,
  marker: any,
): CharacterSprite | null {
  const name = marker && marker.characterName;

  if (!name || !game || !game.ImageManager) {
    return null;
  }

  let bitmap: any = null;

  try {
    const loader = game.ImageManager.loadCharacter;

    if (typeof loader !== "function") {
      return null;
    }

    bitmap = loader.call(
      game.ImageManager,
      String(name),
      finiteNumber(marker.characterHue, 0),
    );
  } catch (error: any) {
    return null;
  }

  const image = imageOf(bitmap);
  const width = Number(image && image.width);
  const height = Number(image && image.height);

  if (!image || width <= 0 || height <= 0) {
    return null;
  }

  const baseName = String(name).split(/[\\/]/).pop() || "";
  // 与引擎 ImageManager.isBigCharacter 一致：以 `$` 开头的单角色图只有
  // 3 列（步帧）× 4 行（方向），不受 characterIndex 影响；`!` 前缀只表示
  // 不做偏移/对象图块，不改变网格尺寸。
  const big = /^[!$]*\$/.test(baseName);
  const columns = big ? 3 : 12;
  const rows = big ? 4 : 8;
  const frameWidth = width / columns;
  const frameHeight = height / rows;
  const index = Math.max(
    0,
    Math.min(7, Math.floor(finiteNumber(marker.characterIndex, 0))),
  );
  const pattern = Math.max(
    0,
    Math.min(2, Math.floor(finiteNumber(marker.pattern, 1))),
  );
  const direction = finiteNumber(marker.direction, 2);
  const directionRow =
    direction >= 2 && direction <= 8
      ? Math.max(0, Math.min(3, Math.floor((direction - 2) / 2)))
      : 0;

  return {
    image,
    sx: big
      ? pattern * frameWidth
      : (index % 4) * 3 * frameWidth + pattern * frameWidth,
    sy: big
      ? directionRow * frameHeight
      : Math.floor(index / 4) * 4 * frameHeight + directionRow * frameHeight,
    sw: frameWidth,
    sh: frameHeight,
  };
}

export function drawCharacterSprite(
  ctx: any,
  sprite: CharacterSprite,
  point: { x: number; y: number },
  unit: number,
): void {
  const size = Math.max(4, Number(unit) || 4);

  ctx.drawImage(
    sprite.image,
    sprite.sx,
    sprite.sy,
    sprite.sw,
    sprite.sh,
    point.x - size / 2,
    point.y - size / 2,
    size,
    size,
  );
}
