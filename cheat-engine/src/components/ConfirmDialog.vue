<template>
  <v-dialog v-model="showDialog" v-if="options" :width="options.width">
    <v-card class="pt-4">
      <v-card-text class="text-body-large">
        <template v-for="(msg, idx) in messageArray" :key="idx">
          <span>{{ msg }}</span>
          <br />
        </template>
      </v-card-text>

      <v-card-actions>
        <v-spacer></v-spacer>
        <v-btn
          v-for="(action, idx) in options.actions"
          :key="idx"
          variant="text"
          class="font-weight-bold"
          :color="action.color"
          @click="action.action"
        >
          <v-icon v-if="!action.iconRight" class="mr-1">
            {{ action.icon }}
          </v-icon>
          <span>{{ action.label }}</span>
          <v-icon v-if="action.iconRight" class="ml-1">
            {{ action.icon }}
          </v-icon>
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import { t } from "../js/strings.js";

interface DialogAction {
  icon?: string;
  iconRight?: boolean;
  label?: string;
  color?: string;
  action?: () => void;
}

interface DialogOptions {
  width: number;
  message: string;
  actions: DialogAction[];
}

export default defineComponent({
  name: "ConfirmDialog",

  data: () => ({
    showDialog: false,

    options: undefined as DialogOptions | undefined,
  }),

  mounted() {
    ConfirmDialog.show = this.show;
    ConfirmDialog.close = this.close;
  },

  beforeUnmount() {
    // 卸载后静态方法仍指向已销毁的实例，之后的调用不会弹对话框。
    if (ConfirmDialog.show === this.show) {
      ConfirmDialog.show = () => {};
    }

    if (ConfirmDialog.close === this.close) {
      ConfirmDialog.close = () => {};
    }
  },

  computed: {
    messageArray() {
      if (this.options) {
        return this.options.message.split("\n");
      }
      return [];
    },
  },

  methods: {
    defaultSettings() {
      return {
        width: 400,
        message: "",
        actions: [
          {
            icon: "mdi-close",
            iconRight: false,
            label: t("common.cancel"),
            color: "red",
            action: this.close,
          },
        ],
      };
    },

    show(options: any) {
      const opt = this.defaultSettings();
      this.copyObjectProps(options, opt);
      this.options = opt;
      this.showDialog = true;
    },

    close() {
      this.showDialog = false;
      this.options = undefined;
    },

    copyObjectProps(src: any, dest: any) {
      for (const key of Object.keys(src)) {
        const value = src[key];
        if (
          !Array.isArray(value) &&
          typeof value === "object" &&
          value !== null &&
          Object.prototype.hasOwnProperty.call(dest, key)
        ) {
          this.copyObjectProps(value, dest[key]);
        } else {
          dest[key] = src[key];
        }
      }
    },
  },
});
</script>
