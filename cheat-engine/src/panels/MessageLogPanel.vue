<template>
  <v-card class="panel-root ma-0 pa-0 message-log" flat>
    <panel-header
      :title="t('messageLog.title')"
      icon="mdi-message-text-outline"
      :subtitle="t('messageLog.meta', { count: rows.length })"
    >
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('messageLog.refresh')"
          :aria-label="t('messageLog.refresh')"
          @click="refresh"
        >
          <v-icon size="small">mdi-refresh</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('messageLog.export')"
          :aria-label="t('messageLog.export')"
          @click="exportLog"
        >
          <v-icon size="small">mdi-download</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          color="error"
          :title="t('messageLog.clear')"
          :aria-label="t('messageLog.clear')"
          @click="confirmClear = true"
        >
          <v-icon size="small">mdi-delete-outline</v-icon>
        </v-btn>
      </template>
    </panel-header>

    <div class="cheat-toolbar message-log__toolbar">
      <search-field
        v-model="search"
        class="flex-grow-1 message-log__search"
        :label="t('messageLog.search')"
        clearable
      >
      </search-field>
      <v-select
        v-model="preferences.fontMode"
        :items="fontModes"
        item-title="title"
        item-value="value"
        :label="t('messageLog.logFont')"
        hide-details
        class="message-log__size-mode"
        @update:model-value="onFontModeChange"
      >
      </v-select>
      <v-select
        v-model="preferences.sizeMode"
        :items="sizeModes"
        item-title="title"
        item-value="value"
        :label="t('messageLog.textSize')"
        hide-details
        class="message-log__size-mode"
        @update:model-value="onSizeModeChange"
      >
      </v-select>
      <v-text-field
        v-if="preferences.sizeMode === 'custom'"
        v-model.number="preferences.fontSize"
        type="number"
        min="12"
        max="40"
        step="1"
        :label="t('messageLog.customSize')"
        hide-details
        class="message-log__font-size"
        @keydown.stop
        @change="savePreferences()"
      >
      </v-text-field>
      <v-btn
        icon
        size="small"
        variant="text"
        :title="t('messageLog.resetDisplay')"
        :aria-label="t('messageLog.resetDisplay')"
        @click="resetDisplay"
      >
        <v-icon size="small">mdi-restore</v-icon>
      </v-btn>
    </div>

    <section-card
      :title="t('common.sectionOptions')"
      icon="mdi-content-save-cog-outline"
    >
      <div class="d-flex align-center flex-wrap ga-3">
        <v-checkbox
          v-model="preferences.persist"
          :label="t('messageLog.persist')"
          density="compact"
          hide-details
          class="message-log__switch"
          @update:model-value="onPersistChange"
        >
        </v-checkbox>
        <v-text-field
          v-model.number="preferences.retention"
          type="number"
          :min="retentionMin"
          :max="retentionMax"
          :label="t('messageLog.retention')"
          hide-details
          class="message-log__retention"
          @keydown.stop
          @change="savePreferences()"
        >
        </v-text-field>
        <v-checkbox
          v-model="preferences.clearOnLoad"
          :label="t('messageLog.clearOnLoad')"
          density="compact"
          hide-details
          class="message-log__switch"
          @update:model-value="onClearOnLoadChange"
        >
        </v-checkbox>
        <span class="text-caption text-medium-emphasis">{{
          t("messageLog.persistHint")
        }}</span>
      </div>
    </section-card>

    <v-alert v-if="error" type="error" density="compact" class="mb-2">{{
      error
    }}</v-alert>

    <div
      v-if="rows.length === 0"
      class="message-log__history"
      ref="history"
      @scroll="onHistoryScroll"
    >
      <empty-hint :text="t('messageLog.empty')" icon="mdi-message-off-outline">
      </empty-hint>
    </div>
    <v-virtual-scroll
      v-else
      ref="history"
      class="message-log__history"
      :items="displayRows"
      item-key="id"
      item-height="72"
      @scroll="onHistoryScroll"
    >
      <template #default="{ item: row }">
        <div class="message-log__row">
          <message-portrait
            v-if="row.faceName || row.speaker || row.pictureName"
            :face-name="row.faceName"
            :face-index="row.faceIndex"
            :speaker="row.speaker"
            :picture-name="row.pictureName"
          >
          </message-portrait>
          <div class="message-log__body">
            <div class="text-caption text-medium-emphasis">
              {{ row.lineText }}
            </div>
            <div
              v-if="row.type === 'choice'"
              class="text-caption text-medium-emphasis"
            >
              {{ t("messageLog.choice") }}
            </div>
            <div class="message-log__copy" :style="row.style">
              <div
                v-if="row.speaker"
                class="font-weight-bold message-log__speaker"
                :title="row.speaker"
              >
                <message-text-content
                  :text="row.speakerDisplay || row.speaker"
                ></message-text-content>
              </div>
              <div v-else class="text-caption text-medium-emphasis">
                {{
                  row.type === "message" ? t("messageLog.narration") : row.type
                }}
              </div>
              <message-text-content :text="row.text"></message-text-content>
            </div>
          </div>
        </div>
      </template>
    </v-virtual-scroll>

    <v-dialog v-model="confirmClear" max-width="380">
      <v-card>
        <v-card-title class="text-title-medium">{{
          t("messageLog.clearConfirmTitle")
        }}</v-card-title>
        <v-card-text>{{ t("messageLog.clearConfirmText") }}</v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="confirmClear = false">{{
            t("common.cancel")
          }}</v-btn>
          <v-btn color="error" variant="text" @click="clearLog">{{
            t("messageLog.clear")
          }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import type { MessageLogPreferences } from "../js/message/MessageLogPreferences.js";
import SearchField from "../components/SearchField.vue";
import MessagePortrait from "../components/MessagePortrait.vue";
import MessageTextContent from "../components/MessageTextContent.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import EmptyHint from "../components/EmptyHint.vue";
import { downloadText } from "../js/FileTransfer.js";
import { formatDateTime, t } from "../js/strings.js";
import {
  MESSAGE_LOG_DEFAULTS,
  MESSAGE_LOG_RETENTION_MAX,
  MESSAGE_LOG_RETENTION_MIN,
  messageLogStyle,
  readMessageLogPreferences,
  readMessageLogPreferencesFresh,
  writeMessageLogPreferences,
} from "../js/message/MessageLogPreferences.js";
import {
  isNearBottom,
  readMessageLogViewState,
  recordMessageLogScroll,
  resolveMessageLogScrollTop,
  writeMessageLogViewState,
} from "../js/message/MessageLogScroll.js";
import { getMessageHistory } from "../js/message/MessageLogRuntime.js";
import { getRelativeTimeText } from "../js/message/RelativeTime.js";
import { subscribeSettingsChanged } from "../js/CrossWindowState.js";

interface MessageLogData {
  search: string;
  rows: any[];
  error: string;
  confirmClear: boolean;
  preferences: MessageLogPreferences;
  followLatest: boolean;
  retentionMin: number;
  retentionMax: number;
}

interface MessageLogPrivate {
  _pendingScroll: boolean;
  _lastScrollTop: number;
  _applyingScroll: boolean;
  _newestId: any;
  _lastVersion: number | null;
  _lastSearch: string;
  _timer: PollingTimerHandle;
  _unsubscribeSettings: (() => void) | null;
}

export default defineComponent({
  name: "MessageLogPanel",

  components: {
    EmptyHint,
    MessagePortrait,
    MessageTextContent,
    PanelHeader,
    SearchField,
    SectionCard,
  },

  data(): MessageLogData & Partial<MessageLogPrivate> {
    return {
      search: "",
      rows: [] as any[],
      error: "",
      confirmClear: false,
      preferences: readMessageLogPreferences(),
      followLatest: true,
      retentionMin: MESSAGE_LOG_RETENTION_MIN,
      retentionMax: MESSAGE_LOG_RETENTION_MAX,
    };
  },

  created() {
    this._lastVersion = null;
    this._lastSearch = "";
    this._unsubscribeSettings = subscribeSettingsChanged((kind) => {
      if (kind !== "message-log") {
        return;
      }

      this.preferences = readMessageLogPreferencesFresh();
    });
  },

  computed: {
    // 每行的时间 / 地图文本与样式只计算一次：列表刷新或语言 / 字号变化时
    // 重算，而不是每次渲染都对 1000 行重复 formatDateTime + JSON.parse。
    displayRows(): any[] {
      return this.rows.map((row: any) => ({
        ...row,
        lineText: this.formatLine(row),
        style: this.textStyle(row.textStyle),
      }));
    },

    sizeModes() {
      return [
        { title: t("messageLog.sizeDefault"), value: "default" },
        { title: t("messageLog.sizeCustom"), value: "custom" },
      ];
    },

    fontModes() {
      return [
        { title: t("messageLog.fontGame"), value: "game" },
        { title: t("messageLog.fontPlugin"), value: "plugin" },
      ];
    },
  },

  watch: {
    search() {
      // A new result set starts pinned to the newest match.
      this.followLatest = true;
      this._pendingScroll = true;
      this.refresh();
    },
  },

  mounted() {
    const saved = readMessageLogViewState();

    this.followLatest = saved.followLatest;
    this._lastScrollTop = saved.scrollTop;
    this._applyingScroll = false;
    this.refresh();
    this.startPolling();
    this.applyScroll();
  },

  activated() {
    this.startPolling();
    this.refresh();
  },

  deactivated() {
    this.stopPolling();
    this.persistScrollPosition();
  },

  beforeUnmount() {
    this.stopPolling();
    this.persistScrollPosition();

    if (this._unsubscribeSettings) {
      this._unsubscribeSettings();
      this._unsubscribeSettings = null;
    }
  },

  methods: {
    t,

    textStyle(serialized: any) {
      return messageLogStyle(serialized, this.preferences);
    },

    formatLine(row: any) {
      const relative = getRelativeTimeText(row.timestamp);
      const time = relative
        ? t(relative.key, relative.params)
        : formatDateTime(row.timestamp);

      return t("messageLog.mapLine", {
        time,
        map: row.mapName || t("common.unknown"),
        id: row.mapId,
      });
    },

    onSizeModeChange(value: any) {
      this.preferences.sizeMode = value;
      this.savePreferences();
    },

    onFontModeChange(value: any) {
      this.preferences.fontMode = value === "plugin" ? "plugin" : "game";
      this.savePreferences();
    },

    onPersistChange(value: any) {
      this.preferences.persist = !!value;
      this.savePreferences();
    },

    onClearOnLoadChange(value: any) {
      this.preferences.clearOnLoad = !!value;
      this.savePreferences();
    },

    savePreferences() {
      this.preferences = writeMessageLogPreferences(this.preferences);

      const history = getMessageHistory();

      if (history && typeof history.configure === "function") {
        history.configure(this.preferences);
      }

      this.refresh();
    },

    resetDisplay() {
      this.preferences = writeMessageLogPreferences({
        fontMode: MESSAGE_LOG_DEFAULTS.fontMode,
        sizeMode: MESSAGE_LOG_DEFAULTS.sizeMode,
        fontSize: MESSAGE_LOG_DEFAULTS.fontSize,
      });
      this.refresh();
    },

    refresh() {
      const history = getMessageHistory();

      if (!history) {
        this.rows = [];
        this.error = "";
        this._lastVersion = null;
        this._lastSearch = this.search;
        return;
      }

      // 每秒轮询时先看历史版本：没有新消息 / 文本变化就完全不调用 list()，
      // 避免克隆整份记录并让 v-data-table 无条件重渲染。
      const version =
        typeof history.version === "function" ? history.version() : null;

      if (
        version !== null &&
        version === this._lastVersion &&
        this.search === this._lastSearch
      ) {
        return;
      }

      const rows = history.list(this.search);
      const newestId = rows.length ? rows[rows.length - 1].id : null;
      const grew = newestId !== this._newestId;

      this.error = "";
      this.rows = rows;
      this._newestId = newestId;
      this._lastVersion = version;
      this._lastSearch = this.search;

      if (grew || this._pendingScroll) {
        this.applyScroll();
      }
    },

    historyEl() {
      const ref = (this.$refs as any).history;

      // v-virtual-scroll 的 ref 是组件实例，取它的根滚动容器；空列表 /
      // 单测里则是普通 DOM 元素。
      return ref && ref.$el ? ref.$el : ref || null;
    },

    applyScroll() {
      this._pendingScroll = false;
      this.$nextTick(() => {
        const el = this.historyEl();

        if (!el) {
          return;
        }

        const target = resolveMessageLogScrollTop(
          readMessageLogViewState(),
          el,
        );

        // Setting scrollTop fires a scroll event; ignore it so it cannot
        // overwrite the reader's remembered position with the restored value.
        this._applyingScroll = true;
        el.scrollTop = target;
        this._lastScrollTop = el.scrollTop;
        this.followLatest = isNearBottom(el);
        this.$nextTick(() => {
          this._applyingScroll = false;
        });
      });
    },

    onHistoryScroll() {
      const el = this.historyEl();

      if (!el || this._applyingScroll) {
        return;
      }

      this._lastScrollTop = el.scrollTop;
      this.followLatest = isNearBottom(el);
      recordMessageLogScroll(el);
    },

    persistScrollPosition() {
      // Persist the tracked intent, not the live element: the shell may
      // already be tearing the panel down when this runs.
      writeMessageLogViewState({
        scrollTop: Math.max(0, Number(this._lastScrollTop) || 0),
        followLatest: this.followLatest,
      });
    },

    clearLog() {
      const history = getMessageHistory();

      if (history) {
        history.clear();
      }

      this.confirmClear = false;
      this._newestId = null;
      this.refresh();
    },

    exportLog() {
      const history = getMessageHistory();
      const content = history ? history.exportText() : "";

      if (!content) {
        this.error = t("messageLog.exportEmpty");
        return;
      }

      if (!downloadText("cheat-dialogue.txt", content)) {
        this.error = t("messageLog.exportFailed");
        return;
      }

      this.error = "";
    },

    startPolling() {
      this.stopPolling();
      this._timer = new PollingTimer(() => this.refresh(), 1000);
      this._timer.start();
    },

    stopPolling() {
      this._timer = stopPollingTimer(this._timer);
    },
  },
});
</script>
