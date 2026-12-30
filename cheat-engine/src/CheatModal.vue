<template>
  <v-card
    ref="cardRoot"
    class="z-index-cheat-0 cheat-window d-flex flex-column"
    :class="{
      'cheat-window-idle-fade': fadeActive,
      'cheat-window--touch': touchUi,
    }"
    tabindex="-1"
    role="dialog"
    aria-modal="true"
    :aria-label="t('common.cheatWindow')"
    :style="cardStyle"
  >
    <div
      class="cheat-window-drag"
      @pointerdown="startDrag"
      @dblclick="onDragDoubleClick"
    >
      <v-icon size="small" aria-hidden="true">mdi-drag</v-icon>
      <span class="cheat-window-title">{{ t("common.cheatWindow") }}</span>
      <v-btn
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action"
        :disabled="!canGoBack"
        :title="t('common.panelBack')"
        :aria-label="t('common.panelBack')"
        @click="$emit('navigate-back')"
      >
        <v-icon size="small" aria-hidden="true">mdi-arrow-left</v-icon>
      </v-btn>
      <v-btn
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action"
        :disabled="!canGoForward"
        :title="t('common.panelForward')"
        :aria-label="t('common.panelForward')"
        @click="$emit('navigate-forward')"
      >
        <v-icon size="small" aria-hidden="true">mdi-arrow-right</v-icon>
      </v-btn>
      <v-spacer></v-spacer>
      <v-btn
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action"
        :title="t('featureFinder.title')"
        :aria-label="t('featureFinder.title')"
        @click="$emit('open-feature-finder')"
      >
        <v-icon size="small" aria-hidden="true">mdi-magnify</v-icon>
      </v-btn>
      <v-btn
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action"
        :title="
          fadeWhenIdle
            ? t('appearance.fadeDisable')
            : t('appearance.fadeEnable')
        "
        :aria-label="
          fadeWhenIdle
            ? t('appearance.fadeDisable')
            : t('appearance.fadeEnable')
        "
        @click="toggleFade"
      >
        <v-icon size="small" aria-hidden="true">{{
          fadeWhenIdle ? "mdi-eye-off-outline" : "mdi-eye-outline"
        }}</v-icon>
      </v-btn>
      <v-btn
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action cheat-window-action--menu"
        data-cheat-window-action="menu"
        :title="navToggleTitle"
        :aria-label="navToggleTitle"
        :aria-expanded="navToggleActive ? 'true' : 'false'"
        @click="toggleSidebar"
      >
        <v-icon size="small" aria-hidden="true">{{
          navToggleActive ? "mdi-menu-open" : "mdi-menu"
        }}</v-icon>
      </v-btn>
      <v-btn
        v-if="showCollapseToggle"
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action"
        :title="
          navCollapsed
            ? t('appearance.expandNavigation')
            : t('appearance.collapseNavigation')
        "
        :aria-label="
          navCollapsed
            ? t('appearance.expandNavigation')
            : t('appearance.collapseNavigation')
        "
        @click="toggleNavCollapsed"
      >
        <v-icon size="small" aria-hidden="true">{{
          navCollapsed ? "mdi-arrow-expand-right" : "mdi-arrow-collapse-left"
        }}</v-icon>
      </v-btn>
      <v-btn
        v-if="!standaloneWindow"
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action"
        :title="currentPinned ? t('common.unpinPanel') : t('common.pinPanel')"
        :aria-label="
          currentPinned ? t('common.unpinPanel') : t('common.pinPanel')
        "
        :aria-pressed="currentPinned ? 'true' : 'false'"
        @click="$emit('toggle-pin-panel', modelValue)"
      >
        <v-icon size="small" aria-hidden="true">{{
          currentPinned ? "mdi-pin" : "mdi-pin-outline"
        }}</v-icon>
      </v-btn>
      <v-btn
        v-if="!standaloneWindow"
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action cheat-window-action--maximize"
        data-cheat-window-action="maximize"
        :title="
          maximized ? t('common.restoreWindow') : t('common.maximizeWindow')
        "
        :aria-label="
          maximized ? t('common.restoreWindow') : t('common.maximizeWindow')
        "
        :aria-pressed="maximized ? 'true' : 'false'"
        @click="toggleMaximize"
      >
        <v-icon size="small" aria-hidden="true">{{
          maximized ? "mdi-window-restore" : "mdi-window-maximize"
        }}</v-icon>
      </v-btn>
      <v-btn
        icon
        size="x-small"
        variant="text"
        class="cheat-window-action cheat-window-action--close"
        :title="t('common.close')"
        :aria-label="t('common.close')"
        @click="$emit('close')"
      >
        <v-icon size="small" aria-hidden="true">mdi-close</v-icon>
      </v-btn>
    </div>
    <div
      v-if="pinnedTabs.length > 0"
      class="cheat-pinned-tabs"
      role="tablist"
      :aria-label="t('common.pinnedPanels')"
    >
      <div
        v-for="tab in pinnedTabs"
        :key="tab.key"
        class="cheat-pinned-tab"
        :class="{ 'is-active': tab.key === modelValue }"
      >
        <button
          type="button"
          role="tab"
          class="cheat-pinned-tab__main"
          :aria-selected="tab.key === modelValue ? 'true' : 'false'"
          :title="tab.label"
          @click="$emit('select-panel', tab.key)"
        >
          <v-icon size="x-small" aria-hidden="true">{{ tab.icon }}</v-icon>
          <span>{{ tab.label }}</span>
        </button>
        <button
          type="button"
          class="cheat-pinned-tab__close"
          :title="t('common.unpinPanel')"
          :aria-label="t('common.unpinPanel')"
          @click.stop="$emit('unpin-panel', tab.key)"
        >
          <v-icon size="x-small" aria-hidden="true">mdi-close</v-icon>
        </button>
      </div>
    </div>
    <template v-if="!standaloneWindow && !maximized">
      <div
        v-for="direction in resizeDirections"
        :key="direction"
        class="cheat-resize-handle"
        :class="'cheat-resize-handle--' + direction"
        :data-resize-edge="direction"
        @pointerdown.stop.prevent="startResize($event, direction)"
      ></div>
    </template>
    <div class="d-flex flex-grow-1 ma-0 pa-0 cheat-window-content">
      <div
        v-if="navOverlay"
        class="cheat-nav-backdrop"
        aria-hidden="true"
        @click="closeDrawer"
      ></div>
      <div
        v-if="navVisible"
        :style="navStyle"
        class="cheat-nav-shell fill-height overflow-y-auto hide-scrollbar"
        :class="{ 'cheat-nav-shell--overlay': navOverlay }"
      >
        <v-list
          density="compact"
          nav
          class="text-body-small cheat-nav"
          :class="{ 'cheat-nav--collapsed': navCollapsedEffective }"
          v-model:opened="openedGroups"
        >
          <template
            v-for="item in navTreeItems"
            :key="item.id || item.component"
          >
            <v-list-group v-if="item.children" :value="item.id">
              <template v-slot:activator="{ props: groupProps }">
                <v-tooltip location="end" :disabled="!navCollapsedEffective">
                  <template #activator="{ props: tipProps }">
                    <v-list-item
                      v-bind="{ ...groupProps, ...tipProps }"
                      :prepend-icon="item.icon"
                      :title="item.name"
                      :aria-label="
                        navCollapsedEffective ? item.name : undefined
                      "
                      density="compact"
                      class="cheat-nav-group"
                    ></v-list-item>
                  </template>
                  <span>{{ item.name }}</span>
                </v-tooltip>
              </template>
              <v-tooltip
                v-for="child in item.children"
                :key="child.name"
                location="end"
                :disabled="!navCollapsedEffective"
              >
                <template #activator="{ props: tipProps }">
                  <v-list-item
                    v-bind="tipProps"
                    :prepend-icon="child.icon"
                    :title="child.name"
                    :aria-label="navCollapsedEffective ? child.name : undefined"
                    :active="modelValue === child.component"
                    :aria-current="
                      modelValue === child.component ? 'page' : undefined
                    "
                    density="compact"
                    class="pl-4"
                    @click="onNavItemClick(child)"
                  ></v-list-item>
                </template>
                <span>{{ child.name }}</span>
              </v-tooltip>
            </v-list-group>
            <v-tooltip v-else location="end" :disabled="!navCollapsedEffective">
              <template #activator="{ props: tipProps }">
                <v-list-item
                  v-bind="tipProps"
                  :prepend-icon="item.icon"
                  :title="item.name"
                  :aria-label="navCollapsedEffective ? item.name : undefined"
                  :active="modelValue === item.component"
                  :aria-current="
                    modelValue === item.component ? 'page' : undefined
                  "
                  density="compact"
                  @click="onNavItemClick(item)"
                ></v-list-item>
              </template>
              <span>{{ item.name }}</span>
            </v-tooltip>
          </template>
        </v-list>
      </div>
      <div
        class="cheat-panel-scroll fill-height overflow-y-auto hide-scrollbar"
      >
        <!-- 缓存最近 8 个面板：切走再切回保留滚动位置与画布状态；被淘汰的
                 旧面板重新打开时从 panel-state.json 恢复搜索词 / 分页。
                 各面板必须在 deactivated 里暂停定时器 / 监听器，见
                 js/GameDataWatcher.js 与各面板的 activated/deactivated 实现。 -->
        <panel-error-boundary :panel-name="modelValue">
          <keep-alive :max="8">
            <component
              :is="activePanelComponent"
              :key="modelValue"
              v-bind="activePanelProps"
            ></component>
          </keep-alive>
        </panel-error-boundary>
      </div>
    </div>
  </v-card>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent } from "./libs/vue.js";
