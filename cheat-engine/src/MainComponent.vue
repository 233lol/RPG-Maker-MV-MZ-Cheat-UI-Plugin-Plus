<template>
  <div class="pa-2" ref="rootDiv">
    <!-- 打开时由 .cheat-window 的 CSS 动画淡入；关闭立即移除，
         不走 leave 过渡，避免窗口在淡出期间继续遮挡界面显得“关不掉”。 -->
    <cheat-modal
      id="cheat-modal"
      ref="cheatModal"
      class="opaque-on-mouseover"
      v-model="currentComponentName"
      :panel-props="panelProps"
      :can-go-back="canGoBack"
      :can-go-forward="canGoForward"
      :pinned-panels="pinnedPanelTabs"
      v-if="show"
      @close="closeCheatModal"
      @open-feature-finder="openFeatureFinder"
      @navigate-back="goBackInHistory"
      @navigate-forward="goForwardInHistory"
      @toggle-pin-panel="togglePinPanel"
      @unpin-panel="unpinPanel"
      @select-panel="selectPinnedPanel"
    >
    </cheat-modal>
    <feature-finder
      v-model="featureFinderOpen"
      :entries="featureFinderEntries"
      @select="onFeatureFinderSelect"
    ></feature-finder>
    <alert-snackbar></alert-snackbar>
    <confirm-dialog></confirm-dialog>
    <tcg-card-layer></tcg-card-layer>
    <watcher-overlay
      v-if="!standalone && !preview"
      :hide-while-modal="show"
    ></watcher-overlay>
    <minimap-host v-if="!standalone && !preview"></minimap-host>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "./libs/vue.js";
import { isEditableTarget } from "./js/EditableTarget.js";
import CheatModal from "./CheatModal.vue";
import { GLOBAL_SHORTCUT } from "./js/GlobalShortcut.js";
import { GeneralCheat } from "./js/CheatHelper.js";
import { LockService } from "./js/LockService.js";
import AlertSnackbar from "./components/AlertSnackbar.vue";
import ConfirmDialog from "./components/ConfirmDialog.vue";
import FeatureFinder from "./components/FeatureFinder.vue";
import MinimapHost from "./components/MinimapHost.vue";
import TcgCardLayer from "./components/TcgCardLayer.vue";
import WatcherOverlay from "./components/WatcherOverlay.vue";
import {
  clearGameInput,
  customizeRPGMakerFunctions,
} from "./init/customize_functions.js";
import { isCheatUiTarget, setGameInputBlocked } from "./js/ClickGuard.js";
import { installGameDataHooks } from "./js/GameDataState.js";
import { installDatabaseOverrides } from "./js/database/DatabaseOverrides.js";
import { loadPanelState, savePanelState } from "./js/PanelState.js";
import { Key } from "./js/KeyCodes.js";
import * as CheatWindowPopout from "./js/CheatWindowPopout.js";
import * as MapWindowPopout from "./js/MapWindowPopout.js";
import { installMessageHistory } from "./js/message/MessageLogRuntime.js";
import { installEventTrace } from "./js/event-analyzer/EventTrace.js";
import { toggleMinimap } from "./js/map/MinimapSettings.js";
import { buildNavTreeItems } from "./js/nav-items.js";
import { buildFeatureCatalog } from "./js/FeatureCatalog.js";
import { PANEL_DEFINITIONS } from "./js/panel-registry.js";
import { getAvailableLocales, getLocale, setLocale } from "./js/strings.js";

function isStandaloneCheat() {
  return typeof window !== "undefined" && window.__CHEAT_STANDALONE__ === true;
}

function isPreview() {
  return typeof window !== "undefined" && window.__CHEAT_PREVIEW__ === true;
}

const KNOWN_PANEL_KEYS = new Set(
  PANEL_DEFINITIONS.map((definition) => definition.key),
);

