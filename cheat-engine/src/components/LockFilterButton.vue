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
        <v-icon>mdi-filter-variant</v-icon>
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
  LOCK_FILTER_ALL,
  LOCK_FILTER_LOCKED,
  LOCK_FILTER_UNLOCKED,
  getLockFilterOptions,
} from "../js/LockFilter.js";
import { t } from "../js/strings.js";

// 菜单项前的锁图标：表示选项代表的锁定状态，不是按钮本身的状态。
function iconOf(value: string) {
  if (value === LOCK_FILTER_LOCKED) {
    return "mdi-lock";
  }

  if (value === LOCK_FILTER_UNLOCKED) {
    return "mdi-lock-open-variant";
  }

  return "mdi-lock-outline";
}

// 锁定状态过滤的紧凑入口：一个图标按钮 + 下拉菜单。
// 按钮用「过滤」图标而不是锁图标，避免被误认为“一键锁定”操作。
// 之前用 v-select 放在工具栏里会占掉 120px 宽、40px 高，菜单入口只占一个按钮。
export default defineComponent({
  name: "LockFilterButton",

  props: {
    modelValue: {
      type: String,
      default: LOCK_FILTER_ALL,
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
      return getLockFilterOptions();
    },

    // 只有不是「全部」时才高亮，和锁定按钮的灰色 / 琥珀色语义一致。
    active() {
      return this.modelValue !== LOCK_FILTER_ALL;
    },

    currentTitle() {
      const option = getLockFilterOptions().find(
        (item) => item.value === this.modelValue,
      );

      return option ? option.title : t("common.lockFilterAll");
    },

    tooltipText() {
      return t("common.lockFilterValue", { value: this.currentTitle });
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
