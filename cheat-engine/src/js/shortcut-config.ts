import { t } from "./strings.js";
import type { TranslationKey } from "./strings.js";
import {
  GeneralCheat,
  SceneCheat,
  BattleCheat,
  SpeedCheat,
  MessageCheat,
  GameSpeedCheat,
} from "./CheatHelper.js";
import * as MouseTeleport from "./MouseTeleport.js";
import { toggleMinimap } from "./map/MinimapSettings.js";
import { Alert } from "./AlertHelper.js";
import { KEY_VALUE_STORAGE } from "./KeyValueStorage.js";
import { requireGameReady } from "./GameState.js";
import {
  isInsideMapBounds,
  mapExists,
  normalizeTeleportTarget,
} from "./map/TeleportTarget.js";
import {
  buildSnapshot,
  isSnapshotAvailable,
  saveSnapshot,
} from "./snapshot/SnapshotService.js";

type SavedLocation = {
  name: string;
  tags?: string[];
  mapId: number;
  x: number;
  y: number;
};

const SAVED_LOCATIONS_KEY = "cheat.locations";

function readSavedLocations(): SavedLocation[] {
  try {
    const raw = KEY_VALUE_STORAGE.getItem(SAVED_LOCATIONS_KEY);

    if (!raw) {
      return [];
    }

    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.filter(
      (item: any) =>
        item &&
        typeof item === "object" &&
        typeof item.name === "string" &&
        Number.isFinite(item.mapId) &&
        Number.isFinite(item.x) &&
        Number.isFinite(item.y),
    );
  } catch (error: any) {
    return [];
  }
}

function writeSavedLocations(locations: SavedLocation[]): boolean {
  try {
    KEY_VALUE_STORAGE.setItem(SAVED_LOCATIONS_KEY, JSON.stringify(locations));
    return true;
  } catch (error: any) {
    return false;
  }
}

function saveCurrentLocation() {
  if (!requireGameReady(t("features.saveLocation"))) {
    return;
  }

  try {
    const mapId = Number($gameMap.mapId());
    const x = Number($gamePlayer.x);
    const y = Number($gamePlayer.y);
    const mapName = String(
      ($dataMapInfos && $dataMapInfos[mapId] && $dataMapInfos[mapId].name) ||
        `#${mapId}`,
    );
    const locations = readSavedLocations();

    locations.push({
      name: t("saveRecall.quickName", { map: mapName, x, y }),
      tags: [],
      mapId,
      x,
      y,
    });

    if (!writeSavedLocations(locations)) {
      Alert.warn(t("saveRecall.saveFailed"));
      return;
    }

    Alert.success(t("saveRecall.quickSaved"));
  } catch (error: any) {
    Alert.error(t("saveRecall.saveFailed"), error);
  }
}

function teleportToSavedLocation(index: any) {
  if (!requireGameReady(t("features.teleportSavedLocation"))) {
    return;
  }

  const locationIndex = Number(index) - 1;
  const locations = readSavedLocations();
  const location = locations[locationIndex];

  if (!Number.isInteger(locationIndex) || !location) {
    Alert.warn(t("saveRecall.locationNotFound", { index }));
    return;
  }

  const target = normalizeTeleportTarget(
    location.mapId,
    location.x,
    location.y,
  );

  if (!target) {
    Alert.warn(t("teleport.invalidCoord"));
    return;
  }

  if (
    typeof $dataMapInfos === "undefined" ||
    !$dataMapInfos ||
    !mapExists($dataMapInfos, target.mapId)
  ) {
    Alert.warn(t("teleport.mapNotExist", { id: target.mapId }));
    return;
  }

  if (
    typeof $gameMap !== "undefined" &&
    $gameMap &&
    $gameMap.mapId() === target.mapId &&
    !isInsideMapBounds($gameMap, target.x, target.y)
  ) {
    Alert.warn(t("teleport.outOfRange", { x: target.x, y: target.y }));
    return;
  }

  $gamePlayer.reserveTransfer(
    target.mapId,
    target.x,
    target.y,
    $gamePlayer.direction(),
    0,
  );
  $gamePlayer.setPosition(target.x, target.y);
  Alert.success(
    t("saveRecall.teleported", {
      name: location.name || t("saveRecall.untitled"),
    }),
  );
}

