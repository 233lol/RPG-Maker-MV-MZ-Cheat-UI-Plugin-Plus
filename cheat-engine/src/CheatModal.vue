<template>
  <v-card
    ref="cardRoot"
    class="z-index-cheat-0 cheat-window d-flex flex-column"
    :class="{ 'cheat-window-idle-fade': fadeActive }"
    tabindex="-1"
    role="dialog"
    aria-modal="true"
    :aria-label="t('common.cheatWindow')"
    :style="cardStyle"
  >
    <div class="cheat-window-drag" @pointerdown="startDrag">
      <v-icon size="small" aria-hidden="true">mdi-drag</v-icon>
      <span class="cheat-window-title">{{ t("common.cheatWindow") }}</span>
      <v-spacer></v-spacer>
      <v-btn
        icon
        size="x-small"
        variant="text"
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
        :title="
          sidebarVisible
            ? t('appearance.hideSidebar')
            : t('appearance.showSidebar')
        "
        :aria-label="
          sidebarVisible
            ? t('appearance.hideSidebar')
            : t('appearance.showSidebar')
        "
        @click="toggleSidebar"
      >
        <v-icon size="small" aria-hidden="true">{{
          sidebarVisible ? "mdi-menu-open" : "mdi-menu"
        }}</v-icon>
      </v-btn>
      <v-btn
        v-if="sidebarVisible"
        icon
        size="x-small"
        variant="text"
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
        icon
        size="x-small"
        variant="text"
        :title="t('common.close')"
        :aria-label="t('common.close')"
        @click="$emit('close')"
      >
        <v-icon size="small" aria-hidden="true">mdi-close</v-icon>
      </v-btn>
    </div>
    <template v-if="!standaloneWindow">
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
        v-if="sidebarVisible"
        :style="'width: ' + navWidth + 'px;'"
        class="cheat-nav-shell fill-height d-inline overflow-y-auto hide-scrollbar"
      >
        <v-list
          density="compact"
          nav
          class="text-body-small cheat-nav"
          :class="{ 'cheat-nav--collapsed': navCollapsed }"
          v-model:opened="openedGroups"
        >
          <template
            v-for="item in navTreeItems"
            :key="item.id || item.component"
          >
            <v-list-group v-if="item.children" :value="item.id">
              <template v-slot:activator="{ props }">
                <v-list-item
                  v-bind="props"
                  :prepend-icon="item.icon"
                  :title="item.name"
                  density="compact"
                  class="cheat-nav-group"
                ></v-list-item>
              </template>
              <v-list-item
                v-for="child in item.children"
                :key="child.name"
                :prepend-icon="child.icon"
                :title="child.name"
                :active="modelValue === child.component"
                :aria-current="
                  modelValue === child.component ? 'page' : undefined
                "
                density="compact"
                class="pl-4"
                @click="onNavItemClick(child)"
              ></v-list-item>
            </v-list-group>
            <v-list-item
              v-else
              :prepend-icon="item.icon"
              :title="item.name"
              :active="modelValue === item.component"
              :aria-current="modelValue === item.component ? 'page' : undefined"
              density="compact"
              @click="onNavItemClick(item)"
            ></v-list-item>
          </template>
        </v-list>
      </div>
      <div
        :style="
          'width: ' +
          (sidebarVisible ? 'calc(100% - ' + navWidth + 'px)' : '100%') +
          ';'
        "
        class="cheat-panel-scroll fill-height d-inline overflow-y-auto hide-scrollbar"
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
import { t } from "./js/strings.js";
import {
  getAppearance,
  setAppearance,
  subscribeAppearance,
} from "./js/Appearance.js";
import {
  clampGeometry as clampWindowGeometry,
  getDefaultGeometry,
} from "./js/CheatWindowGeometry.js";
import { panelStateMixin } from "./js/PanelState.js";
import PanelErrorBoundary from "./components/PanelErrorBoundary.vue";
import { buildNavTreeItems } from "./js/nav-items.js";

// 面板按需加载：启动时只解析窗口骨架、导航和当前面板，避免把全部面板
// （以及它们依赖的地图 / 存档 / 事件分析模块）都塞进首屏模块图。
const asyncPanel = (loader: () => Promise<any>) => defineAsyncComponent(loader);

