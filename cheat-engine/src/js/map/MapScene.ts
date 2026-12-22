import { markerVisible } from "./MapMarkers.js";
import { drawCharacterSprite } from "./MapCharacters.js";
import type { CharacterSprite } from "./MapCharacters.js";

export const MARKER_GLYPHS = Object.freeze({
  actor: "P",
  saved: "S",
  npc: "N",
  enemy: "!",
  treasure: "+",
  event: "?",
});

export function tileCenter(
  tile: { x: number; y: number },
  view: { ox: number; oy: number; unit: number },
): { x: number; y: number } {
  return {
    x: view.ox + (Number(tile.x) + 0.5) * view.unit,
    y: view.oy + (Number(tile.y) + 0.5) * view.unit,
  };
}

export function drawPlayerArrow(
  ctx: any,
  point: { x: number; y: number },
  reducedMotion?: boolean,
  time?: number,
): void {
  const pulse = reducedMotion ? 0 : (Math.sin((time || 0) / 350) + 1) / 2;

  ctx.save();
  ctx.beginPath();
  ctx.arc(point.x, point.y, 10 + pulse * 2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(56,189,248," + (0.18 + pulse * 0.12) + ")";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = "#38bdf8";
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawMarker(
  ctx: any,
  marker: any,
  view: {
    ox: number;
    oy: number;
    unit: number;
    width: number;
    height: number;
    markerScale?: number;
  },
  labels: boolean,
  spriteImage?: (marker: any) => CharacterSprite | null,
  drawSprites = false,
): void {
  const point = tileCenter(marker, view);
  const margin = 16;

  if (
    point.x < -margin ||
    point.y < -margin ||
    point.x > view.width + margin ||
    point.y > view.height + margin
  ) {
    return;
  }

  const scale = Number(view.markerScale) || 1;

  if (drawSprites && spriteImage && !marker.isPlayer) {
    const sprite = spriteImage(marker);

    if (sprite) {
      drawCharacterSprite(ctx, sprite, point, view.unit * scale);
      drawMarkerLabel(ctx, marker, point, view.unit, scale, labels);
      return;
    }
  }

  const size = Math.max(4, Math.min(14, view.unit * 0.5 * scale || 4));
  const glyph =
    marker.glyph ||
    (MARKER_GLYPHS as Record<string, string>)[marker.kind] ||
    "?";

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.beginPath();
  ctx.moveTo(0, size + 4);
  ctx.lineTo(-size, size * 0.4);
  ctx.quadraticCurveTo(-size * 1.4, -size, 0, -size);
  ctx.quadraticCurveTo(size * 1.4, -size, size, size * 0.4);
  ctx.closePath();
  ctx.fillStyle = marker.color || "#c4b5fd";
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.fill();
  ctx.stroke();

  if (size >= 6) {
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold " + Math.round(size + 2) + "px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(glyph, 0, 0);
  }

  if (labels) {
    ctx.fillStyle = "#f8fafc";
    ctx.font = "11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(String(marker.name || ""), 0, size + 7);
  }

  ctx.restore();
}

function drawMarkerLabel(
  ctx: any,
  marker: any,
  point: { x: number; y: number },
  unit: number,
  scale: number,
  labels: boolean,
): void {
  if (!labels) {
    return;
  }

  const offset = Math.max(6, unit * 0.55 * scale);

  ctx.save();
  ctx.fillStyle = "#f8fafc";
  ctx.font = "11px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillText(String(marker.name || ""), point.x, point.y + offset);
  ctx.restore();
}

export function drawSelection(
  ctx: any,
  tile: { x: number; y: number },
  view: { ox: number; oy: number; unit: number },
): void {
  const size = Math.max(6, view.unit);
  ctx.save();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 2;
  ctx.strokeRect(
    view.ox + Number(tile.x) * view.unit + 1,
    view.oy + Number(tile.y) * view.unit + 1,
    size - 2,
    size - 2,
  );
  ctx.restore();
}

export function drawMapGrid(
  ctx: any,
  view: {
    ox: number;
    oy: number;
    unit: number;
    mapWidth: number;
    mapHeight: number;
  },
): void {
  const step = Math.max(1, Math.ceil(6 / Math.max(1, view.unit)));
  ctx.save();
  ctx.beginPath();
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;

  for (let x = 0; x <= view.mapWidth; x += step) {
    ctx.moveTo(view.ox + x * view.unit, view.oy);
    ctx.lineTo(view.ox + x * view.unit, view.oy + view.mapHeight * view.unit);
  }

  for (let y = 0; y <= view.mapHeight; y += step) {
    ctx.moveTo(view.ox, view.oy + y * view.unit);
    ctx.lineTo(view.ox + view.mapWidth * view.unit, view.oy + y * view.unit);
  }

  ctx.stroke();
  ctx.restore();
}

// 地图寻路路线：沿格子中心画折线，并在终点画一圈目标标记。
export function drawPathRoute(
  ctx: any,
  route: readonly { x: number; y: number }[] | null | undefined,
  view: { ox: number; oy: number; unit: number },
): void {
  const list = Array.isArray(route) ? route : [];

  if (list.length === 0) {
    return;
  }

  const unit = Math.max(1, Number(view.unit) || 1);

  ctx.save();
  ctx.strokeStyle = "#f472b6";
  ctx.lineWidth = Math.max(2, Math.min(4, unit * 0.12));

  if (typeof ctx.setLineDash === "function") {
    ctx.setLineDash([Math.max(4, unit * 0.35), Math.max(3, unit * 0.25)]);
  }

  if (list.length > 1) {
    ctx.beginPath();

    for (let index = 0; index < list.length; index++) {
      const point = tileCenter(list[index], view);

      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    }

    ctx.stroke();
  }

  const target = tileCenter(list[list.length - 1], view);

  ctx.beginPath();
  ctx.arc(target.x, target.y, Math.max(4, unit * 0.35), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(244, 114, 182, 0.25)";
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawMapScene(
  ctx: any,
  options: {
    base?: any;
    view: {
      ox: number;
      oy: number;
      unit: number;
      width: number;
      height: number;
      mapWidth: number;
      mapHeight: number;
      markerScale?: number;
    };
    layers?: any;
    markers?: any[];
    savedPoints?: any[];
    player?: any;
    selection?: any;
    route?: Array<{ x: number; y: number }>;
    blockedCells?: Set<string>;
    time?: number;
    reducedMotion?: boolean;
    showMarkers?: boolean;
    spriteImage?: (marker: any) => CharacterSprite | null;
  },
): void {
  const view = options.view;
  const layers = options.layers || {};

  ctx.clearRect(0, 0, view.width, view.height);
  ctx.fillStyle = "#101923";
  ctx.fillRect(0, 0, view.width, view.height);

  if (options.base && layers.background !== false) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      options.base,
      view.ox,
      view.oy,
      view.mapWidth * view.unit,
      view.mapHeight * view.unit,
    );
  }

  if (layers.grid) {
    drawMapGrid(ctx, view);
  }

  if (options.blockedCells && options.blockedCells.size > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(4, 8, 14, 0.55)";

    for (const key of options.blockedCells) {
      const [xText, yText] = key.split(",");
      const x = Number(xText);
      const y = Number(yText);

      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        continue;
      }

      const left = view.ox + x * view.unit;
      const top = view.oy + y * view.unit;

      if (
        left + view.unit < 0 ||
        top + view.unit < 0 ||
        left > view.width ||
        top > view.height
      ) {
        continue;
      }

      ctx.fillRect(left, top, view.unit, view.unit);
    }

    ctx.restore();
  }

  if (options.route && options.route.length > 0) {
    drawPathRoute(ctx, options.route, view);
  }

  const markers = (options.markers || [])
    .concat(options.savedPoints || [])
    .filter((marker) =>
      markerVisible(marker, layers, options.showMarkers !== false),
    );

  for (const marker of markers) {
    drawMarker(
      ctx,
      marker,
      view,
      !!layers.labels,
      options.spriteImage,
      layers.sprites !== false,
    );
  }

  if (layers.player !== false && options.player) {
    drawPlayerArrow(
      ctx,
      tileCenter(options.player, view),
      !!options.reducedMotion,
      options.time,
    );
  }

  if (options.selection) {
    drawSelection(ctx, options.selection, view);
  }
}
