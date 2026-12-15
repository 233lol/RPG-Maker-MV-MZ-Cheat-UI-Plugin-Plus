import { Alert } from "../AlertHelper.js";
import { GeneralCheat } from "../CheatHelper.js";
import { copyText } from "../Clipboard.js";
import { ConfirmDialog } from "../DialogHelper.js";
import { requireGameReady } from "../GameState.js";
import {
  buildEventInspectorRows,
  mergeEventInspectorRows,
} from "./inspector.js";
import {
  readSelfSwitchState,
  resolveCommonEvent,
  writeSelfSwitchValue,
} from "./tools.js";
import { t } from "../strings.js";

/**
 * 地图事件面板的「事件工具」：独立开关 / 公共事件 / 触发当前事件。
 * 以对象导出，SFC 在 methods 里展开，测试仍可通过 MapEventPanel.methods.xxx 访问。
 */
type EventRowsCache = {
  __eventRowsById?: Map<number, any> | null;
};

export const mapEventToolsMethods = {
  openEventTools() {
    this.eventTools.show = true;
    this.refreshEventRows();
    this.initializeEventTools();
  },

  /**
   * 重新构建事件浏览器的行。打开对话框、地图数据刷新、操作完成以及对话框
   * 打开期间的轮询都会调用；关闭后不再扫描整张地图的页面条件。
   */
  refreshEventRows() {
    if (!this.eventTools) {
      return [];
    }

    const nextRows = buildEventInspectorRows({
      events: this.mapEvents || [],
      mapId: Number(this.currentMapId) || 0,
      gameMap: typeof $gameMap !== "undefined" ? $gameMap : null,
      gamePlayer: typeof $gamePlayer !== "undefined" ? $gamePlayer : null,
      gameSwitches: typeof $gameSwitches !== "undefined" ? $gameSwitches : null,
      gameVariables:
        typeof $gameVariables !== "undefined" ? $gameVariables : null,
      gameSelfSwitches:
        typeof $gameSelfSwitches !== "undefined" ? $gameSelfSwitches : null,
      gameParty: typeof $gameParty !== "undefined" ? $gameParty : null,
      dataItems: typeof $dataItems !== "undefined" ? $dataItems : null,
    });
    const merged = mergeEventInspectorRows(this.eventTools.rows, nextRows) as {
      rows: any[];
      changed: boolean;
    };

    const cache = this as unknown as EventRowsCache;

    if (merged.changed) {
      this.eventTools.rows = merged.rows;
      cache.__eventRowsById = new Map<number, any>(
        merged.rows.map((row: any) => [Number(row.id), row]),
      );
    } else if (!cache.__eventRowsById) {
      cache.__eventRowsById = new Map<number, any>(
        merged.rows.map((row: any) => [Number(row.id), row]),
      );
    }

    return merged.rows;
  },

  getSelectedInspectorRow() {
    const id = Number(this.eventTools && this.eventTools.selectedEventId);

    if (!id || !this.eventTools || !Array.isArray(this.eventTools.rows)) {
      return null;
    }

    const byId = (this as unknown as EventRowsCache).__eventRowsById;

    if (byId && byId.size === this.eventTools.rows.length) {
      const row = byId.get(id);

      if (row) {
        return row;
      }
    }

    return (
      this.eventTools.rows.find((row: any) => Number(row.id) === id) || null
    );
  },

  // 擦除 / 恢复当前事件。擦除与「暂时消除事件」相同：只改运行时 _erased，
  // 不删除地图数据；恢复时清掉标记并重新计算活动页。
  setSelectedEventErased(erased: boolean) {
    if (!requireGameReady(t("mapEvent.eraseFeature"))) {
      return false;
    }

    const id = Number(this.eventTools && this.eventTools.selectedEventId);
    const event = this.getGameEvent(id);

    if (!event) {
      Alert.warn(t("mapEvent.selectEvent"));
      return false;
    }

    try {
      if (erased) {
        if (typeof event.erase === "function") {
          event.erase();
        } else {
          event._erased = true;
        }
      } else {
        event._erased = false;
        if (typeof event.refresh === "function") {
          event.refresh();
        }
      }

      this.refreshEventRows();
      this.needsRedraw = true;
      this.$nextTick(() => this.renderMap());
      Alert.success(
        t(erased ? "mapEvent.erasedDone" : "mapEvent.restoredDone", { id }),
      );
      return true;
    } catch (error: any) {
      Alert.error(t("mapEvent.eraseFailed"), error);
      return false;
    }
  },

  confirmEraseSelectedEvent() {
    const row = this.getSelectedInspectorRow();
    const id = Number(row && row.id);

    if (!id) {
      return;
    }

    const erased = !!(row && row.erased);
    const self = this;

    ConfirmDialog.show({
      width: 480,
      message: t(erased ? "mapEvent.restoreConfirm" : "mapEvent.eraseConfirm", {
        id,
      }),
      actions: [
        {
          icon: "mdi-close",
          label: t("common.cancel"),
          color: "white",
          action: ConfirmDialog.close,
        },
        {
          icon: erased ? "mdi-restore" : "mdi-delete-outline",
          color: erased ? "green" : "deep-orange",
          label: t(erased ? "mapEvent.restore" : "mapEvent.erase"),
          action() {
            self.setSelectedEventErased(!erased);
            ConfirmDialog.close();
          },
        },
      ],
    });
  },

  // 「移动事件」：先点按钮，再在真实地图上点一个格子；点击处理见 canvas.ts。
  beginMoveSelectedEvent() {
    const id = Number(this.eventTools && this.eventTools.selectedEventId);

    if (!id || !this.getGameEvent(id)) {
      Alert.warn(t("mapEvent.selectEvent"));
      return false;
    }

    this.pendingMoveEventId = id;
    Alert.info(t("mapEvent.moveHint"));
    return true;
  },

  cancelMoveSelectedEvent() {
    this.pendingMoveEventId = 0;
  },

  moveSelectedEventTo(x: number, y: number) {
    const id = Number(this.pendingMoveEventId);
    const event = this.getGameEvent(id);

    if (!event) {
      this.pendingMoveEventId = 0;
      return false;
    }

    const targetX = Number(x);
    const targetY = Number(y);

    if (
      !Number.isInteger(targetX) ||
      !Number.isInteger(targetY) ||
      targetX < 0 ||
      targetY < 0
    ) {
      return false;
    }

    try {
      if (typeof event.locate === "function") {
        event.locate(targetX, targetY);
      } else {
        event._x = targetX;
        event._y = targetY;
        event._realX = targetX;
        event._realY = targetY;
      }

      if (typeof event.refresh === "function") {
        event.refresh();
      }

      this.pendingMoveEventId = 0;
      this.refreshEventRows();
      this.needsRedraw = true;
      this.$nextTick(() => this.renderMap());
      Alert.success(t("mapEvent.movedDone", { id, x: targetX, y: targetY }));
      return true;
    } catch (error: any) {
      this.pendingMoveEventId = 0;
      Alert.error(t("mapEvent.moveFailed"), error);
      return false;
    }
  },

  // 站到事件旁边：依次尝试上下左右四格，挑第一个可通行的位置。
  movePlayerNearSelectedEvent() {
    if (!requireGameReady(t("mapEvent.moveNearFeature"))) {
      return false;
    }

    const id = Number(this.eventTools && this.eventTools.selectedEventId);
    const event = this.getGameEvent(id);

    if (!event) {
      Alert.warn(t("mapEvent.selectEvent"));
      return false;
    }

    const x = Number(event._x ?? event.x);
    const y = Number(event._y ?? event.y);
    const candidates: Array<[number, number]> = [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ];
    let target: [number, number] | null = null;

    for (const [tx, ty] of candidates) {
      try {
        if (
          typeof $gameMap !== "undefined" &&
          $gameMap &&
          typeof $gameMap.isValid === "function" &&
          !$gameMap.isValid(tx, ty)
        ) {
          continue;
        }

        if (
          typeof $gameMap !== "undefined" &&
          $gameMap &&
          typeof $gameMap.isPassable === "function" &&
          !$gameMap.isPassable(tx, ty, 2) &&
          !$gameMap.isPassable(tx, ty, 4) &&
          !$gameMap.isPassable(tx, ty, 6) &&
          !$gameMap.isPassable(tx, ty, 8)
        ) {
          continue;
        }

        target = [tx, ty];
        break;
      } catch (error: any) {
        target = [tx, ty];
        break;
      }
    }

    if (!target) {
      Alert.warn(t("mapEvent.moveNearFailed"));
      return false;
    }

    const [targetX, targetY] = target;
    this.teleportPlayerTo(targetX, targetY);
    return true;
  },

  /** 切换事件后默认浏览它当前的活动页（没有活动页时看第一页）。 */
  syncSelectedPageIndex() {
    const row = this.getSelectedInspectorRow();

    this.eventTools.pageIndex =
      row && row.pageIndex > 0 ? row.pageIndex - 1 : 0;
  },

  selectEventRow(row: any) {
    const id = Number(row && row.id);

    if (!Number.isInteger(id) || id <= 0) {
      return;
    }

    this.eventTools.selectedEventId = id;
    this.eventTools.selectionPinned = true;
    this.eventTools.pageIndex = row.pageIndex > 0 ? row.pageIndex - 1 : 0;
    this.loadSelfSwitches(id);
    this.focusSelectedEventOnMap();
  },

  /**
   * 地图标记 → 事件浏览器选中项。点击地图时只同步选中，不自动打开对话框。
   */
  syncEventToolsSelection(marker: any) {
    const eventId = Number(marker && marker.eventId);

    if (!Number.isInteger(eventId) || eventId <= 0 || !this.eventTools) {
      return;
    }

    this.eventTools.selectedEventId = eventId;
    this.eventTools.selectionPinned = true;
    this.syncSelectedPageIndex();
    this.loadSelfSwitches(eventId);
  },

  focusSelectedEventOnMap() {
    const row = this.getSelectedInspectorRow();

    if (!row) {
      return;
    }

    const rows = Array.isArray(this.markerRows) ? this.markerRows : [];
    const marker = rows.find(
      (item: any) => Number(item.eventId) === Number(row.id),
    );

    if (marker && typeof this.focusMarker === "function") {
      this.focusMarker(marker.id);
      return;
    }

    // 已擦除 / 当前没有标记的事件仍然按静态坐标定位。
    this.selectedMarker = {
      id: "event-" + row.id,
      eventId: row.id,
      name: row.name,
      x: row.x,
      y: row.y,
      kind: row.kind,
    };
    this.followPlayer = false;
    this.realisticCamera = {
      x: Number(row.x) + 0.5,
      y: Number(row.y) + 0.5,
    };
    this.needsRedraw = true;
    this.$nextTick(() => {
      if (this.isCanvasVisible) {
        this.renderMap();
      }
    });
  },

  teleportToSelectedEvent() {
    const row = this.getSelectedInspectorRow();

    if (!row || typeof this.teleportPlayerTo !== "function") {
      return;
    }

    this.teleportPlayerTo(row.tileX, row.tileY);
  },

  async copySelectedEventCoords() {
    const row = this.getSelectedInspectorRow();

    if (!row) {
      return;
    }

    const ok = await copyText(`${row.tileX}, ${row.tileY}`);

    if (ok) {
      Alert.success(t("mapEvent.coordsCopied"));
    } else {
      Alert.warn(t("mapEvent.copyFailed"));
    }
  },

  openSelectedEventInAnalyzer() {
    const row = this.getSelectedInspectorRow();

    if (!row) {
      return;
    }

    this.eventTools.show = false;
    GeneralCheat.openCheatModal("event-analyzer-panel", {
      initialMapId: Number(this.currentMapId) || 0,
      initialEventId: Number(row.id),
    });
  },

  /**
   * 地图标记 → 事件分析器：不依赖事件工具对话框是否打开，
   * 直接使用选中标记上的 eventId。
   */
  openMarkerEventEditor() {
    const eventId = Number(this.selectedMarker && this.selectedMarker.eventId);

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return false;
    }

    GeneralCheat.openCheatModal("event-analyzer-panel", {
      initialMapId: Number(this.currentMapId) || 0,
      initialEventId: eventId,
    });

    return true;
  },

  async copySelectedMarkerCoords() {
    const marker = this.selectedMarker;

    if (!marker) {
      return false;
    }

    const text = `${Math.floor(Number(marker.x) || 0)}, ${Math.floor(
      Number(marker.y) || 0,
    )}`;
    const ok = await copyText(text);

    if (ok) {
      Alert.success(t("mapEvent.coordsCopied"));
    } else {
      Alert.warn(t("mapEvent.copyFailed"));
    }

    return ok;
  },

  refreshEventPage() {
    const eventId = Number(this.eventTools && this.eventTools.selectedEventId);
    const event = this.getGameEvent(eventId);

    try {
      if (event && typeof event.refresh === "function") {
        event.refresh();
      }

      if (typeof $gameMap !== "undefined" && $gameMap) {
        if (typeof $gameMap.requestRefresh === "function") {
          $gameMap.requestRefresh();
        }
      }

      this.needsRedraw = true;
      return true;
    } catch (error: any) {
      return false;
    }
  },

  /** 当前选中的静态事件数据（不依赖运行时 _pageIndex）。 */
  getSelectedDataEvent() {
    const id = Number(this.eventTools && this.eventTools.selectedEventId);

    if (!Number.isInteger(id) || id <= 0) {
      return null;
    }

    const list = Array.isArray(this.mapEvents) ? this.mapEvents : [];

    return list.find((event: any) => Number(event && event.id) === id) || null;
  },

  getSelectedDataPages(): any[] {
    const event = this.getSelectedDataEvent();

    return event && Array.isArray(event.pages) ? event.pages : [];
  },

  /** 当前浏览的页（0 起）。越界时回落到活动页 / 第一页。 */
  getSelectedPageIndex(): number {
    const pages = this.getSelectedDataPages();
    const row = this.getSelectedInspectorRow();
    const fallback =
      row && row.pageIndex > 0
        ? Math.min(pages.length - 1, row.pageIndex - 1)
        : 0;
    const raw = Number(this.eventTools && this.eventTools.pageIndex);
    const index = Number.isInteger(raw) && raw >= 0 ? raw : fallback;

    return Math.max(0, Math.min(index, Math.max(0, pages.length - 1)));
  },

  setSelectedPageIndex(index: number) {
    const pages = this.getSelectedDataPages();

    if (pages.length === 0) {
      this.eventTools.pageIndex = 0;
      return false;
    }

    const raw = Number(index);

    if (!Number.isInteger(raw)) {
      return false;
    }

    this.eventTools.pageIndex = Math.max(0, Math.min(raw, pages.length - 1));
    return true;
  },

  previousSelectedPage() {
    return this.setSelectedPageIndex(this.getSelectedPageIndex() - 1);
  },

  nextSelectedPage() {
    return this.setSelectedPageIndex(this.getSelectedPageIndex() + 1);
  },

  // 强制显示当前浏览页：直接改运行时 _pageIndex 并 setupPage，不重新计算条件。
  // 这样即使条件不满足，也能查看 / 执行某一页的内容。
  forceSelectedEventPage() {
    if (!requireGameReady(t("mapEvent.showPageFeature"))) {
      return false;
    }

    const eventId = Number(this.eventTools && this.eventTools.selectedEventId);
    const event = this.getGameEvent(eventId);
    const pages = this.getSelectedDataPages();
    const index = this.getSelectedPageIndex();

    if (!event || !pages[index]) {
      Alert.warn(t("mapEvent.selectEvent"));
      return false;
    }

    try {
      event._pageIndex = index;

      if (typeof event.setupPage === "function") {
        event.setupPage();
      } else if (typeof event.refresh === "function") {
        event.refresh();
      }

      this.refreshEventRows();
      this.loadSelfSwitches(eventId);
      this.needsRedraw = true;
      this.$nextTick(() => this.renderMap());
      Alert.success(t("mapEvent.showPageDone", { page: index + 1 }));
      return true;
    } catch (error: any) {
      Alert.error(t("mapEvent.showPageFailed"), error);
      return false;
    }
  },

  toggleSelectedEventThrough() {
    if (!requireGameReady(t("mapEvent.throughFeature"))) {
      return false;
    }

    const eventId = Number(this.eventTools && this.eventTools.selectedEventId);
    const event = this.getGameEvent(eventId);

    if (!event) {
      Alert.warn(t("mapEvent.selectEvent"));
      return false;
    }

    try {
      const next =
        typeof event.isThrough === "function"
          ? !event.isThrough()
          : event._through !== true;

      if (typeof event.setThrough === "function") {
        event.setThrough(next);
      } else {
        event._through = next;
      }

      this.refreshEventRows();
      this.needsRedraw = true;
      return true;
    } catch (error: any) {
      Alert.error(t("mapEvent.throughFailed"), error);
      return false;
    }
  },

  setAllSelfSwitches(value: boolean | "on" | "off") {
    if (!requireGameReady(t("mapEvent.toolsFeature"))) {
      return false;
    }

    const eventId = Number(this.eventTools && this.eventTools.selectedEventId);
    const mapId = Number(this.currentMapId);

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return false;
    }

    const next = value === true || value === "on";

    let failed = false;

    for (const key of this.selfSwitchKeys || ["A", "B", "C", "D"]) {
      if (!writeSelfSwitchValue($gameSelfSwitches, mapId, eventId, key, next)) {
        failed = true;
      }
    }

    if (failed) {
      Alert.error(t("mapEvent.selfSwitchFailed"));
      this.loadSelfSwitches(eventId);
      return false;
    }

    this.loadSelfSwitches(eventId);
    this.refreshEventPage();
    this.refreshEventRows();
    Alert.success(t("mapEvent.selfSwitchesUpdated"));
    return true;
  },

  initializeEventTools() {
    const options = this.eventOptions;

    if (options.length === 0) {
      this.eventTools.selectedEventId = 0;
      this.resetSelfSwitches();
      return;
    }

    // 地图标记 / 用户主动选择优先；否则回退到解释器或面前事件。
    const pinned = this.eventTools.selectionPinned
      ? Number(this.eventTools.selectedEventId)
      : 0;
    const preferred = pinned || this.getDefaultEventId();
    const selected = options.some((option: any) => option.id === preferred)
      ? preferred
      : options[0].id;

    this.eventTools.selectionPinned = false;
    this.eventTools.selectedEventId = selected;
    this.syncSelectedPageIndex();
    this.loadSelfSwitches(selected);
  },

  getDefaultEventId() {
    try {
      if (typeof $gameMap !== "undefined" && $gameMap) {
        const interpreter = $gameMap._interpreter;

        if (interpreter && typeof interpreter.eventId === "function") {
          const runningId = Number(interpreter.eventId());

          if (Number.isInteger(runningId) && runningId > 0) {
            return runningId;
          }
        }
      }
    } catch (error: any) {
      // 解释器不可用时继续尝试面向的事件
    }

    const facingId = this.getFacingEventId();

    if (facingId > 0) {
      return facingId;
    }

    return 0;
  },

  getFacingEventId() {
    try {
      if (
        typeof $gamePlayer === "undefined" ||
        !$gamePlayer ||
        typeof $gameMap === "undefined" ||
        !$gameMap ||
        typeof $gameMap.eventIdXy !== "function"
      ) {
        return 0;
      }

      const direction = Number(
        typeof $gamePlayer.direction === "function"
          ? $gamePlayer.direction()
          : $gamePlayer._direction,
      );

      const dx = direction === 6 ? 1 : direction === 4 ? -1 : 0;
      const dy = direction === 2 ? 1 : direction === 8 ? -1 : 0;
      const x = Number($gamePlayer.x ?? $gamePlayer._x) + dx;
      const y = Number($gamePlayer.y ?? $gamePlayer._y) + dy;
      const id = Number($gameMap.eventIdXy(x, y));

      return Number.isInteger(id) && id > 0 ? id : 0;
    } catch (error: any) {
      return 0;
    }
  },

  onEventSelectionChange(value: any) {
    const id = Number(value);

    this.eventTools.selectedEventId = Number.isInteger(id) && id > 0 ? id : 0;
    this.syncSelectedPageIndex();
    this.loadSelfSwitches(this.eventTools.selectedEventId);
  },

  resetSelfSwitches() {
    this.eventTools.selfSwitches = { A: false, B: false, C: false, D: false };
  },

  loadSelfSwitches(eventId: any) {
    const id = Number(eventId);
    const mapId = Number(this.currentMapId);

    if (
      !Number.isInteger(id) ||
      id <= 0 ||
      !Number.isInteger(mapId) ||
      mapId <= 0 ||
      typeof $gameSelfSwitches === "undefined" ||
      !$gameSelfSwitches
    ) {
      this.resetSelfSwitches();
      return;
    }

    this.eventTools.selfSwitches = readSelfSwitchState(
      $gameSelfSwitches,
      mapId,
      id,
    );
  },

  onSelfSwitchChange(key: any, value: any) {
    const eventId = Number(this.eventTools.selectedEventId);
    const mapId = Number(this.currentMapId);

    if (!requireGameReady(t("mapEvent.toolsFeature"))) {
      this.loadSelfSwitches(eventId);
      return false;
    }

    const ok = writeSelfSwitchValue(
      $gameSelfSwitches,
      mapId,
      eventId,
      key,
      value,
    );

    if (!ok) {
      Alert.error(t("mapEvent.selfSwitchFailed"));
      this.loadSelfSwitches(eventId);
      return false;
    }

    this.refreshEventPage();
    this.refreshEventRows();
    this.loadSelfSwitches(eventId);
    return true;
  },

  getGameEvent(eventId: any) {
    const id = Number(eventId);

    if (!Number.isInteger(id) || id <= 0) {
      return null;
    }

    try {
      if (typeof $gameMap === "undefined" || !$gameMap) {
        return null;
      }

      if (typeof $gameMap.event === "function") {
        return $gameMap.event(id) || null;
      }

      return ($gameMap._events && $gameMap._events[id]) || null;
    } catch (error: any) {
      return null;
    }
  },

  runSelectedEvent() {
    if (!requireGameReady(t("mapEvent.triggerEventFeature"))) {
      return false;
    }

    const eventId = Number(this.eventTools.selectedEventId);
    const event = this.getGameEvent(eventId);
    const page =
      event && typeof event.page === "function" ? event.page() : null;
    const list = page && Array.isArray(page.list) ? page.list : null;

    if (!list || list.length === 0) {
      Alert.warn(t("mapEvent.eventNoPage"));
      return false;
    }

    const interpreter = $gameMap && $gameMap._interpreter;

    if (!interpreter || typeof interpreter.setup !== "function") {
      Alert.error(t("mapEvent.eventInterpreterMissing"));
      return false;
    }

    if (
      typeof interpreter.isRunning === "function" &&
      interpreter.isRunning()
    ) {
      Alert.warn(t("mapEvent.eventBusy"));
      return false;
    }

    try {
      interpreter.setup(list, eventId);
      Alert.success(t("mapEvent.eventTriggered", { id: eventId }));
      return true;
    } catch (error: any) {
      Alert.error(t("mapEvent.eventTriggerFailed", { message: String(error) }));
      return false;
    }
  },

  confirmTriggerSelectedEvent() {
    const eventId = Number(this.eventTools.selectedEventId);

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return;
    }

    const self = this;

    ConfirmDialog.show({
      width: 480,
      message: t("mapEvent.triggerConfirm", { id: eventId }),
      actions: [
        {
          icon: "mdi-close",
          label: t("common.cancel"),
          color: "white",
          action: ConfirmDialog.close,
        },
        {
          icon: "mdi-play",
          color: "deep-purple",
          label: t("mapEvent.triggerEvent"),
          action() {
            self.runSelectedEvent();
            ConfirmDialog.close();
          },
        },
      ],
    });
  },

  confirmRunCommonEvent() {
    const id = Number(this.eventTools.commonEventId);
    const data =
      typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : [];
    const commonEvent = resolveCommonEvent(data, id);

    if (!commonEvent) {
      Alert.warn(t("mapEvent.commonEventInvalid"));
      return;
    }

    const self = this;

    ConfirmDialog.show({
      width: 480,
      message: t("mapEvent.commonEventConfirm", {
        id: commonEvent.id,
        name: commonEvent.name,
      }),
      actions: [
        {
          icon: "mdi-close",
          label: t("common.cancel"),
          color: "white",
          action: ConfirmDialog.close,
        },
        {
          icon: "mdi-play",
          color: "deep-purple",
          label: t("mapEvent.runCommonEvent"),
          action() {
            self.runCommonEvent();
            ConfirmDialog.close();
          },
        },
      ],
    });
  },

  runCommonEvent() {
    if (!requireGameReady(t("mapEvent.runCommonEventFeature"))) {
      return false;
    }

    const id = Number(this.eventTools.commonEventId);
    const data =
      typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : [];
    const commonEvent = resolveCommonEvent(data, id);

    if (!commonEvent) {
      Alert.warn(t("mapEvent.commonEventInvalid"));
      return false;
    }

    if (
      typeof $gameTemp === "undefined" ||
      !$gameTemp ||
      typeof $gameTemp.reserveCommonEvent !== "function"
    ) {
      Alert.error(t("mapEvent.commonEventUnavailable"));
      return false;
    }

    try {
      $gameTemp.reserveCommonEvent(commonEvent.id);
      Alert.success(t("mapEvent.commonEventQueued", { id: commonEvent.id }));
      return true;
    } catch (error: any) {
      Alert.error(t("mapEvent.commonEventFailed", { message: String(error) }));
      return false;
    }
  },

  reloadEventTools() {
    const current = Number(this.eventTools && this.eventTools.selectedEventId);

    this.updateMapEvents();
    this.refreshEventRows();

    if (current > 0) {
      this.eventTools.selectionPinned = true;
    }

    this.initializeEventTools();
  },
};
