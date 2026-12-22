<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('appearance.title')" icon="mdi-palette-outline">
      <template #actions>
        <v-btn size="x-small" variant="text" @click="reset">{{
          t("appearance.reset")
        }}</v-btn>
      </template>
    </panel-header>

    <section-card :title="t('appearance.opacity')" icon="mdi-opacity">
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('appearance.resetSection')"
          :aria-label="t('appearance.resetSection')"
          @click="resetSection('opacity')"
        >
          <v-icon size="small">mdi-restore</v-icon>
        </v-btn>
      </template>
      <div class="d-flex align-center">
        <v-spacer></v-spacer>
        <span class="text-body-small">{{ opacityPercent }}%</span>
      </div>
      <v-slider
        v-model="opacity"
        :aria-label="t('appearance.opacity')"
        :min="10"
        :max="100"
        :step="5"
        hide-details
        thumb-label="always"
        @update:model-value="onOpacityInput"
        @end="onOpacityEnd"
      >
      </v-slider>
    </section-card>

    <section-card
      :title="t('common.sectionDisplay')"
      icon="mdi-theme-light-dark"
    >
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('appearance.resetSection')"
          :aria-label="t('appearance.resetSection')"
          @click="resetSection('display')"
        >
          <v-icon size="small">mdi-restore</v-icon>
        </v-btn>
      </template>
      <v-checkbox
        v-model="darkTheme"
        density="compact"
        hide-details
        :label="t('appearance.darkTheme')"
        @update:model-value="onThemeChange"
      >
      </v-checkbox>
      <v-checkbox
        v-model="highContrast"
        density="compact"
        hide-details
        :label="t('appearance.highContrast')"
        @update:model-value="onHighContrastChange"
      >
      </v-checkbox>
      <v-checkbox
        v-model="gameFont"
        density="compact"
        hide-details
        :label="t('appearance.gameFont')"
        @update:model-value="onGameFontChange"
      >
      </v-checkbox>
      <v-checkbox
        v-model="sidebarVisible"
        density="compact"
        hide-details
        :label="t('appearance.sidebarVisible')"
        @update:model-value="onSidebarChange"
      >
      </v-checkbox>
      <v-checkbox
        v-model="fadeWhenIdle"
        density="compact"
        hide-details
        :label="t('appearance.fadeWhenIdle')"
        @update:model-value="onFadeChange"
      >
      </v-checkbox>
      <v-select
        v-model="themeStyle"
        :items="themeStyleOptions"
        item-title="title"
        item-value="value"
        :label="t('appearance.themeStyle')"
        hide-details
        class="mt-2"
        @update:model-value="onThemeStyleChange"
      >
      </v-select>
    </section-card>

    <section-card :title="t('appearance.uiScale')" icon="mdi-format-size">
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('appearance.resetSection')"
          :aria-label="t('appearance.resetSection')"
          @click="resetSection('scale')"
        >
          <v-icon size="small">mdi-restore</v-icon>
        </v-btn>
      </template>
      <div class="d-flex align-center">
        <v-spacer></v-spacer>
        <span class="text-body-small">{{ uiScalePercent }}%</span>
      </div>
      <v-slider
        v-model="uiScale"
        :aria-label="t('appearance.uiScale')"
        :min="85"
        :max="130"
        :step="5"
        hide-details
        thumb-label="always"
        @update:model-value="onScaleInput"
        @end="onScaleEnd"
      >
      </v-slider>
    </section-card>

    <section-card :title="t('appearance.windowSize')" icon="mdi-crop-free">
      <div class="d-flex flex-wrap align-center ga-2">
        <v-text-field
          v-model.number="windowWidth"
          type="number"
          :min="480"
          :max="4000"
          :label="t('appearance.width')"
          hide-details
          style="max-width: 110px"
          @keydown.stop
        >
        </v-text-field>
        <v-text-field
          v-model.number="windowHeight"
          type="number"
          :min="320"
          :max="3000"
          :label="t('appearance.height')"
          hide-details
          style="max-width: 110px"
          @keydown.stop
        >
        </v-text-field>
        <v-btn size="small" color="primary" variant="tonal" @click="applySize">
          {{ t("appearance.applySize") }}
        </v-btn>
        <v-btn size="small" variant="text" @click="syncSize">
          {{ t("common.restoreDefault") }}
        </v-btn>
      </div>
    </section-card>

    <section-card :title="t('appearance.language')" icon="mdi-translate">
      <div class="d-flex align-center flex-wrap" style="gap: 8px">
        <v-menu location="bottom" :attach="'#app'" :min-width="0">
          <template #activator="{ props }">
            <v-btn
              v-bind="props"
              size="x-small"
              variant="tonal"
              class="text-none"
              append-icon="mdi-menu-down"
            >
              {{ localeTitle }}
            </v-btn>
          </template>
          <v-list
            density="compact"
            :selected="[locale]"
            class="cheat-locale-menu py-0"
          >
            <v-list-item
              v-for="option in localeOptions"
              :key="option.value"
              :value="option.value"
              density="compact"
              class="cheat-locale-menu-item"
              @click="onLocaleChange(option.value)"
            >
              <v-list-item-title>{{ option.title }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
      </div>
    </section-card>

    <section-card
      :title="t('appearance.accent')"
      icon="mdi-palette-swatch-outline"
    >
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('appearance.resetSection')"
          :aria-label="t('appearance.resetSection')"
          @click="resetSection('accent')"
        >
          <v-icon size="small">mdi-restore</v-icon>
        </v-btn>
      </template>
      <div class="d-flex align-center flex-wrap" style="gap: 8px">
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
          :aria-label="t('appearance.accentSwatchLabel', { color })"
          :aria-pressed="color === accent ? 'true' : 'false'"
          @click="setAccent(color)"
        >
          <v-icon
            v-if="color === accent"
            size="small"
            :style="{ color: accentTextColor }"
            >mdi-check</v-icon
          >
        </v-btn>
      </div>

      <div class="d-flex align-center flex-wrap ga-2 mt-3">
        <label
          class="appearance-color-picker"
          :title="t('appearance.customAccent')"
        >
          <input
            type="color"
            :value="accent"
            :aria-label="t('appearance.customAccent')"
            @change="onNativeColorChange"
          />
        </label>
        <v-text-field
          v-model="customAccent"
          :label="t('appearance.customAccentHex')"
          hide-details
          maxlength="7"
          style="max-width: 128px"
          @keydown.stop
          @keydown.enter.prevent="applyCustomAccent"
        >
        </v-text-field>
        <v-btn
          size="small"
          variant="tonal"
          color="primary"
          @click="applyCustomAccent"
        >
          {{ t("appearance.applyAccent") }}
        </v-btn>
        <span
          class="appearance-accent-preview"
          :style="{
            backgroundColor: accent,
            color: accentTextColor,
          }"
        >
          {{ t("appearance.accentPreview") }}
        </span>
        <v-chip size="x-small" variant="tonal" color="success">
          {{ contrastSummary }}
        </v-chip>
      </div>
    </section-card>
  </v-card>
