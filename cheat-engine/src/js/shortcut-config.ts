import { t } from "./strings.js";
import type { TranslationKey } from "./strings.js";
import {
  GeneralCheat,
  SceneCheat,
  BattleCheat,
  SpeedCheat,
  MessageCheat,
} from "./CheatHelper.js";
import * as MouseTeleport from "./MouseTeleport.js";
import { toggleMinimap } from "./map/MinimapSettings.js";
import { Alert } from "./AlertHelper.js";
import {
  buildSnapshot,
  isSnapshotAvailable,
  saveSnapshot,
} from "./snapshot/SnapshotService.js";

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

export function isInValueInRange(value, lowerBound, upperBound) {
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
        isInvalidValue(value) {
          return isInValueInRange(value, 1, DataManager.maxSavefiles());
        },
        convertValue(value) {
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
        isInvalidValue(value) {
          return isInValueInRange(value, 1, DataManager.maxSavefiles());
        },
        convertValue(value) {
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
        isInvalidValue(value) {
          return isInValueInRange(value, 1, 10);
        },
        convertValue(value) {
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
        isInvalidValue(value) {
          return isInValueInRange(value, 1, 50);
        },
        convertValue(value) {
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
