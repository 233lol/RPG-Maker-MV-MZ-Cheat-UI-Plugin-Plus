<template>
  <v-checkbox
    v-if="showIds"
    density="compact"
    hide-details
    :model-value="hideIds"
    :label="t('common.hideIds')"
    @update:model-value="onHideIdsChange"
  >
  </v-checkbox>
  <v-checkbox
    v-if="showImages"
    density="compact"
    hide-details
    :model-value="hideImages"
    :label="t('common.hideImages')"
    @update:model-value="onHideImagesChange"
  >
  </v-checkbox>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";

/**
 * 表格通用的「隐藏编号 / 隐藏图标」开关。各表格按自己能隐藏的列传
 * `showIds` / `showImages`，状态仍由 tablePanelMixin 持久化。
 */
export default defineComponent({
  name: "TableDisplayToggles",

  props: {
    hideIds: {
      type: Boolean,
      default: false,
    },
    hideImages: {
      type: Boolean,
      default: false,
    },
    showIds: {
      type: Boolean,
      default: true,
    },
    showImages: {
      type: Boolean,
      default: false,
    },
  },

  emits: ["update:hideIds", "update:hideImages"],

  methods: {
    t,

    onHideIdsChange(value: unknown) {
      this.$emit("update:hideIds", !!value);
    },

    onHideImagesChange(value: unknown) {
      this.$emit("update:hideImages", !!value);
    },
  },
});
</script>
