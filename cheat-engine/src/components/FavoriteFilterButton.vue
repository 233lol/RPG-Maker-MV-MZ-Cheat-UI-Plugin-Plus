<template>
  <v-menu v-model="menu" location="bottom end">
    <template #activator="{ props }">
      <v-btn
        v-bind="props"
        icon
        :size="size"
        :color="active ? 'warning' : 'grey'"
        :title="tooltipText"
        :aria-label="tooltipText"
      >
        <v-icon>{{ active ? "mdi-star" : "mdi-star-outline" }}</v-icon>
      </v-btn>
    </template>
    <v-list density="compact" min-width="160">
      <v-list-item
        v-for="option in options"
        :key="option.value"
        :prepend-icon="iconOf(option.value)"
        :title="option.title"
        :active="option.value === modelValue"
        active-color="warning"
        @click="select(option.value)"
      >
      </v-list-item>
    </v-list>
  </v-menu>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import {
  FAVORITE_FILTER_ALL,
  FAVORITE_FILTER_ONLY,
  getFavoriteFilterOptions,
} from "../js/FavoriteFilter.js";
import { t } from "../js/strings.js";

function iconOf(value: string) {
  return value === FAVORITE_FILTER_ONLY ? "mdi-star" : "mdi-star-outline";
}

// 收藏过滤入口：和锁定过滤一样用图标按钮 + 菜单，工具栏不额外占宽度。
// 收藏只改变「显示哪些行」，不会重排列表。
export default defineComponent({
  name: "FavoriteFilterButton",

  props: {
    modelValue: {
      type: String,
      default: FAVORITE_FILTER_ALL,
    },
    size: {
      type: String,
      default: "x-small",
    },
  },

  emits: ["update:modelValue"],

  data() {
    return { menu: false };
  },

  computed: {
    options() {
      return getFavoriteFilterOptions();
    },

    active() {
      return this.modelValue !== FAVORITE_FILTER_ALL;
    },

    currentTitle() {
      const option = getFavoriteFilterOptions().find(
        (item) => item.value === this.modelValue,
      );

      return option ? option.title : t("common.favoriteFilterAll");
    },

    tooltipText() {
      return t("common.favoriteFilterValue", { value: this.currentTitle });
    },
  },

  methods: {
    iconOf,

    select(value: any) {
      this.menu = false;

      if (value === this.modelValue) {
        return;
      }

      this.$emit("update:modelValue", value);
    },
  },
});
</script>
