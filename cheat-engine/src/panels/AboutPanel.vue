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
  </v-card>
</template>

<script lang="ts">
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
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
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { getLocale, t } from "../js/strings.js";
import { defineComponent } from "../libs/vue.js";
import * as BuildVersion from "../version.js";

function isStandaloneWindow() {
  return typeof window !== "undefined" && window.__CHEAT_STANDALONE__ === true;
}

function gameWindow() {
  try {
    if (isStandaloneWindow() && window.opener) {
      return window.opener;
    }
  } catch (error: any) {
    // 跨窗口访问失败时退回当前窗口
  }

  return typeof window !== "undefined" ? window : null;
}

export default defineComponent({
  name: "AboutPanel",

  mixins: [gameDataWatcherMixin],

  components: { PanelHeader, RefreshButton, SectionCard },

  data() {
    return {
      info: null as ReturnType<typeof collectAboutInfo> | null,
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
  },

  methods: {
    t,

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
