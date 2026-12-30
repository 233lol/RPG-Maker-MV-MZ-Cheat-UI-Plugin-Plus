<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('gameOptions.title')" icon="mdi-cog-outline">
      <template #actions>
        <v-btn size="x-small" variant="text" @click="resetToDefaults">
          {{ t("common.restoreDefault") }}
        </v-btn>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <v-alert v-if="!available" type="info" variant="tonal" density="compact">
      {{ t("gameOptions.unavailable") }}
    </v-alert>

    <template v-else>
      <section-card
        :title="t('gameOptions.behavior')"
        icon="mdi-gamepad-variant-outline"
      >
        <div class="d-flex align-center">
          <v-switch
            v-model="alwaysDash"
            class="flex-grow-1"
            density="compact"
            hide-details
            color="primary"
            :label="t('gameOptions.alwaysDash')"
            @update:model-value="onBooleanChange('alwaysDash', alwaysDash)"
          >
          </v-switch>
          <v-btn
            icon
            size="x-small"
            variant="text"
            :color="isPinned('alwaysDash') ? 'warning' : 'grey'"
            :title="pinTitle('alwaysDash')"
            :aria-label="pinTitle('alwaysDash')"
            @click="togglePin('alwaysDash')"
          >
            <v-icon size="small">{{
              isPinned("alwaysDash") ? "mdi-lock" : "mdi-lock-open-variant"
            }}</v-icon>
          </v-btn>
        </div>
        <div class="d-flex align-center">
          <v-switch
            v-model="commandRemember"
            class="flex-grow-1"
            density="compact"
            hide-details
            color="primary"
            :label="t('gameOptions.commandRemember')"
            @update:model-value="
              onBooleanChange('commandRemember', commandRemember)
            "
          >
          </v-switch>
          <v-btn
            icon
            size="x-small"
            variant="text"
            :color="isPinned('commandRemember') ? 'warning' : 'grey'"
            :title="pinTitle('commandRemember')"
            :aria-label="pinTitle('commandRemember')"
            @click="togglePin('commandRemember')"
          >
            <v-icon size="small">{{
              isPinned("commandRemember") ? "mdi-lock" : "mdi-lock-open-variant"
            }}</v-icon>
          </v-btn>
        </div>
        <div v-if="touchUiSupported" class="d-flex align-center">
          <v-switch
            v-model="touchUi"
            class="flex-grow-1"
            density="compact"
            hide-details
            color="primary"
            :label="t('gameOptions.touchUi')"
            @update:model-value="onTouchUiChange"
          >
          </v-switch>
          <v-btn
            icon
            size="x-small"
            variant="text"
            :color="isPinned('touchUI') ? 'warning' : 'grey'"
            :title="pinTitle('touchUI')"
            :aria-label="pinTitle('touchUI')"
            @click="togglePin('touchUI')"
          >
            <v-icon size="small">{{
              isPinned("touchUI") ? "mdi-lock" : "mdi-lock-open-variant"
            }}</v-icon>
          </v-btn>
        </div>
        <div class="text-caption text-medium-emphasis mt-1">
          {{ t("gameOptions.pinHint") }}
        </div>
      </section-card>

      <section-card :title="t('gameOptions.volume')" icon="mdi-volume-high">
        <v-row dense>
          <v-col
            v-for="volume in volumeRows"
            :key="volume.key"
            cols="12"
            sm="6"
          >
            <div class="d-flex align-center">
              <span class="text-body-small">{{ t(volume.labelKey) }}</span>
              <v-spacer></v-spacer>
              <span class="text-caption text-medium-emphasis"
                >{{ volumes[volume.key] }}%</span
              >
              <v-btn
                icon
                size="x-small"
                variant="text"
                :color="isPinned(volume.key) ? 'warning' : 'grey'"
                :title="pinTitle(volume.key)"
                :aria-label="pinTitle(volume.key)"
                @click="togglePin(volume.key)"
              >
                <v-icon size="small">{{
                  isPinned(volume.key) ? "mdi-lock" : "mdi-lock-open-variant"
                }}</v-icon>
              </v-btn>
            </div>
            <v-slider
              v-model="volumes[volume.key]"
              :aria-label="t(volume.labelKey)"
              class="mt-0"
              density="compact"
              color="primary"
              :min="0"
              :max="100"
              :step="1"
              hide-details
              @end="onVolumeEnd(volume.key)"
            >
            </v-slider>
          </v-col>
        </v-row>
      </section-card>

      <section-card
        v-if="discoveredOptions.length > 0"
        :title="t('gameOptions.pluginOptions')"
        icon="mdi-puzzle-outline"
      >
        <div class="text-caption text-medium-emphasis mb-2">
          {{ t("gameOptions.pluginOptionsHint") }}
        </div>
        <div
          v-for="option in discoveredOptions"
          :key="option.key"
          class="d-flex align-center flex-wrap ga-2 mb-2"
        >
          <span class="text-body-small" style="min-width: 140px">{{
            option.key
          }}</span>
          <v-checkbox
            v-if="option.kind === 'boolean'"
            v-model="option.value"
            density="compact"
            hide-details
            @update:model-value="onDiscoveredChange(option, $event)"
          >
          </v-checkbox>
          <v-text-field
            v-else
            v-model="option.value"
            :type="option.kind === 'number' ? 'number' : 'text'"
            hide-details
            style="max-width: 220px"
            @keydown.stop
            @change="onDiscoveredChange(option, option.value)"
          >
          </v-text-field>
        </div>
      </section-card>
    </template>

    <section-card
      :title="t('portableSettings.title')"
      icon="mdi-swap-horizontal"
    >
      <div class="d-flex flex-wrap align-center ga-2">
        <v-btn
          size="small"
          color="primary"
          variant="tonal"
          prepend-icon="mdi-export"
          @click="exportPortableSettings"
        >
          {{ t("portableSettings.export") }}
        </v-btn>
        <v-btn
          size="small"
          variant="tonal"
          prepend-icon="mdi-import"
          @click="pickPortableSettings"
        >
          {{ t("portableSettings.import") }}
        </v-btn>
        <v-checkbox
          v-model="portableIncludeData"
          density="compact"
          hide-details
          :label="t('portableSettings.includeData')"
        ></v-checkbox>
        <span class="text-caption text-medium-emphasis">{{
          t("portableSettings.hint")
        }}</span>
      </div>
      <input
        ref="portableFileInput"
        type="file"
        accept=".json,application/json"
        class="d-none"
        @change="onPortableFileChange"
      />
    </section-card>

    <v-dialog v-model="portableDialog" max-width="760" scrollable>
      <v-card>
        <v-card-title>{{ t("portableSettings.importTitle") }}</v-card-title>
        <v-card-text>
          <v-alert
            v-if="portableErrors.length > 0"
            type="error"
            variant="tonal"
            density="compact"
            class="mb-2"
          >
            <div class="text-caption font-weight-bold">
              {{ t("portableSettings.errors") }}
            </div>
            <div v-for="(message, index) in portableErrors" :key="index">
              {{ message }}
            </div>
          </v-alert>
          <v-alert
            v-if="portableWarnings.length > 0"
            type="warning"
            variant="tonal"
            density="compact"
            class="mb-2"
          >
            <div class="text-caption font-weight-bold">
              {{ t("portableSettings.warnings") }}
            </div>
            <div v-for="(message, index) in portableWarnings" :key="index">
              {{ message }}
            </div>
          </v-alert>

          <template v-if="portableProfile && portablePreview">
            <div class="text-caption text-medium-emphasis mb-2">
              {{ t("portableSettings.previewSummary", portablePreview.counts) }}
            </div>
            <div
              v-if="portablePreviewEmpty"
              class="text-body-small text-medium-emphasis"
            >
              {{ t("portableSettings.noChanges") }}
            </div>
            <template v-else>
              <div v-for="group in portableGroups" :key="group.id" class="mb-3">
                <v-checkbox
                  v-model="portableApply[group.id]"
                  :label="group.label"
                  density="compact"
                  hide-details
                  :disabled="group.rows.length === 0"
                ></v-checkbox>
                <div
                  v-for="row in group.rows"
                  :key="group.id + ':' + row.key"
                  class="d-flex align-center flex-wrap ga-2 text-body-small portable-settings__row"
                >
                  <span class="portable-settings__label">{{ row.label }}</span>
                  <span class="text-medium-emphasis">{{ row.before }}</span>
                  <v-icon size="x-small">mdi-arrow-right</v-icon>
                  <span>{{ row.after }}</span>
                </div>
              </div>
            </template>
          </template>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="portableDialog = false">
            {{ t("portableSettings.cancel") }}
          </v-btn>
          <v-btn
            color="primary"
            variant="tonal"
            :disabled="!canApplyPortable"
            @click="applyPortableSettings"
          >
            {{ t("portableSettings.apply") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
import {
  discoverGameOptions,
  hasTouchUiOption,
  isGameOptionsAvailable,
  pinGameOption,
  readGameOptions,
  readPinnedGameOptions,
  readTouchUi,
  saveGameOptions,
  unpinGameOption,
  writeGameOption,
} from "../js/GameOptions.js";
import {
  applyPortableProfile,
  exportPortableProfileFile,
  previewPortableProfile,
  readPortableProfileFile,
} from "../js/PortableSettings.js";
import type { PortablePreview } from "../js/PortableSettings.js";
import type { PortableProfile } from "../js/portable-settings/profile.js";
import { t } from "../js/strings.js";
import type { TranslationKey } from "../js/strings.js";
import { defineComponent } from "../libs/vue.js";

type VolumeKey = "bgmVolume" | "bgsVolume" | "meVolume" | "seVolume";

interface GameVolumes {
  bgmVolume: number;
  bgsVolume: number;
  meVolume: number;
  seVolume: number;
}

export default defineComponent({
  name: "GameOptionsPanel",

  components: { PanelHeader, RefreshButton, SectionCard },

  data() {
    return {
      available: false,
      discoveredOptions: [] as any[],
      alwaysDash: false,
      commandRemember: false,
      touchUi: false,
      touchUiSupported: false,
      pinned: {} as Record<string, unknown>,
      volumes: {
        bgmVolume: 100,
        bgsVolume: 100,
        meVolume: 100,
        seVolume: 100,
      } as GameVolumes,
      portableDialog: false,
      portableProfile: null as PortableProfile | null,
      portablePreview: null as PortablePreview | null,
      portableErrors: [] as string[],
      portableWarnings: [] as string[],
      portableIncludeData: true,
      portableApply: {
        appearance: true,
        shortcuts: true,
        gameOptions: true,
        data: true,
      },
    };
  },

  created() {
    this.initializeVariables();
  },

  activated() {
    // 面板被 keep-alive 缓存后切回，或 MZ 插件选项在 ConfigManager 异步加载
    // 完成后才有值时，重新读取真实配置，避免一直显示空列表 / 过期值。
    this.initializeVariables();
  },

  methods: {
    t,

    initializeVariables() {
      this.available = isGameOptionsAvailable();
      this.discoveredOptions = discoverGameOptions().filter(
        (option) => option.key !== "touchUI",
      );
      this.touchUiSupported = hasTouchUiOption();
      this.touchUi = readTouchUi();
      this.refreshPinnedGameOptions();
      const options = readGameOptions();

      this.alwaysDash = options.alwaysDash;
      this.commandRemember = options.commandRemember;
      this.volumes = {
        bgmVolume: options.bgmVolume,
        bgsVolume: options.bgsVolume,
        meVolume: options.meVolume,
        seVolume: options.seVolume,
      };
    },

    refreshPinnedGameOptions() {
      this.pinned = readPinnedGameOptions();
    },

    isPinned(key: string) {
      return !!this.pinned[String(key)];
    },

    pinTitle(key: string) {
      return this.isPinned(key) ? t("gameOptions.unpin") : t("gameOptions.pin");
    },

    togglePin(key: string) {
      if (this.isPinned(key)) {
        unpinGameOption(key);
      } else {
        pinGameOption(key);
      }

      this.refreshPinnedGameOptions();
    },

    onBooleanChange(key: string, value: any) {
      if (!writeGameOption(key, value)) {
        return;
      }

      saveGameOptions();
      this.refreshPinnedGameOptions();
    },

    onTouchUiChange(value: any) {
      if (!writeGameOption("touchUI", value)) {
        this.touchUi = readTouchUi();
        return;
      }

      saveGameOptions();
      this.refreshPinnedGameOptions();
    },

    onVolumeEnd(key: VolumeKey) {
      if (!writeGameOption(key, this.volumes[key])) {
        return;
      }

      saveGameOptions();
      this.volumes[key] = readGameOptions()[key];
      this.refreshPinnedGameOptions();
    },

    onDiscoveredChange(option: any, value: any) {
      if (!option || !writeGameOption(option.key, value)) {
        this.initializeVariables();
        return;
      }

      saveGameOptions();
      this.refreshPinnedGameOptions();
      this.initializeVariables();
    },

    resetToDefaults() {
      this.alwaysDash = false;
      this.commandRemember = false;

      for (const volume of this.volumeRows) {
        this.volumes[volume.key] = 100;
        writeGameOption(volume.key, 100);
      }

      writeGameOption("alwaysDash", false);
      writeGameOption("commandRemember", false);
      saveGameOptions();
      this.refreshPinnedGameOptions();
      Alert.success(t("gameOptions.resetDone"));
    },

    exportPortableSettings() {
      if (exportPortableProfileFile(this.portableIncludeData)) {
        Alert.success(t("portableSettings.exportDone"));
      } else {
        Alert.warn(t("portableSettings.exportFailed"));
      }
    },

    pickPortableSettings() {
      const input = this.$refs.portableFileInput as
        HTMLInputElement | undefined;

      if (input && typeof input.click === "function") {
        input.click();
      }
    },

    async onPortableFileChange(event: any) {
      const input = event && event.target ? event.target : null;
      const file =
        input && input.files && input.files.length > 0 ? input.files[0] : null;

      if (input) {
        input.value = "";
      }

      const result = await readPortableProfileFile(file);

      this.portableErrors = result.errors.slice();
      this.portableWarnings = result.warnings.slice();
      this.portableProfile = result.profile;
      this.portablePreview = result.profile
        ? previewPortableProfile(result.profile)
        : null;
      this.portableApply = {
        appearance: true,
        shortcuts: true,
        gameOptions: true,
        data: true,
      };
      this.portableDialog = true;
    },

    applyPortableSettings() {
      if (!this.portableProfile || !this.canApplyPortable) {
        return;
      }

      applyPortableProfile(this.portableProfile, this.portableApply);
      Alert.success(t("portableSettings.applyDone"));
      this.portableDialog = false;
      this.portableProfile = null;
      this.portablePreview = null;
      this.initializeVariables();
    },
  },

  computed: {
    volumeRows(): Array<{ key: VolumeKey; labelKey: TranslationKey }> {
      return [
        { key: "bgmVolume", labelKey: "gameOptions.bgmVolume" },
        { key: "bgsVolume", labelKey: "gameOptions.bgsVolume" },
        { key: "meVolume", labelKey: "gameOptions.meVolume" },
        { key: "seVolume", labelKey: "gameOptions.seVolume" },
      ];
    },

    portableGroups(): Array<{
      id: "appearance" | "shortcuts" | "gameOptions" | "data";
      label: string;
      rows: PortablePreview["appearance"];
    }> {
      const preview = this.portablePreview;

      return [
        {
          id: "appearance",
          label: t("portableSettings.groupAppearance"),
          rows: preview ? preview.appearance : [],
        },
        {
          id: "shortcuts",
          label: t("portableSettings.groupShortcuts"),
          rows: preview ? preview.shortcuts : [],
        },
        {
          id: "gameOptions",
          label: t("portableSettings.groupGameOptions"),
          rows: preview ? preview.gameOptions : [],
        },
        {
          id: "data",
          label: t("portableSettings.groupData"),
          rows: preview ? preview.data : [],
        },
      ];
    },

    portablePreviewEmpty(): boolean {
      return this.portableGroups.every((group: any) => group.rows.length === 0);
    },

    canApplyPortable(): boolean {
      if (!this.portableProfile) {
        return false;
      }

      return this.portableGroups.some(
        (group: any) => group.rows.length > 0 && this.portableApply[group.id],
      );
    },
  },
});
</script>
