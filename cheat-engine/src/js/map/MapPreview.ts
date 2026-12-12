// 地图预览的视口计算：把整张地图按比例放进固定大小的画布。
export interface PreviewView {
  width: number;
  height: number;
  unit: number;
  ox: number;
  oy: number;
  mapWidth: number;
  mapHeight: number;
}

export function previewView(
  mapWidth: unknown,
  mapHeight: unknown,
  width: unknown,
  height: unknown,
): PreviewView {
  const mw = Math.max(1, Math.floor(Number(mapWidth) || 1));
  const mh = Math.max(1, Math.floor(Number(mapHeight) || 1));
  const w = Math.max(1, Math.floor(Number(width) || 1));
  const h = Math.max(1, Math.floor(Number(height) || 1));
  // 地图比画布大时也要整图缩放：比值小于 1 时保留小数，不再钳到 1
  // （钳到 1 会让大地图只显示中心区域）。地图较小时仍取整数倍，
  // 避免像素抖动。
  const fit = Math.min(w / mw, h / mh);
  const unit = fit >= 1 ? Math.floor(fit) : Math.max(0.01, fit);

  return {
    width: w,
    height: h,
    unit,
    ox: Math.floor((w - mw * unit) / 2),
    oy: Math.floor((h - mh * unit) / 2),
    mapWidth: mw,
    mapHeight: mh,
  };
}