import { getLocale, t } from "./js/strings.js";
import {
  getAppearance,
  setAppearance,
  subscribeAppearance,
} from "./js/Appearance.js";
import {
  clampGeometry as clampWindowGeometry,
  getDefaultGeometry,
  getMaximizedGeometry,
  getSnapZone,
  getSnappedGeometry,
  getViewportSize,
  shouldAutoFitTouchWindow,
} from "./js/CheatWindowGeometry.js";
import { getNavExpandedWidth, resolveNavLayout } from "./js/NavLayout.js";
import { isTouchUiActive, onTouchUiChange } from "./js/TouchMode.js";
import { panelStateMixin } from "./js/PanelState.js";
import PanelErrorBoundary from "./components/PanelErrorBoundary.vue";
import PanelLoading from "./components/PanelLoading.vue";
import PanelLoadError from "./components/PanelLoadError.vue";
import { registerPanelRetry } from "./js/AsyncPanelRetry.js";
import { buildNavTreeItems } from "./js/nav-items.js";
import { PANEL_DEFINITIONS, getPanelDefinition } from "./js/panel-registry.js";

// 面板按需加载：启动时只解析窗口骨架、导航和当前面板，避免把全部面板
// （以及它们依赖的地图 / 存档 / 事件分析模块）都塞进首屏模块图。
const asyncPanel = (loader: () => Promise<any>) =>
  defineAsyncComponent({
    loader,
    loadingComponent: PanelLoading,
    errorComponent: PanelLoadError,
    delay: 150,
    onError(error, retry, fail, attempts) {
      registerPanelRetry(error, retry);

      if (attempts <= 2) {
        retry();
        return;
      }

      fail();
    },
  });

