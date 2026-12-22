<template>
  <v-snackbar
    :key="snackbarKey"
    location="top left"
    :color="color"
    v-model="showSnackbar"
    :timeout="timeout"
    :role="role"
    :aria-live="ariaLive"
    class="z-index-cheat-1"
  >
    <span
      v-for="(line, idx) in text"
      :key="idx"
      class="font-weight-bold text-body-small d-block"
    >
      {{ line }}
    </span>
    <template #actions>
      <v-btn
        v-if="copyable"
        size="x-small"
        style="margin: 0"
        color="white"
        icon
        :title="t('common.copyError')"
        :aria-label="t('common.copyError')"
        @click="copyDetails"
      >
        <v-icon size="small" aria-hidden="true">mdi-content-copy</v-icon>
      </v-btn>
      <v-btn
        size="x-small"
        style="margin: 0"
        color="white"
        icon
        :aria-label="t('common.close')"
        @click="showSnackbar = false"
      >
        <v-icon size="small" aria-hidden="true">mdi-close</v-icon>
      </v-btn>
    </template>
  </v-snackbar>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { Alert } from "../js/AlertHelper.js";
import { copyText } from "../js/Clipboard.js";
import { t } from "../js/strings.js";

// AlertSnackbar 会覆盖 AlertHelper 里的原生 alert() 实现，而原生实现是会把 err
// 拼进提示文本的。覆盖后必须自己补上，否则调用方传的 err 会被静默丢弃 ——
// 而现有传 err 的几处（GlobalShortcut 读快捷键设置失败）都是启动期分支，
// 用户看到的只有一句无信息量的通用提示。
//
// 错误类信息还需要更长的阅读时间：调用方默认传的 1500ms 是按 success 调的，
// snack 一闪而过来不及读、也复制不了。同一份信息同时打到 console，
// 保证 toast 消失后仍可追溯。
const LEVEL_TIMEOUT: Record<string, number> = {
  warn: 3000,
  error: 5000,
};

interface SnackbarOptions {
  text: string;
  timeout: number;
  color?: string;
  level?: string;
}

type AlertHandlerFn = (
  level: string,
  msg: any,
  err?: any,
  timeout?: number,
) => void;

interface AlertSnackbarData {
  showSnackbar: boolean;
  snackbarKey: number;
  text: string | string[];
  timeout: number;
  color: string;
  role: "status" | "alert";
  ariaLive: "polite" | "assertive";
  copyable: boolean;
  alertHandler?: AlertHandlerFn | null;
}

export default defineComponent({
  name: "AlertSnackbar",

  data(): AlertSnackbarData {
    return {
      showSnackbar: false,
      // 每条提示换一个 key，强制重建 v-snackbar：
      // 否则同一 tick 内先 false 再 true 会被 Vue 合并，timeout 也不会重新计时。
      snackbarKey: 0,
      text: "" as string | string[],
      timeout: 1000,
      color: "black",
      role: "status",
      ariaLive: "polite",
      copyable: false,
    };
  },

  mounted() {
    this.alertHandler = (
      level: string,
      msg: any,
      err: any = null,
      timeout = 1500,
    ) => {
      let color;
      switch (level) {
        case "success":
          color = "green";
          break;
        case "info":
          color = "blue";
          break;
        case "warn":
          color = "orange";
          break;
        case "error":
          color = "red";
          break;
        default:
          color = "blue-grey";
      }

      this.show({
        text: err ? `${msg}\n[cause] ${err}` : msg,
        color: color,
        timeout: Math.max(timeout, LEVEL_TIMEOUT[level] || 0),
        level: level,
      });

      if (err) {
        console.error(`[cheat plugin ${level}] ${msg}`, err);
      }
    };

    Alert.setHandler(this.alertHandler);
  },

  beforeUnmount() {
    Alert.clearHandler(this.alertHandler);
  },

  methods: {
    t,

    show(options: SnackbarOptions) {
      const level = options.level || "info";

      this.text = options.text.split("\n");
      this.timeout = options.timeout;
      if (options.color) {
        this.color = options.color;
      }

      // 错误用 assertive alert 让读屏器立即播报；其他级别保持 polite。
      this.role = level === "error" ? "alert" : "status";
      this.ariaLive = level === "error" ? "assertive" : "polite";
      this.copyable = level === "error" || level === "warn";

      this.snackbarKey += 1;
      this.showSnackbar = true;
    },

    async copyDetails() {
      const text = Array.isArray(this.text) ? this.text.join("\n") : this.text;

      if (!text) {
        return;
      }

      await copyText(text);
    },
  },
});
</script>