function toggleGameSpeed() {
  const current = Number(GameSpeedCheat.getRate()) || 1;
  const next = current === 1 ? 2 : 1;
  const sceneOption = GameSpeedCheat.getSceneOption();

  GameSpeedCheat.setGameSpeed(next, sceneOption);
  GameSpeedCheat.__writeSettings(next, sceneOption);
}

function toggleMoveSpeedLock() {
  const current = $gamePlayer ? Number($gamePlayer.moveSpeed()) || 4 : 4;

  if (SpeedCheat.isFixed()) {
    SpeedCheat.setSpeed(current, false);
    SpeedCheat.__writeSettings(current, false, false);
    Alert.info(t("alerts.moveSpeedUnlocked"));
    return;
  }

  SpeedCheat.setSpeed(current, true);
  SpeedCheat.__writeSettings(current, true, false);
  Alert.success(t("alerts.moveSpeedLocked"));
}

function toggleKeepMessageSkip() {
  if ((MessageCheat as any).skip) {
    MessageCheat.stopSkip();
    Alert.info(t("alerts.messageSkipOff"));
    return;
  }

  MessageCheat.startSkip(1);
  Alert.success(t("alerts.messageSkipOn"));
}

function focusPanelSearch() {
  try {
    const input = document.querySelector(
      ".cheat-panel-scroll input, .cheat-panel-scroll textarea",
    ) as HTMLInputElement | null;

    if (input) {
      input.focus();
      if (typeof input.select === "function") {
        input.select();
      }
    }
  } catch (error: any) {
    // 面板尚未打开或没有搜索框时静默忽略
  }
}

export const defaultShortcutSettings = {
  toggleCheatModal: {
    shortcut: "ctrl c",
  },

  openFeatureFinder: {
    shortcut: "ctrl p",
  },

  toggleCheatModalToSaveLocationComponent: {
    shortcut: "ctrl m",
  },

  toggleCheatModalToSaveBackupComponent: {
    shortcut: "ctrl b",
  },

  openMessageLog: {
    shortcut: "ctrl h",
  },

  toggleMinimap: {
    shortcut: "alt n",
  },

  quickSave: {
    shortcut: "ctrl s",
    param: {
      slot: 1, // 1-indexed
    },
  },

  quickLoad: {
    shortcut: "ctrl q",
    param: {
      slot: 1, // 1-indexed
    },
  },

  openSaveScene: {
    shortcut: "ctrl [",
  },

  openLoadScene: {
    shortcut: "ctrl ]",
  },

  gotoTitle: {
    shortcut: "ctrl t",
  },

  takeSnapshot: {
    shortcut: "",
  },

  forceVictory: {
    shortcut: "ctrl v",
  },

  forceDefeat: {
    shortcut: "ctrl d",
  },

  forceEscape: {
    shortcut: "ctrl e",
  },

  abortBattle: {
    shortcut: "",
  },

  clearPartyStates: {
    shortcut: "",
  },

  saveCurrentLocation: {
    shortcut: "",
  },

  teleportToSavedLocation: {
    shortcut: "",
    param: {
      location: 1,
    },
  },

  toggleGameSpeed: {
    shortcut: "",
  },

  toggleMoveSpeed: {
    shortcut: "",
  },

  keepMessageSkip: {
    shortcut: "",
  },

  closeCheatWindow: {
    shortcut: "",
  },

  focusPanelSearch: {
    shortcut: "",
  },

  toggleNoClip: {
    shortcut: "alt w",
  },

  togglePartyGodMode: {
    shortcut: "",
  },

  toggleBattlePanel: {
    shortcut: "",
  },

  toggleItemsPanel: {
    shortcut: "",
  },

  toggleStatsPanel: {
    shortcut: "",
  },

  toggleSwitchesPanel: {
    shortcut: "",
  },

  toggleVariablesPanel: {
    shortcut: "",
  },

  toggleTeleportPanel: {
    shortcut: "",
  },

  toggleRandomEncounter: {
    shortcut: "",
  },

  triggerEncounter: {
    shortcut: "",
  },

  toggleMouseTeleport: {
    shortcut: "alt m",
  },

  enemyWound: {
    shortcut: "alt 1",
  },

  enemyRecovery: {
    shortcut: "alt 0",
  },

  partyWound: {
    shortcut: "alt 2",
  },

  partyRecovery: {
    shortcut: "alt 9",
  },

  setSpeed: {
    shortcut: "", // no keymap
    param: {
      speed: 5,
    },
  },

  skipMessage: {
    shortcut: "",
    param: {
      accelerate: 1,
    },
  },

  openDevTool: {
    shortcut: "f12",
  },
};

