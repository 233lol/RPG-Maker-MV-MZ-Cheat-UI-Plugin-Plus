// @ts-check
import RefreshButton from "../components/RefreshButton.js";
import { Alert } from "../js/AlertHelper.js";
import {
  isGameOptionsAvailable,
  readGameOptions,
  saveGameOptions,
  writeGameOption,
} from "../js/GameOptions.js";
import { t } from "../js/strings.js";

export default {
  name: "GameOptionsPanel",

  components: { RefreshButton },

  template: `
<v-card flat class="ma-0 pa-0">
    <div class="d-flex align-center mb-3">
        <v-icon color="primary" class="mr-2" size="small">mdi-cog-outline</v-icon>
        <span class="text-title-medium">{{ t("gameOptions.title") }}</span>
        <v-spacer></v-spacer>
        <v-btn size="small" variant="text" @click="resetToDefaults">
            {{ t("common.restoreDefault") }}
        </v-btn>
        <refresh-button @click="initializeVariables"></refresh-button>
    </div>

    <div v-if="!available" class="text-body-small text-grey-lighten-1">
        {{ t("gameOptions.unavailable") }}
    </div>

    <template v-else>
        <v-card variant="tonal" class="mb-2">
            <v-card-item class="py-1">
                <template #prepend>
                    <v-icon size="small" class="mr-2">mdi-gamepad-variant-outline</v-icon>
                </template>
                <template #title>
                    <span class="text-body-medium">{{ t("gameOptions.behavior") }}</span>
                </template>
            </v-card-item>
            <v-divider></v-divider>
            <div class="px-3 py-1">
                <v-checkbox
                    v-model="alwaysDash"
                    density="compact"
                    hide-details
                    color="primary"
                    :label="t('gameOptions.alwaysDash')"
                    @update:model-value="onBooleanChange('alwaysDash', alwaysDash)">
                </v-checkbox>
                <v-checkbox
                    v-model="commandRemember"
                    density="compact"
                    hide-details
                    color="primary"
                    :label="t('gameOptions.commandRemember')"
                    @update:model-value="onBooleanChange('commandRemember', commandRemember)">
                </v-checkbox>
            </div>
        </v-card>

        <v-card variant="tonal">
            <v-card-item class="py-1">
                <template #prepend>
                    <v-icon size="small" class="mr-2">mdi-volume-high</v-icon>
                </template>
                <template #title>
                    <span class="text-body-medium">{{ t("gameOptions.volume") }}</span>
                </template>
            </v-card-item>
            <v-divider></v-divider>
            <v-card-text class="pt-2 pb-1">
                <v-row dense>
                    <v-col
                        v-for="volume in volumeRows"
                        :key="volume.key"
                        cols="12"
                        md="6">
                        <div class="d-flex align-center">
                            <span class="text-body-small">{{ t(volume.labelKey) }}</span>
                            <v-spacer></v-spacer>
                            <span class="text-caption text-grey">{{ volumes[volume.key] }}%</span>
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
                            @end="onVolumeEnd(volume.key)">
                        </v-slider>
                    </v-col>
                </v-row>
            </v-card-text>
        </v-card>
    </template>
</v-card>
    `,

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
      },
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

    onBooleanChange(key, value) {
      if (!writeGameOption(key, value)) {
        return;
      }

      saveGameOptions();
    },

    onVolumeEnd(key) {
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
    volumeRows() {
      return [
        { key: "bgmVolume", labelKey: "gameOptions.bgmVolume" },
        { key: "bgsVolume", labelKey: "gameOptions.bgsVolume" },
        { key: "meVolume", labelKey: "gameOptions.meVolume" },
        { key: "seVolume", labelKey: "gameOptions.seVolume" },
      ];
    },
  },
};
