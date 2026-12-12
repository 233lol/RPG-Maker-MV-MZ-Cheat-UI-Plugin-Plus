<template>
  <v-btn
    icon
    :size="size"
    variant="text"
    :color="watched ? 'warning' : 'grey'"
    :title="label"
    :aria-label="label"
    :disabled="disabled"
    @click.stop="$emit('toggle')"
  >
    <v-icon size="small">{{ watched ? "mdi-eye" : "mdi-eye-outline" }}</v-icon>
  </v-btn>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";

export default defineComponent({
  name: "WatchToggleButton",

  props: {
    watched: {
      type: Boolean,
      default: false,
    },
    disabled: {
      type: Boolean,
      default: false,
    },
    size: {
      type: String,
      default: "x-small",
    },
  },

  emits: ["toggle"],

  computed: {
    label(): string {
      return this.watched ? t("watch.toggleOff") : t("watch.toggleOn");
    },
  },
});
</script>