// 注册表里多个面板 key 可以共用一个组件（角色 / 属性编辑器、数据库编辑器），
// 这里按组件名去重，只创建一次 async component。
function buildPanelComponents(): Record<string, any> {
  const components: Record<string, any> = {};

  for (const definition of PANEL_DEFINITIONS) {
    if (!components[definition.component]) {
      components[definition.component] = asyncPanel(definition.loader);
    }
  }

  return components;
}

function isStandaloneWindow() {
  return typeof window !== "undefined" && window.__CHEAT_STANDALONE__ === true;
}

function isPreviewWindow() {
  return typeof window !== "undefined" && window.__CHEAT_PREVIEW__ === true;
}

// 预览页顶部有工具栏，默认窗口下移一点并限制高度，避免和工具栏叠在一起。
function getInitialGeometry() {
  const geometry = getDefaultGeometry();

  if (!isPreviewWindow() || typeof window === "undefined") {
    return geometry;
  }

  const top = previewTopOffset();
  const height = Math.max(320, window.innerHeight - top - 12);

  return { ...geometry, y: top, height };
}

function previewTopOffset() {
  try {
    if (typeof document !== "undefined") {
      const bar = document.querySelector(".preview-bar");

      if (bar) {
        const height = bar.getBoundingClientRect().height;

        if (Number.isFinite(height) && height > 0) {
          return Math.ceil(height) + 10;
        }
      }
    }
  } catch (error: any) {
    // 拿不到工具栏尺寸时使用固定偏移
  }

  return 56;
}

type WindowGeometry = ReturnType<typeof getDefaultGeometry>;

interface ResizeState {
  direction: string;
  startX: number;
  startY: number;
  pointerId?: number;
  origin: WindowGeometry;
}

interface DragState {
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  pointerId?: number;
  pointer?: { x: number; y: number } | null;
  moved?: boolean;
}

interface CheatModalData {
  geometry: WindowGeometry;
  maximized: boolean;
  __restoreGeometry?: WindowGeometry | null;
  resizeDirections: string[];
  openedGroups: string[];
  sidebarVisible: boolean;
  navCollapsed: boolean;
  fadeWhenIdle: boolean;
  drawerOpen: boolean;
  __unsubscribeAppearance?: (() => void) | null;
  __sizeSyncTimer?: number | null;
  __pendingSize?: { width: number; height: number } | null;
  __resizeObserver?: ResizeObserver | null;
  __resizeState?: ResizeState | null;
  __dragState?: DragState | null;
  __savedGeometry?: WindowGeometry | null;
  touchUi: boolean;
  __touchAutoFitted?: boolean;
  __unsubscribeTouch?: (() => void) | null;
}

