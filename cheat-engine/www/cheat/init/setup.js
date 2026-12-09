// @ts-check
import { createApp, onBeforeUnmount } from "../libs/vue.js";
import {
  createVuetify,
  components,
  directives,
  aliases,
  mdi,
  useTheme,
} from "../libs/vuetify.js";

import MainComponent from "../MainComponent.js";
import { Alert } from "../js/AlertHelper.js";
import {
  applyAppearanceTheme,
  applyAppearanceToDom,
  subscribeAppearance,
} from "../js/Appearance.js";
import { t } from "../js/strings.js";

// Vuetify 的 useTheme() 必须在组件 setup 里调用，所以用一层根组件
// 持有主题并订阅外观设置变化，MainComponent 仍然是实际界面。
const CheatRoot = {
  name: "CheatRoot",
  components: { MainComponent },
  setup() {
    const theme = useTheme();

    const applyTheme = () => {
      applyAppearanceToDom();
      applyAppearanceTheme(theme);
    };

    applyTheme();
    const unsubscribe = subscribeAppearance(applyTheme);
    onBeforeUnmount(unsubscribe);
  },
};

const app = createApp(CheatRoot);

// 面板级错误由 PanelErrorBoundary 捕获；这里兜住边界之外的未处理异常，
// 至少留下可追溯的日志，并用 snackbar 提示用户，而不是静默白屏。
app.config.errorHandler = (error, instance, info) => {
  console.error("[cheat plugin] 未捕获的界面错误", error, info);

  try {
    Alert.error(t("common.unexpectedError"), error);
  } catch (alertError) {
    console.error("[cheat plugin] 显示错误提示失败", alertError);
  }
};

app.use(
  createVuetify({
    components,
    directives,
    theme: {
      defaultTheme: "dark",
    },
    icons: {
      defaultSet: "mdi",
      aliases,
      sets: {
        mdi,
      },
    },
    defaults: {
      VTooltip: {
        attach: "#app",
      },
      VDialog: {
        attach: "#app",
      },
      VMenu: {
        attach: "#app",
      },
      VSnackbar: {
        attach: "#app",
      },
      // 统一表单控件：紧凑填充框，背景与搜索框一致。
      VTextField: {
        variant: "solo",
        bgColor: "grey-darken-3",
        density: "compact",
      },
      VSelect: {
        variant: "solo",
        bgColor: "grey-darken-3",
        density: "compact",
      },
      VAutocomplete: {
        variant: "solo",
        bgColor: "grey-darken-3",
        density: "compact",
      },
      VTextarea: {
        variant: "solo",
        bgColor: "grey-darken-3",
        density: "compact",
      },
      // 布尔设置统一用复选框：比开关更紧凑，标签也不会把工具栏挤成两行。
      // 开关表格行、游戏选项等整行设置仍使用 v-switch。
      VSwitch: {
        color: "primary",
        density: "compact",
        hideDetails: true,
      },
      VCheckbox: {
        density: "compact",
        hideDetails: true,
      },
      VSlider: {
        color: "primary",
        density: "compact",
        hideDetails: true,
      },
      // 标签页也用紧凑高度，减少面板顶部的空白。
      VTabs: {
        density: "compact",
      },
      // 按钮默认使用小号，避免同一面板里 32 / 40 / 44px 混用。
      VBtn: {
        size: "small",
      },
    },
  }),
);

app.mount("#app");