const DATABASE_EDITOR_KINDS: Record<string, string> = {
  "enemy-database-panel": "enemy",
  "skill-database-panel": "skill",
  "class-database-panel": "class",
};

// 「角色」和「等级/属性」共用同一个编辑器组件：前者遍历数据库里的全部角色，
// 后者只看队伍成员。分开注册让两个导航项各自拥有独立的面板状态和 keep-alive
// 缓存，同时不需要复制整套编辑逻辑。
const PANEL_COMPONENT_ALIASES: Record<
  string,
  { component: string; props?: Record<string, unknown> }
> = {
  "actor-setting-panel": {
    component: "StatsSettingPanel",
    props: { scope: "all" },
  },
};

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

export default defineComponent({
  name: "CheatModal",

  components: {
    PanelErrorBoundary,
    GeneralPanel: asyncPanel(() => import("./panels/GeneralPanel.vue")),
    GameSystemPanel: asyncPanel(() => import("./panels/GameSystemPanel.vue")),
    HealthSettingPanel: asyncPanel(
      () => import("./panels/HealthSettingPanel.vue"),
    ),
    StatsSettingPanel: asyncPanel(
      () => import("./panels/StatsSettingPanel.vue"),
    ),
    PartyPanel: asyncPanel(() => import("./panels/PartyPanel.vue")),
    ItemSettingPanel: asyncPanel(() => import("./panels/ItemSettingPanel.js")),
    WeaponSettingPanel: asyncPanel(
      () => import("./panels/WeaponSettingPanel.js"),
    ),
    ArmorSettingPanel: asyncPanel(
      () => import("./panels/ArmorSettingPanel.js"),
    ),
    SkillSettingPanel: asyncPanel(
      () => import("./panels/SkillSettingPanel.vue"),
    ),
    TroopPanel: asyncPanel(() => import("./panels/TroopPanel.vue")),
    VariableSettingPanel: asyncPanel(
      () => import("./panels/VariableSettingPanel.vue"),
    ),
    GlobalVariablePanel: asyncPanel(
      () => import("./panels/GlobalVariablePanel.vue"),
    ),
    SwitchSettingPanel: asyncPanel(
      () => import("./panels/SwitchSettingPanel.vue"),
    ),
    SaveRecallPanel: asyncPanel(() => import("./panels/SaveRecallPanel.vue")),
    SaveSlotPanel: asyncPanel(() => import("./panels/SaveSlotPanel.vue")),
    SaveBackupPanel: asyncPanel(() => import("./panels/SaveBackupPanel.vue")),
    SnapshotPanel: asyncPanel(() => import("./panels/SnapshotPanel.vue")),
    TeleportPanel: asyncPanel(() => import("./panels/TeleportPanel.vue")),
    MapEventPanel: asyncPanel(() => import("./panels/MapEventPanel.vue")),
    MessageLogPanel: asyncPanel(() => import("./panels/MessageLogPanel.vue")),
    EventAnalyzerPanel: asyncPanel(
      () => import("./panels/EventAnalyzerPanel.vue"),
    ),
    DatabaseEditorPanel: asyncPanel(
      () => import("./panels/DatabaseEditorPanel.vue"),
    ),
    WatcherPanel: asyncPanel(() => import("./panels/WatcherPanel.vue")),
    UtilityPanel: asyncPanel(() => import("./panels/UtilityPanel.vue")),
    GameOptionsPanel: asyncPanel(() => import("./panels/GameOptionsPanel.vue")),
    AppearancePanel: asyncPanel(() => import("./panels/AppearancePanel.vue")),
    ShortcutPanel: asyncPanel(() => import("./panels/ShortcutPanel.vue")),
    AboutPanel: asyncPanel(() => import("./panels/AboutPanel.vue")),
  },

  emits: ["update:modelValue", "close", "open-feature-finder"],

  mixins: [panelStateMixin],

  props: {
    modelValue: {
      type: String,
    },
    panelProps: {
      type: Object,
      default: () => ({}),
    },
  },

  data() {
    return {
      geometry: getInitialGeometry(),
      resizeDirections: ["n", "s", "e", "w", "ne", "nw", "se", "sw"],
      // 默认展开「物品」分组；分组用稳定 id（不是本地化名称），
      // 语言切换后展开状态不会对不上。
      openedGroups: ["items"],
      sidebarVisible: getAppearance().sidebarVisible,
      navCollapsed: getAppearance().navCollapsed,
      fadeWhenIdle: getAppearance().fadeWhenIdle,
    };
  },

  created() {
    (this as any).__unsubscribeAppearance = subscribeAppearance(
      (appearance: any) => {
        this.sidebarVisible = appearance.sidebarVisible !== false;
        this.navCollapsed = appearance.navCollapsed === true;
        this.fadeWhenIdle = appearance.fadeWhenIdle !== false;
      },
    );

    window.addEventListener("cheat-window-resize", this.onExternalWindowResize);
  },

  watch: {
    modelValue: {
      handler(name) {
        this.ensureActiveGroupOpen(name);
      },
    },
  },

  computed: {
    panelStateId() {
      return "cheat-window";
    },

    navTreeItems() {
      return buildNavTreeItems();
    },

    navWidth(): number {
      return this.navCollapsed ? 56 : 160;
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

      return {
        left: `${this.geometry.x}px`,
        top: `${this.geometry.y}px`,
        width: `${this.geometry.width}px`,
        height: `${this.geometry.height}px`,
      };
    },

    componentNameToNavItem() {
      const ret = {};
      this.iterateLeaf(this.navTreeItems, (item) => {
        ret[item.component] = item;
      });
      return ret;
    },

    activePanelComponent() {
      const alias = PANEL_COMPONENT_ALIASES[this.modelValue];

      if (alias) {
        return alias.component;
      }

      return DATABASE_EDITOR_KINDS[this.modelValue]
        ? "DatabaseEditorPanel"
        : this.modelValue;
    },

    activePanelProps() {
      const kind = DATABASE_EDITOR_KINDS[this.modelValue];
      const alias = PANEL_COMPONENT_ALIASES[this.modelValue];

      return {
        ...(alias?.props || {}),
        ...(this.panelProps && typeof this.panelProps === "object"
          ? this.panelProps
          : {}),
        ...(kind ? { kind } : {}),
      };
    },

    fadeActive() {
      return this.fadeWhenIdle && !isStandaloneWindow() && !isPreviewWindow();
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
    this.focusModal();

    // 面板状态（含展开分组）在 mixin 的 mounted 里恢复，这里再保证
    // 当前面板所在分组是展开的，否则从「设置」子面板恢复时会看不到高亮项。
    this.ensureActiveGroupOpen(this.modelValue);
  },

  beforeUnmount() {
    this.stopDrag();
    this.stopResize();

    if ((this as any).__unsubscribeAppearance) {
      (this as any).__unsubscribeAppearance();
      (this as any).__unsubscribeAppearance = null;
    }

    window.removeEventListener(
      "cheat-window-resize",
      this.onExternalWindowResize,
    );

    if ((this as any).__sizeSyncTimer) {
      window.clearTimeout((this as any).__sizeSyncTimer);
      (this as any).__sizeSyncTimer = null;
    }
    (this as any).__pendingSize = null;

    if ((this as any).__resizeObserver) {
      (this as any).__resizeObserver.disconnect();
      (this as any).__resizeObserver = null;
    }

    window.removeEventListener("resize", this.onViewportResize);
  },

  methods: {
    t,

    toggleSidebar() {
      setAppearance({ sidebarVisible: !this.sidebarVisible });
      this.sidebarVisible = getAppearance().sidebarVisible;
    },

    toggleNavCollapsed() {
      setAppearance({ navCollapsed: !this.navCollapsed });
      this.navCollapsed = getAppearance().navCollapsed;
    },

    startResize(event: PointerEvent, direction: string) {
      if (isStandaloneWindow() || event.button !== 0) {
        return;
      }

      (this as any).__resizeState = {
        direction,
        startX: event.clientX,
        startY: event.clientY,
        origin: { ...this.geometry },
      };

      window.addEventListener("pointermove", this.onResizeMove);
      window.addEventListener("pointerup", this.stopResize, { once: true });
      window.addEventListener("pointercancel", this.stopResize, {
        once: true,
      });
    },

    onResizeMove(event: PointerEvent) {
      const state = (this as any).__resizeState;

      if (!state) {
        return;
      }

      if (event.buttons === 0) {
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

    stopResize() {
      if (!(this as any).__resizeState) {
        return;
      }

      (this as any).__resizeState = null;
      window.removeEventListener("pointermove", this.onResizeMove);
      window.removeEventListener("pointerup", this.stopResize);
      window.removeEventListener("pointercancel", this.stopResize);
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

    trapFocus(event) {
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

    updateGeometry(patch) {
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

      (this as any).__resizeObserver = new ResizeObserver((entries) => {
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

      (this as any).__resizeObserver.observe(root);
    },

    scheduleSizeSync(width, height) {
      (this as any).__pendingSize = { width, height };

      if ((this as any).__sizeSyncTimer) {
        return;
      }

      // 用 setTimeout 而不是 requestAnimationFrame：窗口最小化 / 被遮挡时
      // rAF 可能长时间不触发，尺寸就再也同步不回来了。
      (this as any).__sizeSyncTimer = window.setTimeout(() => {
        (this as any).__sizeSyncTimer = null;

        const pending = (this as any).__pendingSize;
        (this as any).__pendingSize = null;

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

    startDrag(event) {
      // 独立窗口铺满视口，拖动/缩放手柄没有意义，也避免写回游戏内几何信息。
      if (isStandaloneWindow()) {
        return;
      }

      // 拖动条上的关闭按钮不能触发拖动
      if (event.button !== 0 || event.target.closest("button")) {
        return;
      }

      event.preventDefault();

      (this as any).__dragState = {
        startX: event.clientX,
        startY: event.clientY,
        originX: this.geometry.x,
        originY: this.geometry.y,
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
      window.addEventListener("pointerup", this.stopDrag, { once: true });
      window.addEventListener("pointercancel", this.stopDrag, { once: true });
    },

    onDragMove(event) {
      if (!(this as any).__dragState) {
        return;
      }

      // 丢失 pointerup 时 mouseup 后 buttons 会变成 0，主动结束拖动。
      if (event.buttons === 0) {
        this.stopDrag();
        return;
      }

      this.updateGeometry({
        x:
          (this as any).__dragState.originX +
          (event.clientX - (this as any).__dragState.startX),
        y:
          (this as any).__dragState.originY +
          (event.clientY - (this as any).__dragState.startY),
      });
    },

    stopDrag() {
      (this as any).__dragState = null;
      window.removeEventListener("pointermove", this.onDragMove);
      window.removeEventListener("pointerup", this.stopDrag);
      window.removeEventListener("pointercancel", this.stopDrag);
    },

    getPanelStateSnapshot() {
      const openedGroups = Array.isArray(this.openedGroups)
        ? [...this.openedGroups]
        : [];

      // 独立窗口不保存自己的全屏尺寸，否则会把游戏内窗口的位置/大小覆盖掉。
      if (isStandaloneWindow()) {
        return {
          geometry: (this as any).__savedGeometry || getDefaultGeometry(),
          openedGroups,
        };
      }

      return { geometry: this.geometry, openedGroups };
    },

    applyPanelState(state) {
      if (!state || typeof state !== "object") {
        return;
      }

      if (state.geometry && !isPreviewWindow()) {
        const geometry = this.clampGeometry(state.geometry);
        (this as any).__savedGeometry = geometry;

        if (!isStandaloneWindow()) {
          this.geometry = geometry;
        }
      }

      this.applyOpenedGroups(state.openedGroups);
    },

    // 展开状态只接受已知分组 id，兼容旧版本 / 手改坏的 panel-state.json。
    applyOpenedGroups(value) {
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
        .filter((item) => Array.isArray(item.children) && item.id)
        .map((item) => item.id);
    },

    groupIdOf(componentName) {
      if (!componentName) {
        return null;
      }

      for (const item of this.navTreeItems) {
        if (!Array.isArray(item.children)) {
          continue;
        }

        if (item.children.some((child) => child.component === componentName)) {
          return item.id || null;
        }
      }

      return null;
    },

    ensureActiveGroupOpen(componentName) {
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

    onNavItemClick(item) {
      this.$emit("update:modelValue", item.component);
    },

    iterateLeaf(node, leafFunc) {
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
