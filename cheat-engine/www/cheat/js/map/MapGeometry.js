// @ts-check
// 地图画布的纯几何计算：缩放、相机、坐标换算都放在这里，方便单测。

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return min;
  }

  return Math.min(max, Math.max(min, number));
}

/**
 * @param {number} mapWidth
 * @param {number} mapHeight
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @returns {number}
 */
export function fitUnit(mapWidth, mapHeight, canvasWidth, canvasHeight) {
  const w = Math.max(1, Number(mapWidth) || 1);
  const h = Math.max(1, Number(mapHeight) || 1);
  const cw = Math.max(1, Number(canvasWidth) || 1);
  const ch = Math.max(1, Number(canvasHeight) || 1);

  return Math.max(2, Math.min(cw / w, ch / h));
}

/**
 * 默认的 1x 格子尺寸：小地图完整显示，大地图保持可读的格子。
 *
 * @param {number} mapWidth
 * @param {number} mapHeight
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @returns {number}
 */
export function baseUnit(mapWidth, mapHeight, canvasWidth, canvasHeight) {
  return clamp(fitUnit(mapWidth, mapHeight, canvasWidth, canvasHeight), 8, 48);
}

/**
 * @param {{ x: number, y: number }} camera
 * @param {number} mapWidth
 * @param {number} mapHeight
 * @param {number} unit
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @returns {{ x: number, y: number }}
 */
export function clampCamera(
  camera,
  mapWidth,
  mapHeight,
  unit,
  canvasWidth,
  canvasHeight,
) {
  const halfW = Math.max(0, Number(canvasWidth) || 0) / 2 / unit;
  const halfH = Math.max(0, Number(canvasHeight) || 0) / 2 / unit;
  const minX = Math.min(halfW, Math.max(0, Number(mapWidth) || 0) / 2);
  const minY = Math.min(halfH, Math.max(0, Number(mapHeight) || 0) / 2);

  return {
    x: clamp(
      Number(camera && camera.x) || 0,
      minX,
      Math.max(minX, (Number(mapWidth) || 0) - halfW),
    ),
    y: clamp(
      Number(camera && camera.y) || 0,
      minY,
      Math.max(minY, (Number(mapHeight) || 0) - halfH),
    ),
  };
}

/**
 * @param {{ x: number, y: number }} camera
 * @param {number} unit
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @returns {{ ox: number, oy: number }}
 */
export function cameraOrigin(camera, unit, canvasWidth, canvasHeight) {
  return {
    ox: Number(canvasWidth || 0) / 2 - (Number(camera && camera.x) || 0) * unit,
    oy:
      Number(canvasHeight || 0) / 2 - (Number(camera && camera.y) || 0) * unit,
  };
}

/**
 * @param {number} clientX
 * @param {number} clientY
 * @param {{ left: number, top: number, width: number, height: number }} rect
 * @param {{ ox: number, oy: number }} origin
 * @param {number} unit
 * @param {number} mapWidth
 * @param {number} mapHeight
 * @returns {{ x: number, y: number } | null}
 */
export function pointerToTile(
  clientX,
  clientY,
  rect,
  origin,
  unit,
  mapWidth,
  mapHeight,
) {
  if (!rect || !(rect.width > 0) || !(rect.height > 0) || !(unit > 0)) {
    return null;
  }

  const x = Number(clientX) - Number(rect.left);
  const y = Number(clientY) - Number(rect.top);

  if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) {
    return null;
  }

  const tx = Math.floor((x - origin.ox) / unit);
  const ty = Math.floor((y - origin.oy) / unit);

  return tx >= 0 && ty >= 0 && tx < mapWidth && ty < mapHeight
    ? { x: tx, y: ty }
    : null;
}

/**
 * @param {number} mapWidth
 * @param {number} mapHeight
 * @param {number} canvasWidth
 * @param {number} canvasHeight
 * @returns {{ unit: number, camera: { x: number, y: number } }}
 */
export function fitMapView(mapWidth, mapHeight, canvasWidth, canvasHeight) {
  const fitted = fitUnit(mapWidth, mapHeight, canvasWidth, canvasHeight);

  return {
    unit: fitted,
    camera: {
      x: Math.max(0, mapWidth) / 2,
      y: Math.max(0, mapHeight) / 2,
    },
  };
}
