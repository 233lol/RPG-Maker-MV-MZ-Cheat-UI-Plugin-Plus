<template>
  <v-card class="panel-section" flat>
    <div v-if="title || icon || $slots.actions" class="panel-section__head">
      <v-icon
        v-if="icon"
        class="panel-section__icon"
        size="16"
        aria-hidden="true"
        >{{ icon }}</v-icon
      >
      <span v-if="title" class="panel-section__title">{{ title }}</span>
      <div v-if="$slots.actions" class="panel-section__actions">
        <slot name="actions"></slot>
      </div>
    </div>
    <div
      :class="['panel-section__body', { 'panel-section__body--flush': flush }]"
    >
      <slot></slot>
    </div>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";

// 面板内的统一区块卡片：可选标题 / 图标 / 右侧操作，内容默认带内边距。
// 复杂内容（表格、列表）用 flush 关闭 body 内边距。
export default defineComponent({
  name: "SectionCard",

  props: {
    title: {
      type: String,
      default: "",
    },
    icon: {
      type: String,
      default: "",
    },
    flush: {
      type: Boolean,
      default: false,
    },
  },
});
</script>
