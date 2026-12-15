<template>
  <v-text-field
    :model-value="showingText"
    :label="label"
    :bg-color="backgroundColor"
    hide-details
    @keydown.stop.prevent="onShortcutInput"
    @focus="$event.target.select()"
  >
    <template #append-inner>
      <v-btn
        :style="{ visibility: canDelete ? 'visible' : 'hidden' }"
        :disabled="!canDelete"
        size="x-small"
        icon
        :aria-label="t('common.delete')"
        @click="onDeleteClick"
      >
        <v-icon size="small" aria-hidden="true">mdi-close-circle</v-icon>
      </v-btn>
    </template>
  </v-text-field>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { Key } from "../js/KeyCodes.js";
import { t } from "../js/strings.js";

export default defineComponent({
  name: "KeyInputField",

  emits: ["update:modelValue", "change"],

  data() {
    return {};
  },

  props: {
    modelValue: {
      type: Key,
      default: () => Key.createEmpty(),
    },

    deletable: {
      type: Boolean,
      default: true,
    },

    label: {
      type: String,
      default: "",
    },

    backgroundColor: {
      type: String,
      default: undefined,
    },

    combiningKeyAlone: {
      type: Boolean,
      default: false,
    },
  },

  computed: {
    // 清除按钮是否可用。
    //
    // 注意：按钮不用 v-if 隐藏，而是 visibility: hidden —— 它在字段内部的
    // #append-inner 槽里，一旦真的不渲染，输入区域会突然变宽，该行看起来会
    // 比其它行宽一截（"框突起"）。常驻渲染 + 隐藏可以保证每一行的字段宽度
    // 完全一致。visibility 相比原先的 opacity: 0 还能顺带去掉不可见但仍可
    // 点击的问题。
    canDelete() {
      return this.deletable && !this.modelValue.isEmpty();
    },

    showingText() {
      return this.modelValue.asDisplayString();
    },
  },

  methods: {
    t,

    onDeleteClick() {
      // canDelete 已经把「不可删除 / 无内容」两种情况都挡住了，这里再挡一次，
      // 避免以后有人改了 canDelete 就静默失效。
      if (!this.canDelete) {
        return;
      }

      const eventKey = Key.createEmpty();
      this.$emit("update:modelValue", eventKey);
      this.$emit("change", eventKey);
    },

    onShortcutInput(e: any) {
      const eventKey = Key.fromEvent(e);

      // PrintScreen / IME / ISO 额外键等无法写进 shortcuts.json 的键码，
      // 直接忽略，避免生成空字符串或 "ctrl " 之类的坏配置。
      if (!eventKey.isRepresentable()) {
        return;
      }

      if (eventKey.isCombiningKey() && !this.combiningKeyAlone) {
        return;
      }

      if (!eventKey.equals(this.modelValue)) {
        this.$emit("update:modelValue", eventKey);
        this.$emit("change", eventKey);
      }
    },
  },
});
</script>
