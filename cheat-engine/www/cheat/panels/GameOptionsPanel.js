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
    <div class="d-flex align-center">
        <span class="text-title-medium">{{ t("gameOptions.title") }}</span>
        <v-spacer></v-spacer>
        <refresh-button @click="initializeVariables"></refresh-button>
    </div>

    <div v-if="!available" class="text-body-small text-grey-lighten-1 mt-2">
        {{ t("gameOptions.unavailable") }}
    </div>

    <template v-else>
        <v-checkbox
            v-model="alwaysDash"
            density="compact"
            hide-details
            :label="t('gameOptions.alwaysDash')"
            @update:model-value="onBooleanChange('alwaysDash', alwaysDash)">
        </v-checkbox>
        <v-checkbox
            v-model="commandRemember"
            density="compact"
            hide-details
            :label="t('gameOptions.commandRemember')"
            @update:model-value="onBooleanChange('commandRemember', commandRemember)">
        </v-checkbox>

        <v-slider
            v-for="volume in volumeRows"
            :key="volume.key"
            v-model="volumes[volume.key]"
            class="mt-2"
            :min="0"
            :max="100"
            :step="1"
            :label="t(volume.labelKey)"
            thumb-label="always"
            hide-details
            @end="onVolumeEnd(volume.key)">
        </v-slider>

        <v-btn size="small" class="mt-2" @click="resetToDefaults">
            {{ t("common.restoreDefault") }}
        </v-btn>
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
