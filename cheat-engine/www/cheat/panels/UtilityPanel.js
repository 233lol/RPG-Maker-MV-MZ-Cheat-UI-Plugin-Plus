// @ts-check
import RefreshButton from "../components/RefreshButton.js";
import PanelHeader from "../components/PanelHeader.js";
import EmptyHint from "../components/EmptyHint.js";
import { Alert } from "../js/AlertHelper.js";
import { requireGameReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { t } from "../js/strings.js";
import { UtilityCheat } from "../js/UtilityCheat.js";

const EFFECT_LABELS = {
  fade: "utility.effectFade",
  tone: "utility.effectTone",
  flash: "utility.effectFlash",
  shake: "utility.effectShake",
  weather: "utility.effectWeather",
};

const AUDIO_LABELS = {
  bgm: "utility.bgm",
  bgs: "utility.bgs",
  me: "utility.me",
};

export default {
  name: "UtilityPanel",

  mixins: [gameDataWatcherMixin],

  components: { EmptyHint, PanelHeader, RefreshButton },

  template: `
<v-card class="panel-root ma-0 pa-0" flat>
    <panel-header
        :title="t('utility.title')"
        icon="mdi-toolbox-outline">
        <template #actions>
            <refresh-button
                variant="text"
                @click="initializeVariables">
            </refresh-button>
        </template>
    </panel-header>

    <v-card variant="tonal" class="panel-section mb-2">
        <v-card-item class="py-1">
            <template #prepend>
                <v-icon size="small" class="mr-2">mdi-image-multiple-outline</v-icon>
            </template>
            <template #title>
                <span class="text-body-medium">{{ t("utility.pictures") }}</span>
            </template>
            <template #append>
                <v-btn
                    size="x-small"
                    variant="text"
                    color="error"
                    :disabled="pictures.length === 0"
                    @click="eraseAllPictures">
                    {{ t("utility.eraseAllPictures") }}
                </v-btn>
            </template>
        </v-card-item>
        <v-divider></v-divider>
        <v-list v-if="pictures.length > 0" density="compact" class="py-0">
            <v-list-item
                v-for="picture in pictures"
                :key="picture.id"
                class="py-1">
                <template #prepend>
                    <v-icon size="small" class="mr-3 text-medium-emphasis">mdi-image-outline</v-icon>
                </template>
                <v-list-item-title class="text-body-small text-truncate">
                    {{ picture.name }}
                </v-list-item-title>
                <v-list-item-subtitle class="text-caption">
                    #{{ picture.id }} · ({{ picture.x }}, {{ picture.y }})
                </v-list-item-subtitle>
                <template #append>
                    <v-btn
                        icon
                        size="x-small"
                        variant="text"
                        :title="t('utility.erasePicture')"
                        @click="erasePicture(picture.id)">
                        <v-icon size="small">mdi-close</v-icon>
                    </v-btn>
                </template>
            </v-list-item>
        </v-list>
        <empty-hint
            v-else
            :text="t('utility.noPictures')"
            icon="mdi-image-off-outline">
        </empty-hint>
    </v-card>

    <v-card variant="tonal" class="panel-section mb-2">
        <v-card-item class="py-1">
            <template #prepend>
                <v-icon size="small" class="mr-2">mdi-auto-fix</v-icon>
            </template>
            <template #title>
                <span class="text-body-medium">{{ t("utility.screenEffects") }}</span>
            </template>
            <template #append>
                <v-btn size="x-small" variant="text" @click="clearAllEffects">
                    {{ t("utility.clearAllEffects") }}
                </v-btn>
            </template>
        </v-card-item>
        <v-divider></v-divider>
        <v-list density="compact" class="py-0">
            <v-list-item
                v-for="effect in effectRows"
                :key="effect.kind"
                class="py-1">
                <template #prepend>
                    <v-icon
                        size="small"
                        class="mr-3"
                        :color="effect.active ? 'success' : 'grey'">
                        {{ effect.active ? "mdi-check-circle" : "mdi-circle-outline" }}
                    </v-icon>
                </template>
                <v-list-item-title class="text-body-small">
                    {{ t(effect.labelKey) }}
                </v-list-item-title>
                <template #append>
                    <v-chip
                        size="x-small"
                        variant="tonal"
                        :color="effect.active ? 'success' : 'grey'">
                        {{ effect.active ? t("utility.active") : t("utility.inactive") }}
                    </v-chip>
                    <v-btn
                        icon
                        size="x-small"
                        variant="text"
                        class="ml-1"
                        :disabled="!effect.active"
                        :title="t('utility.clearEffect')"
                        @click="clearEffect(effect.kind)">
                        <v-icon size="small">mdi-close</v-icon>
                    </v-btn>
                </template>
            </v-list-item>
        </v-list>
    </v-card>

    <v-card variant="tonal" class="panel-section mb-2">
        <v-card-item class="py-1">
            <template #prepend>
                <v-icon size="small" class="mr-2">mdi-volume-high</v-icon>
            </template>
            <template #title>
                <span class="text-body-medium">{{ t("utility.audio") }}</span>
            </template>
            <template #append>
                <v-btn size="x-small" variant="text" color="warning" @click="stopAllAudio">
                    {{ t("utility.stopAllAudio") }}
                </v-btn>
            </template>
        </v-card-item>
        <v-divider></v-divider>
        <v-list density="compact" class="py-0">
            <v-list-item
                v-for="channel in audioRows"
                :key="channel.kind"
                class="py-1">
                <template #prepend>
                    <v-chip size="x-small" variant="flat" color="grey" class="mr-3">
                        {{ t(channel.labelKey) }}
                    </v-chip>
                </template>
                <v-list-item-title class="text-body-small text-truncate">
                    {{ channel.name || t("utility.noAudio") }}
                </v-list-item-title>
                <template #append>
                    <v-btn
                        icon
                        size="x-small"
                        variant="text"
                        :disabled="!channel.name"
                        :title="t('utility.stop')"
                        @click="stopAudio(channel.kind)">
                        <v-icon size="small">mdi-stop</v-icon>
                    </v-btn>
                </template>
            </v-list-item>
        </v-list>
    </v-card>

    <v-card variant="tonal" class="panel-section">
        <v-card-item class="py-1">
            <template #prepend>
                <v-icon size="small" class="mr-2">mdi-timer-outline</v-icon>
            </template>
            <template #title>
                <span class="text-body-medium">{{ t("utility.timer") }}</span>
            </template>
            <template #append>
                <span class="text-caption text-medium-emphasis">
                    {{ t("utility.timerState", { time: timer.seconds, running: timer.working ? t("utility.running") : t("utility.stopped") }) }}
                </span>
            </template>
        </v-card-item>
        <v-divider></v-divider>
        <div class="d-flex flex-wrap align-center px-3 py-2" style="gap: 12px;">
            <v-text-field
                v-model.number="timerInput"
                type="number"
                min="0"
                hide-details
                :label="t('utility.timerSeconds')"
                style="width: 120px; flex: 0 0 120px;"
                @keydown.stop></v-text-field>
            <v-checkbox
                v-model="timerRunning"
                density="compact"
                hide-details
                class="flex-grow-0"
                :label="t('utility.timerRunning')"></v-checkbox>
            <v-btn size="small" color="primary" variant="flat" @click="applyTimer">
                {{ t("utility.applyTimer") }}
            </v-btn>
            <v-btn size="small" variant="text" @click="stopTimer">
                {{ t("utility.stopTimer") }}
            </v-btn>
        </div>
    </v-card>
</v-card>
    `,

  data() {
    return {
      pictures: [],
      effects: {
        fade: false,
        tone: false,
        flash: false,
        shake: false,
        weather: false,
      },
      audio: { bgm: "", bgs: "", me: "" },
      timer: { seconds: 0, frames: 0, working: false },
      timerInput: 60,
      timerRunning: false,
    };
  },

  created() {
    this.initializeVariables();
  },

  methods: {
    t,

    initializeVariables() {
      this.pictures = UtilityCheat.listPictures();
      this.effects = UtilityCheat.getScreenEffects();
      this.audio = UtilityCheat.getAudioState();
      this.timer = UtilityCheat.getTimerState();
      this.timerInput = this.timer.seconds;
      this.timerRunning = false;
    },

    erasePicture(id) {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.erasePicture(id)) {
        this.initializeVariables();
      }
    },

    eraseAllPictures() {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.eraseAllPictures()) {
        Alert.success(t("utility.done"));
        this.initializeVariables();
      }
    },

    clearEffect(kind) {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.clearScreenEffect(kind)) {
        this.initializeVariables();
      }
    },

    clearAllEffects() {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.clearAllScreenEffects()) {
        this.initializeVariables();
      }
    },

    stopAudio(kind) {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.stopAudio(kind)) {
        this.initializeVariables();
      }
    },

    stopAllAudio() {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.stopAllAudio()) {
        Alert.success(t("utility.done"));
        this.initializeVariables();
      }
    },

    applyTimer() {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.setTimer(this.timerInput, this.timerRunning)) {
        this.initializeVariables();
        this.timerRunning = UtilityCheat.getTimerState().working;
      }
    },

    stopTimer() {
      if (!requireGameReady(t("features.utility"))) {
        return;
      }

      if (UtilityCheat.stopTimer()) {
        this.initializeVariables();
      }
    },
  },

  computed: {
    effectRows() {
      return Object.keys(EFFECT_LABELS).map((kind) => ({
        kind,
        labelKey: EFFECT_LABELS[kind],
        active: !!this.effects[kind],
      }));
    },

    audioRows() {
      return Object.keys(AUDIO_LABELS).map((kind) => ({
        kind,
        labelKey: AUDIO_LABELS[kind],
        name: this.audio[kind],
      }));
    },
  },
};