</template>

<script lang="ts">
import { Alert } from "../js/AlertHelper.js";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import {
  ACCENT_COLORS,
  DEFAULT_APPEARANCE,
  getAppearance,
  getContrastRatio,
  normalizeAccentColor,
  pickContrastTextTriplet,
  resetAppearance,
  setAppearance,
} from "../js/Appearance.js";
import { saveLocale } from "../js/LocaleService.js";
import { getAvailableLocales, getLocale, setLocale, t } from "../js/strings.js";
import { defineComponent } from "../libs/vue.js";

export default defineComponent({
  name: "AppearancePanel",

  components: { PanelHeader, SectionCard },

  data() {
    const appearance = getAppearance();

    return {
      opacity: Math.round(appearance.opacity * 100),
      darkTheme: appearance.theme === "dark",
      highContrast: appearance.highContrast,
      gameFont: appearance.gameFont,
      sidebarVisible: appearance.sidebarVisible,
      fadeWhenIdle: appearance.fadeWhenIdle,
      themeStyle: appearance.themeStyle,
      uiScale: Math.round(appearance.uiScale * 100),
      accent: appearance.accent,
      customAccent: appearance.accent,
      accentColors: ACCENT_COLORS,
      appearance: appearance,
      windowWidth: 775,
      windowHeight: 550,
      locale: getLocale(),
      localeOptions: getAvailableLocales(),
    };
  },

  created() {
    this.syncFromAppearance();
  },

  mounted() {
    this.syncSize();
  },

  methods: {
    t,

    syncFromAppearance() {
      const appearance = getAppearance();

      this.appearance = appearance;
      this.opacity = Math.round(appearance.opacity * 100);
      this.darkTheme = appearance.theme === "dark";
      this.highContrast = appearance.highContrast;
      this.gameFont = appearance.gameFont;
      this.sidebarVisible = appearance.sidebarVisible;
      this.fadeWhenIdle = appearance.fadeWhenIdle;
      this.themeStyle = appearance.themeStyle;
      this.uiScale = Math.round(appearance.uiScale * 100);
      this.accent = appearance.accent;
      this.customAccent = appearance.accent;
    },

    onOpacityInput(value: any) {
      const percent = Math.min(100, Math.max(10, Number(value) || 10));

      try {
        document.documentElement.style.setProperty(
          "--cheat-window-opacity",
          String(percent / 100),
        );
      } catch (error: any) {
        // 非浏览器环境忽略
      }
    },

    onOpacityEnd(value: any) {
      const percent = Math.min(100, Math.max(10, Number(value) || 10));
      setAppearance({ opacity: percent / 100 });
      this.syncFromAppearance();
    },

    onThemeChange(dark: any) {
      setAppearance({ theme: dark ? "dark" : "light" });
      this.syncFromAppearance();
    },

    onHighContrastChange(enabled: any) {
      setAppearance({ highContrast: !!enabled });
      this.syncFromAppearance();
    },

    onScaleInput(value: any) {
      const percent = Math.min(130, Math.max(85, Number(value) || 100));

      try {
        document.documentElement.style.setProperty(
          "--cheat-ui-scale",
          String(percent / 100),
        );
      } catch (error: any) {
        // 非浏览器环境忽略
      }
    },

    onScaleEnd(value: any) {
      const percent = Math.min(130, Math.max(85, Number(value) || 100));
      setAppearance({ uiScale: percent / 100 });
      this.syncFromAppearance();
    },

    onGameFontChange(enabled: any) {
      setAppearance({ gameFont: !!enabled });
      this.syncFromAppearance();
    },

    onSidebarChange(visible: any) {
      setAppearance({ sidebarVisible: !!visible });
      this.syncFromAppearance();
    },

    onFadeChange(enabled: any) {
      setAppearance({ fadeWhenIdle: !!enabled });
      this.syncFromAppearance();
    },

    onThemeStyleChange(style: any) {
      setAppearance({ themeStyle: style === "legacy" ? "legacy" : "current" });
      this.syncFromAppearance();
    },

    syncSize() {
      try {
        const root =
          typeof document !== "undefined" && document
            ? document.querySelector(".cheat-window")
            : null;
        const rect = root ? root.getBoundingClientRect() : null;

        if (rect && rect.width > 0 && rect.height > 0) {
          this.windowWidth = Math.round(rect.width);
          this.windowHeight = Math.round(rect.height);
        }
      } catch (error: any) {
        // 非浏览器环境忽略
      }
    },

    applySize() {
      const width = Math.max(
        480,
        Math.min(4000, Number(this.windowWidth) || 0),
      );
      const height = Math.max(
        320,
        Math.min(3000, Number(this.windowHeight) || 0),
      );

      this.windowWidth = width;
      this.windowHeight = height;

      try {
        window.dispatchEvent(
          new CustomEvent("cheat-window-resize", {
            detail: { width, height },
          }),
        );
      } catch (error: any) {
        // 非浏览器环境忽略
      }
    },

    setAccent(color: string) {
      const normalized = normalizeAccentColor(color);

      if (!normalized) {
        Alert.warn(t("appearance.accentInvalid"));
        this.customAccent = this.accent;
        return false;
      }

      setAppearance({ accent: normalized });
      this.syncFromAppearance();
      return true;
    },

    onNativeColorChange(event: any) {
      const value = event && event.target ? event.target.value : "";
      this.setAccent(value);
    },

    applyCustomAccent() {
      if (normalizeAccentColor(this.customAccent) === this.accent) {
        this.customAccent = this.accent;
        return;
      }

      if (!this.setAccent(this.customAccent)) {
        this.customAccent = this.accent;
      }
    },

    resetSection(section: string) {
      if (section === "opacity") {
        setAppearance({ opacity: DEFAULT_APPEARANCE.opacity });
      } else if (section === "display") {
        setAppearance({
          theme: DEFAULT_APPEARANCE.theme,
          highContrast: DEFAULT_APPEARANCE.highContrast,
          gameFont: DEFAULT_APPEARANCE.gameFont,
          sidebarVisible: DEFAULT_APPEARANCE.sidebarVisible,
          fadeWhenIdle: DEFAULT_APPEARANCE.fadeWhenIdle,
          themeStyle: DEFAULT_APPEARANCE.themeStyle,
        });
      } else if (section === "scale") {
        setAppearance({ uiScale: DEFAULT_APPEARANCE.uiScale });
      } else if (section === "accent") {
        setAppearance({ accent: DEFAULT_APPEARANCE.accent });
      } else {
        return;
      }

      this.syncFromAppearance();
    },

    async onLocaleChange(locale: string) {
      if (!locale || locale === getLocale()) {
        return;
      }

      // 非默认语言会先动态加载文案；失败时保持原语言，也不写入设置。
      const changed = await setLocale(locale);

      if (!changed || getLocale() !== locale) {
        return;
      }

      saveLocale(locale);
      // 只切换运行时语言；t() 的响应式版本号会让界面自动更新，
      // 不重载游戏窗口，也不重建作弊窗口。
      this.locale = locale;
    },

    reset() {
      resetAppearance();
      this.syncFromAppearance();
      Alert.success(t("appearance.resetDone"));
    },
  },

  computed: {
    themeStyleOptions() {
      return [
        { title: t("appearance.themeCurrent"), value: "current" },
        { title: t("appearance.themeLegacy"), value: "legacy" },
      ];
    },

    localeTitle() {
      const option = this.localeOptions.find(
        (item: any) => item.value === this.locale,
      );

      return option ? option.title : this.locale;
    },

    opacityPercent() {
      return Math.round(
        Math.min(1, Math.max(0.1, Number(this.opacity) / 100)) * 100,
      );
    },

    defaultAccent() {
      return DEFAULT_APPEARANCE.accent;
    },

    uiScalePercent() {
      return Math.round(
        Math.min(1.3, Math.max(0.85, Number(this.uiScale) / 100)) * 100,
      );
    },

    accentTextColor() {
      return pickContrastTextTriplet(this.accent) === "0,0,0"
        ? "#000000"
        : "#ffffff";
    },

    contrastSummary() {
      const ratio = getContrastRatio(this.accentTextColor, this.accent);

      return t("appearance.contrastRatio", { ratio: ratio.toFixed(2) });
    },
  },
});
</script>
