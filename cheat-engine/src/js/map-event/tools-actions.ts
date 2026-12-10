import { Alert } from "../AlertHelper.js";
import { ConfirmDialog } from "../DialogHelper.js";
import { requireGameReady } from "../GameState.js";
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
export const mapEventToolsMethods = {
  openEventTools() {
    this.eventTools.show = true;
    this.initializeEventTools();
  },

  initializeEventTools() {
    const options = this.eventOptions;

    if (options.length === 0) {
      this.eventTools.selectedEventId = 0;
      this.resetSelfSwitches();
      return;
    }

    const preferred = this.getDefaultEventId();
    const selected = options.some((option) => option.id === preferred)
      ? preferred
      : options[0].id;

    this.eventTools.selectedEventId = selected;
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

  onEventSelectionChange(value) {
    const id = Number(value);

    this.eventTools.selectedEventId = Number.isInteger(id) && id > 0 ? id : 0;
    this.loadSelfSwitches(this.eventTools.selectedEventId);
  },

  resetSelfSwitches() {
    this.eventTools.selfSwitches = { A: false, B: false, C: false, D: false };
  },

  loadSelfSwitches(eventId) {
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

  onSelfSwitchChange(key, value) {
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

    this.loadSelfSwitches(eventId);
    return true;
  },

  getGameEvent(eventId) {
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
    this.updateMapEvents();
    this.initializeEventTools();
  },
};