function getInitialMainWindowState() {
  const state = loadPanelState("main-window", {
    lastPanel: "general-panel",
  }) as Record<string, any>;
  const lastPanel =
    typeof state.lastPanel === "string" && state.lastPanel
      ? state.lastPanel
      : "general-panel";
  const pinnedPanels = Array.isArray(state.pinnedPanels)
    ? state.pinnedPanels.filter(
        (key: any) => typeof key === "string" && KNOWN_PANEL_KEYS.has(key),
      )
    : [];
  const historyRaw = Array.isArray(state.panelHistory)
    ? state.panelHistory.filter(
        (key: any) => typeof key === "string" && KNOWN_PANEL_KEYS.has(key),
      )
    : [];
  const panelHistory =
    historyRaw.length > 0 ? historyRaw.slice(-50) : [lastPanel];
  const indexRaw = Number(state.panelHistoryIndex);
  const panelHistoryIndex = Number.isInteger(indexRaw)
    ? Math.max(0, Math.min(panelHistory.length - 1, indexRaw))
    : panelHistory.length - 1;

  return {
    lastPanel,
    pinnedPanels: [...new Set(pinnedPanels)].slice(0, 12),
    panelHistory,
    panelHistoryIndex,
  };
}

interface MainComponentData {
  currentKey: ReturnType<typeof Key.createEmpty>;
  standalone: boolean;
  preview: boolean;
  show: boolean;
  currentComponentName: string;
  panelHistory: string[];
  panelHistoryIndex: number;
  pinnedPanels: string[];
  featureFinderOpen: boolean;
  panelProps: Record<string, unknown>;
  __historyTarget?: string;
  __inputGuard?: ((event: Event) => void) | null;
}

