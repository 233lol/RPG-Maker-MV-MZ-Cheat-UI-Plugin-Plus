<template>
  <v-dialog
    :model-value="modelValue"
    max-width="620"
    scrollable
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card class="feature-finder">
      <div class="feature-finder__head">
        <v-icon size="small" aria-hidden="true">mdi-magnify</v-icon>
        <span class="feature-finder__title">{{
          t("featureFinder.title")
        }}</span>
        <span class="text-caption text-medium-emphasis">{{
          resultSummary
        }}</span>
        <v-spacer></v-spacer>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('common.close')"
          :aria-label="t('common.close')"
          @click="$emit('update:modelValue', false)"
        >
          <v-icon size="small">mdi-close</v-icon>
        </v-btn>
      </div>

      <div class="feature-finder__search">
        <v-text-field
          ref="search"
          v-model="search"
          :placeholder="t('featureFinder.searchPlaceholder')"
          :label="t('featureFinder.searchPlaceholder')"
          hide-details
          autofocus
          clearable
          @keydown.stop="onKeyDown"
        >
          <template #prepend-inner>
            <v-icon size="small">mdi-magnify</v-icon>
          </template>
        </v-text-field>
      </div>

      <div class="feature-finder__hint text-caption text-medium-emphasis">
        {{ t("featureFinder.hint") }}
      </div>

      <div
        v-if="results.length > 0"
        class="feature-finder__results"
        role="listbox"
        :aria-label="t('featureFinder.resultsLabel')"
      >
        <button
          v-for="(entry, index) in results"
          :key="entry.id"
          type="button"
          role="option"
          class="feature-finder__item"
          :class="{ 'is-active': index === selectedIndex }"
          :aria-selected="index === selectedIndex ? 'true' : 'false'"
          @click="choose(entry)"
          @mouseenter="selectedIndex = index"
        >
          <span class="feature-finder__label">{{ entry.label }}</span>
          <span class="feature-finder__type">{{ typeLabel(entry.type) }}</span>
          <kbd v-if="entry.shortcut" class="feature-finder__key">{{
            entry.shortcut
          }}</kbd>
        </button>
      </div>
      <div
        v-else
        class="feature-finder__empty text-body-small text-medium-emphasis"
      >
        {{ t("featureFinder.noResults") }}
      </div>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import {
  searchFeatures,
  type FeatureEntry,
  type FeatureType,
} from "../js/FeatureCatalog.js";
import { t } from "../js/strings.js";

export default defineComponent({
  name: "FeatureFinder",

  props: {
    modelValue: {
      type: Boolean,
      default: false,
    },
    entries: {
      type: Array,
      default: () => [],
    },
  },

  emits: ["update:modelValue", "select"],

  data() {
    return {
      search: "",
      selectedIndex: 0,
    };
  },

  computed: {
    results(): FeatureEntry[] {
      return searchFeatures(this.search, this.entries as FeatureEntry[]);
    },

    resultSummary(): string {
      return t("featureFinder.results", { count: this.results.length });
    },
  },

  watch: {
    search() {
      this.selectedIndex = 0;
    },

    selectedIndex() {
      this.ensureVisible();
    },

    modelValue(open: boolean) {
      if (open) {
        this.search = "";
        this.selectedIndex = 0;
        this.$nextTick(() => {
          const field = this.$refs.search as any;

          if (field && typeof field.focus === "function") {
            field.focus();
          }
        });
      }
    },
  },

  methods: {
    t,

    typeLabel(type: FeatureType): string {
      if (type === "setting") {
        return t("featureFinder.typeSetting");
      }

      if (type === "shortcut") {
        return t("featureFinder.typeShortcut");
      }

      return t("featureFinder.typePanel");
    },

    onKeyDown(event: any) {
      const key = event && event.key;

      if (key === "ArrowDown") {
        event.preventDefault();
        this.moveSelection(1);
        return;
      }

      if (key === "ArrowUp") {
        event.preventDefault();
        this.moveSelection(-1);
        return;
      }

      if (key === "Enter") {
        event.preventDefault();

        const entry = this.results[this.selectedIndex];

        if (entry) {
          this.choose(entry);
        }
        return;
      }

      if (key === "Escape") {
        event.preventDefault();
        this.$emit("update:modelValue", false);
      }
    },

    moveSelection(delta: number) {
      const total = this.results.length;

      if (total === 0) {
        return;
      }

      this.selectedIndex = (this.selectedIndex + delta + total) % total;
    },

    choose(entry: FeatureEntry) {
      this.$emit("select", entry);
      this.$emit("update:modelValue", false);
    },

    ensureVisible() {
      this.$nextTick(() => {
        const root = this.$el as any;

        if (!root || typeof root.querySelector !== "function") {
          return;
        }

        const active = root.querySelector(".feature-finder__item.is-active");

        if (active && typeof active.scrollIntoView === "function") {
          active.scrollIntoView({ block: "nearest" });
        }
      });
    },
  },
});
</script>
