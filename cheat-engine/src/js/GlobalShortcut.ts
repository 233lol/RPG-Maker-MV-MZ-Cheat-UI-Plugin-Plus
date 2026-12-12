import { Key } from "./KeyCodes.js";
import { Alert } from "./AlertHelper.js";
import { cloneObject } from "./Tools.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import { writeJsonAtomic } from "./AtomicFile.js";
import { ShortcutMap } from "./ShortcutHelper.js";
import { t } from "./strings.js";
import type { TranslationKey } from "./strings.js";
import { defaultShortcutSettings, shortcutConfig } from "./shortcut-config.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";

export { isInValueInRange } from "./shortcut-config.js";

class ShortcutConfig {
  declare id: string;
  declare nameKey: TranslationKey | "";
  declare descKey: TranslationKey | "";
  declare necessary: boolean;
  declare combiningKeyAlone: boolean;
  declare param: any;
  declare enterAction: (param?: any) => void;
  declare repeatAction: (param?: any) => void;
  declare leaveAction: (param?: any) => void;

  constructor(id, config) {
    this.id = id;
    this.nameKey = config.nameKey || "";
    this.descKey = config.descKey || "";

    const fields = [
      "necessary",
      "combiningKeyAlone",
      "param",
      "enterAction",
      "repeatAction",
      "leaveAction",
    ];

    for (const field of fields) {
      this[field] = config[field];
    }

    if (!this.necessary) this.necessary = false;
    if (!this.combiningKeyAlone) this.combiningKeyAlone = false;
    if (!this.param) this.param = {};
    if (!this.enterAction) this.enterAction = (_param) => {};
    if (!this.repeatAction) this.repeatAction = (_param) => {};
    if (!this.leaveAction) this.leaveAction = (_param) => {};
  }

  // 名称 / 描述按当前语言实时解析：切换语言后不需要重建配置对象。
  get name() {
    return this.nameKey ? t(this.nameKey) : "";
  }

  get desc() {
    return this.descKey ? t(this.descKey) : "";
  }

  getEnterAction(shortcutSetting) {
    return () => {
      this.enterAction(shortcutSetting.param);
    };
  }

  getRepeatAction(shortcutSetting) {
    return () => {
      this.repeatAction(shortcutSetting.param);
    };
  }

  getLeaveAction(shortcutSetting) {
    return () => {
      this.leaveAction(shortcutSetting.param);
    };
  }
}

/**
 * parse string written keymap to Key object
 *
 * 单个条目损坏时只丢弃这一条，交给 migrateShortcutSettings() 补默认值：
 * 旧实现整体回退默认值，用户随后改任意快捷键就会把其它仍然有效的自定义
 * 绑定全部覆盖掉。
 *
 * stats.dropped 用于让调用方知道「有坏条目被跳过」，以便在写回默认值前
 * 备份原文件。
 */
function parseStringToKeyObject(src: any, stats?: { dropped?: number }) {
  const ret: Record<string, any> = {};

  if (!src || typeof src !== "object" || Array.isArray(src)) {
    return ret;
  }

  for (const key of Object.keys(src)) {
    const raw = src[key];

    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      console.warn(`[cheat plugin] 忽略格式错误的快捷键配置: ${key}`);

      if (stats) {
        stats.dropped = (stats.dropped || 0) + 1;
      }

      continue;
    }

    const entry = cloneObject(raw);

    try {
      entry.shortcut = Key.fromString(entry.shortcut);
    } catch (error: any) {
      console.warn(
        `[cheat plugin] 忽略无效的快捷键配置 ${key}，将使用默认值`,
        error,
      );

      if (stats) {
        stats.dropped = (stats.dropped || 0) + 1;
      }

      continue;
    }

    ret[key] = entry;
  }

  return ret;
}

function parseKeyObjectToString(src) {
  const ret = cloneObject(src);

  for (const key of Object.keys(src)) {
    ret[key].shortcut = src[key].shortcut.asString();
  }

  return ret;
}

