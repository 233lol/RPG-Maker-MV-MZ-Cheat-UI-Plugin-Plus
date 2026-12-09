// @ts-check
import { markerVisible } from "./MapMarkers.js";

export const MARKER_GLYPHS = Object.freeze({
  actor: "P",
  saved: "S",
  npc: "N",
  enemy: "!",
  treasure: "+",
  event: "?",
});

/**
 * @param {{ x: number, y: number }} tile
 * @param {{ ox: number, oy: number, unit: number }} view
 * @returns {{ x: number, y: number }}
 */
export function tileCenter(tile, view) {
  return {
    x: view.ox + (Number(tile.x) + 0.5) * view.unit,
    y: view.oy + (Number(tile.y) + 0.5) * view.unit,
  };
}

/**
 * @param {any} ctx
 * @param {{ x: number, y: number }} point
 * @param {boolean} [reducedMotion]
 * @param {number} [time]
 */
export function drawPlayerArrow(ctx, point, reducedMotion, time) {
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

/**
 * @param {any} ctx
 * @param {any} marker
 * @param {{ ox: number, oy: number, unit: number, width: number, height: number }} view
 * @param {boolean} labels
 */
export function drawMarker(ctx, marker, view, labels) {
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

  const size = Math.max(4, Math.min(9, view.unit * 0.5));
  const glyph = MARKER_GLYPHS[marker.kind] || "?";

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

/**
 * @param {any} ctx
 * @param {{ x: number, y: number }} tile
 * @param {{ ox: number, oy: number, unit: number }} view
 */
export function drawSelection(ctx, tile, view) {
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

/**
 * @param {any} ctx
 * @param {{ ox: number, oy: number, unit: number, mapWidth: number, mapHeight: number }} view
 */
export function drawMapGrid(ctx, view) {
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

/**
 * @param {any} ctx
 * @param {{
 *   base?: any,
 *   view: { ox: number, oy: number, unit: number, width: number, height: number, mapWidth: number, mapHeight: number },
 *   layers?: any,
 *   markers?: any[],
 *   savedPoints?: any[],
 *   player?: any,
 *   selection?: any,
 *   time?: number,
 *   reducedMotion?: boolean,
 *   showMarkers?: boolean
 * }} options
 */
export function drawMapScene(ctx, options) {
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

  const markers = (options.markers || [])
    .concat(options.savedPoints || [])
    .filter((marker) =>
      markerVisible(marker, layers, options.showMarkers !== false),
    );

  for (const marker of markers) {
    drawMarker(ctx, marker, view, !!layers.labels);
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
