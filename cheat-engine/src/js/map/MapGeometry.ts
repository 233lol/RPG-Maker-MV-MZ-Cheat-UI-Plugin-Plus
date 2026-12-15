// 地图画布的纯几何计算：缩放、相机、坐标换算都放在这里，方便单测。
import { clampNumber } from "../Tools.js";

export function clamp(value: number, min: number, max: number): number {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return min;
  }

  return clampNumber(number, min, max);
}

export function fitUnit(
  mapWidth: number,
  mapHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): number {
  const w = Math.max(1, Number(mapWidth) || 1);
  const h = Math.max(1, Number(mapHeight) || 1);
  const cw = Math.max(1, Number(canvasWidth) || 1);
  const ch = Math.max(1, Number(canvasHeight) || 1);

  return Math.max(2, Math.min(cw / w, ch / h));
}

/**
 * 铺满画布的 1x 格子尺寸：地图放大到同时覆盖画布的宽和高，
 * 多出来的方向会被裁剪（配合相机平移 / 跟随玩家使用）。
 */
export function coverUnit(
  mapWidth: number,
  mapHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): number {
  const w = Math.max(1, Number(mapWidth) || 1);
  const h = Math.max(1, Number(mapHeight) || 1);
  const cw = Math.max(1, Number(canvasWidth) || 1);
  const ch = Math.max(1, Number(canvasHeight) || 1);

  return Math.max(2, Math.max(cw / w, ch / h));
}

/**
 * 默认的 1x 格子尺寸：小地图完整显示，大地图保持可读的格子。
 */
export function baseUnit(
  mapWidth: number,
  mapHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): number {
  return clamp(fitUnit(mapWidth, mapHeight, canvasWidth, canvasHeight), 8, 48);
}

export function clampCamera(
  camera: { x: number; y: number },
  mapWidth: number,
  mapHeight: number,
  unit: number,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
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

export function cameraOrigin(
  camera: { x: number; y: number },
  unit: number,
  canvasWidth: number,
  canvasHeight: number,
): { ox: number; oy: number } {
  return {
    ox: Number(canvasWidth || 0) / 2 - (Number(camera && camera.x) || 0) * unit,
    oy:
      Number(canvasHeight || 0) / 2 - (Number(camera && camera.y) || 0) * unit,
  };
}

export function pointerToTile(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  origin: { ox: number; oy: number },
  unit: number,
  mapWidth: number,
  mapHeight: number,
  canvasSize?: { width: number; height: number },
): { x: number; y: number } | null {
  if (!rect || !(rect.width > 0) || !(rect.height > 0) || !(unit > 0)) {
    return null;
  }

  // 画布可能被 CSS 的 max-width / max-height 缩放到容器内，绘制坐标仍是
  // 内部像素。点击时必须先换算回画布内部坐标，否则地图放大后会出现偏移。
  const scaleX =
    canvasSize && Number(canvasSize.width) > 0
      ? Number(canvasSize.width) / rect.width
      : 1;
  const scaleY =
    canvasSize && Number(canvasSize.height) > 0
      ? Number(canvasSize.height) / rect.height
      : 1;
  const x = (Number(clientX) - Number(rect.left)) * scaleX;
  const y = (Number(clientY) - Number(rect.top)) * scaleY;

  if (x < 0 || y < 0 || x >= rect.width * scaleX || y >= rect.height * scaleY) {
    return null;
  }

  const tx = Math.floor((x - origin.ox) / unit);
  const ty = Math.floor((y - origin.oy) / unit);

  return tx >= 0 && ty >= 0 && tx < mapWidth && ty < mapHeight
    ? { x: tx, y: ty }
    : null;
}

export function fitMapView(
  mapWidth: number,
  mapHeight: number,
  canvasWidth: number,
  canvasHeight: number,
): { unit: number; camera: { x: number; y: number } } {
  const fitted = fitUnit(mapWidth, mapHeight, canvasWidth, canvasHeight);

  return {
    unit: fitted,
    camera: {
      x: Math.max(0, mapWidth) / 2,
      y: Math.max(0, mapHeight) / 2,
    },
  };
}