// 单个坏条目只在首次发现时备份一次原文件，避免每次重载都生成新副本。
let invalidShortcutSettingsBackedUp = false;

export class GlobalShortcut {
  declare shortcutSettingsFile: string;
  declare shortcutSettings: Record<string, any>;
  declare shortcutConfig: Record<string, ShortcutConfig>;
  declare shortcutMap: ShortcutMap;

  constructor() {
    this.initialize();
  }

  initialize() {
    this.shortcutSettingsFile = getCheatSettingsPath("shortcuts.json");

    // initialize shortcut settings
    this.shortcutSettings = {};
    this.readShortcutSettings();

    // initialize shortcut config
    this.shortcutConfig = {};
    this.initializeShortcutConfig();

    // migrate if settings file is old version
    this.migrateShortcutSettings();

    // initialize shortcut map
    this.shortcutMap = new ShortcutMap();
    this.initializeShortcutMap();
  }

  initializeShortcutConfig() {
    this.shortcutConfig = {};

    for (const key of Object.keys(shortcutConfig)) {
      this.shortcutConfig[key] = new ShortcutConfig(key, shortcutConfig[key]);
    }
  }

  migrateShortcutSettings() {
    let defaultSettings: any = null;
    let migrated = false;

    const getDefaultSettings = () => {
      if (!defaultSettings) {
        defaultSettings = parseStringToKeyObject(defaultShortcutSettings);
      }

      return defaultSettings;
    };

    const assignedKeys = new Set(
      Object.values(this.shortcutSettings).map((setting) =>
        setting.shortcut.asString(),
      ),
    );

    for (const shortcutConfig of Object.values(this.shortcutConfig)) {
      if (
        !Object.hasOwnProperty.call(this.shortcutSettings, shortcutConfig.id)
      ) {
        // initialize default settings if not initialized
        const defaultSetting = getDefaultSettings()[shortcutConfig.id];

        // handle conflict keys
        if (
          !defaultSetting.shortcut.isEmpty() &&
          assignedKeys.has(defaultSetting.shortcut.asString())
        ) {
          console.warn(
            `key conflicts while migrating : ${shortcutConfig.name} - ${defaultSetting.shortcut.asString()}`,
          );
          defaultSetting.shortcut = Key.createEmpty();
        }

        assignedKeys.add(defaultSetting.shortcut.asString());

        this.shortcutSettings[shortcutConfig.id] = defaultSetting;
        migrated = true;
        continue;
      }

      // 已有条目补齐后续版本新增的参数。
      // 例如 1.0.3 才加入的 skipMessage.param.accelerate：旧文件里整段
      // param 缺失，不补的话 enterAction 会拿到 undefined 并抛错。
      const defaultParam = getDefaultSettings()[shortcutConfig.id]?.param;

      if (!defaultParam) {
        continue;
      }

      const setting = this.shortcutSettings[shortcutConfig.id];

      if (
        !setting.param ||
        typeof setting.param !== "object" ||
        Array.isArray(setting.param)
      ) {
        setting.param = {};
      }

      for (const [paramId, value] of Object.entries(defaultParam)) {
        if (!Object.hasOwnProperty.call(setting.param, paramId)) {
          setting.param[paramId] = value;
          migrated = true;
        }
      }
    }

    // if settings migrated, save to file
    if (migrated) {
      console.warn("__settings migrated");
      this.writeShortcutSettings();
    }
  }

  initializeShortcutMap() {
    for (const shortcutConfig of Object.values(this.shortcutConfig)) {
      const shortcutSetting = this.shortcutSettings[shortcutConfig.id];

      // 配置文件里可能有两个动作绑定同一个键（手改 / 旧默认值冲突）。
      // 先注册者生效，避免后注册者静默覆盖前者后 UI 仍显示两者都已绑定。
      const occupied = this.shortcutMap.getValue(shortcutSetting.shortcut);

      if (occupied && occupied !== shortcutConfig) {
        console.warn(
          `快捷键冲突，已忽略: ${shortcutConfig.name} - ${shortcutSetting.shortcut.asDisplayString()}`,
        );
        continue;
      }

      this.shortcutMap.register(
        shortcutSetting.shortcut,
        shortcutConfig,
        shortcutConfig.getEnterAction(shortcutSetting),
        shortcutConfig.getRepeatAction(shortcutSetting),
        shortcutConfig.getLeaveAction(shortcutSetting),
      );
    }
  }

