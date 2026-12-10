<template>
  <v-tooltip location="bottom">
    <template #activator="{ props }">
      <v-btn
        :color="color"
        :size="size"
        icon
        :variant="variant"
        :class="btnClass"
        :style="btnStyle || undefined"
        :aria-label="resolvedTooltip"
        v-bind="props"
        @click="$emit('click')"
      >
        <v-icon :size="iconSize || undefined" aria-hidden="true">{{
          icon
        }}</v-icon>
      </v-btn>
    </template>
    <span>{{ resolvedTooltip }}</span>
  </v-tooltip>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import type { PropType } from "../libs/vue.js";
import { t } from "../js/strings.js";

// 面板通用的「重新加载游戏数据」按钮。
export default defineComponent({
  name: "RefreshButton",

  props: {
    tooltip: {
      type: String,
      default: "",
    },
    color: {
      type: String,
      default: "primary",
    },
    size: {
      type: String,
      default: "x-small",
    },
    icon: {
      type: String,
      default: "mdi-refresh",
    },
    iconSize: {
      type: String,
      default: "",
    },
    variant: {
      type: String as PropType<
        "text" | "flat" | "elevated" | "outlined" | "plain" | "tonal"
      >,
      default: undefined,
    },
    btnClass: {
      type: String,
      default: "",
    },
    btnStyle: {
      type: [String, Object],
      default: "",
    },
  },

  emits: ["click"],

  computed: {
    resolvedTooltip() {
      return this.tooltip || t("common.reloadGameData");
    },
  },
});
</script>
