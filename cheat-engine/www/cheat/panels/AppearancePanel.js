// @ts-check
import { Alert } from "../js/AlertHelper.js";
import PanelHeader from "../components/PanelHeader.js";
import SectionCard from "../components/SectionCard.js";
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

  components: { PanelHeader, SectionCard },

  template: `
<v-card class="panel-root ma-0 pa-0" flat>
    <panel-header
        :title="t('appearance.title')"
        icon="mdi-palette-outline">
        <template #actions>
            <v-btn size="x-small" variant="text" @click="reset">{{ t("appearance.reset") }}</v-btn>
        </template>
    </panel-header>

    <section-card
        :title="t('appearance.opacity')"
        icon="mdi-opacity">
        <div class="d-flex align-center">
            <v-spacer></v-spacer>
            <span class="text-body-small">{{ opacityPercent }}%</span>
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
    </section-card>

    <section-card
        :title="t('common.sectionDisplay')"
        icon="mdi-theme-light-dark">
        <v-checkbox
            v-model="darkTheme"
            density="compact"
            hide-details
            :label="t('appearance.darkTheme')"
            @update:model-value="onThemeChange">
        </v-checkbox>
    </section-card>

    <section-card
        :title="t('appearance.accent')"
        icon="mdi-palette-swatch-outline">
        <div class="d-flex align-center flex-wrap" style="gap: 8px;">
            <v-btn
                v-for="color in accentColors"
                :key="color"
                icon
                size="small"
                variant="flat"
                rounded="circle"
                class="accent-swatch"
                :class="{ 'accent-swatch--active': color === accent }"
                :style="{ backgroundColor: color }"
                :title="color"
                @click="setAccent(color)">
                <v-icon v-if="color === accent" size="small" color="white">mdi-check</v-icon>
            </v-btn>
        </div>
    </section-card>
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
