// 传送目标的统一校验。
//
// 传送面板、保存位置面板和地图画布都会调用 `reserveTransfer` + `setPosition`。
// 这些入口的坐标来源不同（手输、存档点、旧版本数据），必须统一保证：
//   - mapId 是存在的正整数地图；
//   - x / y 是非负整数，且在已知地图尺寸内。
// 越界的 setPosition 可能让玩家卡在地图外或触发引擎异常。

export interface TeleportTarget {
  mapId: number;
  x: number;
  y: number;
}

export function normalizeTeleportTarget(
  mapId: unknown,
  x: unknown,
  y: unknown,
): TeleportTarget | null {
  const id = Number(mapId);
  const targetX = Number(x);
  const targetY = Number(y);

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    !Number.isInteger(targetX) ||
    !Number.isInteger(targetY) ||
    targetX < 0 ||
    targetY < 0
  ) {
    return null;
  }

  return { mapId: id, x: targetX, y: targetY };
}

export function mapExists(mapInfos: unknown, mapId: number): boolean {
  return Array.isArray(mapInfos) && !!mapInfos[mapId];
}

export function isInsideMapBounds(
  map: { width?: unknown; height?: unknown; isValid?: unknown } | null,
  x: number,
  y: number,
): boolean {
  if (!map) {
    return true;
  }

  if (typeof map.isValid === "function") {
    try {
      return !!(map as { isValid: (x: number, y: number) => unknown }).isValid(
        x,
        y,
      );
    } catch (error: any) {
      return false;
    }
  }

  const width = Number(map.width);
  const height = Number(map.height);

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return true;
  }

  return x >= 0 && y >= 0 && x < width && y < height;
}
