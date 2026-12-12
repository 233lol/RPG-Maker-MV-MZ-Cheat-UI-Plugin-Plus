<template>
  <v-card
    v-if="visible"
    class="cheat-watcher-overlay"
    :style="overlayStyle"
    flat
  >
    <div class="cheat-watcher-overlay__title">
      {{ t("watch.overlayTitle") }}
    </div>
    <div v-for="row in rows" :key="row.key" class="cheat-watcher-overlay__row">
      <span class="cheat-watcher-overlay__name" :title="row.name">{{
        row.name
      }}</span>
      <span class="cheat-watcher-overlay__value" :title="row.valueText">{{
        row.valueText
      }}</span>
    </div>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";
import {
  WatchService,
  readWatchRows,
  resolveGameWindow,
  subscribeWatchOverlay,
} from "../js/WatchService.js";
import type { WatchOverlaySettings } from "../js/WatchService.js";

interface WatchOverlayRow {
  key: string;
  name: string;
  valueText: string;
}

const REFRESH_MS = 500;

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
      timer: null as ReturnType<typeof setInterval> | null,
      unsubscribe: null as (() => void) | null,
      lastSnapshot: "",
    };
  },

  computed: {
    visible(): boolean {
      return (
        this.settings.enabled && !this.hideWhileModal && this.rows.length > 0
      );
    },

    overlayStyle(): Record<string, string> {
      return { opacity: String(this.settings.opacity) };
    },
  },

  created() {
    this.unsubscribe = subscribeWatchOverlay((settings) => {
      this.settings = settings;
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

      this.timer = setInterval(() => this.refresh(), REFRESH_MS);
    },

    stopTimer() {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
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
        .map((row) => `${row.key}=${row.valueText}`)
        .join("\u0000");

      // 值没变时保留原数组，避免每 500ms 触发整段浮层重渲染。
      if (snapshot === this.lastSnapshot) {
        return;
      }

      this.lastSnapshot = snapshot;
      this.rows = next;
    },
  },
});
</script>
