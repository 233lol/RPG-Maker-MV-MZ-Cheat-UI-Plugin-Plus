<template>
  <div class="empty-hint">
    <v-icon v-if="icon" size="20" aria-hidden="true">{{ icon }}</v-icon>
    <span v-if="text">{{ text }}</span>
    <slot></slot>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";

// 统一空状态：居中图标 + 文案，避免各面板用不同字号 / 间距。
export default defineComponent({
  name: "EmptyHint",

  props: {
    text: {
      type: String,
      default: "",
    },
    icon: {
      type: String,
      default: "mdi-information-outline",
    },
  },
});
</script>