  runKeyEnterEvent(e, key) {
    if (this.shortcutMap.runEnterAction(key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  }

  runKeyRepeatEvent(e, key) {
    if (this.shortcutMap.runRepeatAction(key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  }

  runKeyLeaveEvent(e, key) {
    if (this.shortcutMap.runLeaveAction(key)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      e.stopPropagation();
    }
  }

  /**
   * read raw shortcut settings
   *
   */
  // 损坏的 shortcuts.json 先改名留档，避免直接写默认值把用户配置覆盖掉。
  quarantineCorruptSettings(fs: any, error: any): void {
    try {
      const backupPath = `${this.shortcutSettingsFile}.corrupt-${Date.now()}`;
      fs.renameSync(this.shortcutSettingsFile, backupPath);
      console.warn(
        `[cheat plugin] 快捷键设置损坏，已备份到 ${backupPath}`,
        error,
      );
    } catch (renameError: any) {
      console.warn("[cheat plugin] 快捷键设置损坏且无法备份", renameError);
    }
  }

  // 单个条目损坏时 migrate 会用默认值覆盖该条目；先留一份原文件，
  // 便于用户找回没有被识别出来的自定义绑定。
  backupInvalidShortcutSettings(): void {
    if (invalidShortcutSettingsBackedUp) {
      return;
    }

    invalidShortcutSettingsBackedUp = true;

    if (!Utils.isNwjs()) {
      return;
    }

    try {
      const fs = require("fs");

      if (!fs.existsSync(this.shortcutSettingsFile)) {
        return;
      }

      const backupPath = `${this.shortcutSettingsFile}.invalid-${Date.now()}`;
      fs.copyFileSync(this.shortcutSettingsFile, backupPath);
      console.warn(
        `[cheat plugin] 快捷键配置包含无效条目，原文件已备份到 ${backupPath}`,
      );
    } catch (error: any) {
      console.warn("[cheat plugin] 备份无效快捷键配置失败", error);
    }
  }

  readRawShortcutSettings() {
    // if nwjs environment, read shortcut settings from file
    if (Utils.isNwjs()) {
      const fs = require("fs");
      let raw: string | null = null;

      try {
        raw = fs.readFileSync(this.shortcutSettingsFile, "utf-8");
      } catch (err) {
        // 文件不存在 / 读不了：下面按默认配置重建
      }

      if (raw !== null) {
        try {
          return JSON.parse(raw);
        } catch (err) {
          // JSON 损坏：先隔离原文件，再重建默认配置
          this.quarantineCorruptSettings(fs, err);
        }
      }

      try {
        // create default settings file
        this.writeRawShortcutSettings(defaultShortcutSettings);

        // read created file
        return JSON.parse(fs.readFileSync(this.shortcutSettingsFile, "utf-8"));
      } catch (fileWriteErr) {
        Alert.warn(t("shortcut.settingsInitFailed"), fileWriteErr);
        return defaultShortcutSettings;
      }
    }

    // if using browser, read default shortcut settings
    console.warn("[cheat plugin warn] Use default settings");
    return defaultShortcutSettings;
  }

  /**
   * read and parse shortcut settings
   */
  readShortcutSettings() {
    const rawSettings = this.readRawShortcutSettings();
    this.shortcutSettings = {};

    const stats: { dropped?: number } = {};

    try {
      this.shortcutSettings = parseStringToKeyObject(rawSettings, stats);
    } catch (err) {
      Alert.warn(t("shortcut.settingsParseFailed"), err);

      try {
        this.shortcutSettings = parseStringToKeyObject(defaultShortcutSettings);
      } catch (err) {
        Alert.error(t("shortcut.settingsBroken"), err);
      }
    }

    if ((stats.dropped || 0) > 0) {
      this.backupInvalidShortcutSettings();
    }
  }

  writeRawShortcutSettings(shortcutSettings) {
    if (Utils.isNwjs()) {
      writeJsonAtomic(this.shortcutSettingsFile, shortcutSettings);
    }
  }

  writeShortcutSettings() {
    this.writeRawShortcutSettings(
      parseKeyObjectToString(this.shortcutSettings),
    );
  }

  restoreDefaultSettings() {
    if (Utils.isNwjs()) {
      // 不再先 unlink 再重建：直接原子覆盖成默认值，避免中途崩溃丢配置。
      writeJsonAtomic(this.shortcutSettingsFile, defaultShortcutSettings);
      this.initialize();
      notifySettingsChanged("shortcuts");
    }
  }

  getSettings(shortcutId) {
    return this.shortcutSettings[shortcutId];
  }

  getConfig(shortcutId) {
    return this.shortcutConfig[shortcutId];
  }

  getParamConfig(shortcutId, paramId) {
    const config = this.getConfig(shortcutId);
    return config ? config.param[paramId] : undefined;
  }

  getParam(shortcutId, paramId) {
    return this.getSettings(shortcutId).param[paramId];
  }

  getShortcut(shortcutId) {
    return this.getSettings(shortcutId).shortcut;
  }

  setShortcut(shortcutId, newKey) {
    if (!newKey || typeof newKey.isRepresentable !== "function") {
      throw Error(t("shortcut.invalidKey"));
    }

    if (!newKey.isRepresentable()) {
      throw Error(t("shortcut.unrepresentable"));
    }

    // not need to change shortcut
    const prevKey = this.getShortcut(shortcutId);
    if (prevKey.equals(newKey)) {
      return;
    }

    const existingValue = this.shortcutMap.getValue(newKey);
    if (existingValue) {
      throw Error(
        t("shortcut.conflict", {
          key: newKey.asDisplayString(),
          name: existingValue.name,
        }),
      );
    }

    // 只删除「确实属于当前动作」的旧绑定。配置里存在重复绑定时，
    // 这个槽位可能已经被另一个动作占用，直接 remove 会让它静默失效。
    if (this.shortcutMap.getValue(prevKey) === this.getConfig(shortcutId)) {
      this.shortcutMap.remove(prevKey);
    }

    // bind key
    const currValue = this.getConfig(shortcutId)!;
    const currSettings = this.getSettings(shortcutId);
    this.shortcutMap.register(
      newKey,
      currValue,
      currValue.getEnterAction(currSettings),
      currValue.getRepeatAction(currSettings),
      currValue.getLeaveAction(currSettings),
    );

    // change settings
    currSettings.shortcut = newKey;

    // write changed settings
    this.writeShortcutSettings();
    notifySettingsChanged("shortcuts");
  }

  setParam(shortcutId, paramId, newValue) {
    const paramConfig = this.getParamConfig(shortcutId, paramId);

    const invalidMsg = paramConfig.isInvalidValue(newValue);

    if (invalidMsg) {
      throw Error(invalidMsg);
    }

    this.getSettings(shortcutId).param[paramId] =
      paramConfig.convertValue(newValue);

    this.writeShortcutSettings();
    notifySettingsChanged("shortcuts");
  }
}

export const GLOBAL_SHORTCUT = new GlobalShortcut();

// 另一个窗口改了快捷键后，重新读取磁盘并重建按键映射。
subscribeSettingsChanged((kind) => {
  if (kind !== "shortcuts") {
    return;
  }

  try {
    GLOBAL_SHORTCUT.initialize();
  } catch (error: any) {
    console.warn("[cheat plugin] 重新加载快捷键设置失败", error);
  }
});
