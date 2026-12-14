<template>
  <div class="map-preview">
    <canvas
      ref="canvas"
      :width="width"
      :height="height"
      class="map-preview__canvas"
    ></canvas>
    <div v-if="hint" class="map-preview__hint">{{ hint }}</div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { createMapArtwork } from "../js/map/MapArtwork.js";
import { previewView } from "../js/map/MapPreview.js";
import { drawMapScene } from "../js/map/MapScene.js";
import { EventDatabase } from "../js/event-analyzer/EventDatabase.js";
import { t } from "../js/strings.js";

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
  name: "MapPreview",

  emits: ["loaded"],

  props: {
    mapId: { type: Number, default: 0 },
    x: { type: Number, default: 0 },
    y: { type: Number, default: 0 },
    width: { type: Number, default: 360 },
    height: { type: Number, default: 220 },
  },

  data() {
    return {
      mapData: null as any,
      hint: t("mapPreview.loading"),
      requestId: 0,
      db: null as any,
    };
  },

  watch: {
    mapId() {
      this.load();
    },
    x() {
      this.draw();
    },
    y() {
      this.draw();
    },
  },

  mounted() {
    this.load();
  },

  methods: {
    t,

    async load() {
      const requestId = ++this.requestId;
      const mapId = Number(this.mapId) || 0;

      this.mapData = null;
      this.hint = t("mapPreview.loading");

      if (!mapId) {
        this.hint = t("mapPreview.unavailable");
        return;
      }

      const game = gameWindow();

      if (!game) {
        this.hint = t("mapPreview.unavailable");
        return;
      }

      try {
        if (!this.db) {
          this.db = new EventDatabase(game);
        }

        const data = await this.db.loadMapData(mapId);

        if (requestId !== this.requestId) {
          return;
        }

        if (!data || !data.data) {
          this.hint = t("mapPreview.unavailable");
          return;
        }

        this.mapData = data;
        this.hint = "";

        if (typeof (this as any).$emit === "function") {
          (this as any).$emit("loaded", {
            mapId,
            width: Number(data.width) || 0,
            height: Number(data.height) || 0,
          });
        }

        this.$nextTick(() => this.draw());
      } catch (error: any) {
        if (requestId === this.requestId) {
          this.hint = String(error && error.message ? error.message : error);
        }
      }
    },

    draw() {
      const canvas = this.$refs.canvas as any;
      const data = this.mapData;

      if (!canvas || !data) {
        return;
      }

      const ctx = canvas.getContext("2d");

      if (!ctx) {
        return;
      }

      const game = gameWindow();
      const view = previewView(
        data.width,
        data.height,
        canvas.width,
        canvas.height,
      );
      let base: any = null;

      try {
        base = createMapArtwork(game, { maxTileSize: 12 }).render(
          data,
          Number(this.mapId) || 0,
          { shadows: true, upperTiles: true },
        );
      } catch (error: any) {
        base = null;
      }

      drawMapScene(ctx, {
        base,
        view: { ...view, markerScale: 1 },
        layers: {
          background: true,
          grid: !base,
          shadows: true,
          upperTiles: true,
        },
        markers: [],
        savedPoints: [],
        player: null,
        selection: {
          x: Math.max(0, Math.min(view.mapWidth - 1, Number(this.x) || 0)),
          y: Math.max(0, Math.min(view.mapHeight - 1, Number(this.y) || 0)),
        },
      });

      if (!base && !this.hint) {
        this.hint = t("mapPreview.fallback");
      }
    },
  },
});
</script>
