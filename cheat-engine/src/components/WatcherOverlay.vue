<template>
  <v-card
    v-if="visible"
    class="cheat-watcher-overlay"
    :class="{
      'cheat-watcher-overlay--interactive': settings.interactive,
      'cheat-watcher-overlay--collapsed': settings.collapsed,
    }"
    :style="overlayStyle"
    flat
  >
    <div
      class="cheat-watcher-overlay__bar"
      role="button"
      tabindex="0"
      :title="t('watch.overlayDragHint')"
      :aria-label="t('watch.overlayDragHint')"
      @pointerdown="startDrag"
      @keydown.stop="onHandleKey"
      @dblclick.stop="openPanel()"
    >
      <v-icon size="x-small">mdi-drag</v-icon>
      <span class="cheat-watcher-overlay__title">{{
        t("watch.overlayTitle")
      }}</span>
      <v-spacer></v-spacer>
      <v-btn
        icon
        size="x-small"
        variant="text"
        :title="
          settings.collapsed
            ? t('watch.overlayExpand')
            : t('watch.overlayCollapse')
        "
        :aria-label="
          settings.collapsed
            ? t('watch.overlayExpand')
            : t('watch.overlayCollapse')
        "
        @click.stop="toggleCollapsed"
      >
        <v-icon size="small">{{
          settings.collapsed ? "mdi-chevron-down" : "mdi-chevron-up"
        }}</v-icon>
      </v-btn>
      <v-btn
        icon
        size="x-small"
        variant="text"
        :title="t('watch.overlayOpenPanel')"
        :aria-label="t('watch.overlayOpenPanel')"
        @click.stop="openPanel()"
      >
        <v-icon size="small">mdi-open-in-new</v-icon>
      </v-btn>
    </div>
    <div v-if="!settings.collapsed" class="cheat-watcher-overlay__rows">
      <button
        v-for="row in rows"
        :key="row.key"
        type="button"
        class="cheat-watcher-overlay__row"
        :title="t('watch.overlayOpenPanel')"
        @click.stop="openPanel(row)"
        @pointerdown.stop
      >
        <span class="cheat-watcher-overlay__name" :title="row.name">{{
          row.name
        }}</span>
        <span class="cheat-watcher-overlay__value" :title="row.valueText">{{
          row.valueText
        }}</span>
      </button>
    </div>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import { snapOverlayPosition } from "../js/OverlaySnap.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { t } from "../js/strings.js";
import {
  WatchService,
  readWatchRows,
  resolveGameWindow,
  subscribeWatchOverlay,
} from "../js/WatchService.js";
import type { WatchOverlaySettings, WatchRow } from "../js/WatchService.js";

// 浮层不保存原始游戏值（对象变量 / 全局变量可能是游戏对象），只保留
// 显示需要的字段，避免 Game_* 对象被 Vue 深度代理。
type WatchOverlayRow = Pick<
  WatchRow,
  "key" | "type" | "id" | "field" | "path" | "name" | "valueText"
>;

const REFRESH_MS = 500;
const DRAG_STEP = 16;