export function isInValueInRange(value: any, lowerBound: any, upperBound: any) {
  try {
    value = Number(value);
  } catch (err) {
    return t("shortcut.valueNotNumber");
  }

  if (isNaN(value) || !Number.isInteger(value)) {
    return t("shortcut.valueNotNumber");
  }

  if (value < lowerBound || upperBound < value) {
    return t("shortcut.valueOutOfRange", {
      min: lowerBound,
      max: upperBound,
    });
  }

  return false;
}

// 快捷键定义：运行时由 ShortcutConfig 包装，本对象本身不会被修改。
// nameKey / descKey 用 TranslationKey 约束，重命名 locale key 时由 tsc 报错；
// param 里的 nameKey / descKey 由 tests/unit/i18n-usage.test.mjs 扫描校验。
export type ShortcutConfigDefinition = {
  nameKey: TranslationKey;
  descKey?: TranslationKey;
  desc?: string;
  necessary?: boolean;
  combiningKeyAlone?: boolean;
  param?: any;
  enterAction?: (param?: any) => void;
  repeatAction?: (param?: any) => void;
  leaveAction?: (param?: any) => void;
};

export type ShortcutCategory =
  "window" | "save" | "movement" | "speed" | "battle" | "hp";

export const SHORTCUT_CATEGORY_ORDER: ShortcutCategory[] = [
  "window",
  "save",
  "movement",
  "speed",
  "battle",
  "hp",
];

export const SHORTCUT_CATEGORY_BY_ID: Record<string, ShortcutCategory> = {
  toggleCheatModal: "window",
  openFeatureFinder: "window",
  toggleCheatModalToSaveLocationComponent: "window",
  toggleCheatModalToSaveBackupComponent: "window",
  openMessageLog: "window",
  toggleMinimap: "window",
  closeCheatWindow: "window",
  focusPanelSearch: "window",
  openDevTool: "window",
  toggleBattlePanel: "window",
  toggleItemsPanel: "window",
  toggleStatsPanel: "window",
  toggleSwitchesPanel: "window",
  toggleVariablesPanel: "window",
  toggleTeleportPanel: "window",

  quickSave: "save",
  quickLoad: "save",
  openSaveScene: "save",
  openLoadScene: "save",
  gotoTitle: "save",
  takeSnapshot: "save",

  saveCurrentLocation: "movement",
  teleportToSavedLocation: "movement",
  toggleNoClip: "movement",
  toggleMouseTeleport: "movement",

  toggleGameSpeed: "speed",
  toggleMoveSpeed: "speed",
  keepMessageSkip: "speed",
  skipMessage: "speed",
  setSpeed: "speed",

  forceVictory: "battle",
  forceDefeat: "battle",
  forceEscape: "battle",
  abortBattle: "battle",
  toggleRandomEncounter: "battle",
  triggerEncounter: "battle",

  clearPartyStates: "hp",
  togglePartyGodMode: "hp",
  enemyWound: "hp",
  enemyRecovery: "hp",
  partyWound: "hp",
  partyRecovery: "hp",
};

export function getShortcutCategory(id: unknown): ShortcutCategory {
  const key = String(id || "");

  return SHORTCUT_CATEGORY_BY_ID[key] || "window";
}

