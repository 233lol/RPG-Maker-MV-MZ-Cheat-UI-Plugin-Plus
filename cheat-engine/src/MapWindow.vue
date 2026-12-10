<template>
  <div class="map-window-root pa-2" ref="rootDiv">
    <map-event-panel></map-event-panel>
    <alert-snackbar></alert-snackbar>
    <confirm-dialog></confirm-dialog>
  </div>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent } from "./libs/vue.js";
import AlertSnackbar from "./components/AlertSnackbar.vue";
import ConfirmDialog from "./components/ConfirmDialog.vue";

// 地图窗口只在打开时加载地图面板，避免常规作弊窗口启动时把地图模块一起解析。
const MapEventPanel = defineAsyncComponent(
  () => import("./panels/MapEventPanel.vue"),
);

// 专业地图窗口只挂载地图事件面板；语言 / 主题仍由 setup.js 的 Vuetify 根组件管理。
export default defineComponent({
  name: "MapWindow",

  components: { MapEventPanel, AlertSnackbar, ConfirmDialog },
});
</script>
