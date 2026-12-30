<template>
  <div
    v-if="settings.enabled"
    class="cheat-minimap"
    :class="{ 'cheat-minimap--moving': settings.moveMode }"
    :style="containerStyle"
    :aria-hidden="settings.moveMode ? undefined : 'true'"
  >
    <div
      v-if="settings.moveMode"
      class="cheat-minimap__bar"
      role="button"
      tabindex="0"
      :title="t('mapEvent.minimapDragHint')"
      :aria-label="t('mapEvent.minimapDragHint')"
      @pointerdown.stop.prevent="startDrag"
      @keydown.stop="onHandleKey"
    >
      <v-icon size="x-small">mdi-drag</v-icon>
      <span>{{ t("mapEvent.minimapDragHint") }}</span>
    </div>
    <canvas
      ref="canvas"
      :width="settings.width"
      :height="settings.height"
      @pointerdown.stop
      @click.stop="onCanvasClick"
      @dblclick.stop="onCanvasDoubleClick"
    ></canvas>
    <div v-if="!settings.moveMode" class="cheat-minimap__tools">
      <button
        type="button"
        class="cheat-minimap__tool"
        :title="t('mapEvent.minimapSaveTile')"
        :aria-label="t('mapEvent.minimapSaveTile')"
        @click.stop="savePickedTile"
      >
        <v-icon size="x-small">mdi-map-marker-plus</v-icon>
      </button>
      <button
        type="button"
        class="cheat-minimap__tool"
        :title="t('mapEvent.minimapOpenEvents')"
        :aria-label="t('mapEvent.minimapOpenEvents')"
        @click.stop="openMapEvents"
      >
        <v-icon size="x-small">mdi-map-search-outline</v-icon>
      </button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw } from "../libs/vue.js";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import { snapOverlayPosition } from "../js/OverlaySnap.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import { Alert } from "../js/AlertHelper.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { requireGameReady } from "../js/GameState.js";
import { KEY_VALUE_STORAGE } from "../js/KeyValueStorage.js";
import { getMapArtwork } from "../js/map/MapArtwork.js";
import { readBlockedCells } from "../js/map/MapBlocked.js";
import { characterSprite } from "../js/map/MapCharacters.js";
import { cameraOrigin, clampCamera, fitUnit } from "../js/map/MapGeometry.js";
import { readMapLayers } from "../js/map/MapLayers.js";
import { readMapMarkers, readSavedPoints } from "../js/map/MapMarkers.js";
import {
  readMinimapSettings,
  subscribeMinimap,
  writeMinimapSettings,
} from "../js/map/MinimapSettings.js";
import { drawMapScene } from "../js/map/MapScene.js";
import { t } from "../js/strings.js";

const REFRESH_MS = 400;
const DRAG_STEP = 16;

