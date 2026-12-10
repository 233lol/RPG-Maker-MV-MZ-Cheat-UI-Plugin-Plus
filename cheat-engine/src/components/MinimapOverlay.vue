<template>
  <div
    v-if="settings.enabled"
    class="cheat-minimap"
    :style="containerStyle"
    aria-hidden="true"
  >
    <canvas
      ref="canvas"
      :width="settings.width"
      :height="settings.height"
    ></canvas>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { getMapArtwork } from "../js/map/MapArtwork.js";
import { cameraOrigin, clampCamera, fitUnit } from "../js/map/MapGeometry.js";
import { readMapLayers } from "../js/map/MapLayers.js";
import { readMapMarkers, readSavedPoints } from "../js/map/MapMarkers.js";
import {
  readMinimapSettings,
  subscribeMinimap,
} from "../js/map/MinimapSettings.js";
import { drawMapScene } from "../js/map/MapScene.js";

const REFRESH_MS = 400;

function gameWindow() {
  try {
    if (
      typeof window !== "undefined" &&
      window.__CHEAT_STANDALONE__ &&
      window.opener
    ) {
      return window.opener;
    }
  } catch (error: any) {
    // 跨窗口访问失败时退回当前窗口
  }

  return typeof window !== "undefined" ? window : null;
}

export default defineComponent({
  name: "MinimapOverlay",

  data() {
    return {
      settings: readMinimapSettings(),
      timer: null as number | null,
      unsubscribe: null as (() => void) | null,
    };
  },

  computed: {
    containerStyle() {
      const settings = this.settings;
      const style: Record<string, string> = {
        width: settings.width + "px",
        height: settings.height + "px",
        opacity: String(settings.opacity),
      };

      if (settings.corner === "top-left") {
        style.top = "8px";
        style.left = "8px";
      } else if (settings.corner === "top-right") {
        style.top = "8px";
        style.right = "8px";
      } else if (settings.corner === "bottom-left") {
        style.bottom = "8px";
        style.left = "8px";
      } else {
        style.bottom = "8px";
        style.right = "8px";
      }

      return style;
    },
  },

  mounted() {
    this.unsubscribe = subscribeMinimap((settings) => {
      this.settings = settings;
      this.restart();
      this.$nextTick(this.draw);
    });
    this.restart();
    this.$nextTick(this.draw);
  },

  beforeUnmount() {
    this.stop();
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  },

  methods: {
    restart() {
      this.stop();

      if (this.settings.enabled) {
        this.timer = setInterval(() => this.draw(), REFRESH_MS);
      }
    },

    stop() {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    },

    draw() {
      const canvas = this.$refs.canvas;

      if (!canvas) {
        return;
      }

      const game = gameWindow();
      const ctx = canvas.getContext("2d");
      const dataMap = game && game.$dataMap;

      if (!ctx || !dataMap || !dataMap.data) {
        return;
      }

      const mapWidth = Number(dataMap.width) || 0;
      const mapHeight = Number(dataMap.height) || 0;

      if (!mapWidth || !mapHeight) {
        return;
      }

      const player = game.$gamePlayer || { x: mapWidth / 2, y: mapHeight / 2 };
      const width = canvas.width;
      const height = canvas.height;
      const full = this.settings.mode === "full";
      const unit = full
        ? fitUnit(mapWidth, mapHeight, width, height)
        : Math.max(
            8,
            Math.min(48, fitUnit(mapWidth, mapHeight, width, height) * 2),
          );
      const camera = clampCamera(
        full
          ? { x: mapWidth / 2, y: mapHeight / 2 }
          : { x: Number(player.x) + 0.5, y: Number(player.y) + 0.5 },
        mapWidth,
        mapHeight,
        unit,
        width,
        height,
      );
      const origin = cameraOrigin(camera, unit, width, height);
      const layers = readMapLayers();
      const artwork = getMapArtwork(game);
      const base = artwork
        ? artwork.render(null, 0, {
            ...layers,
            upperTiles: false,
          })
        : null;

      drawMapScene(ctx, {
        base,
        view: {
          width,
          height,
          unit,
          ox: origin.ox,
          oy: origin.oy,
          mapWidth,
          mapHeight,
        },
        layers,
        markers: this.settings.showMarkers ? readMapMarkers(game) : [],
        savedPoints: this.settings.showMarkers ? readSavedPoints(game) : [],
        player: { x: player.x, y: player.y },
        showMarkers: this.settings.showMarkers,
      });
    },
  },
});
</script>