export default defineComponent({
  name: "MainComponent",
  components: {
    CheatModal,
    AlertSnackbar,
    ConfirmDialog,
    FeatureFinder,
    MinimapHost,
    TcgCardLayer,
    WatcherOverlay,
  },

  data(): MainComponentData {
    const initial = getInitialMainWindowState();

    return {
      currentKey: Key.createEmpty(),
      standalone: isStandaloneCheat(),
      preview: isPreview(),
      show: isStandaloneCheat() || isPreview(),
      currentComponentName: initial.lastPanel,
      panelHistory: initial.panelHistory,
      panelHistoryIndex: initial.panelHistoryIndex,
      pinnedPanels: initial.pinnedPanels,
      featureFinderOpen: false,
      panelProps: {} as Record<string, unknown>,
    };
  },

  computed: {
    featureFinderEntries() {
      return buildFeatureCatalog(buildNavTreeItems());
    },

    canGoBack() {
      return (
        Array.isArray(this.panelHistory) &&
        Number(this.panelHistoryIndex) > 0 &&
        !!this.panelHistory[Number(this.panelHistoryIndex) - 1]
      );
    },

    canGoForward() {
      return (
        Array.isArray(this.panelHistory) &&
        Number(this.panelHistoryIndex) >= 0 &&
        Number(this.panelHistoryIndex) < this.panelHistory.length - 1
      );
    },

    pinnedPanelTabs() {
      const keys: string[] = Array.isArray(this.pinnedPanels)
        ? (this.pinnedPanels as string[])
        : [];
      const map = new Map<string, { name: string; icon: string }>();
      const walk = (list: any) => {
        for (const item of Array.isArray(list) ? list : []) {
          if (Array.isArray(item.children)) {
            walk(item.children);
          } else if (item.component) {
            map.set(item.component, {
              name: item.name,
              icon: item.icon,
            });
          }
        }
      };

      walk(buildNavTreeItems());

      return keys
        .map((key: string) => {
          const item = map.get(key);

          return item ? { key, label: item.name, icon: item.icon } : null;
        })
        .filter(Boolean) as Array<{ key: string; label: string; icon: string }>;
    },

    // 地图事件面板需要边看地图边移动 / 点击游戏，其余面板打开时屏蔽游戏输入。
    shouldBlockGameInput() {
      // 独立窗口 / 浏览器预览没有需要屏蔽的游戏输入。
      const active = this.show || this.featureFinderOpen === true;

      return (
        !isStandaloneCheat() &&
        !this.preview &&
        active &&
        this.currentComponentName !== "map-event-panel"
      );
    },
  },

  watch: {
    shouldBlockGameInput: {
      immediate: true,
      handler(blocked) {
        setGameInputBlocked(blocked);

        if (blocked) {
          clearGameInput();
        }
      },
    },

    currentComponentName(value) {
      if (value) {
        if (typeof this.recordPanelHistory === "function") {
          this.recordPanelHistory(value);
        }

        if (typeof this.saveMainState === "function") {
          this.saveMainState();
        } else {
          savePanelState("main-window", { lastPanel: value });
        }
      }

      if (this.preview && typeof document !== "undefined") {
        document.dispatchEvent(
          new CustomEvent("cheat-preview-panel-changed", {
            detail: value || "",
          }),
        );
      }
    },
  },

  created() {
    // 独立窗口里引擎钩子和函数补丁已经由游戏窗口安装过；再装一次会重复包装
    // DataManager / SceneManager，所以只接管本窗口的 UI。
    // 浏览器预览没有引擎实例，同样跳过补丁，只保留消息记录占位对象。
    if (!isStandaloneCheat()) {
      if (!isPreview()) {
        customizeRPGMakerFunctions();
        installGameDataHooks();
        installDatabaseOverrides();
        installEventTrace(window);
      }

      installMessageHistory(window);
      (window as any).__CHEAT_TOGGLE_MINIMAP__ = () => toggleMinimap();
    }
    LockService.ensureLoaded();

    GeneralCheat.toggleCheatModal = (componentName = null) => {
      this.toggleCheatModal(componentName);
    };

    GeneralCheat.openFeatureFinder = () => {
      this.openFeatureFinder();
    };

    GeneralCheat.openCheatModal = (componentName = null, props = null) => {
      this.openCheatModal(componentName, props);
    };

    GeneralCheat.closeCheatModal = () => {
      this.closeCheatModal();
    };

    window.addEventListener("keydown", this.onGlobalKeyDown, true);
    window.addEventListener("keyup", this.onGlobalKeyUp, true);
    window.addEventListener("keypress", this.onGlobalKeyPress, true);
    window.addEventListener("blur", this.onWindowBlur);
  },

  mounted() {
    this.setupInputGuard();
    document.addEventListener("focusin", this.onDocumentFocusIn, true);

    if (this.preview) {
      this.installPreviewBridge();
    }
  },

  beforeUnmount() {
    setGameInputBlocked(false);
    this.releaseCurrentKey();

    if (this.preview && typeof window !== "undefined") {
      delete window.__CHEAT_PREVIEW_BRIDGE__;
    }

    if (!isStandaloneCheat()) {
      CheatWindowPopout.closeForGameShutdown();
      MapWindowPopout.closeForGameShutdown();
    }
    window.removeEventListener("keydown", this.onGlobalKeyDown, true);
    window.removeEventListener("keyup", this.onGlobalKeyUp, true);
    window.removeEventListener("keypress", this.onGlobalKeyPress, true);
    window.removeEventListener("blur", this.onWindowBlur);
    document.removeEventListener("focusin", this.onDocumentFocusIn, true);
    this.teardownInputGuard();
  },

  methods: {
    saveMainState() {
      savePanelState("main-window", {
        lastPanel: this.currentComponentName || "general-panel",
        pinnedPanels: Array.isArray(this.pinnedPanels)
          ? [...this.pinnedPanels]
          : [],
        panelHistory: Array.isArray(this.panelHistory)
          ? [...this.panelHistory]
          : [],
        panelHistoryIndex: Number.isInteger(Number(this.panelHistoryIndex))
          ? Number(this.panelHistoryIndex)
          : 0,
      });
    },

    togglePinPanel(key?: any) {
      const target =
        typeof key === "string" && key ? key : this.currentComponentName;

      if (!target) {
        return;
      }

      const list = Array.isArray(this.pinnedPanels) ? this.pinnedPanels : [];

      if (list.includes(target)) {
        this.unpinPanel(target);
        return;
      }

      this.pinnedPanels = [...list, target].slice(-12);
      this.saveMainState();
    },

    unpinPanel(key: any) {
      if (typeof key !== "string" || !key) {
        return;
      }

      const list = Array.isArray(this.pinnedPanels) ? this.pinnedPanels : [];

      if (!list.includes(key)) {
        return;
      }

      this.pinnedPanels = list.filter((item: any) => item !== key);
      this.saveMainState();
    },

    selectPinnedPanel(key: any) {
      if (typeof key !== "string" || !key) {
        return;
      }

      this.openCheatModal(key);
    },

    recordPanelHistory(value: any) {
      if (typeof value !== "string" || !value) {
        return;
      }

      if (this.__historyTarget === value) {
        this.__historyTarget = "";
        return;
      }

      const history = Array.isArray(this.panelHistory)
        ? this.panelHistory.slice(
            0,
            Math.max(0, Number(this.panelHistoryIndex) + 1),
          )
        : [];

      if (history[history.length - 1] === value) {
        this.panelHistory = history;
        this.panelHistoryIndex = Math.max(0, history.length - 1);
        return;
      }

      history.push(value);
      const limited = history.slice(-50);
      this.panelHistory = limited;
      this.panelHistoryIndex = limited.length - 1;
    },

    goBackInHistory() {
      const history = Array.isArray(this.panelHistory) ? this.panelHistory : [];
      const index = Number(this.panelHistoryIndex);

      if (!Number.isInteger(index) || index <= 0 || !history[index - 1]) {
        return false;
      }

      this.panelHistoryIndex = index - 1;
      this.__historyTarget = history[index - 1];
      this.currentComponentName = history[index - 1];
      return true;
    },

    goForwardInHistory() {
      const history = Array.isArray(this.panelHistory) ? this.panelHistory : [];
      const index = Number(this.panelHistoryIndex);

      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= history.length - 1 ||
        !history[index + 1]
      ) {
        return false;
      }

      this.panelHistoryIndex = index + 1;
      this.__historyTarget = history[index + 1];
      this.currentComponentName = history[index + 1];
      return true;
    },

    onGlobalKeyDown(e: any) {
      // Tab 在作弊窗口内循环，避免焦点跑回游戏画面。
      // 对话框 / 菜单是 teleport 到 #app 的独立弹层，Tab 交给它们自己管理。
      if (this.show && e.key === "Tab") {
        const inOverlay = !!(
          e.target &&
          typeof e.target.closest === "function" &&
          e.target.closest(".v-overlay, .v-menu, .v-tooltip")
        );

        if (!inOverlay) {
          const modal = this.$refs.cheatModal;

          if (modal && typeof modal.trapFocus === "function") {
            modal.trapFocus(e);
          }
        }

        if (!isCheatUiTarget(e.target)) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }

      // Esc 关闭作弊窗口；弹层（对话框 / 菜单）自己处理 Esc
      if (this.show && e.key === "Escape") {
        const inOverlay = !!(
          e.target &&
          typeof e.target.closest === "function" &&
          e.target.closest(".v-overlay, .v-menu, .v-tooltip")
        );

        if (!inOverlay) {
          const modal = this.$refs.cheatModal;

          // 窄窗口的导航抽屉打开时，Esc 只收起抽屉。
          if (
            modal &&
            typeof modal.handleEscape === "function" &&
            modal.handleEscape()
          ) {
            e.preventDefault();
            e.stopPropagation();
            return;
          }

          this.closeCheatModal();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }

      // 输入框里的按键交给输入框自己处理（复制 / 粘贴 / 光标移动）。
      // 不要求作弊窗口已打开：游戏插件可能用 DOM 输入框做文本输入，
      // 窗口关闭时也不应该被 Ctrl+C / Ctrl+S 等全局快捷键抢走。
      if (isEditableTarget(e.target)) {
        return;
      }

      // Alt+← / Alt+→ 在打开的面板之间前进后退（与顶栏按钮一致）。
      if (
        this.show &&
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.repeat &&
        (e.key === "ArrowLeft" || e.key === "ArrowRight")
      ) {
        const handled =
          e.key === "ArrowLeft"
            ? this.goBackInHistory()
            : this.goForwardInHistory();

        if (handled) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }

      if (e.repeat) {
        GLOBAL_SHORTCUT.runKeyRepeatEvent(e, Key.fromKey(this.currentKey));
      } else {
        GLOBAL_SHORTCUT.runKeyLeaveEvent(e, Key.fromKey(this.currentKey));
        this.currentKey.add(e.keyCode);
        this.currentKey.adjustCombiningKey(e);
        GLOBAL_SHORTCUT.runKeyEnterEvent(e, Key.fromKey(this.currentKey));
      }

      // 焦点不在作弊 UI 上时，阻止按键继续传给游戏
      if (this.shouldBlockGameInput && !isCheatUiTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },

    onGlobalKeyUp(e: any) {
      GLOBAL_SHORTCUT.runKeyLeaveEvent(e, Key.fromKey(this.currentKey));
      this.currentKey.remove(e.keyCode);
      // 不要在 keyup 时再跑一次 enter：按住 Ctrl 再松开 C 会拿「剩下的
      // Ctrl」重新匹配一遍，可能误触发单键快捷键。

      if (this.shouldBlockGameInput && !isCheatUiTarget(e.target)) {
        e.stopPropagation();
      }
    },

    onGlobalKeyPress(e: any) {
      if (this.shouldBlockGameInput && !isCheatUiTarget(e.target)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },

    setupInputGuard() {
      const app = document.getElementById("app");

      if (!app || this.__inputGuard) {
        return;
      }

      this.__inputGuard = (event: any) => {
        if (this.shouldBlockGameInput) {
          event.stopPropagation();
        }
      };

      for (const type of ["keydown", "keyup", "keypress"]) {
        app.addEventListener(type, this.__inputGuard);
      }
    },

    teardownInputGuard() {
      const app = document.getElementById("app");

      if (!app || !this.__inputGuard) {
        return;
      }

      for (const type of ["keydown", "keyup", "keypress"]) {
        app.removeEventListener(type, this.__inputGuard);
      }

      this.__inputGuard = null;
    },

    onDocumentFocusIn(event: any) {
      if (!this.shouldBlockGameInput || isCheatUiTarget(event.target)) {
        return;
      }

      this.focusCheatModal();
    },

    focusCheatModal() {
      const modal = this.$refs.cheatModal;

      if (modal && typeof modal.focusModal === "function") {
        modal.focusModal();
      }
    },

    // 失焦 / 关闭窗口时收不到 keyup，必须手动补一次 leave，
    // 否则「按住生效」的快捷键（skipMessage 的加速 / 跳过消息）会永久残留。
    releaseCurrentKey() {
      const key = Key.fromKey(this.currentKey);

      try {
        if (!key.isEmpty()) {
          GLOBAL_SHORTCUT.runKeyLeaveEvent(
            {
              preventDefault() {},
              stopImmediatePropagation() {},
              stopPropagation() {},
            },
            key,
          );
        }
      } catch (error: any) {
        console.warn("[cheat plugin] 释放快捷键失败", error);
      } finally {
        this.currentKey = Key.createEmpty();
      }
    },

    closeCheatModal() {
      this.show = false;
      this.releaseCurrentKey();
    },

    // 窗口失焦时收不到 keyup，按键状态会卡住（例如切出去再回来，
    // Ctrl 仍被当成按下）。这里先补 leave，再清空当前组合键。
    onWindowBlur() {
      this.releaseCurrentKey();
    },

    // 浏览器预览专用：把面板目录 / 语言切换暴露给 preview/ 页面工具栏。
    // 只在 __CHEAT_PREVIEW__ 下注册，正常游戏不增加任何全局对象。
    installPreviewBridge() {
      if (typeof window === "undefined") {
        return;
      }

      window.__CHEAT_PREVIEW_BRIDGE__ = {
        listPanels: () => this.previewNavItems(),
        currentPanel: () => this.currentComponentName,
        openPanel: (component: any) => this.openCheatModal(component),
        openFeatureFinder: () => this.openFeatureFinder(),
        locales: () => getAvailableLocales(),
        getLocale: () => getLocale(),
        setLocale: (locale: any) => setLocale(locale),
      };

      if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent("cheat-preview-ready"));
      }
    },

    previewNavItems() {
      const modal = this.$refs.cheatModal;
      const items: any[] = [];
      const walk = (list: any) => {
        for (const item of Array.isArray(list) ? list : []) {
          if (Array.isArray(item.children)) {
            walk(item.children);
          } else if (item.component) {
            items.push({ component: item.component, name: item.name });
          }
        }
      };

      if (modal) {
        walk(modal.navTreeItems);
      }

      return items;
    },

    openCheatModal(componentName: any, props = null) {
      if (componentName) {
        this.currentComponentName = componentName;
      }

      this.panelProps =
        props && typeof props === "object"
          ? { ...(props as Record<string, unknown>) }
          : {};

      this.show = true;
      this.$nextTick(() => this.focusCheatModal());
    },

    openFeatureFinder() {
      this.featureFinderOpen = true;
    },

    onFeatureFinderSelect(entry: any) {
      if (!entry || !entry.panel) {
        return;
      }

      this.featureFinderOpen = false;
      this.openCheatModal(entry.panel);
    },

    toggleCheatModal(componentName: any) {
      const prevComponentName = this.currentComponentName;

      if (componentName) {
        this.currentComponentName = componentName;
      }

      if (this.show) {
        if (!componentName || componentName === prevComponentName) {
          this.closeCheatModal();
        }
        return;
      }

      this.show = true;
      this.$nextTick(() => this.focusCheatModal());
    },
  },
});
</script>
