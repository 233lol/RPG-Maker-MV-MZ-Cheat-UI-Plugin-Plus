<template>
  <div class="panel-load-error" role="alert">
    <v-icon size="28" color="error" aria-hidden="true"
      >mdi-alert-circle-outline</v-icon
    >
    <div class="text-body-medium">{{ t("common.panelLoadError") }}</div>
    <div v-if="errorText" class="text-caption text-medium-emphasis">
      {{ errorText }}
    </div>
    <v-btn size="small" color="primary" variant="tonal" @click="retryLoad">
      {{ t("common.retry") }}
    </v-btn>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { retryPanelLoad } from "../js/AsyncPanelRetry.js";
import { t } from "../js/strings.js";

export default defineComponent({
  name: "PanelLoadError",

  props: {
    error: {
      type: Object,
      default: null,
    },
  },

  computed: {
    errorText(): string {
      const error: any = this.error;

      return error && error.message ? String(error.message) : "";
    },
  },

  methods: {
    t,

    retryLoad() {
      retryPanelLoad(this.error);
    },
  },
});
</script>
