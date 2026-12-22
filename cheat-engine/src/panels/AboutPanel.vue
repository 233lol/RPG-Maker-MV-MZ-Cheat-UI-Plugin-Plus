<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('about.title')" icon="mdi-information-outline">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <section-card
      :title="t('common.sectionInfo')"
      icon="mdi-clipboard-text-outline"
    >
      <p class="text-body-small text-medium-emphasis mb-3">
        {{ t("about.hint") }}
      </p>
      <div v-for="row in rows" :key="row.label" class="d-flex align-start mb-1">
        <span
          class="text-body-small text-medium-emphasis"
          style="width: 120px; flex: none"
          >{{ row.label }}</span
        >
        <span class="text-body-small" style="word-break: break-all">{{
          row.value
        }}</span>
      </div>
    </section-card>

    <div class="cheat-action-grid">
      <v-btn color="primary" variant="tonal" @click="copySummary">{{
        t("about.copySummary")
      }}</v-btn>
      <v-btn variant="outlined" @click="copyDiagnostics">{{
        t("about.copyDiagnostics")
      }}</v-btn>
    </div>

    <section-card
      :title="t('about.storageTitle')"
      icon="mdi-database-outline"
      class="mt-2"
    >
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('about.storageRefresh')"
          :aria-label="t('about.storageRefresh')"
          @click="refreshStorage"
        >
          <v-icon size="small" aria-hidden="true">mdi-refresh</v-icon>
        </v-btn>
      </template>
      <div
        v-if="storage"
        class="d-flex align-center flex-wrap ga-2 mb-1 text-body-small"
      >
        <span>{{
          t("about.storageTotal", {
            size: formatBytes(storage.totalBytes),
          })
        }}</span>
        <span class="text-caption text-medium-emphasis">{{
          t("about.storageDir", { path: storage.settingsDir })
        }}</span>
      </div>
      <div
        v-for="row in storageRows"
        :key="row.id"
        class="d-flex align-center ga-2 text-body-small mb-1"
      >
        <span class="flex-grow-1">{{ row.label }}</span>
        <span class="text-medium-emphasis">{{ row.size }}</span>
        <span class="text-caption text-medium-emphasis">
          {{ t("about.storageFileCount", { count: row.files }) }}
        </span>
      </div>
      <p
        v-if="storage && storageRows.length === 0"
        class="text-body-small text-medium-emphasis mb-1"
      >
        {{ t("about.storageEmpty") }}
      </p>
      <p
        v-if="storage && storage.mode === 'browser'"
        class="text-caption text-medium-emphasis mb-1"
      >
        {{ t("about.storageBrowserHint") }}
      </p>
      <p
        v-if="storage && storage.mode === 'unavailable'"
        class="text-caption text-medium-emphasis mb-1"
      >
        {{ t("about.storageUnavailable") }}
      </p>
      <div class="d-flex flex-wrap ga-2 mt-2">
        <v-btn
          size="x-small"
          variant="tonal"
          :disabled="!storageHas(corruptId)"
          @click="cleanStorageCorrupt"
        >
          {{ t("about.storageCleanCorrupt") }}
        </v-btn>
        <v-btn
          size="x-small"
          variant="tonal"
          :disabled="!storageHas(temporaryId)"
          @click="cleanStorageTemporary"
        >
          {{ t("about.storageCleanTemporary") }}
        </v-btn>
        <v-btn
          size="x-small"
          variant="tonal"
          :disabled="!canClearAutoBackups"
          @click="confirmClearAutoBackups"
        >
          {{ t("about.storageClearAutoBackups") }}
        </v-btn>
      </div>
    </section-card>
  </v-card>
</template>

<script lang="ts">
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import { SaveBackupCheat } from "../js/SaveBackupHelper.js";
import {
  ABOUT_UNKNOWN,
  collectAboutInfo,
  formatDiagnostics,
  formatMapLabel,
  formatSummary,
  formatVersion,
  readAboutEnv,
  readRuntime,
} from "../js/about/AboutInfo.js";
import { copyText } from "../js/Clipboard.js";
import {
  cleanupCorruptSettings,
  cleanupTemporaryFiles,
  collectStorageUsage,
  formatStorageBytes,
} from "../js/StorageUsage.js";
import type {
  StorageCategoryId,
  StorageUsageEntry,
  StorageUsageSnapshot,
} from "../js/StorageUsage.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { getLocale, t } from "../js/strings.js";
import { defineComponent } from "../libs/vue.js";
import * as BuildVersion from "../version.js";
import { resolveGameWindow as gameWindow } from "../js/Runtime.js";

function isStandaloneWindow() {
  return typeof window !== "undefined" && window.__CHEAT_STANDALONE__ === true;
}

function storageHas(
  storage: StorageUsageSnapshot | null,
  id: StorageCategoryId,
): boolean {
  if (!storage) {
    return false;
  }

  return storage.entries.some(
    (entry) => entry.id === id && (entry.bytes > 0 || entry.files > 0),
  );
}

