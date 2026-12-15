// 地图事件浏览器里的类型 / 状态 / 条件展示辅助方法。
import { t } from "../strings.js";
import type { TranslationKey } from "../strings.js";
import type { EventConditionInfo, EventInspectorRow } from "./inspector.js";

export const mapEventLabelMethods = {
  eventKindIcon(kind: string): string {
    if (kind === "enemy") {
      return "mdi-sword-cross";
    }

    if (kind === "treasure") {
      return "mdi-treasure-chest";
    }

    if (kind === "npc" || kind === "actor") {
      return "mdi-account";
    }

    if (kind === "saved") {
      return "mdi-bookmark";
    }

    return "mdi-map-marker";
  },

  eventKindLabel(kind: string): string {
    return t(`mapEvent.markerKind.${kind}` as TranslationKey);
  },

  eventStateLabel(row: EventInspectorRow): string {
    if (row.erased) {
      return t("mapEvent.stateErased");
    }

    return row.active ? t("mapEvent.stateActive") : t("mapEvent.stateInactive");
  },

  eventStateColor(row: EventInspectorRow): string {
    if (row.erased) {
      return "error";
    }

    return row.active ? "success" : "grey";
  },

  eventPageLabel(row: EventInspectorRow): string {
    if (!row.active) {
      return t("mapEvent.noActivePage");
    }

    const predicted = Number(row.predictedPageIndex) || 0;

    if (predicted > 0 && predicted !== row.pageIndex) {
      return t("mapEvent.pageInfoPredicted", {
        page: row.pageIndex,
        total: row.pageCount,
        predicted,
      });
    }

    return t("mapEvent.pageInfo", {
      page: row.pageIndex,
      total: row.pageCount,
    });
  },

  eventDistanceLabel(row: EventInspectorRow): string {
    if (row.distance === null) {
      return t("mapEvent.distanceUnknown");
    }

    return t("mapEvent.distance", { distance: row.distance });
  },

  eventTriggerLabel(trigger: number): string {
    const labels: Record<number, TranslationKey> = {
      0: "mapEvent.triggerAction",
      1: "mapEvent.triggerPlayerTouch",
      2: "mapEvent.triggerEventTouch",
      3: "mapEvent.triggerAutorun",
      4: "mapEvent.triggerParallel",
    };

    const key = labels[Number(trigger)];

    return key ? t(key) : t("mapEvent.triggerUnknown");
  },

  eventPriorityLabel(priority: number): string {
    const labels: Record<number, TranslationKey> = {
      0: "mapEvent.priorityBelow",
      1: "mapEvent.prioritySame",
      2: "mapEvent.priorityAbove",
    };

    const key = labels[Number(priority)];

    return key ? t(key) : t("mapEvent.priorityUnknown");
  },

  eventMoveTypeLabel(moveType: number): string {
    const labels: Record<number, TranslationKey> = {
      0: "mapEvent.moveTypeFixed",
      1: "mapEvent.moveTypeRandom",
      2: "mapEvent.moveTypeApproach",
      3: "mapEvent.moveTypeCustom",
    };

    const key = labels[Number(moveType)];

    return key ? t(key) : t("mapEvent.moveTypeUnknown");
  },

  eventBoolLabel(value: boolean | number | null): string {
    if (value === null) {
      return t("mapEvent.conditionUnknown");
    }

    return value ? t("mapEvent.valueOn") : t("mapEvent.valueOff");
  },

  conditionVariableText(condition: EventConditionInfo): string {
    const value =
      condition.value === null || condition.value === undefined
        ? "—"
        : String(condition.value);
    const expected =
      condition.expected === null || condition.expected === undefined
        ? "—"
        : String(condition.expected);

    return t("mapEvent.conditionVariable", {
      id: condition.id,
      value,
      expected,
    });
  },

  conditionStatusLabel(condition: EventConditionInfo): string {
    if (condition.met === true) {
      return t("mapEvent.conditionMet");
    }

    if (condition.met === false) {
      return t("mapEvent.conditionUnmet");
    }

    return t("mapEvent.conditionUnknown");
  },

  conditionColor(condition: EventConditionInfo): string {
    if (condition.met === true) {
      return "success";
    }

    if (condition.met === false) {
      return "error";
    }

    return "grey";
  },

  conditionIcon(condition: EventConditionInfo): string {
    if (condition.met === true) {
      return "mdi-check-circle";
    }

    if (condition.met === false) {
      return "mdi-close-circle";
    }

    return "mdi-help-circle";
  },
};
