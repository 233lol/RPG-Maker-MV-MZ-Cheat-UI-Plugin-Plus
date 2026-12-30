import { Alert } from "../AlertHelper.js";
import { t } from "../strings.js";
import { getMapArtwork } from "../map/MapArtwork.js";
import { characterSprite } from "../map/MapCharacters.js";
import { baseUnit, clamp, fitUnit, pointerToTile } from "../map/MapGeometry.js";
import { writeMapLayers } from "../map/MapLayers.js";
import { readBlockedCells, readEventBlockedCells } from "../map/MapBlocked.js";
import { buildMoveRoute, findPath } from "../map/MapPathfinding.js";
import {
  filterMarkers,
  readMapMarkers,
  readPartyMarkers,
  readSavedPoints,
} from "../map/MapMarkers.js";
import { writeMinimapSettings } from "../map/MinimapSettings.js";
import { drawMapScene } from "../map/MapScene.js";
import { isInsideMapBounds } from "../map/TeleportTarget.js";

interface MarkerCache {
  __markerCacheKey?: string;
  __markerCacheTime?: number;
  __markerCacheRows?: any[];
}

/**
 * 画布渲染 / 点击传送 / 缩放跟随等地图交互方法。
 * 以对象形式导出，MapEventPanel 在 methods 里展开，测试仍可通过
 * MapEventPanel.methods.xxx 访问。
 */
