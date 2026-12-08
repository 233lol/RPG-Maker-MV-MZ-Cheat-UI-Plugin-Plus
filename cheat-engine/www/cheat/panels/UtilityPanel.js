// @ts-check
import RefreshButton from "../components/RefreshButton.js";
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

  components: { RefreshButton },

  template: `
<v-card flat class="ma-0 pa-0">
    <div class="d-flex align-center">
        <span class="text-title-medium">{{ t("utility.title") }}</span>
        <v-spacer></v-spacer>
        <refresh-button @click="initializeVariables"></refresh-button>
    </div>

    <v-card-subtitle class="pa-0 mt-2">{{ t("utility.pictures") }}</v-card-subtitle>
    <div v-if="pictures.length === 0" class="text-body-small text-grey-lighten-1">
        {{ t("utility.noPictures") }}
    </div>
    <div
        v-for="picture in pictures"
        :key="picture.id"
        class="d-flex align-center">
        <span class="flex-grow-1 text-body-small">
            {{ t("utility.pictureMeta", { id: picture.id, x: picture.x, y: picture.y, name: picture.name }) }}
        </span>
        <v-btn icon size="x-small" :title="t('utility.erasePicture')" @click="erasePicture(picture.id)">
            <v-icon size="small">mdi-close</v-icon>
        </v-btn>
    </div>
    <v-btn
        size="small"
        class="mt-1"
        :disabled="pictures.length === 0"
        @click="eraseAllPictures">
        {{ t("utility.eraseAllPictures") }}
    </v-btn>

    <v-card-subtitle class="pa-0 mt-4">{{ t("utility.screenEffects") }}</v-card-subtitle>
    <div
        v-for="effect in effectRows"
        :key="effect.kind"
        class="d-flex align-center">
        <span class="flex-grow-1 text-body-small">
            {{ t(effect.labelKey) }} ·
            {{ effect.active ? t("utility.active") : t("utility.inactive") }}
        </span>
        <v-btn
            size="x-small"
            variant="text"
            :disabled="!effect.active"
            @click="clearEffect(effect.kind)">
            {{ t("utility.clearEffect") }}
        </v-btn>
    </div>
    <v-btn size="small" class="mt-1" @click="clearAllEffects">
        {{ t("utility.clearAllEffects") }}
    </v-btn>

    <v-card-subtitle class="pa-0 mt-4">{{ t("utility.audio") }}</v-card-subtitle>
    <div
        v-for="channel in audioRows"
        :key="channel.kind"
        class="d-flex align-center">
        <span class="flex-grow-1 text-body-small">
            {{ t(channel.labelKey) }} · {{ channel.name || t("utility.noAudio") }}
        </span>
        <v-btn
            size="x-small"
            variant="text"
            :disabled="!channel.name"
            @click="stopAudio(channel.kind)">
            {{ t("utility.stop") }}
        </v-btn>
    </div>
    <v-btn size="small" class="mt-1" @click="stopAllAudio">
        {{ t("utility.stopAllAudio") }}
    </v-btn>

    <v-card-subtitle class="pa-0 mt-4">{{ t("utility.timer") }}</v-card-subtitle>
    <div class="text-body-small">
        {{ t("utility.timerState", { time: timer.seconds, running: timer.working ? t("utility.running") : t("utility.stopped") }) }}
    </div>
    <div class="d-flex align-center mt-1" style="gap: 8px;">
        <v-text-field
            v-model.number="timerInput"
            type="number"
            min="0"
            density="compact"
            variant="outlined"
            hide-details
            :label="t('utility.timerSeconds')"
            style="max-width: 130px;"
            @keydown.stop></v-text-field>
        <v-checkbox
            v-model="timerRunning"
            density="compact"
            hide-details
            :label="t('utility.timerRunning')"></v-checkbox>
        <v-btn size="small" @click="applyTimer">{{ t("utility.applyTimer") }}</v-btn>
        <v-btn size="small" variant="text" @click="stopTimer">{{ t("utility.stopTimer") }}</v-btn>
    </div>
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
