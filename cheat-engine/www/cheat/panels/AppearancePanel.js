// @ts-check
import { Alert } from "../js/AlertHelper.js";
import {
  ACCENT_COLORS,
  DEFAULT_APPEARANCE,
  getAppearance,
  resetAppearance,
  setAppearance,
} from "../js/Appearance.js";
import { t } from "../js/strings.js";

export default {
  name: "AppearancePanel",

  template: `
<v-card flat class="ma-0 pa-0">
    <div class="d-flex align-center">
        <span class="text-title-medium">{{ t("appearance.title") }}</span>
        <v-spacer></v-spacer>
        <v-btn size="small" variant="text" @click="reset">{{ t("appearance.reset") }}</v-btn>
    </div>

    <div class="text-body-small mt-3">
        {{ t("appearance.opacity") }} · {{ opacityPercent }}%
    </div>
    <v-slider
        v-model="opacity"
        :min="10"
        :max="100"
        :step="5"
        hide-details
        thumb-label="always"
        @update:model-value="onOpacityInput"
        @end="onOpacityEnd">
    </v-slider>

    <v-checkbox
        v-model="darkTheme"
        class="mt-2"
        density="compact"
        hide-details
        :label="t('appearance.darkTheme')"
        @update:model-value="onThemeChange">
    </v-checkbox>

    <div class="text-body-small mt-4">{{ t("appearance.accent") }}</div>
    <div class="d-flex align-center flex-wrap mt-1" style="gap: 6px;">
        <v-btn
            v-for="color in accentColors"
            :key="color"
            icon
            size="small"
            variant="flat"
            :style="{ backgroundColor: color }"
            :title="color"
            @click="setAccent(color)">
            <v-icon v-if="color === accent" size="small" color="white">mdi-check</v-icon>
        </v-btn>
    </div>
</v-card>
    `,

  data() {
    const appearance = getAppearance();

    return {
      opacity: Math.round(appearance.opacity * 100),
      darkTheme: appearance.theme === "dark",
      accent: appearance.accent,
      accentColors: ACCENT_COLORS,
      appearance: appearance,
    };
  },

  created() {
    this.syncFromAppearance();
  },

  methods: {
    t,

    syncFromAppearance() {
      const appearance = getAppearance();

      this.appearance = appearance;
      this.opacity = Math.round(appearance.opacity * 100);
      this.darkTheme = appearance.theme === "dark";
      this.accent = appearance.accent;
    },

    onOpacityInput(value) {
      const percent = Math.min(100, Math.max(10, Number(value) || 10));

      try {
        document.documentElement.style.setProperty(
          "--cheat-window-opacity",
          String(percent / 100),
        );
      } catch (error) {
        // 非浏览器环境忽略
      }
    },

    onOpacityEnd(value) {
      const percent = Math.min(100, Math.max(10, Number(value) || 10));
      setAppearance({ opacity: percent / 100 });
      this.syncFromAppearance();
    },

    onThemeChange(dark) {
      setAppearance({ theme: dark ? "dark" : "light" });
      this.syncFromAppearance();
    },

    setAccent(color) {
      setAppearance({ accent: color });
      this.syncFromAppearance();
    },

    reset() {
      resetAppearance();
      this.syncFromAppearance();
      Alert.success(t("appearance.resetDone"));
    },
  },

  computed: {
    opacityPercent() {
      return Math.round(
        Math.min(1, Math.max(0.1, Number(this.opacity) / 100)) * 100,
      );
    },

    defaultAccent() {
      return DEFAULT_APPEARANCE.accent;
    },
  },
};