export const mapEventCanvasMethods = {
  renderMap() {
    this.renderedRealistic = false;

    if (this.viewMode === "realistic" && this.renderRealisticMap()) {
      this.renderedRealistic = true;
      return;
    }

    this.renderRadarMap();
  },

  renderRealisticMap() {
    const canvas = this.$refs.mapCanvas;

    if (!canvas || !this.mapData) {
      return false;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return false;
    }

    const game = typeof window !== "undefined" ? window : null;
    const artwork = getMapArtwork(game);
    const base = artwork
      ? artwork.render(null, 0, {
          ...this.mapLayers,
          upperTiles: this.mapLayers.upperTiles,
        })
      : null;

    if (!base) {
      return false;
    }

    const view = this.realisticView;

    if (!view) {
      return false;
    }

    if (this.followPlayer) {
      this.realisticCamera = { ...view.camera };
    }

    this._realisticView = view;
    const player = this.playerPosition;
    drawMapScene(ctx, {
      base,
      view,
      layers: this.mapLayers,
      blockedCells: this.mapLayers.blockedCells
        ? readBlockedCells(game)
        : undefined,
      markers: this.collectMarkerRows(),
      savedPoints: [] as any[],
      player,
      selection: this.selectedMarker
        ? {
            x: Math.floor(this.selectedMarker.x),
            y: Math.floor(this.selectedMarker.y),
          }
        : null,
      route: Array.isArray(this.pathRoute) ? this.pathRoute : undefined,
      time: Date.now(),
      spriteImage: (marker: any) => characterSprite(game, marker),
    });

    return true;
  },

  renderRadarMap() {
    const canvas = this.$refs.mapCanvas;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");

    if (!ctx) {
      return;
    }

    if (!this.mapData) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Calculate view bounds
    let startX = 0,
      startY = 0,
      endX = this.mapData.width,
      endY = this.mapData.height;

    if (this.limitedView) {
      // Center the view around the player
      startX = Math.max(
        0,
        this.playerPosition.x - Math.floor(this.maxViewSize / 2),
      );
      startY = Math.max(
        0,
        this.playerPosition.y - Math.floor(this.maxViewSize / 2),
      );
      endX = Math.min(this.mapData.width, startX + this.maxViewSize);
      endY = Math.min(this.mapData.height, startY + this.maxViewSize);

      // Adjust start positions if we hit the map boundaries
      if (endX - startX < this.maxViewSize) {
        startX = Math.max(0, endX - this.maxViewSize);
      }
      if (endY - startY < this.maxViewSize) {
        startY = Math.max(0, endY - this.maxViewSize);
      }
    }

    // 记录本次实际绘制所用的视口。点击传送必须按「画布当前的视口」
    // 换算，而不是点击那一刻的 playerPosition（角色可能已经移动、
    // 但画布还没重绘）。
    this.renderedView = {
      limitedView: this.limitedView,
      startX: startX,
      startY: startY,
      cellSize: this.cellSize,
    };

    this.drawMapGrid(ctx, startX, startY, endX, endY);
    this.drawRadarRoute(ctx, startX, startY);

    this.drawMapEvents(ctx, startX, startY);

    this.drawTreasureBoxes(ctx, startX, startY);

    this.drawEnemies(ctx, startX, startY);

    this.drawPlayer(ctx, startX, startY);
  },

  collectMarkerRows() {
    const game = typeof window !== "undefined" ? window : null;

    if (!game || !this.mapData) {
      return [];
    }

    let mapId = 0;

    try {
      mapId = Number(game.$gameMap && game.$gameMap.mapId()) || 0;
    } catch (error: any) {
      mapId = 0;
    }

    const key = `${mapId}|${this.mapSearch || ""}`;
    const now = Date.now();
    const cache = this as unknown as MarkerCache;

    // 渲染和下拉框构建会在同一帧里各调用一次；短时间内复用结果，
    // 避免重复扫描全部事件。标记本身仍会按面板刷新间隔更新。
    // 缓存放在非响应式实例字段上：markerOptions 是 computed，在 getter
    // 里改写 data 会让 computed 依赖自身而反复求值。
    if (
      cache.__markerCacheKey === key &&
      now - Number(cache.__markerCacheTime || 0) < 200
    ) {
      return cache.__markerCacheRows || [];
    }

    const rows = filterMarkers(
      readMapMarkers(game)
        .concat(readPartyMarkers(game))
        .concat(readSavedPoints(game)),
      this.mapSearch,
    );

    cache.__markerCacheKey = key;
    cache.__markerCacheTime = now;
    cache.__markerCacheRows = rows;

    return rows;
  },

  updateRealisticUnit(force = false) {
    if (!this.mapData) {
      return;
    }

    // 用户手动滚轮缩放 / 适应全图后，窗口尺寸变化不再覆盖用户选择。
    if (!force && this._realisticManualZoom) {
      return;
    }

    const width = Math.max(1, Number(this.canvasWidth) || 1);
    const height = Math.max(1, Number(this.canvasHeight) || 1);
    const customSize = Number(this.canvasSize) > 0;

    // 自动尺寸：整张地图完整放进画布（fit），避免地图被裁剪导致页面
    // 显示不完整；需要查看细节时仍可滚轮缩放 / 拖动平移。
    // 手动像素尺寸：沿用旧的「整张地图完整显示」（fit）语义。
    this.realisticUnit = customSize
      ? baseUnit(this.mapData.width, this.mapData.height, width, height)
      : fitUnit(this.mapData.width, this.mapData.height, width, height);
    this._realisticManualZoom = false;
  },

  zoomMap(factor: any) {
    if (!this.mapData) {
      return;
    }

    const width = Math.max(1, Number(this.canvasWidth) || 1);
    const height = Math.max(1, Number(this.canvasHeight) || 1);
    const customSize = Number(this.canvasSize) > 0;
    const anchor = customSize
      ? baseUnit(this.mapData.width, this.mapData.height, width, height)
      : fitUnit(this.mapData.width, this.mapData.height, width, height);
    const current = Number(this.realisticUnit);

    this.followPlayer = false;
    this._realisticManualZoom = true;
    this.realisticCamera = this.realisticView
      ? { ...this.realisticView.camera }
      : { x: this.mapData.width / 2, y: this.mapData.height / 2 };
    this.realisticUnit = clamp(
      (Number.isFinite(current) && current > 0 ? current : anchor) *
        Number(factor || 1),
      Math.max(2, anchor * 0.35),
      anchor * 5,
    );
    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  fitMap() {
    if (!this.mapData) {
      return;
    }

    const width = Math.max(1, Number(this.canvasWidth) || 1);
    const height = Math.max(1, Number(this.canvasHeight) || 1);

    this.followPlayer = false;
    this._realisticManualZoom = true;
    this.realisticUnit = fitUnit(
      this.mapData.width,
      this.mapData.height,
      width,
      height,
    );
    this.realisticCamera = {
      x: this.mapData.width / 2,
      y: this.mapData.height / 2,
    };
    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  toggleFollow() {
    this.followPlayer = !this.followPlayer;

    if (this.followPlayer) {
      this.realisticCamera = {
        x: this.playerPosition.x + 0.5,
        y: this.playerPosition.y + 0.5,
      };
    }

    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  onMapWheel(event: any) {
    if (this.viewMode !== "realistic" || !this.mapData) {
      return;
    }

    event.preventDefault();
    this.zoomMap(event.deltaY < 0 ? 1.15 : 1 / 1.15);
  },

  // ---------- 真实视图拖动平移 ----------
  // 鼠标 / 触屏按住地图拖动：按屏幕位移换算成格子位移，反向移动相机。
  // 拖动结束后抑制紧随其后的 click，避免松手时误选 / 误传送。

  onMapPointerDown(event: any) {
    if (this.viewMode !== "realistic" || !this.mapData) {
      return;
    }

    if (event && event.button !== undefined && event.button !== 0) {
      return;
    }

    const view = this._realisticView;
    const canvas = this.$refs && this.$refs.mapCanvas;

    if (!view) {
      return;
    }

    // 画布可能被 CSS 缩小（max-width: 100%）：拖动位移要换算回画布内部像素。
    let scaleX = 1;
    let scaleY = 1;

    try {
      if (canvas && typeof canvas.getBoundingClientRect === "function") {
        const rect = canvas.getBoundingClientRect();

        if (rect && rect.width > 0) {
          scaleX = (Number(canvas.width) || rect.width) / rect.width;
        }
        if (rect && rect.height > 0) {
          scaleY = (Number(canvas.height) || rect.height) / rect.height;
        }
      }
    } catch (error: any) {
      // 量不到布局时按 1:1 处理
    }

    this._mapDrag = {
      pointerId: event ? event.pointerId : undefined,
      startX: Number(event && event.clientX) || 0,
      startY: Number(event && event.clientY) || 0,
      camera: { x: view.camera.x, y: view.camera.y },
      unit: Math.max(1, Number(view.unit) || 1),
      scaleX: scaleX > 0 ? scaleX : 1,
      scaleY: scaleY > 0 ? scaleY : 1,
      moved: false,
    };

    try {
      if (
        canvas &&
        this._mapDrag.pointerId !== undefined &&
        typeof canvas.setPointerCapture === "function"
      ) {
        canvas.setPointerCapture(this._mapDrag.pointerId);
      }
    } catch (error: any) {
      // 指针捕获失败不影响拖动
    }
  },

  onMapPointerMove(event: any) {
    const drag = this._mapDrag;

    if (!drag || !this.mapData) {
      return;
    }

    if (
      drag.pointerId !== undefined &&
      event &&
      event.pointerId !== undefined &&
      event.pointerId !== drag.pointerId
    ) {
      return;
    }

    const dx =
      ((Number(event && event.clientX) || 0) - drag.startX) * drag.scaleX;
    const dy =
      ((Number(event && event.clientY) || 0) - drag.startY) * drag.scaleY;

    if (!drag.moved && Math.hypot(dx, dy) < 4) {
      return;
    }

    if (!drag.moved) {
      drag.moved = true;
      this.mapDragging = true;
    }

    this.followPlayer = false;
    this.realisticCamera = {
      x: drag.camera.x - dx / drag.unit,
      y: drag.camera.y - dy / drag.unit,
    };
    this.needsRedraw = true;
    this.renderMap();

    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
    }
  },

  onMapPointerUp(event: any) {
    const drag = this._mapDrag;

    if (
      drag &&
      drag.pointerId !== undefined &&
      event &&
      event.pointerId !== undefined &&
      event.pointerId !== drag.pointerId
    ) {
      return;
    }

    this._mapDrag = null;
    this.mapDragging = false;

    if (!drag) {
      return;
    }

    const canvas = this.$refs && this.$refs.mapCanvas;

    try {
      if (
        canvas &&
        drag.pointerId !== undefined &&
        typeof canvas.releasePointerCapture === "function"
      ) {
        canvas.releasePointerCapture(drag.pointerId);
      }
    } catch (error: any) {
      // 指针捕获已被浏览器释放
    }

    // click 在 pointerup 之后同步触发，先把标记置上；click 处理完再清掉。
    if (drag.moved) {
      this.__suppressCanvasClick = true;
      setTimeout(() => {
        this.__suppressCanvasClick = false;
      }, 0);
    }
  },

  onMapPointerCancel(event: any) {
    const drag = this._mapDrag;

    if (
      drag &&
      drag.pointerId !== undefined &&
      event &&
      event.pointerId !== undefined &&
      event.pointerId !== drag.pointerId
    ) {
      return;
    }

    this._mapDrag = null;
    this.mapDragging = false;
  },

  // 把画布点击坐标换算成标记 / 地块。真实视图点击、双击共用。
  realisticMarkerAtEvent(event: any) {
    const canvas = this.$refs.mapCanvas;
    const view = this._realisticView;

    if (!canvas || !view || !this.mapData) {
      return null;
    }

    const tile = pointerToTile(
      event.clientX,
      event.clientY,
      canvas.getBoundingClientRect(),
      { ox: view.ox, oy: view.oy },
      view.unit,
      this.mapData.width,
      this.mapData.height,
      { width: canvas.width, height: canvas.height },
    );

    if (!tile) {
      return null;
    }

    const marker = this.markerRows.find(
      (row: any) =>
        Math.floor(row.x) === tile.x && Math.floor(row.y) === tile.y,
    );

    return (
      marker || {
        id: "tile-" + tile.x + "-" + tile.y,
        x: tile.x,
        y: tile.y,
        kind: "tile",
        name: "",
      }
    );
  },

  onRealisticCanvasClick(event: any) {
    const marker = this.realisticMarkerAtEvent(event);

    if (!marker) {
      return;
    }

    if (this.pendingMoveEventId) {
      this.moveSelectedEventTo(marker.x, marker.y);
      return;
    }

    if (this.pathfindingMode) {
      this.handlePathfindingClick(marker.x, marker.y);
      return;
    }

    this.selectedMarker = marker;

    if (marker.eventId && typeof this.syncEventToolsSelection === "function") {
      this.syncEventToolsSelection(marker);
    }

    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  /**
   * 双击真实地图标记：事件 → 事件分析器 / 编辑器，角色 → 角色编辑器。
   * 单击只选中并显示信息卡片，避免误触打开窗口。
   */
  onCanvasDoubleClick(event: any) {
    if (!this.renderedRealistic || this.pathfindingMode) {
      return;
    }

    const marker = this.realisticMarkerAtEvent(event);

    if (!marker) {
      return;
    }

    this.selectedMarker = marker;

    if (marker.eventId) {
      if (typeof this.syncEventToolsSelection === "function") {
        this.syncEventToolsSelection(marker);
      }
      this.openMarkerEventEditor();
      return;
    }

    const actorId = Number(marker.actorId);

    if (
      Number.isInteger(actorId) &&
      actorId > 0 &&
      typeof this.openActorById === "function"
    ) {
      this.openActorById(actorId);
    }
  },

  focusMarker(id: any) {
    const marker = this.collectMarkerRows().find((row: any) => row.id === id);

    if (!marker) {
      return;
    }

    this.selectedMarker = marker;

    if (typeof this.syncEventToolsSelection === "function") {
      this.syncEventToolsSelection(marker);
    }

    this.followPlayer = false;
    this.realisticCamera = {
      x: Number(marker.x) + 0.5,
      y: Number(marker.y) + 0.5,
    };
    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  teleportSelectedMarker() {
    if (!this.selectedMarker) {
      return;
    }

    this.teleportPlayerTo(
      Math.floor(Number(this.selectedMarker.x)),
      Math.floor(Number(this.selectedMarker.y)),
    );
  },

  onLayerToggle(key: any, value: any) {
    this.mapLayers = writeMapLayers({ [key]: !!value });
    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  onMarkerScaleChange(value: any) {
    const scale = [0.75, 1, 1.25, 1.5].includes(Number(value))
      ? Number(value)
      : 1;

    this.mapLayers = writeMapLayers({ markerScale: scale });
    this.needsRedraw = true;
    this.$nextTick(() => this.renderMap());
  },

  saveMinimap(patch: any) {
    this.minimap = writeMinimapSettings(patch);
  },

  onMinimapChange(key: any, value: any) {
    this.saveMinimap({ [key]: value });
  },

  resetMinimapPosition() {
    this.saveMinimap({ x: null, y: null });
  },

  isTooLargeToDrawWalkableBoundaries(width: any, height: any) {
    // 每个格子最多 4 次 canPass，按「总格数」限制而不是要求宽高同时超限：
    // 100x20 这类单边很长的地图旧判断仍会跑边界计算。
    return width * height > 2500;
  },

  drawMapGrid(ctx: any, startX: any, startY: any, endX: any, endY: any) {
    const width = Math.max(0, endX - startX);
    const height = Math.max(0, endY - startY);

    if (width === 0 || height === 0) {
      return;
    }

    const cellSize = this.cellSize;

    // cellSize 为 1 的大地图（全图模式）逐格 fillRect 会产生上百万次
    // canvas 调用；直接写 ImageData 一次 putImageData 完成。
    if (
      cellSize === 1 &&
      typeof ctx.createImageData === "function" &&
      typeof ctx.putImageData === "function"
    ) {
      const image = ctx.createImageData(width, height);
      const data = image.data;

      for (let x = startX; x < endX; x++) {
        const column = x - startX;

        for (let y = startY; y < endY; y++) {
          const index = ((y - startY) * width + column) * 4;
          const shade = this.isTilePassable(x, y) ? 0x88 : 0x33;

          data[index] = shade;
          data[index + 1] = shade;
          data[index + 2] = shade;
          data[index + 3] = 255;
        }
      }

      ctx.putImageData(image, 0, 0);
    } else {
      // First pass: Draw basic grid with simple passability colors
      for (let x = startX; x < endX; x++) {
        for (let y = startY; y < endY; y++) {
          const canvasX = (x - startX) * cellSize;
          const canvasY = (y - startY) * cellSize;

          // Check if any movement is possible from this tile using canPass
          if (this.isTilePassable(x, y)) {
            // Light grey for tiles where movement is possible
            ctx.fillStyle = "#888888";
          } else {
            // Dark grey for tiles where no movement is possible
            ctx.fillStyle = "#333333";
          }

          ctx.fillRect(canvasX, canvasY, cellSize, cellSize);
        }
      }
    }

    // Second pass: Draw walkable area boundaries using canPass with directions
    if (
      !this.isTooLargeToDrawWalkableBoundaries(endX - startX, endY - startY)
    ) {
      this.drawWalkableBoundaries(ctx, startX, startY, endX, endY);
    }

    // Third pass: Draw grid lines。cellSize 为 1 时网格线会盖住整个格子的
    // 颜色，而且 strokeRect 在这里同样是百万级调用，直接跳过。
    if (cellSize < 2) {
      return;
    }

    ctx.strokeStyle = "#444444";
    ctx.lineWidth = 0.5;
    for (let x = startX; x < endX; x++) {
      for (let y = startY; y < endY; y++) {
        const canvasX = (x - startX) * cellSize;
        const canvasY = (y - startY) * cellSize;
        ctx.strokeRect(canvasX, canvasY, cellSize, cellSize);
      }
    }
  },

  drawRadarRoute(ctx: any, startX: any, startY: any) {
    const route = Array.isArray(this.pathRoute) ? this.pathRoute : [];

    if (route.length === 0) {
      return;
    }

    const cellSize = Math.max(1, Number(this.cellSize) || 1);
    const center = (tile: any) => ({
      x: (Number(tile.x) - Number(startX) + 0.5) * cellSize,
      y: (Number(tile.y) - Number(startY) + 0.5) * cellSize,
    });

    ctx.save();
    ctx.strokeStyle = "#f472b6";
    ctx.lineWidth = Math.max(2, cellSize * 0.18);

    if (typeof ctx.setLineDash === "function") {
      ctx.setLineDash([
        Math.max(4, cellSize * 0.45),
        Math.max(3, cellSize * 0.3),
      ]);
    }

    if (route.length > 1) {
      ctx.beginPath();

      for (let index = 0; index < route.length; index++) {
        const point = center(route[index]);

        if (index === 0) {
          ctx.moveTo(point.x, point.y);
        } else {
          ctx.lineTo(point.x, point.y);
        }
      }

      ctx.stroke();
    }

    const target = center(route[route.length - 1]);

    ctx.beginPath();
    ctx.arc(target.x, target.y, Math.max(3, cellSize * 0.4), 0, Math.PI * 2);
    ctx.fillStyle = "rgba(244, 114, 182, 0.25)";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },

  togglePathfindingMode(enabled: any = null) {
    const next = enabled === null ? !this.pathfindingMode : !!enabled;
    this.pathfindingMode = next;

    if (!next) {
      this.clearPath();
    }

    this.needsRedraw = true;
    return next;
  },

  clearPath() {
    this.pathRoute = [];
    this.pathTarget = null;
    this.needsRedraw = true;

    if (this.isCanvasVisible) {
      this.$nextTick(() => {
        if (this.isCanvasVisible) {
          this.renderMap();
        }
      });
    }
  },

  handlePathfindingClick(tileX: any, tileY: any) {
    if (!this.mapData) {
      return false;
    }

    const width = Number(this.mapData.width) || 0;
    const height = Number(this.mapData.height) || 0;
    const x = Math.floor(Number(tileX));
    const y = Math.floor(Number(tileY));

    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      y < 0 ||
      x >= width ||
      y >= height
    ) {
      return false;
    }

    const start = {
      x: Math.floor(Number(this.playerPosition && this.playerPosition.x) || 0),
      y: Math.floor(Number(this.playerPosition && this.playerPosition.y) || 0),
    };
    const game = typeof window !== "undefined" ? window : null;
    const blocked = new Set(readBlockedCells(game));

    for (const cell of readEventBlockedCells(game)) {
      blocked.add(cell);
    }

    const path = findPath(start, { x, y }, width, height, blocked);

    if (!path) {
      this.pathRoute = [];
      this.pathTarget = null;
      this.needsRedraw = true;
      Alert.warn(t("mapEvent.pathUnreachable"));
      return false;
    }

    this.pathRoute = path;
    this.pathTarget = { x, y };
    this.needsRedraw = true;

    if (this.isCanvasVisible) {
      this.$nextTick(() => {
        if (this.isCanvasVisible) {
          this.renderMap();
        }
      });
    }

    return true;
  },

  updatePathRoute() {
    if (!this.mapData || !this.pathTarget) {
      return false;
    }

    const width = Number(this.mapData.width) || 0;
    const height = Number(this.mapData.height) || 0;
    const start = {
      x: Math.floor(Number(this.playerPosition && this.playerPosition.x) || 0),
      y: Math.floor(Number(this.playerPosition && this.playerPosition.y) || 0),
    };
    const game = typeof window !== "undefined" ? window : null;
    const blocked = new Set(readBlockedCells(game));

    for (const cell of readEventBlockedCells(game)) {
      blocked.add(cell);
    }

    const next = findPath(
      start,
      {
        x: Math.floor(Number(this.pathTarget.x) || 0),
        y: Math.floor(Number(this.pathTarget.y) || 0),
      },
      width,
      height,
      blocked,
    );
    const currentKey = (this.pathRoute || [])
      .map((tile: any) => `${tile.x},${tile.y}`)
      .join("|");
    const nextKey = next
      ? next.map((tile) => `${tile.x},${tile.y}`).join("|")
      : "";

    if (currentKey === nextKey) {
      return false;
    }

    if (next) {
      this.pathRoute = next;
    } else {
      this.pathRoute = [];
      this.pathTarget = null;
    }

    this.needsRedraw = true;
    return true;
  },

  moveAlongPath() {
    const path = Array.isArray(this.pathRoute) ? this.pathRoute : [];

    if (path.length < 2) {
      Alert.warn(t("mapEvent.pathUnreachable"));
      return false;
    }

    let player: any = null;

    try {
      player = typeof $gamePlayer !== "undefined" ? $gamePlayer : null;
    } catch (error: any) {
      player = null;
    }

    if (!player || typeof player.forceMoveRoute !== "function") {
      Alert.warn(t("mapEvent.pathMoveFailed"));
      return false;
    }

    const steps = path.length - 1;

    try {
      player.forceMoveRoute(buildMoveRoute(path));
      this.pathRoute = [];
      this.pathTarget = null;
      this.pathfindingMode = false;
      this.needsRedraw = true;
      Alert.success(t("mapEvent.pathMoveStarted", { steps }));
      return true;
    } catch (error: any) {
      Alert.error(t("mapEvent.pathMoveFailed"), error);
      return false;
    }
  },

  isTilePassable(x: any, y: any) {
    try {
      // Check if coordinates are within bounds first
      if (!this.isWithinMapBounds(x, y)) {
        return false;
      }

      // Fallback: Check passability using RPG Maker's basic method
      if ($gameMap && typeof $gameMap.isPassable === "function") {
        // Check all 4 directions to see if any direction is passable
        return (
          $gameMap.isPassable(x, y, 2) ||
          $gameMap.isPassable(x, y, 4) ||
          $gameMap.isPassable(x, y, 6) ||
          $gameMap.isPassable(x, y, 8)
        );
      }

      return true; // Default to passable if can't determine
    } catch (error: any) {
      console.warn("Error checking passability:", error);
      return true;
    }
  },

  drawWalkableBoundaries(
    ctx: any,
    startX: any,
    startY: any,
    endX: any,
    endY: any,
  ) {
    // 没有 canPass 时整张图都不会画边界，先提前返回，避免逐格判断。
    if (!$gamePlayer || typeof $gamePlayer.canPass !== "function") {
      return;
    }

    ctx.strokeStyle = "#FFFFFF"; // white for non-walkable boundaries
    ctx.lineWidth = 2;

    // 所有格子的边界段合并成一条路径，最后只 stroke 一次：逐格
    // beginPath + stroke 在几千格的地图上会产生大量 canvas 调用。
    ctx.beginPath();

    for (let x = startX; x < endX; x++) {
      for (let y = startY; y < endY; y++) {
        if (!this.isTilePassable(x, y)) continue;

        const canvasX = (x - startX) * this.cellSize;
        const canvasY = (y - startY) * this.cellSize;

        // Use canPass to check movement in each direction
        const canMoveLeft = $gamePlayer.canPass(x, y, 4); // direction 4 = left
        const canMoveRight = $gamePlayer.canPass(x, y, 6); // direction 6 = right
        const canMoveUp = $gamePlayer.canPass(x, y, 8); // direction 8 = up
        const canMoveDown = $gamePlayer.canPass(x, y, 2); // direction 2 = down

        // Draw boundary lines where movement is blocked
        if (!canMoveLeft) {
          // Draw left border - can't move left from this tile
          ctx.moveTo(canvasX, canvasY);
          ctx.lineTo(canvasX, canvasY + this.cellSize);
        }

        if (!canMoveRight) {
          // Draw right border - can't move right from this tile
          ctx.moveTo(canvasX + this.cellSize, canvasY);
          ctx.lineTo(canvasX + this.cellSize, canvasY + this.cellSize);
        }

        if (!canMoveUp) {
          // Draw top border - can't move up from this tile
          ctx.moveTo(canvasX, canvasY);
          ctx.lineTo(canvasX + this.cellSize, canvasY);
        }

        if (!canMoveDown) {
          // Draw bottom border - can't move down from this tile
          ctx.moveTo(canvasX, canvasY + this.cellSize);
          ctx.lineTo(canvasX + this.cellSize, canvasY + this.cellSize);
        }
      }
    }

    ctx.stroke();
  },

  isWithinMapBounds(x: any, y: any) {
    try {
      // Method 1: Use RPG Maker's built-in validation
      if ($gameMap && typeof $gameMap.isValid === "function") {
        return $gameMap.isValid(x, y);
      }

      // Method 2: Use RPG Maker's width/height methods
      if ($gameMap) {
        const width = $gameMap.width();
        const height = $gameMap.height();
        return x >= 0 && x < width && y >= 0 && y < height;
      }

      // Method 3: Fallback to map data
      if (this.mapData) {
        return (
          x >= 0 && x < this.mapData.width && y >= 0 && y < this.mapData.height
        );
      }

      return false;
    } catch (error: any) {
      console.warn("Could not check map bounds:", error);
      return false;
    }
  },

  drawMapEvents(ctx: any, startX: any, startY: any) {
    // Only draw regular events (excluding enemies and treasure boxes)
    this.regularEvents.forEach((event: any) => {
      if (
        event.x >= startX &&
        event.x < startX + this.displayMapWidth &&
        event.y >= startY &&
        event.y < startY + this.displayMapHeight
      ) {
        const canvasX = (event.x - startX) * this.cellSize;
        const canvasY = (event.y - startY) * this.cellSize;

        // Draw yellow background for event
        ctx.fillStyle = "#FFD700";
        ctx.fillRect(canvasX, canvasY, this.cellSize, this.cellSize);

        // Draw "EV" text
        ctx.fillStyle = "#000000";
        ctx.font = `${Math.max(8, this.cellSize - 4)}px Arial`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          "EV",
          canvasX + this.cellSize / 2,
          canvasY + this.cellSize / 2,
        );
      }
    });
  },

  drawEnemies(ctx: any, startX: any, startY: any) {
    this.enemies.forEach((enemy: any) => {
      if (
        enemy.x >= startX &&
        enemy.x < startX + this.displayMapWidth &&
        enemy.y >= startY &&
        enemy.y < startY + this.displayMapHeight
      ) {
        const canvasX = (enemy.x - startX) * this.cellSize;
        const canvasY = (enemy.y - startY) * this.cellSize;

        // Draw orange circle for enemy
        ctx.fillStyle = "#FF8C00"; // Dark orange
        ctx.beginPath();
        ctx.arc(
          canvasX + this.cellSize / 2,
          canvasY + this.cellSize / 2,
          Math.max(3, this.cellSize / 3),
          0,
          2 * Math.PI,
        );
        ctx.fill();

        // Add a small black outline for better visibility
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 1;
        ctx.stroke();

        // If enemy is moving, add a small indicator
        if (enemy.moving) {
          // Draw a small triangle to indicate movement direction
          const centerX = canvasX + this.cellSize / 2;
          const centerY = canvasY + this.cellSize / 2;
          const size = Math.max(2, this.cellSize / 6);

          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();

          // Direction: 2=down, 4=left, 6=right, 8=up
          switch (enemy.direction) {
            case 2: // down
              ctx.moveTo(centerX, centerY + size);
              ctx.lineTo(centerX - size / 2, centerY);
              ctx.lineTo(centerX + size / 2, centerY);
              break;
            case 4: // left
              ctx.moveTo(centerX - size, centerY);
              ctx.lineTo(centerX, centerY - size / 2);
              ctx.lineTo(centerX, centerY + size / 2);
              break;
            case 6: // right
              ctx.moveTo(centerX + size, centerY);
              ctx.lineTo(centerX, centerY - size / 2);
              ctx.lineTo(centerX, centerY + size / 2);
              break;
            case 8: // up
              ctx.moveTo(centerX, centerY - size);
              ctx.lineTo(centerX - size / 2, centerY);
              ctx.lineTo(centerX + size / 2, centerY);
              break;
            default:
              // Default direction indicator
              ctx.arc(centerX, centerY, size / 2, 0, 2 * Math.PI);
          }

          ctx.closePath();
          ctx.fill();
        }
      }
    });
  },

  drawTreasureBoxes(ctx: any, startX: any, startY: any) {
    this.treasureBoxes.forEach((treasure: any) => {
      if (
        treasure.x >= startX &&
        treasure.x < startX + this.displayMapWidth &&
        treasure.y >= startY &&
        treasure.y < startY + this.displayMapHeight
      ) {
        const canvasX = (treasure.x - startX) * this.cellSize;
        const canvasY = (treasure.y - startY) * this.cellSize;

        // Draw blue square for treasure box
        ctx.fillStyle = "#0066FF"; // Blue
        // fill the square
        ctx.fillRect(canvasX, canvasY, this.cellSize, this.cellSize);

        // Add a small black outline for better visibility
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 1;
        ctx.strokeRect(
          canvasX + this.cellSize / 8,
          canvasY + this.cellSize / 8,
          (this.cellSize * 3) / 4,
          (this.cellSize * 3) / 4,
        );

        // Optional: Add a small highlight to make it look more like a chest
        ctx.fillStyle = "#66AAFF"; // Lighter blue for highlight
        ctx.fillRect(
          canvasX + (this.cellSize * 3) / 8,
          canvasY + this.cellSize / 4,
          this.cellSize / 4,
          this.cellSize / 4,
        );
      }
    });
  },

  drawPlayer(ctx: any, startX: any, startY: any) {
    const playerCanvasX = (this.playerPosition.x - startX) * this.cellSize;
    const playerCanvasY = (this.playerPosition.y - startY) * this.cellSize;

    // Only draw if player is within view
    if (
      this.playerPosition.x >= startX &&
      this.playerPosition.x < startX + this.displayMapWidth &&
      this.playerPosition.y >= startY &&
      this.playerPosition.y < startY + this.displayMapHeight
    ) {
      // Draw red circle for player
      ctx.fillStyle = "#FF0000";
      ctx.beginPath();
      ctx.arc(
        playerCanvasX + this.cellSize / 2,
        playerCanvasY + this.cellSize / 2,
        Math.max(3, this.cellSize / 3),
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
  },

  onCanvasClick(event: any) {
    // 拖动平移后松手会补发 click，直接吞掉，避免误选 / 误传送。
    if (this.__suppressCanvasClick) {
      this.__suppressCanvasClick = false;
      return;
    }

    if (this.renderedRealistic) {
      this.onRealisticCanvasClick(event);
      return;
    }

    if (
      !this.mapData ||
      !this.$refs.mapCanvas ||
      (!this.clickToTeleportEnabled && !this.pathfindingMode)
    )
      return;

    // Get canvas bounds and click position
    const canvas = this.$refs.mapCanvas;
    const rect = canvas.getBoundingClientRect();
    // 画布可能被 CSS 缩放到容器内，先换算回内部像素再除以格子大小。
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    const clickX = (event.clientX - rect.left) * scaleX;
    const clickY = (event.clientY - rect.top) * scaleY;

    // 优先使用画布最近一次绘制时的视口。角色移动后、下一次
    // readInterval 重绘之前，点击位置必须按旧视口换算才和眼睛看到的一致。
    const view =
      this.renderedView && this.renderedView.limitedView === this.limitedView
        ? this.renderedView
        : null;
    const cellSize = view ? view.cellSize : this.cellSize;

    // Calculate which grid cell was clicked
    const cellX = Math.floor(clickX / cellSize);
    const cellY = Math.floor(clickY / cellSize);

    let startX = 0;
    let startY = 0;

    if (this.limitedView) {
      if (view) {
        startX = view.startX;
        startY = view.startY;
      } else {
        // 还没有渲染记录时退回按当前角色位置计算
        startX = Math.max(
          0,
          this.playerPosition.x - Math.floor(this.maxViewSize / 2),
        );
        startY = Math.max(
          0,
          this.playerPosition.y - Math.floor(this.maxViewSize / 2),
        );

        const endX = Math.min(this.mapData.width, startX + this.maxViewSize);
        const endY = Math.min(this.mapData.height, startY + this.maxViewSize);

        if (endX - startX < this.maxViewSize) {
          startX = Math.max(0, endX - this.maxViewSize);
        }
        if (endY - startY < this.maxViewSize) {
          startY = Math.max(0, endY - this.maxViewSize);
        }
      }
    }

    const mapX = startX + cellX;
    const mapY = startY + cellY;

    // Validate coordinates are within map bounds
    if (
      mapX >= 0 &&
      mapX < this.mapData.width &&
      mapY >= 0 &&
      mapY < this.mapData.height
    ) {
      if (this.pathfindingMode) {
        this.handlePathfindingClick(mapX, mapY);
        return;
      }

      // 雷达视图点击仍然传送；如果目标格子上有事件，同时同步事件浏览器选中项。
      const markerRows = Array.isArray(this.markerRows) ? this.markerRows : [];
      const marker = markerRows.find(
        (row: any) =>
          Math.floor(Number(row.x)) === mapX &&
          Math.floor(Number(row.y)) === mapY,
      );

      if (marker && typeof this.syncEventToolsSelection === "function") {
        this.syncEventToolsSelection(marker);
      }

      this.teleportPlayerTo(mapX, mapY);
    } else {
      console.warn(
        `Click coordinates (${mapX}, ${mapY}) are outside map bounds`,
      );
    }
  },

  teleportPlayerTo(targetX: any, targetY: any) {
    const x = Number(targetX);
    const y = Number(targetY);

    if (!Number.isInteger(x) || !Number.isInteger(y)) {
      return;
    }

    // 保存点可能来自旧版本 / 手工修改的 cheat.locations，不能直接 setPosition。
    if (this.mapData && !isInsideMapBounds(this.mapData, x, y)) {
      console.warn(`Teleport target (${x}, ${y}) is outside map bounds`);
      return;
    }

    try {
      if ($gamePlayer) {
        // Use direct positioning for instant teleport
        $gamePlayer.setPosition(x, y);
        $gamePlayer.center(x, y);
        $gamePlayer.makeEncounterCount();
      }
    } catch (error: any) {
      console.warn("Could not teleport player:", error);
    }
  },
};
