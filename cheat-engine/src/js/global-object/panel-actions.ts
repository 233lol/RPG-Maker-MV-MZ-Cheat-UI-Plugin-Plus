import { Alert } from "../AlertHelper.js";
import { ConfirmDialog } from "../DialogHelper.js";
import {
  deleteChildValue,
  formatPathText,
  getChildValue,
  parseValueByKind,
  setChildValue,
  toJsonText,
} from "../GlobalObjectHelper.js";
import {
  buildAddHistoryEntry,
  buildDeleteHistoryEntry,
  buildSetHistoryEntry,
  pushHistoryEntry,
  revertHistoryEntry,
} from "../GlobalVariableHistory.js";
import { isFavoritePath, toggleFavoritePath } from "../GlobalVariableRows.js";
import { t } from "../strings.js";

/**
 * 全局变量面板的收藏 / 撤销 / 值编辑 / JSON 对话框 / 删除方法。
 * 以对象导出，SFC 在 methods 里展开，测试仍可通过 GlobalVariablePanel.methods.xxx 访问。
 */
export const globalVariableFavoriteMethods = {
  // ---------- 收藏 ----------

  toggleFavoritesOnly() {
    this.showFavoritesOnly = !this.showFavoritesOnly;
  },

  isEntryFavorite(item: any) {
    if (!item || item.key === undefined) {
      return false;
    }

    const path = item.fullPath || [...this.path, item.key];
    return isFavoritePath(this.favoritePaths, path);
  },

  toggleEntryFavorite(item: any) {
    if (!item || item.key === undefined) {
      return;
    }

    const path = item.fullPath || [...this.path, item.key];
    this.favoritePaths = toggleFavoritePath(this.favoritePaths, path);
  },

  jumpToFavorite(item: any) {
    if (!item || !Array.isArray(item.fullPath) || item.fullPath.length === 0) {
      return;
    }

    this.navigateTo(item.fullPath.slice(0, -1), {
      highlightKey: item.fullPath[item.fullPath.length - 1],
    });
  },

  onEntryNameClick(item: any) {
    if (item && item.fullPath) {
      this.jumpToFavorite(item);
      return;
    }

    this.enterEntry(item);
  },

  // ---------- 编辑历史 / 撤销 ----------

  historyRoot() {
    return typeof window !== "undefined" ? window : {};
  },

  recordUndo(entry: any) {
    if (!entry) {
      return;
    }

    this.undoStack = pushHistoryEntry(this.undoStack, entry);
  },

  undoLastChange() {
    if (!Array.isArray(this.undoStack) || this.undoStack.length === 0) {
      Alert.warn(t("globalVariable.undoEmpty"));
      return;
    }

    const entry = this.undoStack[this.undoStack.length - 1];
    const result = revertHistoryEntry(this.historyRoot(), entry);

    if (!result.ok) {
      Alert.error(t("globalVariable.undoFailed", { message: result.message }));
      return;
    }

    this.undoStack = this.undoStack.slice(0, -1);

    const path = Array.isArray(entry.path) ? entry.path : [];
    const label = formatPathText([...path, entry.key]);

    this.navigateTo(path, { highlightKey: entry.key });
    Alert.success(t("globalVariable.undone", { path: label }));
  },
};