export default defineComponent({
  name: "WatcherOverlay",

  props: {
    hideWhileModal: {
      type: Boolean,
      default: false,
    },
  },

  data() {
    return {
      settings: WatchService.readOverlaySettings() as WatchOverlaySettings,
      rows: [] as WatchOverlayRow[],
      timer: null as PollingTimerHandle,
      unsubscribe: null as (() => void) | null,
      lastSnapshot: "",
      dragPosition: null as { x: number; y: number } | null,
      dragCleanup: null as (() => void) | null,
    };
  },

  computed: {
    visible(): boolean {
      return (
        this.settings.enabled && !this.hideWhileModal && this.rows.length > 0
      );
    },

    overlayStyle(): Record<string, string> {
      const settings = this.settings;
      const style: Record<string, string> = {
        opacity: String(settings.opacity),
      };
      const position = this.dragPosition;
      const hasPosition =
        position ||
        (Number.isFinite(settings.x) && Number.isFinite(settings.y));

      if (hasPosition) {
        style.left = (position ? position.x : Number(settings.x)) + "px";
        style.top = (position ? position.y : Number(settings.y)) + "px";
      } else {
        style.left = "8px";
        style.top = "8px";
      }

      return style;
    },
  },

  created() {
    this.unsubscribe = subscribeWatchOverlay((settings) => {
      this.settings = settings;
      this.refresh();
    });
    this.refresh();
  },

  mounted() {
    this.startTimer();
  },

  deactivated() {
    this.stopTimer();
  },

  activated() {
    this.refresh();
    this.startTimer();
  },

  beforeUnmount() {
    this.stopDrag();
    this.stopTimer();

    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  },

  methods: {
    t,

    startTimer() {
      if (this.timer) {
        return;
      }

      this.timer = new PollingTimer(() => this.refresh(), REFRESH_MS);
      this.timer.start();
    },

    stopTimer() {
      this.timer = stopPollingTimer(this.timer);
    },

    refresh() {
      if (!this.settings.enabled) {
        if (this.rows.length > 0) {
          this.rows = [];
          this.lastSnapshot = "";
        }
        return;
      }

      const next = readWatchRows(resolveGameWindow());
      const snapshot = next
        .map((row) => `${row.key}=${row.name}=${row.valueText}`)
        .join("\u0000");

      // 值没变时保留原数组，避免每 500ms 触发整段浮层重渲染。
      if (snapshot === this.lastSnapshot) {
        return;
      }

      this.lastSnapshot = snapshot;
      this.rows = next.map((row) => ({
        key: row.key,
        type: row.type,
        id: row.id,
        field: row.field,
        path: row.path,
        name: row.name,
        valueText: row.valueText,
      }));
    },

    openPanel(row?: WatchOverlayRow) {
      GeneralCheat.openCheatModal(
        "watcher-panel",
        row ? { focusKey: row.key } : null,
      );
    },

    toggleCollapsed() {
      this.settings = WatchService.writeOverlaySettings({
        collapsed: !this.settings.collapsed,
      });
    },

    clampPosition(x: number, y: number): { x: number; y: number } {
      const root = this.$el as any;
      const rect =
        root && typeof root.getBoundingClientRect === "function"
          ? root.getBoundingClientRect()
          : { width: 260, height: 120 };

      if (typeof window === "undefined" || !window) {
        return { x: Math.max(0, x), y: Math.max(0, y) };
      }

      return {
        x: Math.max(
          0,
          Math.min(Math.max(0, window.innerWidth - rect.width), x),
        ),
        y: Math.max(
          0,
          Math.min(Math.max(0, window.innerHeight - rect.height), y),
        ),
      };
    },

    startDrag(event: any) {
      if (!event || (event.button !== undefined && event.button !== 0)) {
        return;
      }

      const target = event.target as any;

      if (
        target &&
        typeof target.closest === "function" &&
        target.closest(".v-btn")
      ) {
        return;
      }

      if (this.dragCleanup) {
        return;
      }

      const pointerId =
        event.pointerId === undefined ? undefined : Number(event.pointerId);
      const samePointer = (candidate: any) =>
        pointerId === undefined ||
        !candidate ||
        candidate.pointerId === undefined ||
        Number(candidate.pointerId) === pointerId;
      const root = this.$el as any;

      if (!root || typeof root.getBoundingClientRect !== "function") {
        return;
      }

      const rect = root.getBoundingClientRect();
      const startX = Number(event.clientX) || 0;
      const startY = Number(event.clientY) || 0;
      const startLeft = rect.left;
      const startTop = rect.top;

      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }

      this.stopDrag();
      this.dragPosition = { x: startLeft, y: startTop };

      const move = (moveEvent: any) => {
        if (!samePointer(moveEvent)) {
          return;
        }

        this.dragPosition = this.clampPosition(
          startLeft + (Number(moveEvent.clientX) || 0) - startX,
          startTop + (Number(moveEvent.clientY) || 0) - startY,
        );
      };

      const finish = (finishEvent: any) => {
        if (!samePointer(finishEvent)) {
          return;
        }

        const raw = this.dragPosition;
        this.stopDrag();

        if (raw) {
          const rect =
            root && typeof root.getBoundingClientRect === "function"
              ? root.getBoundingClientRect()
              : { width: 260, height: 120 };
          const position =
            typeof window !== "undefined" && window
              ? snapOverlayPosition(raw.x, raw.y, rect, {
                  width: window.innerWidth,
                  height: window.innerHeight,
                })
              : raw;
          this.settings = WatchService.writeOverlaySettings({
            x: position.x,
            y: position.y,
          });
        }
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);

      this.dragCleanup = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
      };
    },

    stopDrag() {
      if (this.dragCleanup) {
        this.dragCleanup();
        this.dragCleanup = null;
      }

      this.dragPosition = null;
    },

    onHandleKey(event: any) {
      const key = event && event.key;
      const step = event && event.shiftKey ? DRAG_STEP * 4 : DRAG_STEP;
      const root = this.$el as any;
      const rect =
        root && typeof root.getBoundingClientRect === "function"
          ? root.getBoundingClientRect()
          : { left: 8, top: 8 };
      const currentX = Number.isFinite(this.settings.x)
        ? Number(this.settings.x)
        : rect.left;
      const currentY = Number.isFinite(this.settings.y)
        ? Number(this.settings.y)
        : rect.top;
      let x = currentX;
      let y = currentY;

      if (key === "ArrowLeft") {
        x -= step;
      } else if (key === "ArrowRight") {
        x += step;
      } else if (key === "ArrowUp") {
        y -= step;
      } else if (key === "ArrowDown") {
        y += step;
      } else {
        return;
      }

      event.preventDefault();

      const next = this.clampPosition(x, y);
      this.settings = WatchService.writeOverlaySettings({
        x: next.x,
        y: next.y,
      });
    },
  },
});
</script>
