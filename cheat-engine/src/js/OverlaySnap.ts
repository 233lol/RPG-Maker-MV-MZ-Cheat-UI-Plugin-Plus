// 浮动小地图 / 监视浮层拖动结束时吸附到最近的屏幕边缘。
// 纯函数，便于单元测试；没有可用视口尺寸时原样返回夹取后的坐标。
export interface OverlayPoint {
  x: number;
  y: number;
}

export interface OverlaySize {
  width: number;
  height: number;
}

export interface OverlayViewport {
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) {
    return min;
  }

  return Math.min(max, Math.max(min, value));
}

export function snapOverlayPosition(
  x: number,
  y: number,
  size: OverlaySize,
  viewport: OverlayViewport,
  margin = 8,
  threshold = 18,
): OverlayPoint {
  const width = Math.max(0, Number(size && size.width) || 0);
  const height = Math.max(0, Number(size && size.height) || 0);
  const viewportWidth = Math.max(0, Number(viewport && viewport.width) || 0);
  const viewportHeight = Math.max(0, Number(viewport && viewport.height) || 0);
  const gap = Math.max(0, Number(margin) || 0);
  const snapDistance = Math.max(0, Number(threshold) || 0);
  const rawX = Number(x);
  const rawY = Number(y);

  if (
    !Number.isFinite(rawX) ||
    !Number.isFinite(rawY) ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return {
      x: Math.max(0, Number.isFinite(rawX) ? rawX : 0),
      y: Math.max(0, Number.isFinite(rawY) ? rawY : 0),
    };
  }

  const maxX = Math.max(0, viewportWidth - width);
  const maxY = Math.max(0, viewportHeight - height);
  const clampedX = clamp(rawX, 0, maxX);
  const clampedY = clamp(rawY, 0, maxY);

  const leftSnap = gap;
  const rightSnap = Math.max(0, viewportWidth - width - gap);
  const topSnap = gap;
  const bottomSnap = Math.max(0, viewportHeight - height - gap);

  let nextX = clampedX;
  let nextY = clampedY;

  if (Math.abs(clampedX - leftSnap) <= snapDistance) {
    nextX = leftSnap;
  } else if (Math.abs(clampedX - rightSnap) <= snapDistance) {
    nextX = rightSnap;
  }

  if (Math.abs(clampedY - topSnap) <= snapDistance) {
    nextY = topSnap;
  } else if (Math.abs(clampedY - bottomSnap) <= snapDistance) {
    nextY = bottomSnap;
  }

  return {
    x: clamp(nextX, 0, maxX),
    y: clamp(nextY, 0, maxY),
  };
}
