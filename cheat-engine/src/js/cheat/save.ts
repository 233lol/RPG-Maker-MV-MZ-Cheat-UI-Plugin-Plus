import { Alert } from "../AlertHelper.js";
import { requireGameReady } from "../GameState.js";
import { t } from "../strings.js";

export class SaveCheat {
  // 游戏可以用「禁止存档」开关把保存页面锁住（MV/MZ 的 Scene_Menu 会读
  // $gameSystem.isSaveEnabled()）。这里只把开关重新打开，不绕过 DataManager，
  // 存档仍然走引擎自己的序列化 / 加密 / 插件钩子。
  static isSaveEnabled() {
    try {
      if (typeof $gameSystem === "undefined" || !$gameSystem) {
        return false;
      }

      if (typeof $gameSystem.isSaveEnabled === "function") {
        return !!$gameSystem.isSaveEnabled();
      }

      return $gameSystem._saveEnabled !== false;
    } catch (error: any) {
      return false;
    }
  }

  static forceSave() {
    if (!requireGameReady(t("features.forceSave"))) {
      return false;
    }

    if (typeof $gameSystem === "undefined" || !$gameSystem) {
      return false;
    }

    try {
      if (typeof $gameSystem.enableSave === "function") {
        $gameSystem.enableSave();
      } else {
        $gameSystem._saveEnabled = true;
      }

      Alert.success(t("alerts.forceSaveEnabled"));
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 强制存档失败", error);
      Alert.error(t("alerts.forceSaveFailed"), error);
      return false;
    }
  }
}
