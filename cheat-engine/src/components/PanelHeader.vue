<template>
  <div class="panel-header">
    <v-icon
      v-if="icon"
      class="panel-header__icon"
      size="18"
      aria-hidden="true"
      >{{ icon }}</v-icon
    >
    <span v-if="title" class="panel-header__title">{{ title }}</span>
    <span v-if="subtitle" class="panel-header__subtitle">{{ subtitle }}</span>
    <div v-if="$slots.actions" class="panel-header__actions">
      <slot name="actions"></slot>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";

// 面板统一标题栏：图标 + 标题 + 可选说明 + 右侧操作区。
// 各面板不再各自拼 d-flex / mb-2 / text-title-medium。
export default defineComponent({
  name: "PanelHeader",

  props: {
    title: {
      type: String,
      default: "",
    },
    icon: {
      type: String,
      default: "",
    },
    subtitle: {
      type: String,
      default: "",
    },
  },
});
</script>
