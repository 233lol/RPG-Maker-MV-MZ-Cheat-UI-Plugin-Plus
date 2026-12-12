import { createApp, defineComponent, h, onBeforeUnmount } from "../libs/vue.js";
import {
  createVuetify,
  components,
  directives,
  aliases,
  mdi,
  useTheme,
} from "../libs/vuetify.js";

import MainComponent from "../MainComponent.vue";
import MapWindow from "../MapWindow.vue";
import { Alert } from "../js/AlertHelper.js";
import {
  applyAppearanceTheme,
  applyAppearanceToDom,
  subscribeAppearance,
} from "../js/Appearance.js";
import { t } from "../js/strings.js";
import { initializeHoldSpeedBoost } from "../js/HoldSpeedBoost.js";
import { initializeMouseControls } from "../js/MouseControls.js";
import { isChildCheatWindow } from "../js/WindowRole.js";
import { hydrateEngineState } from "../js/EngineStateSync.js";

// 生产构建会把所有模块合并进 init/setup.js。e2e 测试直接 import 这个入口，
// 通过下面的再导出访问内部模块，确保和游戏窗口里运行的是同一份模块实例
// （单独 import js/CheatHelper.js 会得到另一份状态）。这些再导出不会增加
// 额外代码：对应模块本来就在 UI 的依赖图里。
export * from "../js/AlertHelper.js";
export * from "../js/AtomicFile.js";
export * from "../js/CheatHelper.js";
export * from "../js/ClickGuard.js";
export * from "../js/GameState.js";
export * from "../js/GlobalShortcut.js";
export * from "../js/KeyCodes.js";
export * from "../js/KeyValueStorage.js";
export * from "../js/LockService.js";
export * from "../js/PaginationHelper.js";
export * from "../js/SaveBackupHelper.js";
export * from "../js/SettingsPath.js";
export * from "../js/strings.js";

// 深色 / 浅色两套主题共用同一组语义色名。强调色（primary / secondary）
// 会在运行时由 Appearance.applyAppearanceTheme() 覆盖，这里只提供默认值。
const cheatThemes = {
  dark: {
    dark: true,
    colors: {
      background: "#0b1016",
      surface: "#131a23",
      "surface-bright": "#19222d",
      "surface-variant": "#1e2835",
      "on-surface": "#e6edf5",
      "on-surface-variant": "#94a3b8",
      primary: "#2196f3",
      secondary: "#2196f3",
      success: "#3fb950",
      warning: "#d6a12f",
      error: "#f0616d",
      info: "#58a6ff",
    },
  },
  light: {
    dark: false,
    colors: {
      background: "#eef2f7",
      surface: "#ffffff",
      "surface-bright": "#f7f9fc",
      "surface-variant": "#e8eef5",
      "on-surface": "#1c2633",
      "on-surface-variant": "#5a6675",
      primary: "#2196f3",
      secondary: "#2196f3",
      success: "#1a7f37",
      warning: "#9a6700",
      error: "#cf222e",
      info: "#0969da",
    },
  },
};

// Vuetify 的 useTheme() 必须在组件 setup 里调用，所以用一层根组件
// 持有主题并订阅外观设置变化，MainComponent 仍然是实际界面。
const CheatRoot = defineComponent({
  name: "CheatRoot",
  setup() {
    const theme = useTheme();
    // 地图独立窗口只挂载地图面板，不加载作弊导航 / 其它面板。
    const isMapWindow =
      typeof window !== "undefined" && window.__CHEAT_MAP_WINDOW__ === true;
    const RootPanel = isMapWindow ? MapWindow : MainComponent;

    const applyTheme = () => {
      applyAppearanceToDom();
      applyAppearanceTheme(theme);
    };

    applyTheme();
    const unsubscribe = subscribeAppearance(applyTheme);
    onBeforeUnmount(unsubscribe);

    // 模板已全部由 SFC 预编译，这里用 render 函数直接挂载，
    // 不再依赖 DOM 里的 <v-app>/<v-main> 作为运行时模板（因此可用 runtime-only Vue）。
    return () =>
      h(components.VApp, null, {
        default: () =>
          h(components.VMain, null, {
            default: () => h(RootPanel),
          }),
      });
  },
});

const app = createApp(CheatRoot);

// 子窗口在挂载面板前先拉一次游戏窗口的运行时状态（无敌 / 一击必杀 /
// 随机遇敌 / 鼠标传送），否则面板 created 时读到的是默认关闭。
if (isChildCheatWindow()) {
  try {
    hydrateEngineState();
  } catch (error: any) {
    console.warn("[cheat plugin] 同步游戏窗口运行时状态失败", error);
  }
}

// 面板级错误由 PanelErrorBoundary 捕获；这里兜住边界之外的未处理异常，
// 至少留下可追溯的日志，并用 snackbar 提示用户，而不是静默白屏。
app.config.errorHandler = (error, _instance, info) => {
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
      themes: cheatThemes,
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
        // 独立窗口 / 小尺寸窗口里，较高的对话框（例如调试 REPL）在视口内滚动，
        // 避免底部内容超出窗口后无法访问。
        scrollable: true,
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
        bgColor: "surface-variant",
        density: "compact",
      },
      VSelect: {
        variant: "solo",
        bgColor: "surface-variant",
        density: "compact",
      },
      VAutocomplete: {
        variant: "solo",
        bgColor: "surface-variant",
        density: "compact",
      },
      VTextarea: {
        variant: "solo",
        bgColor: "surface-variant",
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

// 独立窗口只负责 UI：Ctrl 加速 / 鼠标控制都会改写游戏窗口的引擎方法，
// 必须在游戏窗口里安装（见 EngineBridge）。
if (!isChildCheatWindow()) {
  initializeHoldSpeedBoost();
  initializeMouseControls();
}

app.mount("#app");
