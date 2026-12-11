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
import { defineComponent, markRaw } from "../libs/vue.js";
import { KEY_VALUE_STORAGE } from "../js/KeyValueStorage.js";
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
      // 重绘缓存：玩家站着不动时没必要每 400ms 重画整张地图。
      drawTick: 0,
      lastDrawKey: "",
      lastCanvas: null as any,
      lastDataMap: null as any,
      lastSavedPointsRaw: null as string | null,
      lastSavedPointsMapId: 0,
      cachedSavedPoints: [] as any[],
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
      const layers = readMapLayers();

      let mapId = 0;
      try {
        const gameMap = game.$gameMap;
        mapId =
          gameMap && typeof gameMap.mapId === "function"
            ? Number(gameMap.mapId()) || 0
            : 0;
      } catch (error: any) {
        mapId = 0;
      }

      const savedRaw = this.settings.showMarkers
        ? KEY_VALUE_STORAGE.getItem("cheat.locations")
        : null;
      const drawKey = JSON.stringify([
        mapId,
        Math.round(Number(player.x) || 0),
        Math.round(Number(player.y) || 0),
        width,
        height,
        this.settings,
        layers,
        savedRaw,
      ]);

      this.drawTick = (this.drawTick || 0) + 1;

      // 玩家没动、地图 / 设置 / 存档点都没变时跳过重绘。显示标记时仍每
      // 5 个周期重画一次，保证移动的 NPC / 敌人不会长期停留在旧位置。
      if (
        this.lastCanvas === canvas &&
        this.lastDataMap === dataMap &&
        this.lastDrawKey === drawKey &&
        (!this.settings.showMarkers || this.drawTick % 5 !== 0)
      ) {
        return;
      }

      this.lastCanvas = markRaw(canvas);
      this.lastDataMap = markRaw(dataMap);
      this.lastDrawKey = drawKey;

      let savedPoints: any[] = [];

      if (this.settings.showMarkers) {
        if (
          this.lastSavedPointsRaw === savedRaw &&
          this.lastSavedPointsMapId === mapId
        ) {
          savedPoints = this.cachedSavedPoints;
        } else {
          savedPoints = markRaw(readSavedPoints(game, savedRaw));
          this.lastSavedPointsRaw = savedRaw;
          this.lastSavedPointsMapId = mapId;
          this.cachedSavedPoints = savedPoints;
        }
      }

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
          markerScale: Number(layers.markerScale) || 1,
        },
        layers,
        markers: this.settings.showMarkers ? readMapMarkers(game) : [],
        savedPoints,
        player: { x: player.x, y: player.y },
        showMarkers: this.settings.showMarkers,
      });
    },
  },
});
</script>
