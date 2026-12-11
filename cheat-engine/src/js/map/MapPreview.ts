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
  const unit = Math.max(1, Math.min(Math.floor(w / mw), Math.floor(h / mh)));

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
