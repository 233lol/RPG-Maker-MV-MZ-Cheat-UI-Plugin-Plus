// @ts-check
import RefreshButton from "../components/RefreshButton.js";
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
import * as BuildVersion from "../version.js";

function isStandaloneWindow() {
  return typeof window !== "undefined" && window.__CHEAT_STANDALONE__ === true;
}

function gameWindow() {
  try {
    if (isStandaloneWindow() && window.opener) {
      return window.opener;
    }
  } catch (error) {
    // 跨窗口访问失败时退回当前窗口
  }

  return typeof window !== "undefined" ? window : null;
}

export default {
  name: "AboutPanel",

  mixins: [gameDataWatcherMixin],

  components: { RefreshButton },

  template: `
<v-card flat class="ma-0 pa-0">
    <v-card-text class="py-0">
        <div class="d-flex align-center mb-2">
            <span class="text-title-medium">{{ t("about.title") }}</span>
            <v-spacer></v-spacer>
            <refresh-button @click="initializeVariables"></refresh-button>
        </div>
        <p class="text-body-small text-grey mb-3">{{ t("about.hint") }}</p>
        <div
            v-for="row in rows"
            :key="row.label"
            class="d-flex align-start mb-1">
            <span
                class="text-body-small text-grey"
                style="width: 140px; flex: none;">{{ row.label }}</span>
            <span
                class="text-body-small"
                style="word-break: break-all;">{{ row.value }}</span>
        </div>
        <div class="d-flex flex-wrap mt-4">
            <v-btn
                size="small"
                color="primary"
                class="mr-2 mb-2"
                @click="copySummary">{{ t("about.copySummary") }}</v-btn>
            <v-btn
                size="small"
                variant="tonal"
                class="mb-2"
                @click="copyDiagnostics">{{ t("about.copyDiagnostics") }}</v-btn>
        </div>
    </v-card-text>
</v-card>
    `,

  data() {
    return {
      info: null,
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

    reportCopy(ok) {
      if (ok) {
        Alert.success(t("about.copied"));
      } else {
        Alert.warn(t("about.copyFailed"));
      }
    },
  },
};
