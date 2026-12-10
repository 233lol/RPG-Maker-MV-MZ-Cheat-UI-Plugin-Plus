<template>
  <v-dialog v-model="dialog.show" max-width="560" persistent>
    <v-card @keydown.stop @keyup.stop @keypress.stop>
      <v-card-title class="d-flex align-center">
        <span class="text-title-medium">{{
          t("globalVariable.limitsTitle")
        }}</span>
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
        <v-row dense>
          <v-col cols="6">
            <v-text-field
              v-model.number="dialog.maxDepth"
              type="number"
              min="1"
              :label="t('globalVariable.maxDepth')"
              hide-details
              @keydown.stop
            >
            </v-text-field>
          </v-col>
          <v-col cols="6">
            <v-text-field
              v-model.number="dialog.maxKeysPerNode"
              type="number"
              min="1"
              :label="t('globalVariable.maxKeysPerNode')"
              hide-details
              @keydown.stop
            >
            </v-text-field>
          </v-col>
          <v-col cols="6">
            <v-text-field
              v-model.number="dialog.maxResults"
              type="number"
              min="1"
              :label="t('globalVariable.maxResults')"
              hide-details
              @keydown.stop
            >
            </v-text-field>
          </v-col>
          <v-col cols="6">
            <v-text-field
              v-model.number="dialog.maxNodes"
              type="number"
              min="1"
              :label="t('globalVariable.maxNodes')"
              hide-details
              @keydown.stop
            >
            </v-text-field>
          </v-col>
          <v-col cols="6">
            <v-text-field
              v-model.number="dialog.maxTimeMs"
              type="number"
              min="1"
              :label="t('globalVariable.maxTimeMs')"
              hide-details
              @keydown.stop
            >
            </v-text-field>
          </v-col>
        </v-row>
        <div class="text-body-small text-medium-emphasis mt-3">
          {{ t("globalVariable.limitsHint") }}
        </div>
      </v-card-text>
      <v-card-actions>
        <v-btn variant="text" @click="$emit('reset')">{{
          t("common.restoreDefault")
        }}</v-btn>
        <v-spacer></v-spacer>
        <v-btn variant="text" @click="$emit('close')">{{
          t("common.cancel")
        }}</v-btn>
        <v-btn color="primary" @click="$emit('save')">{{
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
  name: "GlobalVariableLimitsDialog",

  props: {
    dialog: {
      type: Object,
      required: true,
    },
  },

  emits: ["close", "reset", "save"],

  methods: {
    t,
  },
});
</script>
