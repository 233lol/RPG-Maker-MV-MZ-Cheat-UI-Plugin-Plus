<template>
  <v-dialog v-model="dialog.show" max-width="720" persistent>
    <v-card @keydown.stop @keyup.stop @keypress.stop>
      <v-card-title class="d-flex align-center">
        <span class="text-title-medium">{{ dialog.title }}</span>
        <v-spacer></v-spacer>
        <v-btn
          icon
          size="small"
          variant="text"
          :aria-label="t('common.close')"
          @click="$emit('close')"
        >
          <v-icon>mdi-close</v-icon>
        </v-btn>
      </v-card-title>
      <v-card-text>
        <v-text-field
          v-if="dialog.requireKey"
          v-model="dialog.keyText"
          :label="t('globalVariable.propertyName')"
          hide-details
          class="mb-2"
          @keydown.stop
        >
        </v-text-field>
        <v-textarea
          v-model="dialog.text"
          rows="14"
          auto-grow
          hide-details
          style="font-family: monospace; font-size: 12px"
          @keydown.stop
          @keyup.stop
          @keypress.stop
        >
        </v-textarea>
        <div v-if="dialog.error" class="text-error text-body-small mt-2">
          {{ dialog.error }}
        </div>
        <div class="text-body-small text-medium-emphasis mt-2">
          {{ t("globalVariable.jsonFormatHint") }}
        </div>
      </v-card-text>
      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn variant="text" @click="$emit('close')">{{
          t("common.cancel")
        }}</v-btn>
        <v-btn color="primary" @click="$emit('submit')">{{
          t("common.save")
        }}</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";

export default defineComponent({
  name: "GlobalVariableJsonDialog",

  props: {
    dialog: {
      type: Object,
      required: true,
    },
  },

  emits: ["close", "submit"],

  methods: {
    t,
  },
});
</script>
