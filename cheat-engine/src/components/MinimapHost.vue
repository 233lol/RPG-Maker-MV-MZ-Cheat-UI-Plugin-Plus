<template>
  <minimap-overlay v-if="enabled"></minimap-overlay>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent } from "../libs/vue.js";
import {
  readMinimapSettings,
  subscribeMinimap,
} from "../js/map/MinimapSettings.js";

// 小地图默认关闭，但 MinimapOverlay 会静态依赖地图素材 / 标记 / 场景绘制模块。
// 这里只保留一个很小的宿主组件，真正的小地图在设置启用后才动态加载，
// 避免常规作弊窗口启动时把整套地图渲染代码一起解析。
const MinimapOverlay = defineAsyncComponent(
  () => import("./MinimapOverlay.vue"),
);

interface MinimapHostData {
  enabled: boolean;
  unsubscribe: (() => void) | null;
}

export default defineComponent({
  name: "MinimapHost",

  components: { MinimapOverlay },

  data(): MinimapHostData {
    return {
      enabled: readMinimapSettings().enabled,
      unsubscribe: null,
    };
  },

  created() {
    this.unsubscribe = subscribeMinimap((settings) => {
      this.enabled = settings.enabled;
    });
  },

  beforeUnmount() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  },
});
</script>
