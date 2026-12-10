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
        <v-switch
          v-model="alwaysDash"
          density="compact"
          hide-details
          color="primary"
          :label="t('gameOptions.alwaysDash')"
          @update:model-value="onBooleanChange('alwaysDash', alwaysDash)"
        >
        </v-switch>
        <v-switch
          v-model="commandRemember"
          density="compact"
          hide-details
          color="primary"
          :label="t('gameOptions.commandRemember')"
          @update:model-value="
            onBooleanChange('commandRemember', commandRemember)
          "
        >
        </v-switch>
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
            </div>
            <v-slider
              v-model="volumes[volume.key]"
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
    </template>
  </v-card>
</template>

<script lang="ts">
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
import {
  isGameOptionsAvailable,
  readGameOptions,
  saveGameOptions,
  writeGameOption,
} from "../js/GameOptions.js";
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
      alwaysDash: false,
      commandRemember: false,
      volumes: {
        bgmVolume: 100,
        bgsVolume: 100,
        meVolume: 100,
        seVolume: 100,
      } as GameVolumes,
    };
  },

  created() {
    this.initializeVariables();
  },

  methods: {
    t,

    initializeVariables() {
      this.available = isGameOptionsAvailable();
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

    onBooleanChange(key: string, value: any) {
      if (!writeGameOption(key, value)) {
        return;
      }

      saveGameOptions();
    },

    onVolumeEnd(key: VolumeKey) {
      if (!writeGameOption(key, this.volumes[key])) {
        return;
      }

      saveGameOptions();
      this.volumes[key] = readGameOptions()[key];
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
      Alert.success(t("gameOptions.resetDone"));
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
  },
});
</script>
