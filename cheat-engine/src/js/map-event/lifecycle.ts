// 地图事件面板的地图数据轮询、画布尺寸 / 可见性管理和事件位置刷新。
import { markRaw } from "../../libs/vue.js";
import { GeneralCheat } from "../CheatHelper.js";
import * as MapWindowPopout from "../MapWindowPopout.js";
import { MapEventClassifier } from "./classifier.js";
import { PollingTimer, stopPollingTimer } from "../PollingTimer.js";
import { normalizeCanvasSize, normalizeReadIntervalValue } from "./settings.js";

export const mapEventLifecycleMethods = {
  // ---------- 事件工具：独立开关 / 公共事件 / 触发事件 ----------

  initializeMapDisplay() {
    // 地图数据是异步加载的（刚读档 / 传送时 $dataMap 还是 null）。
    // 只有数据真正可用时才记录 mapId，否则下个周期不会再重试。
    if (this.updateCurrentMapData()) {
      this.lastKnownMapId = this.currentMapId;
    }
    this.updatePlayerPosition();
    this.updateMapEvents(); // Now handles all event classification in one pass
    this.startRenderLoop();
  },

  startRenderLoop() {
    this.stopRenderLoop();

    if (this.__panelActive === false) {
      return;
    }

    // Update every readInterval to reflect real-time changes。
    // PollingTimer 会在窗口隐藏时暂停，恢复可见后立即补一次刷新。
    this.renderTimer = new PollingTimer(() => {
      this.checkForMapChange();
      this.updatePlayerPosition();
      this.updateEnemyPositions();

      // 浏览器打开时同步事件位置 / 当前页 / 页面条件；关闭后不再扫描。
      if (this.eventTools.show) {
        this.refreshEventRows();
      }

      if (this.pathTarget && typeof this.updatePathRoute === "function") {
        this.updatePathRoute();
      }

      if (this.isCanvasVisible && this.needsRedraw) {
        this.renderMap();
        this.needsRedraw = false;
      }
    }, this.normalizeReadInterval(this.readInterval));
    this.renderTimer.start();
  },

  stopRenderLoop() {
    try {
      this.renderTimer = stopPollingTimer(this.renderTimer);
    } catch (e) {
      // 定时器已失效（例如窗口正在关闭）时忽略，不影响卸载流程
      this.renderTimer = null;
    }
  },

  // 设置文件里的值可能是旧版本 / 手改 / 空串，直接进 setInterval
  // 会变成 0ms 忙循环，必须先按界面允许的范围收敛。
  normalizeReadInterval(value: any) {
    return normalizeReadIntervalValue(value);
  },

  onReadIntervalChange() {
    const valid = this.normalizeReadInterval(this.readInterval);

    if (valid !== this.readInterval) {
      this.readInterval = valid;
    }
    this.saveSetting("mapEventPanel_readInterval", valid);
    this.startRenderLoop();
  },

  openPopout() {
    // 打开只有地图的独立窗口；成功后收起游戏内作弊菜单，方便边看地图边操作。
    if (MapWindowPopout.open()) {
      GeneralCheat.closeCheatModal();
    }
  },

  // $gameMap 在游戏对象创建前是 undefined（例如自动恢复上次面板时）。
  // 返回 0 表示「当前没有地图」，调用方按无数据处理即可。
  getCurrentMapId() {
    try {
      if (typeof $gameMap === "undefined" || !$gameMap) {
        return 0;
      }

      const mapId = Number($gameMap.mapId());
      return Number.isFinite(mapId) && mapId > 0 ? mapId : 0;
    } catch (error: any) {
      return 0;
    }
  },

  // $dataMap 在地图异步加载期间是 null（传送 / 读档 / 新游戏起始的一瞬间）。
  // Vue 3.5 的 markRaw(null) 会直接抛 TypeError，所以先判断数据是否真的可用。
  isMapDataReady(dataMap: any) {
    return (
      !!dataMap &&
      typeof dataMap === "object" &&
      Number.isFinite(dataMap.width) &&
      Number.isFinite(dataMap.height)
    );
  },

  updateCurrentMapData() {
    try {
      this.currentMapId = this.getCurrentMapId();

      const dataMap = typeof $dataMap === "undefined" ? null : $dataMap;

      // mapId 为 0 表示还没进入地图（标题画面）；此时 $dataMap 可能仍是
      // 上一张地图的残留数据，不能拿来画。
      if (this.currentMapId <= 0 || !this.isMapDataReady(dataMap)) {
        this.clearMapData();
        return false;
      }

      const mapChanged = this.mapData !== dataMap;

      if (mapChanged) {
        this.mapData = markRaw(dataMap);
        this.pathRoute = [];
        this.pathTarget = null;
        this.needsRedraw = true;
      }

      // 先按当前窗口 / 面板宽度确定画布尺寸，再按新尺寸计算缩放。
      this.updateCanvasSize();

      if (mapChanged) {
        try {
          const player =
            typeof $gamePlayer !== "undefined" ? $gamePlayer : null;
          this.realisticCamera = player
            ? { x: Number(player.x) + 0.5, y: Number(player.y) + 0.5 }
            : { x: dataMap.width / 2, y: dataMap.height / 2 };
        } catch (error: any) {
          this.realisticCamera = {
            x: dataMap.width / 2,
            y: dataMap.height / 2,
          };
        }

        this.updateRealisticUnit(true);
      }

      return true;
    } catch (error: any) {
      console.warn("Could not get current map data:", error);
      this.clearMapData();
      return false;
    }
  },

  // 没有可用地图数据时清空面板，避免继续画上一张地图。
  clearMapData() {
    this.mapData = null;
    this.pathRoute = [];
    this.pathTarget = null;
    this.mapEvents = [];
    this.regularEvents = [];
    this.enemies = [];
    this.treasureBoxes = [];
    this.renderedView = null;
    this.needsRedraw = true;
    this.clearCanvas();
  },

  clearCanvas() {
    const canvas = this.$refs.mapCanvas;
    if (!canvas) return;

    try {
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    } catch (error: any) {
      // ignore
    }
  },

  // 画布的裁剪容器：作弊窗口 / 独立地图窗口的滚动区域。自动尺寸必须按
  // 这个容器的可见底边计算，不能直接拿整个视口高度，否则浮动窗口比视口
  // 小时画布会超出窗口底部，页面显示不完整。
  getCanvasBoundsContainer() {
    try {
      const host = this.$refs && this.$refs.mapCanvasHost;

      if (host && typeof host.closest === "function") {
        return host.closest(
          ".cheat-panel-scroll, .cheat-window-content, .cheat-window",
        );
      }
    } catch (error: any) {
      // 没有 DOM 布局信息时按视口计算
    }

    return null;
  },

  // 自动尺寸下，画布可用的宽 / 高：宽度取面板实际宽度，高度取容器 / 视口的可见剩余空间。
  measureCanvasArea() {
    let width = 0;
    let height = 0;
    let top = 0;

    try {
      const host = this.$refs && this.$refs.mapCanvasHost;

      if (host) {
        if (
          typeof host.getBoundingClientRect === "function" &&
          typeof window !== "undefined"
        ) {
          const rect = host.getBoundingClientRect();
          width = Number(rect && rect.width) || 0;
          top = Number(rect && rect.top) || 0;
        }

        if (width <= 0) {
          width = Number(host.clientWidth) || 0;
        }
      }

      let bottom = 0;

      if (typeof window !== "undefined" && window) {
        bottom = Number(window.innerHeight) || 0;
      }

      const container = this.getCanvasBoundsContainer();

      if (container && typeof container.getBoundingClientRect === "function") {
        const rect = container.getBoundingClientRect();
        const containerBottom = Number(rect && rect.bottom) || 0;

        if (containerBottom > 0) {
          bottom =
            bottom > 0 ? Math.min(bottom, containerBottom) : containerBottom;
        }
      }

      if (bottom > 0) {
        // 面板可能已滚动到视口上方：此时仍按可见下边界计算，避免画布无限拉高。
        height = bottom - Math.max(0, top) - 24;
      }
    } catch (error: any) {
      // 沙箱 / 单测环境没有布局信息时使用默认尺寸。
    }

    const fallback = 600;

    return {
      width: Math.min(
        1200,
        Math.max(240, Math.round(width > 0 ? width : fallback)),
      ),
      height: Math.min(
        1200,
        Math.max(240, Math.round(height > 0 ? height : fallback)),
      ),
    };
  },

  updateCanvasSize() {
    if (!this.mapData) return;

    const mapWidth = Math.max(1, Number(this.mapData.width) || 1);
    const mapHeight = Math.max(1, Number(this.mapData.height) || 1);
    const customSize = normalizeCanvasSize(this.canvasSize);

    if (customSize > 0) {
      // 用户选了固定尺寸：保持旧版的「方形画布」语义。
      if (this.limitedView) {
        this.cellSize = Math.max(1, Math.floor(customSize / this.maxViewSize));
        this.canvasWidth = this.cellSize * this.maxViewSize;
        this.canvasHeight = this.canvasWidth;
      } else {
        const scaleX = customSize / mapWidth;
        const scaleY = customSize / mapHeight;
        const dynamicCellSize = Math.max(
          1,
          Math.floor(Math.min(scaleX, scaleY)),
        );

        this.cellSize = dynamicCellSize;
        this.canvasWidth = mapWidth * this.cellSize;
        this.canvasHeight = mapHeight * this.cellSize;
      }

      return;
    }

    const area = this.measureCanvasArea();

    if (this.viewMode === "realistic") {
      // 真实视图铺满可用区域：地图按 cover 比例放大，画面外的部分
      // 通过拖动 / 跟随玩家查看。
      this.canvasWidth = area.width;
      this.canvasHeight = area.height;
      return;
    }

    if (this.limitedView) {
      // 雷达限制视图：保持 25x25 画面，格子随可用区域放大。
      const side = Math.min(area.width, area.height);

      this.cellSize = Math.max(
        4,
        Math.floor(side / this.maxViewSize) || this.baseCellSize,
      );
      this.canvasWidth = this.cellSize * this.maxViewSize;
      this.canvasHeight = this.canvasWidth;
      return;
    }

    // 雷达全图视图：整张地图缩放后放进可用区域。
    const dynamicCellSize = Math.max(
      1,
      Math.floor(Math.min(area.width / mapWidth, area.height / mapHeight)),
    );

    this.cellSize = dynamicCellSize;
    this.canvasWidth = mapWidth * this.cellSize;
    this.canvasHeight = mapHeight * this.cellSize;
  },

  // 面板 / 窗口尺寸变化时重新计算画布。真实视图保持格子大小跟随可用空间；
  // 用户手动缩放后不再覆盖其缩放级别。
  setupCanvasResizeObserver() {
    this.teardownCanvasResizeObserver();

    const host = this.$refs && this.$refs.mapCanvasHost;

    if (!host) {
      return;
    }

    const container = this.getCanvasBoundsContainer();

    const refresh = () => {
      const previousWidth = this.canvasWidth;
      const previousHeight = this.canvasHeight;

      this.updateCanvasSize();

      if (
        this.canvasWidth === previousWidth &&
        this.canvasHeight === previousHeight
      ) {
        return;
      }

      this.updateRealisticUnit();
      this.needsRedraw = true;

      if (this.isCanvasVisible) {
        this.renderMap();
      }
    };

    if (typeof ResizeObserver !== "undefined") {
      try {
        this.canvasResizeObserver = new ResizeObserver(refresh);
        this.canvasResizeObserver.observe(host);

        // 窗口 / 滚动容器高度变化时，即使画布宽度不变也要重新计算高度。
        if (
          container &&
          container !== host &&
          typeof this.canvasResizeObserver.observe === "function"
        ) {
          this.canvasResizeObserver.observe(container);
        }
      } catch (error: any) {
        this.canvasResizeObserver = null;
      }
    }

    if (typeof window !== "undefined" && window.addEventListener) {
      this.__canvasWindowResize = refresh;
      window.addEventListener("resize", this.__canvasWindowResize);
    }

    refresh();
  },

  teardownCanvasResizeObserver() {
    try {
      if (
        this.canvasResizeObserver &&
        typeof this.canvasResizeObserver.disconnect === "function"
      ) {
        this.canvasResizeObserver.disconnect();
      }
    } catch (error: any) {
      // ignore
    }

    this.canvasResizeObserver = null;

    if (
      this.__canvasWindowResize &&
      typeof window !== "undefined" &&
      window.removeEventListener
    ) {
      window.removeEventListener("resize", this.__canvasWindowResize);
    }

    this.__canvasWindowResize = null;
  },

  // Visibility observer setup: use IntersectionObserver when available,
  // otherwise fall back to listening to window scroll/resize and checking
  // bounding rect intersection.
  teardownCanvasVisibilityObserver() {
    try {
      if (
        this.visibilityObserver &&
        typeof this.visibilityObserver.disconnect === "function"
      ) {
        this.visibilityObserver.disconnect();
      }
    } catch (e) {
      // ignore
    }

    this.visibilityObserver = null;
  },

  setupCanvasVisibilityObserver() {
    // activated 可能重复触发（首次挂载 + keep-alive 激活），先断开旧的，
    // 避免 scroll / resize 监听和 IntersectionObserver 越挂越多。
    this.teardownCanvasVisibilityObserver();

    if (this.__panelActive === false) {
      return;
    }

    const canvas = this.$refs.mapCanvas;
    if (!canvas) return;

    // If IntersectionObserver is available, prefer it (efficient)
    if (typeof IntersectionObserver !== "undefined") {
      try {
        this.visibilityObserver = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              this.setCanvasVisible(
                entry.isIntersecting && entry.intersectionRatio > 0,
              );
            }
          },
          { root: null, threshold: 0.01 },
        );

        this.visibilityObserver.observe(canvas);
        return;
      } catch (e) {
        // fall through to fallback
      }
    }

    // Fallback: recalculate visibility on scroll/resize at low frequency
    const checkVisibility = () => {
      const rect = canvas.getBoundingClientRect();
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;

      const isVisible =
        rect.width > 0 &&
        rect.height > 0 &&
        rect.bottom >= 0 &&
        rect.right >= 0 &&
        rect.left <= vw &&
        rect.top <= vh;

      this.setCanvasVisible(isVisible);
    };

    // Throttle fallback checks
    let timeout: any = null;
    const throttledCheck = () => {
      if (timeout) return;
      timeout = setTimeout(() => {
        timeout = null;
        checkVisibility();
      }, 200);
    };

    window.addEventListener("scroll", throttledCheck, true);
    window.addEventListener("resize", throttledCheck);

    // store observer-like object so beforeUnmount can cleanup listeners
    this.visibilityObserver = {
      disconnect() {
        window.removeEventListener("scroll", throttledCheck, true);
        window.removeEventListener("resize", throttledCheck);

        // 组件卸载时取消尚未执行的节流回调，避免访问已销毁的 canvas
        if (timeout) {
          clearTimeout(timeout);
          timeout = null;
        }
      },
    };

    // initial check
    checkVisibility();
  },

  setCanvasVisible(visible: any) {
    if (this.isCanvasVisible === visible) return;
    this.isCanvasVisible = visible;
    if (visible) {
      this.needsRedraw = true;
      this.$nextTick(() => {
        if (this.mapData) this.renderMap();
      });
    }
  },

  updatePlayerPosition() {
    try {
      if ($gamePlayer) {
        const newX = $gamePlayer.x;
        const newY = $gamePlayer.y;
        if (newX !== this.playerPosition.x || newY !== this.playerPosition.y) {
          this.playerPosition = { x: newX, y: newY };
          this.needsRedraw = true;
        }
      }
    } catch (error: any) {
      console.warn("Could not get player position:", error);
    }
  },

  updateMapEvents() {
    try {
      const mapEvents: any[] = [];
      const enemies: any[] = [];
      const treasureBoxes: any[] = [];
      const regularEvents: any[] = [];

      if (!this.mapData || !this.mapData.events) {
        this.mapEvents = markRaw(mapEvents);
        this.enemies = enemies;
        this.treasureBoxes = treasureBoxes;
        this.regularEvents = markRaw(regularEvents);

        if (this.eventTools.show) {
          this.refreshEventRows();
        }

        return;
      }

      // Single pass through events - classify each one
      for (let i = 1; i < this.mapData.events.length; i++) {
        const event = this.mapData.events[i];
        if (!event || event.x === undefined || event.y === undefined) continue;

        // Add to main events list
        mapEvents.push(event);

        // Get corresponding game event for dynamic data
        const gameEvent = $gameMap._events[i];

        // Check if it's an enemy first
        if (gameEvent && this.isEnemyEvent(gameEvent)) {
          const page =
            typeof gameEvent.page === "function" ? gameEvent.page() : null;

          enemies.push({
            id: gameEvent._eventId || i,
            x: gameEvent._x !== undefined ? gameEvent._x : event.x,
            y: gameEvent._y !== undefined ? gameEvent._y : event.y,
            direction: gameEvent._direction || 2,
            moving: page ? Number(page.moveType) > 0 : false,
            characterName:
              gameEvent._characterName || page?.image?.characterName || "",
            characterIndex:
              gameEvent._characterIndex ?? page?.image?.characterIndex ?? 0,
          });
        }
        // If not enemy, check if it's a treasure
        else if (this.isTreasureEvent(event)) {
          treasureBoxes.push({
            x: event.x,
            y: event.y,
            id: event.id,
            name: event.name,
          });
        }
        // If neither enemy nor treasure, add to regular events
        else {
          regularEvents.push(event);
        }
      }

      this.mapEvents = markRaw(mapEvents);
      this.enemies = enemies;
      this.treasureBoxes = treasureBoxes;
      this.regularEvents = markRaw(regularEvents);

      if (this.eventTools.show) {
        this.refreshEventRows();
      }
    } catch (error: any) {
      console.warn("Could not get map events:", error);
    }
  },

  isEnemyEvent(event: any) {
    return MapEventClassifier.isEnemyEvent(event);
  },

  isTreasureEvent(event: any) {
    return MapEventClassifier.isTreasureEvent(event);
  },

  updateEnemyPositions() {
    try {
      let changed = false;
      this.enemies.forEach((enemy: any) => {
        const gameEvent = $gameMap._events[enemy.id];
        if (gameEvent) {
          const page =
            typeof gameEvent.page === "function" ? gameEvent.page() : null;
          const moving = page ? Number(page.moveType) > 0 : false;

          if (
            enemy.x !== gameEvent._x ||
            enemy.y !== gameEvent._y ||
            enemy.direction !== gameEvent._direction ||
            enemy.moving !== moving
          ) {
            changed = true;
          }
          enemy.x = gameEvent._x;
          enemy.y = gameEvent._y;
          enemy.direction = gameEvent._direction || 2;
          enemy.moving = moving;
        }
      });
      if (changed) this.needsRedraw = true;
    } catch (error: any) {
      console.warn("Could not update enemy positions:", error);
    }
  },

  checkForMapChange() {
    try {
      const currentMapId = this.getCurrentMapId();

      if (currentMapId <= 0) {
        // 标题画面等没有当前地图的场景：清空后记下 0，
        // 否则每个周期都会当成「地图正在加载」反复重试。
        if (this.lastKnownMapId !== 0) {
          this.updateCurrentMapData();
          this.lastKnownMapId = 0;
        }
        return;
      }

      const dataMap = typeof $dataMap === "undefined" ? null : $dataMap;
      const mapChanged = currentMapId !== this.lastKnownMapId;
      // 读档回到同一张地图时 mapId 不变，但 $dataMap 已经换成新对象。
      const dataChanged = this.mapData !== dataMap;

      if (mapChanged || dataChanged) {
        const loaded = this.updateCurrentMapData();

        if (!loaded) {
          // 地图数据还没加载完：不记录新的 mapId，下个周期继续重试。
          // 否则面板会一直停在上一张地图上，直到下一次切图。
          this.needsRedraw = true;
          return;
        }

        this.updateMapEvents();
        this.lastKnownMapId = currentMapId;
        this.needsRedraw = true;

        this.$nextTick(() => {
          if (this.isCanvasVisible) this.renderMap();
        });
      }
    } catch (error: any) {
      console.warn("Could not check for map change:", error);
    }
  },
};