export default defineComponent({
  name: "CheatModal",

  components: {
    PanelErrorBoundary,
    ...buildPanelComponents(),
  },

  emits: [
    "update:modelValue",
    "close",
    "open-feature-finder",
    "navigate-back",
    "navigate-forward",
    "toggle-pin-panel",
    "unpin-panel",
    "select-panel",
  ],

  mixins: [panelStateMixin],

  props: {
    modelValue: {
      type: String,
    },
    canGoBack: {
      type: Boolean,
      default: false,
    },
    canGoForward: {
      type: Boolean,
      default: false,
    },
    pinnedPanels: {
      type: Array,
      default: () => [],
    },
    panelProps: {
      type: Object,
      default: () => ({}),
    },
  },

  data(): CheatModalData {
    return {
      geometry: getInitialGeometry(),
      maximized: false,
      __restoreGeometry: null,
      resizeDirections: ["n", "s", "e", "w", "ne", "nw", "se", "sw"],
      // 默认展开「物品」分组；分组用稳定 id（不是本地化名称），
      // 语言切换后展开状态不会对不上。
      openedGroups: ["items"],
      sidebarVisible: getAppearance().sidebarVisible,
      navCollapsed: getAppearance().navCollapsed,
      fadeWhenIdle: getAppearance().fadeWhenIdle,
      drawerOpen: false,
      touchUi: isTouchUiActive(),
      __touchAutoFitted: false,
      __unsubscribeTouch: null,
    };
  },

  created() {
    this.__unsubscribeTouch = onTouchUiChange((active: boolean) => {
      this.touchUi = active;
    });
    this.__unsubscribeAppearance = subscribeAppearance((appearance: any) => {
      this.sidebarVisible = appearance.sidebarVisible !== false;
      this.navCollapsed = appearance.navCollapsed === true;
      this.fadeWhenIdle = appearance.fadeWhenIdle !== false;
    });

    window.addEventListener("cheat-window-resize", this.onExternalWindowResize);
  },

  watch: {
    modelValue: {
      handler(name) {
        this.ensureActiveGroupOpen(name);
        this.closeDrawer();
      },
    },

    // 离开窄窗口布局后，临时抽屉不应在下次缩窄时自己冒出来。
    navLayoutMode(mode) {
      if (mode !== "drawer") {
        this.drawerOpen = false;
      }
    },
  },

  computed: {
    panelStateId() {
      return "cheat-window";
    },

    navTreeItems() {
      return buildNavTreeItems();
    },

    navLayoutMode() {
      const width =
        this.geometry && Number.isFinite(Number(this.geometry.width))
          ? Number(this.geometry.width)
          : 775;

      return resolveNavLayout({
        windowWidth: width,
        sidebarVisible: this.sidebarVisible,
        navCollapsed: this.navCollapsed,
        drawerOpen: this.drawerOpen,
      }).mode;
    },

    navLayout() {
      return resolveNavLayout({
        windowWidth: this.geometry ? this.geometry.width : 775,
        sidebarVisible: this.sidebarVisible,
        navCollapsed: this.navCollapsed,
        drawerOpen: this.drawerOpen,
        // 读取当前界面语言：中文保持紧凑侧栏，英文 / 日文按文案长度放宽。
        expandedWidth: getNavExpandedWidth(getLocale()),
      });
    },

    navVisible(): boolean {
      return this.navLayout.visible;
    },

    navOverlay(): boolean {
      return this.navLayout.overlay;
    },

    navCollapsedEffective(): boolean {
      return this.navLayout.collapsed;
    },

    navWidth(): number {
      return this.navLayout.width || getNavExpandedWidth(getLocale());
    },

    navStyle(): Record<string, string> {
      if (this.navOverlay) {
        return {
          width: this.touchUi
            ? "min(272px, calc(100% - 44px))"
            : "min(224px, calc(100% - 32px))",
        };
      }

      return { width: `${this.navWidth}px` };
    },

    // 顶栏导航按钮：宽 / 中等窗口切换持久化的侧栏偏好，窄窗口只开关临时抽屉。
    navToggleActive(): boolean {
      return this.navLayoutMode === "drawer"
        ? this.drawerOpen
        : this.sidebarVisible;
    },

    navToggleTitle(): string {
      return this.navToggleActive
        ? t("appearance.hideSidebar")
        : t("appearance.showSidebar");
    },

    showCollapseToggle(): boolean {
      return this.navLayoutMode === "full" && this.sidebarVisible;
    },

    standaloneWindow(): boolean {
      return isStandaloneWindow();
    },

    cardStyle(): any {
      // 独立窗口：作弊卡片直接铺满整个子窗口，不再沿用游戏内窗口的位置和尺寸。
      if (isStandaloneWindow()) {
        return {
          left: "0px",
          top: "0px",
          width: "100%",
          height: "100%",
          minWidth: "0px",
          minHeight: "0px",
          maxWidth: "none",
          maxHeight: "none",
          resize: "none",
        };
      }

      const geometry =
        this.maximized && !isStandaloneWindow()
          ? getMaximizedGeometry()
          : this.geometry;

      return {
        left: `${geometry.x}px`,
        top: `${geometry.y}px`,
        width: `${geometry.width}px`,
        height: `${geometry.height}px`,
      };
    },

    componentNameToNavItem() {
      const ret: Record<string, any> = {};
      this.iterateLeaf(this.navTreeItems, (item: any) => {
        ret[item.component] = item;
      });
      return ret;
    },

    activePanelComponent() {
      return getPanelDefinition(this.modelValue)?.component || this.modelValue;
    },

    activePanelProps() {
      const definition = getPanelDefinition(this.modelValue);

      return {
        ...(definition?.props || {}),
        ...(this.panelProps && typeof this.panelProps === "object"
          ? this.panelProps
          : {}),
        ...(definition?.fixedProps || {}),
      };
    },

    fadeActive() {
      return this.fadeWhenIdle && !isStandaloneWindow() && !isPreviewWindow();
    },

    pinnedTabs(): Array<{ key: string; label: string; icon: string }> {
      const list = Array.isArray(this.pinnedPanels) ? this.pinnedPanels : [];

      return list
        .filter(
          (tab: any) =>
            tab && typeof tab === "object" && typeof tab.key === "string",
        )
        .map((tab: any) => ({
          key: String(tab.key),
          label: String(tab.label || tab.key),
          icon: String(tab.icon || ""),
        }));
    },

    currentPinned(): boolean {
      return this.pinnedTabs.some((tab: any) => tab.key === this.modelValue);
    },
  },

  mounted() {
    let navItem = this.componentNameToNavItem[this.modelValue];

    if (!navItem) {
      navItem = Object.values(this.componentNameToNavItem)[0];
      this.$emit("update:modelValue", navItem.component);
    }

    this.setupResizeObserver();
    window.addEventListener("resize", this.onViewportResize);
    this.fitTouchWindowOnce();
    this.focusModal();

    // 面板状态（含展开分组）在 mixin 的 mounted 里恢复，这里再保证
    // 当前面板所在分组是展开的，否则从「设置」子面板恢复时会看不到高亮项。
    this.ensureActiveGroupOpen(this.modelValue);
  },

  beforeUnmount() {
    this.stopDrag();
    this.stopResize();

    if (this.__unsubscribeAppearance) {
      this.__unsubscribeAppearance();
      this.__unsubscribeAppearance = null;
    }

    if (this.__unsubscribeTouch) {
      this.__unsubscribeTouch();
      this.__unsubscribeTouch = null;
    }

    window.removeEventListener(
      "cheat-window-resize",
      this.onExternalWindowResize,
    );

    if (this.__sizeSyncTimer) {
      window.clearTimeout(this.__sizeSyncTimer);
      this.__sizeSyncTimer = null;
    }
    this.__pendingSize = null;

    if (this.__resizeObserver) {
      this.__resizeObserver.disconnect();
      this.__resizeObserver = null;
    }

    window.removeEventListener("resize", this.onViewportResize);
  },

  methods: {
    t,

    toggleSidebar() {
      if (this.navLayoutMode === "drawer") {
        this.drawerOpen = !this.drawerOpen;
        return;
      }

      setAppearance({ sidebarVisible: !this.sidebarVisible });
      this.sidebarVisible = getAppearance().sidebarVisible;
    },

    closeDrawer() {
      if (this.drawerOpen) {
        this.drawerOpen = false;
      }
    },

    fitTouchWindowOnce() {
      if (
        !this.touchUi ||
        this.__touchAutoFitted ||
        this.maximized ||
        isStandaloneWindow() ||
        isPreviewWindow()
      ) {
        return;
      }

      this.__touchAutoFitted = true;

      // 平板横屏仍保留可拖动窗口；窄屏或矮屏（手机、竖屏平板）直接铺满，
      // 避免默认窗口里只剩一条很窄的内容区。
      if (!shouldAutoFitTouchWindow(getViewportSize())) {
        return;
      }

      this.__restoreGeometry = this.clampGeometry(this.geometry);
      this.maximized = true;
      this.geometry = getMaximizedGeometry();
    },

    // MainComponent 的 Esc 处理会先询问这里：抽屉打开时只关抽屉，
    // 不要顺手把整个作弊窗口关掉。
    handleEscape(): boolean {
      if (!this.navOverlay) {
        return false;
      }

      this.closeDrawer();
      return true;
    },

    toggleNavCollapsed() {
      if (this.navLayoutMode !== "full") {
        return;
      }

      setAppearance({ navCollapsed: !this.navCollapsed });
      this.navCollapsed = getAppearance().navCollapsed;
    },

    startResize(event: PointerEvent, direction: string) {
      if (
        isStandaloneWindow() ||
        this.maximized ||
        event.button !== 0 ||
        (event.pointerType === "touch" && event.isPrimary === false)
      ) {
        return;
      }

      this.__resizeState = {
        direction,
        startX: event.clientX,
        startY: event.clientY,
        pointerId: event.pointerId,
        origin: { ...this.geometry },
      };

      try {
        if (
          event.currentTarget &&
          typeof (event.currentTarget as any).setPointerCapture === "function"
        ) {
          (event.currentTarget as any).setPointerCapture(event.pointerId);
        }
      } catch (error: any) {
        // 指针捕获失败时仍由 window 监听兜底
      }

      window.addEventListener("pointermove", this.onResizeMove);
      window.addEventListener("pointerup", this.stopResize);
      window.addEventListener("pointercancel", this.stopResize);
    },

    onResizeMove(event: PointerEvent) {
      const state = this.__resizeState;

      if (!state) {
        return;
      }

      if (
        state.pointerId !== undefined &&
        event.pointerId !== undefined &&
        event.pointerId !== state.pointerId
      ) {
        return;
      }

      // 鼠标丢失 mouseup 后 buttons 会变成 0；触摸指针在手指仍接触时
      // buttons 也是 1，不能用它来判断触摸是否结束。
      if (event.pointerType !== "touch" && event.buttons === 0) {
        this.stopResize();
        return;
      }

      const direction = String(state.direction || "");
      const dx = event.clientX - state.startX;
      const dy = event.clientY - state.startY;
      const origin = state.origin;
      let { x, y, width, height } = origin;

      if (direction.includes("e")) {
        width = origin.width + dx;
      }
      if (direction.includes("s")) {
        height = origin.height + dy;
      }
      if (direction.includes("w")) {
        width = origin.width - dx;
        x = origin.x + dx;
      }
      if (direction.includes("n")) {
        height = origin.height - dy;
        y = origin.y + dy;
      }

      this.updateGeometry({ x, y, width, height });
    },

    stopResize(event?: PointerEvent) {
      const state = this.__resizeState;

      if (!state) {
        return;
      }

      if (
        event &&
        state.pointerId !== undefined &&
        event.pointerId !== undefined &&
        event.pointerId !== state.pointerId
      ) {
        return;
      }

      this.__resizeState = null;
      window.removeEventListener("pointermove", this.onResizeMove);
      window.removeEventListener("pointerup", this.stopResize);
      window.removeEventListener("pointercancel", this.stopResize);
    },

    toggleMaximize() {
      if (isStandaloneWindow()) {
        return;
      }

      if (!this.maximized) {
        this.__restoreGeometry = this.clampGeometry(this.geometry);
        this.maximized = true;
        this.geometry = getMaximizedGeometry();
        return;
      }

      const restore = this.__restoreGeometry || this.geometry;
      this.maximized = false;
      this.__restoreGeometry = null;
      this.geometry = this.clampGeometry(restore);
    },

    onDragDoubleClick(event: any) {
      if (isStandaloneWindow()) {
        return;
      }

      if (
        event &&
        event.target &&
        typeof event.target.closest === "function" &&
        event.target.closest("button")
      ) {
        return;
      }

      this.toggleMaximize();
    },

    toggleFade() {
      setAppearance({ fadeWhenIdle: !this.fadeWhenIdle });
      this.fadeWhenIdle = getAppearance().fadeWhenIdle;
    },

    onExternalWindowResize(event: any) {
      const detail = event && event.detail ? event.detail : {};
      const width = Number(detail.width);
      const height = Number(detail.height);

      if (!Number.isFinite(width) || !Number.isFinite(height)) {
        return;
      }

      this.updateGeometry({ width, height });
    },

    getRootElement() {
      const root = this.$refs.cardRoot;
      return root && (root.$el || root);
    },

    focusModal() {
      const root = this.getRootElement();

      if (root && typeof root.focus === "function") {
        root.focus({ preventScroll: true });
      }
    },

    trapFocus(event: any) {
      const root = this.getRootElement();

      if (!root) {
        return;
      }

      const selector = [
        "a[href]",
        "button:not([disabled])",
        "input:not([disabled])",
        "select:not([disabled])",
        "textarea:not([disabled])",
        "[tabindex]:not([tabindex='-1'])",
      ].join(",");

      const focusables = [...root.querySelectorAll(selector)].filter(
        (element) =>
          element.offsetParent !== null || element === document.activeElement,
      );

      if (focusables.length === 0) {
        event.preventDefault();
        this.focusModal();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!root.contains(active)) {
        event.preventDefault();
        first.focus({ preventScroll: true });
        return;
      }

      if (active === root) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    },

    clampGeometry(geometry = this.geometry) {
      return clampWindowGeometry(geometry);
    },

    updateGeometry(patch: any) {
      const next = this.clampGeometry({ ...this.geometry, ...patch });

      if (
        next.x !== this.geometry.x ||
        next.y !== this.geometry.y ||
        next.width !== this.geometry.width ||
        next.height !== this.geometry.height
      ) {
        this.geometry = next;
      }
    },

    onViewportResize() {
      if (this.maximized) {
        this.geometry = getMaximizedGeometry();
        return;
      }

      this.updateGeometry(this.geometry);
    },

    setupResizeObserver() {
      if (typeof ResizeObserver === "undefined") {
        return;
      }

      const root = this.getRootElement();

      if (!root) {
        return;
      }

      this.__resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];

        if (!entry) {
          return;
        }

        const rect = entry.target.getBoundingClientRect();

        if (!(rect.width > 0 && rect.height > 0)) {
          return;
        }

        const width = Math.round(rect.width);
        const height = Math.round(rect.height);

        if (width === this.geometry.width && height === this.geometry.height) {
          return;
        }

        // 不能在这个回调里同步写回尺寸：CSS resize 手柄会给出小数尺寸，
        // 写回整数宽高会在同一次观察循环里再次触发布局，Chromium 会反复报
        // "ResizeObserver loop completed with undelivered notifications"。
        // init/import.js 虽然已经过滤这条错误，但循环本身仍会拖慢窗口缩放，
        // 所以放到下一个任务里再写。
        this.scheduleSizeSync(width, height);
      });

      this.__resizeObserver.observe(root);
    },

    scheduleSizeSync(width: any, height: any) {
      this.__pendingSize = { width, height };

      if (this.__sizeSyncTimer) {
        return;
      }

      // 用 setTimeout 而不是 requestAnimationFrame：窗口最小化 / 被遮挡时
      // rAF 可能长时间不触发，尺寸就再也同步不回来了。
      this.__sizeSyncTimer = window.setTimeout(() => {
        this.__sizeSyncTimer = null;

        const pending = this.__pendingSize;
        this.__pendingSize = null;

        if (!pending) {
          return;
        }

        if (
          pending.width === this.geometry.width &&
          pending.height === this.geometry.height
        ) {
          return;
        }

        this.updateGeometry(pending);
      }, 0);
    },

    startDrag(event: any) {
      // 独立窗口铺满视口，拖动/缩放手柄没有意义，也避免写回游戏内几何信息。
      if (isStandaloneWindow() || this.maximized) {
        return;
      }

      // 拖动条上的关闭按钮不能触发拖动；第二根手指也不能接管当前拖动。
      if (
        event.button !== 0 ||
        (event.pointerType === "touch" && event.isPrimary === false) ||
        event.target.closest("button")
      ) {
        return;
      }

      event.preventDefault();

      this.__dragState = {
        startX: event.clientX,
        startY: event.clientY,
        originX: this.geometry.x,
        originY: this.geometry.y,
        pointerId: event.pointerId,
        pointer: { x: Number(event.clientX), y: Number(event.clientY) },
        moved: false,
      };

      // 捕获指针：拖出窗口后再松开也能收到 pointerup。
      // 部分环境不支持 capture，失败时仍靠 window 监听兜底。
      try {
        if (
          event.currentTarget &&
          typeof event.currentTarget.setPointerCapture === "function"
        ) {
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      } catch (error: any) {
        // ignore
      }

      window.addEventListener("pointermove", this.onDragMove);
      window.addEventListener("pointerup", this.stopDrag);
      window.addEventListener("pointercancel", this.stopDrag);
    },

    onDragMove(event: any) {
      if (!this.__dragState) {
        return;
      }

      if (
        this.__dragState.pointerId !== undefined &&
        event.pointerId !== undefined &&
        event.pointerId !== this.__dragState.pointerId
      ) {
        return;
      }

      // 丢失 pointerup 时 mouseup 后 buttons 会变成 0，主动结束拖动。
      if (event.pointerType !== "touch" && event.buttons === 0) {
        this.stopDrag();
        return;
      }

      this.__dragState.pointer = {
        x: Number(event.clientX),
        y: Number(event.clientY),
      };
      if (
        Math.hypot(
          event.clientX - this.__dragState.startX,
          event.clientY - this.__dragState.startY,
        ) >= 4
      ) {
        this.__dragState.moved = true;
      }
      this.updateGeometry({
        x: this.__dragState.originX + (event.clientX - this.__dragState.startX),
        y: this.__dragState.originY + (event.clientY - this.__dragState.startY),
      });
    },

    stopDrag(event?: any) {
      const state = this.__dragState;

      if (!state) {
        return;
      }

      if (
        event &&
        state.pointerId !== undefined &&
        event.pointerId !== undefined &&
        event.pointerId !== state.pointerId
      ) {
        return;
      }

      this.__dragState = null;
      window.removeEventListener("pointermove", this.onDragMove);
      window.removeEventListener("pointerup", this.stopDrag);
      window.removeEventListener("pointercancel", this.stopDrag);

      if (!state.moved || isStandaloneWindow()) {
        return;
      }

      const pointer =
        state.pointer ||
        (event && Number.isFinite(Number(event.clientX))
          ? { x: Number(event.clientX), y: Number(event.clientY) }
          : null);
      const zone = getSnapZone(pointer, getViewportSize());

      if (zone === "maximize") {
        this.__restoreGeometry = this.clampGeometry({
          ...this.geometry,
          x: state.originX,
          y: state.originY,
        });
        this.maximized = true;
        this.geometry = getMaximizedGeometry();
      } else if (zone) {
        this.geometry = getSnappedGeometry(zone);
      }
    },

    getPanelStateSnapshot() {
      const openedGroups = Array.isArray(this.openedGroups)
        ? [...this.openedGroups]
        : [];

      // 独立窗口不保存自己的全屏尺寸，否则会把游戏内窗口的位置/大小覆盖掉。
      if (isStandaloneWindow()) {
        return {
          geometry: this.__savedGeometry || getDefaultGeometry(),
          openedGroups,
        };
      }

      // 最大化是暂时状态：下次打开仍按最大化前的窗口大小恢复。
      if (this.maximized) {
        return {
          geometry: this.clampGeometry(this.__restoreGeometry || this.geometry),
          openedGroups,
        };
      }

      return { geometry: this.geometry, openedGroups };
    },

    applyPanelState(state: any) {
      if (!state || typeof state !== "object") {
        return;
      }

      if (state.geometry && !isPreviewWindow()) {
        const geometry = this.clampGeometry(state.geometry);
        this.__savedGeometry = geometry;

        if (!isStandaloneWindow()) {
          this.maximized = false;
          this.__restoreGeometry = null;
          this.geometry = geometry;
        }
      }

      this.applyOpenedGroups(state.openedGroups);
    },

    // 展开状态只接受已知分组 id，兼容旧版本 / 手改坏的 panel-state.json。
    applyOpenedGroups(value: any) {
      if (!Array.isArray(value)) {
        return;
      }

      const known = new Set(this.groupIds());
      const next = value.filter(
        (id) => typeof id === "string" && known.has(id),
      );

      this.openedGroups = [...new Set(next)];
    },

    groupIds() {
      return this.navTreeItems
        .filter((item: any) => Array.isArray(item.children) && item.id)
        .map((item: any) => item.id);
    },

    groupIdOf(componentName: any) {
      if (!componentName) {
        return null;
      }

      for (const item of this.navTreeItems) {
        if (!Array.isArray(item.children)) {
          continue;
        }

        if (
          item.children.some((child: any) => child.component === componentName)
        ) {
          return item.id || null;
        }
      }

      return null;
    },

    ensureActiveGroupOpen(componentName: any) {
      const groupId = this.groupIdOf(componentName);

      if (!groupId) {
        return;
      }

      if (!Array.isArray(this.openedGroups)) {
        this.openedGroups = [];
      }

      if (this.openedGroups.includes(groupId)) {
        return;
      }

      this.openedGroups = [...this.openedGroups, groupId];
    },

    onNavItemClick(item: any) {
      this.closeDrawer();
      this.$emit("update:modelValue", item.component);
    },

    iterateLeaf(node: any, leafFunc: any) {
      if (Array.isArray(node)) {
        for (const item of node) {
          this.iterateLeaf(item, leafFunc);
        }
      } else if (Object.hasOwnProperty.call(node, "children")) {
        this.iterateLeaf(node.children, leafFunc);
      } else {
        leafFunc(node);
      }
    },
  },
});
</script>