export const globalVariableEditMethods = {
  // ---------- 修改值 ----------

  // 是否正在输入框里打字（避免自动刷新覆盖用户输入）
  isEditingInput() {
    const root = this.$el;
    const active = document.activeElement;

    if (!root || !active || typeof root.contains !== "function") {
      return false;
    }

    if (!root.contains(active)) {
      return false;
    }

    // 搜索框本身不算「正在编辑值」：焦点停在搜索框时自动刷新不应暂停，
    // 否则游戏变量变化后列表会静默停止更新。
    const searchField = this.$refs.searchField;
    const searchRoot = searchField && (searchField.$el || searchField);

    if (
      searchRoot &&
      typeof searchRoot.contains === "function" &&
      searchRoot.contains(active)
    ) {
      return false;
    }

    const tagName = active.tagName;
    return (
      tagName === "INPUT" ||
      tagName === "TEXTAREA" ||
      (active as HTMLElement).isContentEditable === true
    );
  },

  onValueInput(entry: any, text: any) {
    const parsed = parseValueByKind(text, entry.kind);

    if (!parsed.ok) {
      Alert.warn(t("globalVariable.modifyFailed", { message: parsed.message }));
      this.refresh(true);
      return;
    }

    this.applyValue(entry, parsed.value);
  },

  onBoolInput(entry: any, value: any) {
    this.applyValue(entry, value === true);
  },

  applyValue(entry: any, value: any) {
    if (!this.container) {
      return;
    }

    const previous = getChildValue(this.container, entry.key);

    if (!previous.ok) {
      Alert.error(
        t("globalVariable.readFailed", { message: previous.message }),
      );
      this.refresh(true);
      return;
    }

    const hadOwn = Object.prototype.hasOwnProperty.call(
      this.container,
      entry.key,
    );
    const oldValue = previous.value;
    const result = setChildValue(this.container, entry.key, value);

    if (!result.ok) {
      Alert.error(
        t("globalVariable.modifyFailed", { message: result.message }),
      );
      this.refresh(true);
      return;
    }

    if (!hadOwn || !Object.is(oldValue, value)) {
      this.recordUndo(
        buildSetHistoryEntry(this.path, entry.key, oldValue, hadOwn),
      );
    }

    this.refresh(true);
  },

  // ---------- JSON 编辑 / 新增 ----------

  openJsonEditor(entry: any) {
    if (!entry || !entry.isContainer || !this.container) {
      return;
    }

    const child = getChildValue(this.container, entry.key);

    if (!child.ok) {
      Alert.error(t("globalVariable.readFailed", { message: child.message }));
      return;
    }

    const json = toJsonText(child.value);

    if (!json.ok) {
      Alert.error(json.message);
      return;
    }

    this.jsonDialog = {
      show: true,
      mode: "edit",
      title: t("globalVariable.editJsonTitle", {
        path: formatPathText([...this.path, entry.key]),
      }),
      keyText: "",
      requireKey: false,
      text: json.text,
      error: "",
      targetKey: entry.key,
    };
  },

  openJsonAdd(entry: any) {
    if (!this.container) {
      return;
    }

    let targetLabel =
      this.path.length === 0 ? "window" : formatPathText(this.path);
    let isArray = Array.isArray(this.container);
    const targetKey = entry ? entry.key : null;

    if (entry) {
      const child = getChildValue(this.container, entry.key);

      if (!child.ok) {
        Alert.error(t("globalVariable.readFailed", { message: child.message }));
        return;
      }

      targetLabel = formatPathText([...this.path, entry.key]);
      isArray = Array.isArray(child.value);
    }

    this.jsonDialog = {
      show: true,
      mode: "add",
      title: t("globalVariable.addTitle", {
        kind: isArray
          ? t("globalVariable.addElement")
          : t("globalVariable.addProperty"),
        path: targetLabel,
      }),
      keyText: "",
      requireKey: !isArray,
      text: isArray ? "null" : t("globalVariable.newValueText"),
      error: "",
      targetKey,
    };
  },

  closeJsonDialog() {
    this.jsonDialog.show = false;
    this.jsonDialog.error = "";
  },

  // 新增时写入哪个对象（targetKey 为 null 表示当前层）
  resolveDialogTargetContainer() {
    const dialog = this.jsonDialog;

    if (dialog.mode === "add" && dialog.targetKey !== null) {
      const child = getChildValue(this.container, dialog.targetKey);

      if (!child.ok) {
        return { ok: false, message: child.message };
      }

      return { ok: true, value: child.value };
    }

    return { ok: true, value: this.container };
  },

  submitJsonDialog() {
    const dialog = this.jsonDialog;
    dialog.error = "";

    if (!this.container) {
      dialog.error = t("globalVariable.layerNotWritable");
      return;
    }

    const resolved = this.resolveDialogTargetContainer();

    if (!resolved.ok) {
      dialog.error = t("globalVariable.readFailed", {
        message: resolved.message,
      });
      return;
    }

    const targetContainer = resolved.value;
    let parsed;

    try {
      parsed = JSON.parse(dialog.text);
    } catch (error: any) {
      dialog.error = t("globalVariable.jsonParseFailed", {
        message: String((error && error.message) || error),
      });
      return;
    }

    let key = dialog.targetKey;

    if (dialog.mode === "add") {
      if (Array.isArray(targetContainer)) {
        key = targetContainer.length;
      } else {
        key = String(dialog.keyText || "").trim();

        if (!key) {
          dialog.error = t("globalVariable.keyRequired");
          return;
        }
      }
    }

    const previous = getChildValue(targetContainer, key);

    if (!previous.ok) {
      dialog.error = t("globalVariable.readFailed", {
        message: previous.message,
      });
      return;
    }

    const hadOwn = Object.prototype.hasOwnProperty.call(targetContainer, key);
    const targetPath =
      dialog.mode === "add" && dialog.targetKey !== null
        ? [...this.path, dialog.targetKey]
        : this.path.slice();
    const result = setChildValue(targetContainer, key, parsed);

    if (!result.ok) {
      dialog.error = t("globalVariable.writeFailed", {
        message: result.message,
      });
      return;
    }

    if (dialog.mode === "add" && !hadOwn) {
      this.recordUndo(buildAddHistoryEntry(targetPath, key));
    } else {
      this.recordUndo(
        buildSetHistoryEntry(targetPath, key, previous.value, hadOwn),
      );
    }

    dialog.show = false;
    this.rebuildEntries();
    Alert.success(t("globalVariable.saved"));
  },

  // ---------- 删除属性 ----------

  confirmDeleteEntry(entry: any) {
    if (!entry || entry.isRoot) {
      return;
    }

    const self = this;
    const label = formatPathText([...this.path, entry.key]);

    ConfirmDialog.show({
      width: 460,
      message: t("globalVariable.deleteConfirm", { label }),
      actions: [
        {
          icon: "mdi-close",
          label: t("common.cancel"),
          color: "white",
          action: ConfirmDialog.close,
        },
        {
          icon: "mdi-delete",
          color: "red",
          label: t("common.delete"),
          action() {
            self.deleteEntry(entry);
            ConfirmDialog.close();
          },
        },
      ],
    });
  },

  deleteEntry(entry: any) {
    if (!this.container) {
      return;
    }

    const previous = getChildValue(this.container, entry.key);

    if (!previous.ok) {
      Alert.error(
        t("globalVariable.readFailed", { message: previous.message }),
      );
      return;
    }

    const isArray = Array.isArray(this.container);
    const result = deleteChildValue(this.container, entry.key);

    if (!result.ok) {
      Alert.error(
        t("globalVariable.deleteFailed", { message: result.message }),
      );
      return;
    }

    this.recordUndo(
      buildDeleteHistoryEntry(this.path, entry.key, previous.value, isArray),
    );
    this.rebuildEntries();
    Alert.success(t("globalVariable.deleted", { name: entry.name }));
  },
};