export default defineComponent({
  name: "MinimapOverlay",

  data() {
    return {
      settings: readMinimapSettings(),
      timer: null as PollingTimerHandle,
      unsubscribe: null as (() => void) | null,
      // 重绘缓存：玩家站着不动时没必要每 400ms 重画整张地图。
      drawTick: 0,
      lastDrawKey: "",
      lastCanvas: null as any,
      lastDataMap: null as any,
      lastSavedPointsRaw: null as string | null,
      lastSavedPointsMapId: 0,
      cachedSavedPoints: [] as any[],
      dragPosition: null as { x: number; y: number } | null,
      dragCleanup: null as (() => void) | null,
      selectedTile: null as { x: number; y: number } | null,
      lastView: null as {
        ox: number;
        oy: number;
        unit: number;
        mapWidth: number;
        mapHeight: number;
      } | null,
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
      const position = this.dragPosition;
      const hasPosition =
        position ||
        (Number.isFinite(settings.x) && Number.isFinite(settings.y));

      if (hasPosition) {
        style.left = (position ? position.x : Number(settings.x)) + "px";
        style.top = (position ? position.y : Number(settings.y)) + "px";
        return style;
      }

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
    this.stopDrag();
    this.stop();
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
  },

  methods: {
    t,

    clampPosition(x: number, y: number): { x: number; y: number } {
      const root = this.$el as any;
      const rect =
        root && typeof root.getBoundingClientRect === "function"
          ? root.getBoundingClientRect()
          : { width: this.settings.width, height: this.settings.height };

      if (typeof window === "undefined" || !window) {
        return { x: Math.max(0, x), y: Math.max(0, y) };
      }

      return {
        x: Math.max(
          0,
          Math.min(Math.max(0, window.innerWidth - rect.width), x),
        ),
        y: Math.max(
          0,
          Math.min(Math.max(0, window.innerHeight - rect.height), y),
        ),
      };
    },

    startDrag(event: any) {
      if (
        !event ||
        (event.button !== undefined && event.button !== 0) ||
        this.dragCleanup
      ) {
        return;
      }

      const pointerId =
        event.pointerId === undefined ? undefined : Number(event.pointerId);
      const samePointer = (candidate: any) =>
        pointerId === undefined ||
        !candidate ||
        candidate.pointerId === undefined ||
        Number(candidate.pointerId) === pointerId;
      const root = this.$el as any;

      if (!root || typeof root.getBoundingClientRect !== "function") {
        return;
      }

      const rect = root.getBoundingClientRect();
      const startX = Number(event.clientX) || 0;
      const startY = Number(event.clientY) || 0;
      const startLeft = rect.left;
      const startTop = rect.top;

      this.stopDrag();
      this.dragPosition = { x: startLeft, y: startTop };

      const move = (moveEvent: any) => {
        if (!samePointer(moveEvent)) {
          return;
        }

        const next = this.clampPosition(
          startLeft + (Number(moveEvent.clientX) || 0) - startX,
          startTop + (Number(moveEvent.clientY) || 0) - startY,
        );

        this.dragPosition = next;
      };

      const finish = (finishEvent: any) => {
        if (!samePointer(finishEvent)) {
          return;
        }

        const raw = this.dragPosition;
        this.stopDrag();

        if (raw) {
          const rect =
            root && typeof root.getBoundingClientRect === "function"
              ? root.getBoundingClientRect()
              : { width: this.settings.width, height: this.settings.height };
          const position =
            typeof window !== "undefined" && window
              ? snapOverlayPosition(raw.x, raw.y, rect, {
                  width: window.innerWidth,
                  height: window.innerHeight,
                })
              : raw;
          writeMinimapSettings({ x: position.x, y: position.y });
        }
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);

      this.dragCleanup = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", finish);
        window.removeEventListener("pointercancel", finish);
      };
    },

    stopDrag() {
      if (this.dragCleanup) {
        this.dragCleanup();
        this.dragCleanup = null;
      }

      this.dragPosition = null;
    },

    tileAtEvent(event: any): { x: number; y: number } | null {
      const canvas = this.$refs.canvas as any;
      const view = this.lastView;

      if (
        !canvas ||
        !view ||
        !event ||
        typeof canvas.getBoundingClientRect !== "function"
      ) {
        return null;
      }

      const rect = canvas.getBoundingClientRect();

      if (!rect.width || !rect.height) {
        return null;
      }

      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const px = (Number(event.clientX) - rect.left) * scaleX;
      const py = (Number(event.clientY) - rect.top) * scaleY;
      const x = Math.floor((px - view.ox) / view.unit);
      const y = Math.floor((py - view.oy) / view.unit);

      if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        y < 0 ||
        x >= view.mapWidth ||
        y >= view.mapHeight
      ) {
        return null;
      }

      return { x, y };
    },

    markerAtTile(tile: { x: number; y: number } | null): any {
      if (!tile) {
        return null;
      }

      const game = typeof window !== "undefined" ? window : null;

      if (!game) {
        return null;
      }

      return (
        readMapMarkers(game).find(
          (marker: any) =>
            Math.floor(Number(marker.x)) === tile.x &&
            Math.floor(Number(marker.y)) === tile.y,
        ) || null
      );
    },

    onCanvasClick(event: any) {
      if (this.settings.moveMode) {
        return;
      }

      const tile = this.tileAtEvent(event);

      if (!tile) {
        return;
      }

      this.selectedTile = tile;
      const marker = this.markerAtTile(tile);

      if (marker && marker.eventId) {
        GeneralCheat.openCheatModal("map-event-panel");
      } else if (marker && marker.actorId) {
        GeneralCheat.openCheatModal("actor-setting-panel", {
          initialActorId: Number(marker.actorId),
        });
      }

      this.draw();
    },

    onCanvasDoubleClick(event: any) {
      if (this.settings.moveMode) {
        return;
      }

      const tile = this.tileAtEvent(event);

      if (!tile) {
        return;
      }

      // 双击事件标记时仍按「打开」处理，避免误传送。
      if (this.markerAtTile(tile)) {
        this.onCanvasClick(event);
        return;
      }

      if (!requireGameReady(t("features.teleport"))) {
        return;
      }

      this.selectedTile = tile;

      try {
        if (typeof $gamePlayer === "undefined" || !$gamePlayer) {
          return;
        }

        $gamePlayer.setPosition(tile.x, tile.y);
        $gamePlayer.center(tile.x, tile.y);
        $gamePlayer.makeEncounterCount();
      } catch (error: any) {
        console.warn("[cheat plugin] 小地图传送失败", error);
      }

      this.draw();
    },

    openMapEvents() {
      GeneralCheat.openCheatModal("map-event-panel");
    },

    savePickedTile() {
      if (!requireGameReady(t("saveRecall.saveFeature"))) {
        return;
      }

      const tile = this.selectedTile;

      if (!tile) {
        Alert.warn(t("mapEvent.minimapPickTileFirst"));
        return;
      }

      const game = typeof window !== "undefined" ? window : null;

      if (!game || typeof $gameMap === "undefined" || !$gameMap) {
        return;
      }

      let mapId = 0;

      try {
        mapId = Number($gameMap.mapId()) || 0;
      } catch (error: any) {
        mapId = 0;
      }

      const mapName =
        mapId > 0 && game.$dataMapInfos && game.$dataMapInfos[mapId]
          ? String(game.$dataMapInfos[mapId].name || "")
          : "";
      const suggested =
        mapName || t("saveRecall.untitled") + " " + tile.x + "," + tile.y;
      let name = suggested;

      try {
        if (typeof window.prompt === "function") {
          const input = window.prompt(
            t("mapEvent.minimapSavePrompt"),
            suggested,
          );

          if (input === null) {
            return;
          }

          name = String(input).trim() || suggested;
        }
      } catch (error: any) {
        // 没有 prompt 的环境直接使用建议名称
      }

      let locations: any[] = [];

      try {
        const raw = KEY_VALUE_STORAGE.getItem("cheat.locations");
        const parsed = raw ? JSON.parse(raw) : [];
        locations = Array.isArray(parsed) ? parsed : [];
      } catch (error: any) {
        locations = [];
      }

      locations.push({
        name,
        tags: [],
        mapId,
        x: tile.x,
        y: tile.y,
      });

      try {
        KEY_VALUE_STORAGE.setItem("cheat.locations", JSON.stringify(locations));
        Alert.success(t("mapEvent.minimapSaved"));
      } catch (error: any) {
        Alert.error(t("mapEvent.minimapSaveFailed"), error);
      }
    },

    onHandleKey(event: any) {
      const key = event && event.key;
      const step = event && event.shiftKey ? DRAG_STEP * 4 : DRAG_STEP;
      const currentX = Number(this.settings.x) || 0;
      const currentY = Number(this.settings.y) || 0;
      let x = currentX;
      let y = currentY;

      if (key === "ArrowLeft") {
        x -= step;
      } else if (key === "ArrowRight") {
        x += step;
      } else if (key === "ArrowUp") {
        y -= step;
      } else if (key === "ArrowDown") {
        y += step;
      } else {
        return;
      }

      event.preventDefault();

      const next = this.clampPosition(x, y);
      writeMinimapSettings({ x: next.x, y: next.y });
    },

    restart() {
      this.stop();

      if (this.settings.enabled) {
        this.timer = new PollingTimer(() => this.draw(), REFRESH_MS);
        this.timer.start();
      }
    },

    stop() {
      this.timer = stopPollingTimer(this.timer);
    },

    draw() {
      const canvas = this.$refs.canvas;

      if (!canvas) {
        return;
      }

      const game = typeof window !== "undefined" ? window : null;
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
        this.selectedTile,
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
      const view = {
        width,
        height,
        unit,
        ox: origin.ox,
        oy: origin.oy,
        mapWidth,
        mapHeight,
        markerScale: Number(layers.markerScale) || 1,
      };

      this.lastView = {
        ox: view.ox,
        oy: view.oy,
        unit: view.unit,
        mapWidth,
        mapHeight,
      };

      const artwork = getMapArtwork(game);
      const base = artwork
        ? artwork.render(null, 0, {
            ...layers,
            upperTiles: false,
          })
        : null;

      drawMapScene(ctx, {
        base,
        view,
        layers,
        blockedCells: layers.blockedCells ? readBlockedCells(game) : undefined,
        markers: this.settings.showMarkers ? readMapMarkers(game) : [],
        savedPoints,
        player: { x: player.x, y: player.y },
        selection: this.selectedTile,
        showMarkers: this.settings.showMarkers,
        spriteImage: (marker: any) => characterSprite(game, marker),
      });
    },
  },
});
</script>
