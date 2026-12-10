import { Alert } from "./AlertHelper.js";
import { GeneralCheat } from "./CheatHelper.js";
import * as CheatWindowPopout from "./CheatWindowPopout.js";
import { requireGameReady } from "./GameState.js";
import { t } from "./strings.js";

/**
 * GeneralPanel 的调试菜单 / 开发者工具 / 独立窗口 / REPL / 弹窗按键守卫。
 * 以对象导出，SFC 在 methods 里展开，测试仍可通过 GeneralPanel.methods.xxx 访问。
 */
export const generalPanelToolsMethods = {
  openDebugRepl() {
    this.showDebugReplDialog = true;
  },

  closeDebugRepl() {
    this.showDebugReplDialog = false;
  },

  openDebugMenu(): boolean {
    if (typeof Scene_Debug === "undefined" || !Scene_Debug) {
      Alert.warn(t("alerts.debugMenuUnavailable"));
      return false;
    }

    if (!requireGameReady(t("features.openDebugMenu"))) {
      return false;
    }

    try {
      SceneManager.push(Scene_Debug);
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 打开调试菜单失败", error);
      Alert.error(t("alerts.debugMenuFailed"), error);
      return false;
    }
  },

  openDevTools(): boolean {
    try {
      if (typeof nw === "object" && nw && nw.Window) {
        nw.Window.get?.().showDevTools();
        return true;
      }

      Alert.warn(t("alerts.devToolsUnavailable"));
    } catch (error: any) {
      console.warn("[cheat plugin] 打开开发者工具失败", error);
      Alert.error(t("alerts.devToolsFailed"), error);
    }

    return false;
  },

  openPopoutWindow(): boolean {
    if (!CheatWindowPopout.open()) {
      return false;
    }

    GeneralCheat.closeCheatModal();
    return true;
  },

  updatePopupEscapeKeyGuard() {
    if (this.showEventInspectDialog || this.showDebugReplDialog) {
      this.enablePopupEscapeKeyGuard();
    } else {
      this.disablePopupEscapeKeyGuard();
    }
  },

  enablePopupEscapeKeyGuard() {
    if (this.popupEscapeKeyGuard) {
      return;
    }

    this.popupEscapeKeyGuard = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      if (!this.showEventInspectDialog && !this.showDebugReplDialog) {
        return;
      }

      if (this.showDebugReplDialog) {
        this.closeDebugRepl();
      }
      if (this.showEventInspectDialog) {
        this.closeEventInspectDialog();
      }

      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
      event.stopPropagation();
      event.preventDefault();
    };

    window.addEventListener("keydown", this.popupEscapeKeyGuard, true);
  },

  disablePopupEscapeKeyGuard() {
    if (!this.popupEscapeKeyGuard) {
      return;
    }

    window.removeEventListener("keydown", this.popupEscapeKeyGuard, true);
    this.popupEscapeKeyGuard = null;
  },

  enableReplGlobalKeyGuard() {
    if (this.replGlobalKeyGuard) {
      return;
    }

    this.replGlobalKeyGuard = (event: KeyboardEvent) => {
      if (!this.showDebugReplDialog) {
        return;
      }

      const target = event.target;
      if (this.isNodeInsideDebugRepl(target)) {
        return;
      }

      if (typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
      }
      event.stopPropagation();
      event.preventDefault();
    };

    window.addEventListener("keydown", this.replGlobalKeyGuard, true);
    window.addEventListener("keyup", this.replGlobalKeyGuard, true);
    window.addEventListener("keypress", this.replGlobalKeyGuard, true);
  },

  disableReplGlobalKeyGuard() {
    if (!this.replGlobalKeyGuard) {
      return;
    }

    window.removeEventListener("keydown", this.replGlobalKeyGuard, true);
    window.removeEventListener("keyup", this.replGlobalKeyGuard, true);
    window.removeEventListener("keypress", this.replGlobalKeyGuard, true);
    this.replGlobalKeyGuard = null;
  },

  isNodeInsideDebugRepl(node: any) {
    const replCardRef = this.$refs.debugReplCard;
    const replRoot =
      replCardRef && replCardRef.$el ? replCardRef.$el : replCardRef;
    if (!replRoot || !node || typeof replRoot.contains !== "function") {
      return false;
    }

    if (replRoot.contains(node)) {
      return true;
    }

    if (typeof node.closest === "function" && node.closest(".v-dialog")) {
      return true;
    }

    return false;
  },

  runRepl() {
    const code = String(this.replInput || "");
    if (!code) {
      this.appendReplOutput("warn", t("general.repl.emptyCode"));
      return;
    }

    this.appendReplOutput("input", code);

    try {
      const result = eval(code);
      this.appendReplOutput("result", this.formatReplValue(result));
    } catch (error: any) {
      const message = error && error.stack ? error.stack : String(error);
      this.appendReplOutput("error", message);
    }
  },

  clearReplOutput() {
    this.replOutputEntries = [];
  },

  appendReplOutput(type: string, content: any) {
    const labelMap: Record<string, string> = {
      input: "IN",
      result: "OUT",
      error: "ERR",
      warn: "WARN",
    };
    const label = labelMap[type] || "LOG";
    this.replOutputEntries.push(`${label}> ${content}`);

    if (this.replOutputEntries.length > 200) {
      this.replOutputEntries = this.replOutputEntries.slice(-200);
    }
  },

  formatReplValue(value: any): string {
    if (value === undefined) {
      return "undefined";
    }
    if (typeof value === "string") {
      return value;
    }
    if (
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      return String(value);
    }

    try {
      return JSON.stringify(value, null, 2);
    } catch (error: any) {
      try {
        return String(value);
      } catch (stringError) {
        return "[Unserializable value]";
      }
    }
  },
};
