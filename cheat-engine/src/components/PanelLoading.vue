<template>
  <div class="panel-loading" role="status" aria-live="polite">
    <v-progress-circular
      indeterminate
      size="22"
      width="2"
    ></v-progress-circular>
    <span class="text-body-small text-medium-emphasis">{{
      t("common.loading")
    }}</span>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";

export default defineComponent({
  name: "PanelLoading",
  methods: { t },
});
</script>