export default defineComponent({
  name: "AboutPanel",

  mixins: [gameDataWatcherMixin],

  components: { PanelHeader, RefreshButton, SectionCard },

  data() {
    return {
      info: null as ReturnType<typeof collectAboutInfo> | null,
      storage: null as StorageUsageSnapshot | null,
      corruptId: "corrupt" as StorageCategoryId,
      temporaryId: "temporary" as StorageCategoryId,
    };
  },

  created() {
    this.initializeVariables();
  },

  computed: {
    rows() {
      const info = this.currentInfo();

      return [
        { label: t("about.version"), value: formatVersion(info) },
        {
          label: t("about.view"),
          value: info.standalone
            ? t("about.viewWindow")
            : t("about.viewOverlay"),
        },
        { label: t("about.engine"), value: info.engine || ABOUT_UNKNOWN },
        {
          label: t("about.gameTitle"),
          value: info.gameTitle || ABOUT_UNKNOWN,
        },
        { label: t("about.scene"), value: info.sceneName || ABOUT_UNKNOWN },
        { label: t("about.map"), value: formatMapLabel(info) },
        {
          label: t("about.playtest"),
          value: info.playtest ? t("about.playtestOn") : t("about.playtestOff"),
        },
        { label: t("about.language"), value: info.locale || ABOUT_UNKNOWN },
        { label: t("about.nwjs"), value: info.nwjs || ABOUT_UNKNOWN },
        { label: t("about.chromium"), value: info.chromium || ABOUT_UNKNOWN },
        { label: t("about.node"), value: info.node || ABOUT_UNKNOWN },
        {
          label: t("about.settingsDir"),
          value: info.settingsDir || ABOUT_UNKNOWN,
        },
      ];
    },

    storageRows() {
      const storage = this.storage as StorageUsageSnapshot | null;

      if (!storage) {
        return [];
      }

      const labels: Record<StorageCategoryId, string> = {
        saveBackups: t("about.storageSaveBackups"),
        snapshots: t("about.storageSnapshots"),
        messageLog: t("about.storageMessageLog"),
        corrupt: t("about.storageCorrupt"),
        temporary: t("about.storageTemporary"),
        other: t("about.storageOther"),
      };

      return storage.entries
        .filter(
          (entry: StorageUsageEntry) => entry.bytes > 0 || entry.files > 0,
        )
        .map((entry: StorageUsageEntry) => ({
          id: entry.id,
          label: labels[entry.id],
          size: formatStorageBytes(entry.bytes),
          files: entry.files,
        }));
    },

    canClearAutoBackups() {
      const storage = this.storage as StorageUsageSnapshot | null;

      return !!(
        storage &&
        storage.mode === "filesystem" &&
        storageHas(storage, "saveBackups") &&
        (SaveBackupCheat as any).isLocalMode()
      );
    },
  },

  methods: {
    t,

    formatBytes(bytes: number) {
      return formatStorageBytes(bytes);
    },

    storageHas(id: StorageCategoryId) {
      return storageHas(this.storage, id);
    },

    refreshStorage() {
      this.storage = collectStorageUsage();
    },

    cleanStorageCorrupt() {
      const result = cleanupCorruptSettings();
      Alert.success(t("about.storageCleaned", { count: result.removed }));
      this.refreshStorage();
    },

    cleanStorageTemporary() {
      const result = cleanupTemporaryFiles();
      Alert.success(t("about.storageCleaned", { count: result.removed }));
      this.refreshStorage();
    },

    confirmClearAutoBackups() {
      const self = this;

      ConfirmDialog.show({
        width: 460,
        message: t("about.storageClearAutoBackupsConfirm"),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-delete-sweep",
            label: t("common.delete"),
            color: "red",
            action() {
              ConfirmDialog.close();
              self.clearAutoBackups();
            },
          },
        ],
      });
    },

    clearAutoBackups() {
      try {
        const count = (SaveBackupCheat as any).clearBackups("auto");
        Alert.success(t("about.storageAutoBackupsCleared", { count }));
        this.refreshStorage();
      } catch (error: any) {
        Alert.error(t("about.storageCleanFailed"), error);
      }
    },

    currentInfo() {
      return this.info || collectAboutInfo();
    },

    initializeVariables() {
      this.info = collectAboutInfo({
        version: {
          semver: BuildVersion.RPGSEMVER,
          commit: BuildVersion.RPGVERSION,
        },
        env: readAboutEnv(gameWindow()),
        runtime: readRuntime(typeof process === "undefined" ? null : process),
        locale: getLocale(),
        standalone: isStandaloneWindow(),
      });
      this.refreshStorage();
    },

    async copySummary() {
      this.reportCopy(await copyText(formatSummary(this.currentInfo())));
    },

    async copyDiagnostics() {
      this.reportCopy(await copyText(formatDiagnostics(this.currentInfo())));
    },

    reportCopy(ok: boolean) {
      if (ok) {
        Alert.success(t("about.copied"));
      } else {
        Alert.warn(t("about.copyFailed"));
      }
    },
  },
});
</script>