export function getShortcutCategoryLabelKey(category: unknown): TranslationKey {
  const key = String(category || "");

  switch (key) {
    case "save":
      return "shortcut.categorySave";
    case "movement":
      return "shortcut.categoryMovement";
    case "speed":
      return "shortcut.categorySpeed";
    case "battle":
      return "shortcut.categoryBattle";
    case "hp":
      return "shortcut.categoryHp";
    default:
      return "shortcut.categoryWindow";
  }
}

export const shortcutConfig = {
  toggleCheatModal: {
    nameKey: "shortcutAction.toggleCheatModal",
    descKey: "shortcut.necessary",
    necessary: true,
    enterAction(_param) {
      GeneralCheat.toggleCheatModal();
    },
  },

  openFeatureFinder: {
    nameKey: "shortcutAction.openFeatureFinder",
    descKey: "shortcutAction.openFeatureFinderDesc",
    enterAction(_param) {
      GeneralCheat.openFeatureFinder();
    },
  },

  toggleCheatModalToSaveLocationComponent: {
    nameKey: "shortcutAction.toggleCheatModalToSaveLocationComponent",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("save-recall-panel");
    },
  },

  toggleCheatModalToSaveBackupComponent: {
    nameKey: "shortcutAction.toggleCheatModalToSaveBackupComponent",
    descKey: "shortcutAction.toggleCheatModalToSaveBackupComponentDesc",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("save-backup-panel");
    },
  },

  openMessageLog: {
    nameKey: "shortcutAction.openMessageLog",
    descKey: "shortcutAction.openMessageLogDesc",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("message-log-panel");
    },
  },

  toggleMinimap: {
    nameKey: "shortcutAction.toggleMinimap",
    descKey: "shortcutAction.toggleMinimapDesc",
    enterAction(_param) {
      toggleMinimap();
    },
  },

  quickSave: {
    nameKey: "shortcutAction.quickSave",
    descKey: "shortcutAction.quickSaveDesc",
    param: {
      slot: {
        nameKey: "shortcutAction.slotParam",
        descKey: "shortcutAction.slotSaveDesc",
        get name() {
          return t(this.nameKey);
        },
        get desc() {
          return t(this.descKey);
        },
        isInvalidValue(value: any) {
          return isInValueInRange(value, 1, DataManager.maxSavefiles());
        },
        convertValue(value: any) {
          return Number(value);
        },
      },
    },
    enterAction(param) {
      SceneCheat.quickSave(param.slot);
    },
  },

  quickLoad: {
    nameKey: "shortcutAction.quickLoad",
    descKey: "shortcutAction.quickLoadDesc",
    param: {
      slot: {
        nameKey: "shortcutAction.slotParam",
        descKey: "shortcutAction.slotLoadDesc",
        get name() {
          return t(this.nameKey);
        },
        get desc() {
          return t(this.descKey);
        },
        isInvalidValue(value: any) {
          return isInValueInRange(value, 1, DataManager.maxSavefiles());
        },
        convertValue(value: any) {
          return Number(value);
        },
      },
    },
    enterAction(param) {
      SceneCheat.quickLoad(param.slot);
    },
  },

  openSaveScene: {
    nameKey: "shortcutAction.openSaveScene",
    desc: "",
    enterAction(_param) {
      SceneCheat.toggleSaveScene();
    },
  },

  openLoadScene: {
    nameKey: "shortcutAction.openLoadScene",
    desc: "",
    enterAction(_param) {
      SceneCheat.toggleLoadScene();
    },
  },

  gotoTitle: {
    nameKey: "shortcutAction.gotoTitle",
    desc: "",
    enterAction(_param) {
      SceneCheat.gotoTitle();
    },
  },

  takeSnapshot: {
    nameKey: "shortcutAction.takeSnapshot",
    descKey: "shortcutAction.takeSnapshotDesc",
    enterAction(_param) {
      if (!isSnapshotAvailable()) {
        Alert.warn(t("snapshot.unavailable"));
        return;
      }

      const snapshot = buildSnapshot(
        `${t("snapshot.defaultName")} ${new Date().toLocaleString()}`,
      );

      saveSnapshot(snapshot);
      Alert.success(t("snapshot.taken", { name: snapshot.name }));
    },
  },

  forceVictory: {
    nameKey: "shortcutAction.forceVictory",
    desc: "",
    enterAction(_param) {
      BattleCheat.victory();
    },
  },

  forceDefeat: {
    nameKey: "shortcutAction.forceDefeat",
    desc: "",
    enterAction(_param) {
      BattleCheat.defeat();
    },
  },

  forceEscape: {
    nameKey: "shortcutAction.forceEscape",
    desc: "",
    enterAction(_param) {
      BattleCheat.escape();
    },
  },

  abortBattle: {
    nameKey: "shortcutAction.abortBattle",
    descKey: "shortcutAction.abortBattleDesc",
    enterAction(_param) {
      BattleCheat.abort();
    },
  },

  clearPartyStates: {
    nameKey: "shortcutAction.clearPartyStates",
    descKey: "shortcutAction.clearPartyStatesDesc",
    enterAction(_param) {
      BattleCheat.clearAllPartyStates();
    },
  },

  saveCurrentLocation: {
    nameKey: "shortcutAction.saveCurrentLocation",
    descKey: "shortcutAction.saveCurrentLocationDesc",
    enterAction(_param) {
      saveCurrentLocation();
    },
  },

  teleportToSavedLocation: {
    nameKey: "shortcutAction.teleportToSavedLocation",
    descKey: "shortcutAction.teleportToSavedLocationDesc",
    param: {
      location: {
        nameKey: "shortcutAction.locationNumberParam",
        descKey: "shortcutAction.locationNumberDesc",
        get name() {
          return t(this.nameKey);
        },
        get desc() {
          return t(this.descKey);
        },
        isInvalidValue(value: any) {
          return isInValueInRange(value, 1, 99);
        },
        convertValue(value: any) {
          return Number(value);
        },
      },
    },
    enterAction(param) {
      teleportToSavedLocation(param.location);
    },
  },

  toggleGameSpeed: {
    nameKey: "shortcutAction.toggleGameSpeed",
    descKey: "shortcutAction.toggleGameSpeedDesc",
    enterAction(_param) {
      toggleGameSpeed();
    },
  },

  toggleMoveSpeed: {
    nameKey: "shortcutAction.toggleMoveSpeed",
    descKey: "shortcutAction.toggleMoveSpeedDesc",
    enterAction(_param) {
      toggleMoveSpeedLock();
    },
  },

  keepMessageSkip: {
    nameKey: "shortcutAction.keepMessageSkip",
    descKey: "shortcutAction.keepMessageSkipDesc",
    enterAction(_param) {
      toggleKeepMessageSkip();
    },
  },

  closeCheatWindow: {
    nameKey: "shortcutAction.closeCheatWindow",
    descKey: "shortcutAction.closeCheatWindowDesc",
    enterAction(_param) {
      GeneralCheat.closeCheatModal();
    },
  },

  focusPanelSearch: {
    nameKey: "shortcutAction.focusPanelSearch",
    descKey: "shortcutAction.focusPanelSearchDesc",
    enterAction(_param) {
      focusPanelSearch();
    },
  },

  toggleNoClip: {
    nameKey: "shortcutAction.toggleNoClip",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleNoClip(true);
    },
  },

  togglePartyGodMode: {
    nameKey: "shortcutAction.togglePartyGodMode",
    descKey: "shortcutAction.togglePartyGodModeDesc",
    enterAction(_param) {
      GeneralCheat.togglePartyGodMode();
    },
  },

  toggleBattlePanel: {
    nameKey: "shortcutAction.toggleBattlePanel",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("health-setting-panel");
    },
  },

  toggleItemsPanel: {
    nameKey: "shortcutAction.toggleItemsPanel",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("item-setting-panel");
    },
  },

  toggleStatsPanel: {
    nameKey: "shortcutAction.toggleStatsPanel",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("stats-setting-panel");
    },
  },

  toggleSwitchesPanel: {
    nameKey: "shortcutAction.toggleSwitchesPanel",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("switch-setting-panel");
    },
  },

  toggleVariablesPanel: {
    nameKey: "shortcutAction.toggleVariablesPanel",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("variable-setting-panel");
    },
  },

  toggleTeleportPanel: {
    nameKey: "shortcutAction.toggleTeleportPanel",
    desc: "",
    enterAction(_param) {
      GeneralCheat.toggleCheatModal("teleport-panel");
    },
  },

  toggleRandomEncounter: {
    nameKey: "shortcutAction.toggleRandomEncounter",
    desc: "",
    enterAction(_param) {
      BattleCheat.toggleDisableRandomEncounter();
    },
  },

  triggerEncounter: {
    nameKey: "shortcutAction.triggerEncounter",
    desc: "",
    enterAction(_param) {
      BattleCheat.encounterBattle();
    },
  },

  toggleMouseTeleport: {
    nameKey: "shortcutAction.toggleMouseTeleport",
    descKey: "shortcutAction.toggleMouseTeleportDesc",
    enterAction(_param) {
      MouseTeleport.toggleMouseTeleport(true);
    },
  },

  enemyWound: {
    nameKey: "shortcutAction.enemyWound",
    desc: "",
    enterAction(_param) {
      BattleCheat.changeAllEnemyHealth(1);
    },
  },

  enemyRecovery: {
    nameKey: "shortcutAction.enemyRecovery",
    descKey: "shortcutAction.enemyRecoveryDesc",
    enterAction(_param) {
      BattleCheat.recoverAllEnemy();
    },
  },

  partyWound: {
    nameKey: "shortcutAction.partyWound",
    desc: "",
    enterAction(_param) {
      BattleCheat.changeAllPartyHealth(1);
    },
  },

  partyRecovery: {
    nameKey: "shortcutAction.partyRecovery",
    descKey: "shortcutAction.partyRecoveryDesc",
    enterAction(_param) {
      BattleCheat.recoverAllParty();
    },
  },

  setSpeed: {
    nameKey: "shortcutAction.setSpeed",
    descKey: "shortcutAction.setSpeedDesc",
    param: {
      speed: {
        nameKey: "shortcutAction.speedParam",
        descKey: "shortcutAction.speedParamDesc",
        get name() {
          return t(this.nameKey);
        },
        get desc() {
          return t(this.descKey);
        },
        isInvalidValue(value: any) {
          return isInValueInRange(value, 1, 10);
        },
        convertValue(value: any) {
          return Number(value);
        },
      },
    },
    enterAction(param) {
      SpeedCheat.removeFixSpeedInterval();
      SpeedCheat.setSpeed(param.speed);
    },
  },

  skipMessage: {
    nameKey: "shortcutAction.skipMessage",
    desc: "",
    combiningKeyAlone: true,
    param: {
      accelerate: {
        nameKey: "shortcutAction.accelerateParam",
        descKey: "shortcutAction.accelerateParamDesc",
        get name() {
          return t(this.nameKey);
        },
        get desc() {
          return t(this.descKey);
        },
        isInvalidValue(value: any) {
          return isInValueInRange(value, 1, 50);
        },
        convertValue(value: any) {
          return Number(value);
        },
      },
    },
    enterAction(param) {
      MessageCheat.startSkip(param.accelerate);
    },

    leaveAction(_param) {
      MessageCheat.stopSkip();
    },
  },

  openDevTool: {
    nameKey: "shortcutAction.openDevTool",
    descKey: "shortcutAction.openDevToolDesc",
    enterAction(_param) {
      // `require("nw.gui")` 是 nwjs 0.12 时代的 API，0.13 起已被 `nw.Window` 取代；
      // 本项目 init/import.js 要求 nwjs >= 0.44.0，走新 API（与 mz/main.js 一致）。
      if (typeof nw === "object" && nw.Window) {
        nw.Window.get?.().showDevTools();
      }
    },
  },
} satisfies Record<string, ShortcutConfigDefinition>;
