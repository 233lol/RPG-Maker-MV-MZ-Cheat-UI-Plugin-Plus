<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.mapEvent')" icon="mdi-map-search">
      <template #actions>
        <v-btn
          v-if="popoutSupported"
          icon
          size="small"
          variant="text"
          :title="t('general.popout')"
          :aria-label="t('general.popout')"
          @click="openPopout"
        >
          <v-icon size="small">mdi-open-in-new</v-icon>
        </v-btn>
        <refresh-button variant="text" @click="initializeMapDisplay">
        </refresh-button>
      </template>
    </panel-header>

    <v-row class="mb-2 pa-0">
      <v-col cols="12">
        <div class="cheat-toolbar cheat-toolbar--flush">
          <v-select
            v-model="viewMode"
            :items="viewModeItems"
            item-title="title"
            item-value="value"
            :label="t('mapEvent.viewMode')"
            hide-details
            class="map-event__view-mode"
          >
          </v-select>
          <v-select
            v-model="canvasSize"
            :items="canvasSizeItems"
            :label="t('mapEvent.mapSize')"
            hide-details
            class="map-event__canvas-size"
          >
          </v-select>
          <template v-if="viewMode === 'realistic'">
            <v-btn
              icon
              size="small"
              variant="text"
              :title="t('mapEvent.zoomOut')"
              :aria-label="t('mapEvent.zoomOut')"
              @click="zoomMap(1 / 1.15)"
            >
              <v-icon size="small">mdi-magnify-minus</v-icon>
            </v-btn>
            <v-btn
              icon
              size="small"
              variant="text"
              :title="t('mapEvent.zoomIn')"
              :aria-label="t('mapEvent.zoomIn')"
              @click="zoomMap(1.15)"
            >
              <v-icon size="small">mdi-magnify-plus</v-icon>
            </v-btn>
            <v-btn
              icon
              size="small"
              variant="text"
              :title="t('mapEvent.fit')"
              :aria-label="t('mapEvent.fit')"
              @click="fitMap"
            >
              <v-icon size="small">mdi-fit-to-page-outline</v-icon>
            </v-btn>
            <v-btn
              icon
              size="small"
              variant="text"
              :color="followPlayer ? 'primary' : undefined"
              :title="t('mapEvent.follow')"
              :aria-label="t('mapEvent.follow')"
              @click="toggleFollow"
            >
              <v-icon size="small">mdi-crosshairs-gps</v-icon>
            </v-btn>
            <v-menu location="bottom">
              <template #activator="{ props }">
                <v-btn
                  v-bind="props"
                  icon
                  size="small"
                  variant="text"
                  :title="t('mapEvent.layers')"
                  :aria-label="t('mapEvent.layers')"
                >
                  <v-icon size="small">mdi-layers-outline</v-icon>
                </v-btn>
              </template>
              <v-list density="compact">
                <v-list-item v-for="item in layerItems" :key="item.key">
                  <v-checkbox
                    :model-value="mapLayers[item.key]"
                    :label="t(item.labelKey)"
                    density="compact"
                    hide-details
                    @update:model-value="onLayerToggle(item.key, $event)"
                  >
                  </v-checkbox>
                </v-list-item>
                <v-divider></v-divider>
                <v-list-item>
                  <v-select
                    :model-value="mapLayers.markerScale"
                    :items="markerScaleItems"
                    :label="t('mapEvent.markerScale')"
                    density="compact"
                    hide-details
                    @update:model-value="onMarkerScaleChange"
                  >
                  </v-select>
                </v-list-item>
              </v-list>
            </v-menu>
            <search-field
              v-model="mapSearch"
              :label="t('mapEvent.searchMarkers')"
              class="map-event__search"
              clearable
            >
            </search-field>
            <v-select
              v-if="markerOptions.length"
              :model-value="selectedMarker ? selectedMarker.id : null"
              :items="markerOptions"
              item-title="title"
              item-value="value"
              :label="t('mapEvent.markerJump')"
              hide-details
              class="map-event__marker-jump"
              @update:model-value="focusMarker"
            >
            </v-select>
          </template>
        </div>
      </v-col>
    </v-row>

    <v-row class="mb-0 pa-0">
      <v-col cols="12">
        <canvas
          ref="mapCanvas"
          :width="canvasWidth"
          :height="canvasHeight"
          :style="canvasStyle"
          @click="onCanvasClick"
          @wheel="onMapWheel"
        >
        </canvas>
      </v-col>
    </v-row>

    <v-card
      v-if="viewMode === 'realistic' && selectedMarker"
      variant="tonal"
      class="panel-section mt-2 mb-2"
    >
      <div class="d-flex align-center flex-wrap ga-2 pa-2">
        <v-icon size="small" color="primary">mdi-map-marker</v-icon>
        <span class="text-body-medium">{{ selectedMarkerTitle }}</span>
        <span class="text-caption text-medium-emphasis">
          {{ t("mapEvent.selectedHint") }}
        </span>
        <v-spacer></v-spacer>
        <v-btn
          v-if="selectedMarkerActorId > 0"
          size="small"
          variant="tonal"
          prepend-icon="mdi-account-edit-outline"
          @click="openSelectedActor"
        >
          {{ t("mapEvent.openActor") }}
        </v-btn>
        <v-btn
          v-else-if="markerCanPickActor"
          size="small"
          variant="tonal"
          prepend-icon="mdi-account-search-outline"
          @click="openActorPicker"
        >
          {{ t("mapEvent.chooseActor") }}
        </v-btn>
        <v-btn size="small" color="primary" @click="teleportSelectedMarker">
          {{ t("mapEvent.teleportHere") }}
        </v-btn>
      </div>
    </v-card>

    <v-dialog v-model="actorPickerOpen" max-width="560" scrollable>
      <v-card>
        <v-card-title>{{ t("mapEvent.actorPickerTitle") }}</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="actorPickerSearch"
            :label="t('mapEvent.actorPickerSearch')"
            hide-details
            clearable
            autofocus
            class="mb-2"
            @keydown.stop
          >
          </v-text-field>
          <v-list density="compact" class="map-event__actor-list">
            <v-list-item
              v-for="row in actorPickerRows"
              :key="row.id"
              @click="openActorFromPicker(row.id)"
            >
              <v-list-item-title>
                {{ row.name }}
                <span class="text-caption text-medium-emphasis"
                  >#{{ row.id }}</span
                >
              </v-list-item-title>
              <v-list-item-subtitle>
                {{
                  row.inParty
                    ? t("mapEvent.actorInParty")
                    : t("mapEvent.actorNotInParty")
                }}
              </v-list-item-subtitle>
            </v-list-item>
          </v-list>
          <empty-hint
            v-if="actorPickerRows.length === 0"
            :text="t('mapEvent.actorPickerEmpty')"
            icon="mdi-account-off-outline"
          ></empty-hint>
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="actorPickerOpen = false">
            {{ t("common.close") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <actor-profile-dialog
      v-model="actorProfileOpen"
      :profile="actorProfile"
    ></actor-profile-dialog>

    <v-card variant="tonal" class="panel-section mb-2">
      <div class="d-flex align-center flex-wrap ga-3 pa-2">
        <v-checkbox
          v-model="minimap.enabled"
          :label="t('mapEvent.minimapEnabled')"
          density="compact"
          hide-details
          class="map-event__minimap-switch"
          @update:model-value="onMinimapChange('enabled', $event)"
        >
        </v-checkbox>
        <v-select
          v-model="minimap.corner"
          :items="minimapCornerItems"
          item-title="title"
          item-value="value"
          :label="t('mapEvent.minimapCornerLabel')"
          hide-details
          class="map-event__minimap-field map-event__minimap-corner"
          @update:model-value="onMinimapChange('corner', $event)"
        >
        </v-select>
        <v-checkbox
          v-model="minimap.moveMode"
          :label="t('mapEvent.minimapMoveMode')"
          density="compact"
          hide-details
          class="map-event__minimap-switch"
          @update:model-value="onMinimapChange('moveMode', $event)"
        >
        </v-checkbox>
        <v-btn
          v-if="minimap.x != null && minimap.y != null"
          size="x-small"
          variant="text"
          @click="resetMinimapPosition"
        >
          {{ t("mapEvent.minimapResetPosition") }}
        </v-btn>
        <v-text-field
          v-model.number="minimap.width"
          type="number"
          min="160"
          max="480"
          :label="t('mapEvent.minimapWidth')"
          hide-details
          class="map-event__minimap-number"
          @keydown.stop
          @change="saveMinimap({ width: minimap.width })"
        >
        </v-text-field>
        <v-text-field
          v-model.number="minimap.height"
          type="number"
          min="120"
          max="360"
          :label="t('mapEvent.minimapHeight')"
          hide-details
          class="map-event__minimap-number"
          @keydown.stop
          @change="saveMinimap({ height: minimap.height })"
        >
        </v-text-field>
        <v-select
          v-model="minimap.mode"
          :items="minimapModeItems"
          item-title="title"
          item-value="value"
          :label="t('mapEvent.minimapMode')"
          hide-details
          class="map-event__minimap-field"
          @update:model-value="onMinimapChange('mode', $event)"
        >
        </v-select>
        <v-checkbox
          v-model="minimap.showMarkers"
          :label="t('mapEvent.minimapMarkers')"
          density="compact"
          hide-details
          class="map-event__minimap-switch"
          @update:model-value="onMinimapChange('showMarkers', $event)"
        >
        </v-checkbox>
        <v-slider
          v-model.number="minimap.opacity"
          :min="0.2"
          :max="1"
          :step="0.05"
          :label="t('mapEvent.minimapOpacity')"
          density="compact"
          hide-details
          class="map-event__minimap-opacity"
          @end="saveMinimap({ opacity: minimap.opacity })"
        >
        </v-slider>
      </div>
    </v-card>

    <v-row v-if="viewMode === 'radar'" class="mb-0 pa-0">
      <v-col cols="12">
        <div class="text-body-small">
          <v-chip size="x-small" color="grey">{{
            t("mapEvent.walkable")
          }}</v-chip>
          <v-chip size="x-small" color="grey-darken-3" class="ml-2">{{
            t("mapEvent.blocked")
          }}</v-chip>
          <v-chip size="x-small" color="red" class="ml-2">{{
            t("mapEvent.player")
          }}</v-chip>
          <v-chip size="x-small" color="yellow" class="ml-2 text-black">{{
            t("mapEvent.event")
          }}</v-chip>
          <v-chip size="x-small" color="white" class="ml-2 text-black">{{
            t("mapEvent.border")
          }}</v-chip>
          <v-chip size="x-small" color="orange" class="ml-2">{{
            t("mapEvent.enemy")
          }}</v-chip>
          <v-chip size="x-small" color="blue" class="ml-2">{{
            t("mapEvent.treasure")
          }}</v-chip>
        </div>
      </v-col>
    </v-row>

    <div class="cheat-toolbar cheat-toolbar--flush mb-1">
      <v-checkbox
        v-if="viewMode === 'radar'"
        v-model="limitedView"
        :label="t('mapEvent.limitedView')"
        color="primary"
        hide-details
      >
      </v-checkbox>
      <v-text-field
        v-model="currentMapId"
        :label="t('mapEvent.currentMapId')"
        readonly
        hide-details
        style="max-width: 168px"
      >
      </v-text-field>
      <v-text-field
        v-model="readInterval"
        :label="t('mapEvent.readInterval')"
        hide-details
        style="max-width: 168px"
        @change="onReadIntervalChange"
        @keydown.stop
      >
      </v-text-field>
      <v-spacer></v-spacer>
      <v-btn
        size="small"
        color="primary"
        variant="tonal"
        prepend-icon="mdi-wrench"
        @click="openEventTools"
      >
        {{ t("mapEvent.eventTools") }}
      </v-btn>
    </div>
    <div class="text-body-small text-medium-emphasis mb-2">
      {{ t("mapEvent.eventToolsHint") }}
    </div>

    <v-dialog v-model="eventTools.show" max-width="640">
      <v-card @keydown.stop @keyup.stop @keypress.stop>
        <v-card-title class="d-flex align-center">
          <v-icon class="mr-2" size="small">mdi-wrench</v-icon>
          <span class="text-title-medium">{{
            t("mapEvent.eventToolsTitle")
          }}</span>
          <v-spacer></v-spacer>
          <v-btn
            icon
            size="small"
            variant="text"
            @click="eventTools.show = false"
          >
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <v-select
            v-model="eventTools.selectedEventId"
            :items="eventOptions"
            item-title="title"
            item-value="id"
            :label="t('mapEvent.selectEvent')"
            hide-details
            @update:model-value="onEventSelectionChange"
            @keydown.stop
          >
          </v-select>

          <div
            v-if="selectedEventOption"
            class="text-body-small text-medium-emphasis mt-1"
          >
            {{
              t("mapEvent.eventInfo", {
                id: selectedEventOption.id,
                name: selectedEventOption.name,
                x: selectedEventOption.x,
                y: selectedEventOption.y,
              })
            }}
          </div>
          <div v-else class="text-body-small text-medium-emphasis mt-1">
            {{ t("mapEvent.eventListEmpty") }}
          </div>

          <div class="font-weight-bold mt-4">
            {{ t("mapEvent.selfSwitches") }}
          </div>
          <div class="d-flex flex-wrap ga-4 mt-1">
            <v-checkbox
              v-for="key in selfSwitchKeys"
              :key="key"
              v-model="eventTools.selfSwitches[key]"
              :label="key"
              :disabled="!eventTools.selectedEventId"
              color="primary"
              density="compact"
              hide-details
              @update:model-value="(value) => onSelfSwitchChange(key, value)"
            >
            </v-checkbox>
          </div>

          <v-divider class="my-4"></v-divider>

          <div class="font-weight-bold">{{ t("mapEvent.commonEvents") }}</div>
          <v-autocomplete
            v-model="eventTools.commonEventId"
            :items="commonEventOptions"
            item-title="title"
            item-value="id"
            :label="t('mapEvent.selectCommonEvent')"
            hide-details
            clearable
            class="mt-2"
            @keydown.stop
          >
          </v-autocomplete>
          <div class="d-flex align-center mt-2">
            <v-btn
              size="small"
              color="primary"
              prepend-icon="mdi-play"
              :disabled="!eventTools.commonEventId"
              @click="runCommonEvent"
            >
              {{ t("mapEvent.runCommonEvent") }}
            </v-btn>
            <span class="text-body-small text-medium-emphasis ml-3">
              {{ t("mapEvent.commonEventHint") }}
            </span>
          </div>
        </v-card-text>
        <v-card-actions>
          <v-btn
            variant="text"
            :disabled="!eventTools.selectedEventId"
            @click="reloadEventTools"
          >
            {{ t("mapEvent.refresh") }}
          </v-btn>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="eventTools.show = false">
            {{ t("common.close") }}
          </v-btn>
          <v-btn
            color="warning"
            :disabled="!eventTools.selectedEventId"
            @click="confirmTriggerSelectedEvent"
          >
            {{ t("mapEvent.triggerEvent") }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import SearchField from "../components/SearchField.vue";
import PanelHeader from "../components/PanelHeader.vue";
import RefreshButton from "../components/RefreshButton.vue";
import EmptyHint from "../components/EmptyHint.vue";
import ActorProfileDialog from "../components/ActorProfileDialog.vue";
import { readActorProfile } from "../js/profile/ActorProfile.js";
import { MapEventClassifier } from "../js/map-event/classifier.js";
import {
  SELF_SWITCH_KEYS,
  buildCommonEventOptions,
  buildEventOptions,
} from "../js/map-event/tools.js";
import { mapEventToolsMethods } from "../js/map-event/tools-actions.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import * as MapWindowPopout from "../js/MapWindowPopout.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { t } from "../js/strings.js";
import type { TranslationKey } from "../js/strings.js";
import { KeyValueStorage } from "../js/KeyValueStorage.js";
import { getCheatSettingsPath } from "../js/SettingsPath.js";
import { mapEventCanvasMethods } from "../js/map-event/canvas.js";
import { baseUnit, cameraOrigin, clampCamera } from "../js/map/MapGeometry.js";
import { readMapLayers, subscribeMapLayers } from "../js/map/MapLayers.js";
import {
  MINIMAP_CORNERS,
  readMinimapSettings,
  subscribeMinimap,
} from "../js/map/MinimapSettings.js";
const SETTINGS_FILE = "map-event.json";

let settingsStorage: any = null;

function getSharedSettingsStorage() {
  if (!settingsStorage) {
    settingsStorage = new KeyValueStorage(getCheatSettingsPath(SETTINGS_FILE));
  }

  return settingsStorage;
}

// 设置文件可能被旧版本 / 手动编辑损坏，读取后统一收敛类型，
// 避免非法 viewMode 让两个视图分支都不渲染、字符串 "false" 被当成 true。
function loadMapEventSetting(
  storage: any,
  key: string,
  defaultValue: any,
): any {
  try {
    const saved = storage.getItem(key);

    if (saved === null || saved === undefined) {
      return defaultValue;
    }

    const parsed = JSON.parse(saved);
    return parsed === undefined ? defaultValue : parsed;
  } catch (error: any) {
    console.warn("Failed to load setting:", key, error);
    return defaultValue;
  }
}

function saveMapEventSetting(storage: any, key: string, value: any): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch (error: any) {
    console.warn("Failed to save setting:", key, error);
  }
}

function normalizeBooleanSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function normalizeViewMode(value: unknown): "realistic" | "radar" {
  return value === "radar" ? "radar" : "realistic";
}

function normalizeReadIntervalValue(value: unknown): number {
  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isFinite(parsed)) {
    return 500;
  }

  return Math.min(1000, Math.max(100, parsed));
}

// 0 表示沿用旧版的自动尺寸；正数限制在可用的像素范围内。
function normalizeCanvasSize(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const parsed = Number.parseInt(String(value), 10);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 0;
  }

  return Math.min(1200, Math.max(300, parsed));
}

export default defineComponent({
  name: "MapEventPanel",

  components: {
    PanelHeader,
    RefreshButton,
    SearchField,
    EmptyHint,
    ActorProfileDialog,
  },

  data(this: any) {
    return {
      limitedView: normalizeBooleanSetting(
        this.loadSetting("mapEventPanel_limitedView", true),
        true,
      ), // 25x25 view when true, full map when false
      clickToTeleportEnabled: normalizeBooleanSetting(
        this.loadSetting("mapEventPanel_clickToTeleport", true),
        true,
      ), // Toggle for click-to-teleport functionality
      viewMode: normalizeViewMode(
        this.loadSetting("mapEventPanel_viewMode", "realistic"),
      ),
      mapLayers: readMapLayers(),
      mapSearch: "",
      selectedMarker: null as any,
      actorPickerOpen: false,
      actorPickerSearch: "",
      actorProfileOpen: false,
      actorProfile: null as any,
      followPlayer: true,
      realisticUnit: 24,
      realisticCamera: { x: 0, y: 0 },
      minimap: readMinimapSettings(),
      currentMapId: 0,
      canvasWidth: 550,
      canvasHeight: 550,
      canvasSize: normalizeCanvasSize(
        this.loadSetting("mapEventPanel_canvasSize", 0),
      ),
      cellSize: 14, // Size of each grid cell in pixels (dynamic for full view)
      baseCellSize: 14, // Original cellSize for limited view mode

      mapData: null as any,
      renderedView: null as any, // 最近一次绘制使用的视口（点击传送按它换算坐标）
      mapEvents: [] as any[],
      regularEvents: [] as any[], // Filtered events list excluding enemies and treasure boxes
      playerPosition: { x: 0, y: 0 },
      enemies: [] as any[], // Track enemy positions and movement
      treasureBoxes: [] as any[], // Track treasure box positions

      // Map rendering properties
      maxViewSize: 25, // For 25x25 limited view

      // Track last known map ID to detect map changes
      lastKnownMapId: 0,

      // Visibility and runtime control
      isCanvasVisible: false, // whether the canvas is currently visible in viewport
      visibilityObserver: null as any, // IntersectionObserver instance (if any)
      needsRedraw: true, // dirty flag: only redraw canvas when game state changed
      renderIntervalId: null as any, // id returned from setInterval for periodic updates
      // Interval in ms for reading game data
      readInterval: this.normalizeReadInterval(
        this.loadSetting("mapEventPanel_readInterval", 500),
      ),

      // 事件工具：独立开关、公共事件、手动触发当前事件
      selfSwitchKeys: SELF_SWITCH_KEYS,
      eventTools: {
        show: false,
        selectedEventId: 0,
        selfSwitches: { A: false, B: false, C: false, D: false },
        commonEventId: null as any,
      },
    };
  },

  created() {
    this.__panelActive = true;
    this.initializeMapDisplay();
    // 另一个窗口改了图层 / 小地图设置时同步本面板。
    this.__unsubscribeMapLayers = subscribeMapLayers((layers) => {
      this.mapLayers = layers;
      this.needsRedraw = true;
    });
    this.__unsubscribeMinimap = subscribeMinimap((settings) => {
      this.minimap = settings;
    });
  },

  mounted() {
    this.$nextTick(() => {
      // $nextTick 可能在快速切走之后才执行，先确认面板仍然可见。
      if (this.__panelActive === false) {
        return;
      }

      // Start observing canvas visibility and do an initial render only if visible
      this.setupCanvasVisibilityObserver();
      if (this.isCanvasVisible) this.renderMap();
    });
  },

  activated() {
    // keep-alive 切回：恢复轮询和可见性监听，并立即按当前地图状态重绘。
    this.__panelActive = true;
    this.startRenderLoop();
    this.$nextTick(() => {
      if (this.__panelActive === false) {
        return;
      }

      this.setupCanvasVisibilityObserver();
      if (this.isCanvasVisible) this.renderMap();
    });
  },

  deactivated() {
    // 面板被缓存隐藏时必须停掉定时器和 scroll/resize 监听，避免后台空转。
    this.__panelActive = false;
    this.stopRenderLoop();
    this.teardownCanvasVisibilityObserver();
  },

  watch: {
    limitedView(newValue) {
      this.saveSetting("mapEventPanel_limitedView", newValue);
      this.updateCanvasSize();
      this.$nextTick(() => {
        if (this.isCanvasVisible) this.renderMap();
      });
    },

    clickToTeleportEnabled(newValue) {
      this.saveSetting("mapEventPanel_clickToTeleport", newValue);
    },

    viewMode(newValue) {
      this.saveSetting("mapEventPanel_viewMode", newValue);
      this.needsRedraw = true;
      this.$nextTick(() => {
        if (this.isCanvasVisible) this.renderMap();
      });
    },

    canvasSize(newValue) {
      const size = normalizeCanvasSize(newValue);

      if (size !== newValue) {
        this.canvasSize = size;
        return;
      }

      this.saveSetting("mapEventPanel_canvasSize", size);
      this.updateCanvasSize();
      this.needsRedraw = true;
      this.$nextTick(() => {
        if (this.isCanvasVisible) this.renderMap();
      });
    },

    "eventTools.show"(visible) {
      if (visible) {
        this.initializeEventTools();
      }
    },
  },

  beforeUnmount() {
    this.__panelActive = false;
    this.stopRenderLoop();
    this.teardownCanvasVisibilityObserver();

    if (this.__unsubscribeMapLayers) {
      this.__unsubscribeMapLayers();
      this.__unsubscribeMapLayers = null;
    }

    if (this.__unsubscribeMinimap) {
      this.__unsubscribeMinimap();
      this.__unsubscribeMinimap = null;
    }
  },

  computed: {
    displayMapWidth() {
      if (!this.mapData) return 0;
      return this.limitedView
        ? Math.min(this.maxViewSize, this.mapData.width)
        : this.mapData.width;
    },

    displayMapHeight() {
      if (!this.mapData) return 0;
      return this.limitedView
        ? Math.min(this.maxViewSize, this.mapData.height)
        : this.mapData.height;
    },

    canvasStyle() {
      return {
        border: "1px solid rgba(var(--v-theme-on-surface), 0.25)",
        borderRadius: "8px",
        backgroundColor: "#000",
        cursor:
          this.viewMode === "realistic"
            ? "crosshair"
            : this.clickToTeleportEnabled
              ? "pointer"
              : "default",
        maxWidth: "100%",
      };
    },

    realisticView() {
      if (!this.mapData) {
        return null;
      }

      const width = Math.max(1, Number(this.canvasWidth) || 1);
      const height = Math.max(1, Number(this.canvasHeight) || 1);
      const mapWidth = Math.max(1, Number(this.mapData.width) || 1);
      const mapHeight = Math.max(1, Number(this.mapData.height) || 1);
      const fallback = baseUnit(mapWidth, mapHeight, width, height);
      const unit =
        Number.isFinite(this.realisticUnit) && this.realisticUnit > 0
          ? this.realisticUnit
          : fallback;
      const camera = this.followPlayer
        ? {
            x: this.playerPosition.x + 0.5,
            y: this.playerPosition.y + 0.5,
          }
        : this.realisticCamera;
      const clamped = clampCamera(
        camera,
        mapWidth,
        mapHeight,
        unit,
        width,
        height,
      );
      const origin = cameraOrigin(clamped, unit, width, height);

      return {
        width,
        height,
        unit,
        ox: origin.ox,
        oy: origin.oy,
        mapWidth,
        mapHeight,
        markerScale: Number(this.mapLayers.markerScale) || 1,
        camera: clamped,
      };
    },

    markerRows() {
      return this.collectMarkerRows();
    },

    markerOptions() {
      return this.collectMarkerRows().map((marker) => ({
        title:
          marker.name +
          " · " +
          t(`mapEvent.markerKind.${marker.kind}` as TranslationKey) +
          " (" +
          (marker.eventId || marker.actorId || marker.x + "," + marker.y) +
          ")",
        value: marker.id,
      }));
    },

    layerItems(): Array<{ key: string; labelKey: TranslationKey }> {
      const layers = [
        ["background", "background"],
        ["grid", "grid"],
        ["shadows", "shadows"],
        ["upperTiles", "upperTiles"],
        ["npcs", "npcs"],
        ["enemies", "enemies"],
        ["treasures", "treasures"],
        ["events", "events"],
        ["player", "player"],
        ["labels", "labels"],
        ["sprites", "sprites"],
        ["savedPoints", "savedPoints"],
      ] as const;

      return layers.map(([key, label]) => ({
        key,
        labelKey: `mapEvent.layer.${label}`,
      }));
    },

    markerScaleItems() {
      return [0.75, 1, 1.25, 1.5].map((value) => ({
        title: `${Math.round(value * 100)}%`,
        value,
      }));
    },

    minimapCornerItems() {
      return MINIMAP_CORNERS.map((value) => ({
        title: t(`mapEvent.minimapCorner.${value}`),
        value,
      }));
    },

    viewModeItems() {
      return [
        { title: t("mapEvent.viewRealistic"), value: "realistic" },
        { title: t("mapEvent.viewRadar"), value: "radar" },
      ];
    },

    canvasSizeItems() {
      return [
        { title: t("mapEvent.mapSizeAuto"), value: 0 },
        ...[400, 500, 600, 750, 900, 1000].map((size) => ({
          title: `${size}px`,
          value: size,
        })),
      ];
    },

    popoutSupported() {
      // 地图窗口里不再嵌套打开第二个地图窗口。
      return (
        !(typeof window !== "undefined" && window.__CHEAT_MAP_WINDOW__) &&
        MapWindowPopout.isMapWindowSupported()
      );
    },

    minimapModeItems() {
      return [
        { title: t("mapEvent.minimapModeFollow"), value: "follow" },
        { title: t("mapEvent.minimapModeFull"), value: "full" },
      ];
    },

    selectedMarkerTitle() {
      if (!this.selectedMarker) {
        return "";
      }

      if (this.selectedMarker.name) {
        return this.selectedMarker.name;
      }

      return t("mapEvent.selectedTile", {
        x: this.selectedMarker.x,
        y: this.selectedMarker.y,
      });
    },

    selectedMarkerActorId(): number {
      const id = Number(this.selectedMarker && this.selectedMarker.actorId);

      return Number.isInteger(id) && id > 0 ? id : 0;
    },

    markerCanPickActor(): boolean {
      if (!this.selectedMarker) {
        return false;
      }

      return ["npc", "enemy", "event"].includes(this.selectedMarker.kind);
    },

    actorPickerRows() {
      const actors =
        typeof $dataActors !== "undefined" && Array.isArray($dataActors)
          ? $dataActors
          : [];
      const partyIds = new Set<number>();

      try {
        for (const member of $gameParty.members()) {
          partyIds.add(Number(member.actorId()));
        }
      } catch (error: any) {
        // 游戏未就绪时按非队伍角色处理
      }

      const words = String(this.actorPickerSearch || "")
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

      return actors
        .filter((actor: any) => actor && Number(actor.id) > 0)
        .map((actor: any) => ({
          id: Number(actor.id),
          name: String(actor.name || `#${actor.id}`),
          inParty: partyIds.has(Number(actor.id)),
        }))
        .filter((row) =>
          words.every((word) =>
            `${row.name} ${row.id}`.toLowerCase().includes(word),
          ),
        );
    },

    eventOptions() {
      return buildEventOptions(this.mapEvents);
    },

    selectedEventOption() {
      const id = Number(this.eventTools && this.eventTools.selectedEventId);

      return (
        buildEventOptions(this.mapEvents).find((option) => option.id === id) ||
        null
      );
    },

    commonEventOptions() {
      const data =
        typeof $dataCommonEvents !== "undefined" ? $dataCommonEvents : [];

      return buildCommonEventOptions(data);
    },
  },

  methods: {
    ...mapEventCanvasMethods,
    ...mapEventToolsMethods,
    t,

    isActorInParty(actorId: number): boolean {
      const id = Number(actorId);

      if (!Number.isInteger(id) || id <= 0) {
        return false;
      }

      try {
        return $gameParty
          .members()
          .some((member: any) => Number(member.actorId()) === id);
      } catch (error: any) {
        return false;
      }
    },

    openSelectedActor() {
      this.openActorById(this.selectedMarkerActorId);
    },

    openActorPicker() {
      this.actorPickerSearch = "";
      this.actorPickerOpen = true;
    },

    openActorFromPicker(actorId: number) {
      this.actorPickerOpen = false;
      this.openActorById(actorId);
    },

    // 队伍内角色打开等级 / 属性编辑器；非队伍角色没有可写的 Game_Actor，
    // 打开只读档案，避免凭空招募或改写数据库。
    openActorById(actorId: number) {
      const id = Number(actorId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      if (this.isActorInParty(id)) {
        GeneralCheat.openCheatModal("stats-setting-panel", {
          initialActorId: id,
        });
        return;
      }

      const profile = readActorProfile(id);

      if (!profile) {
        return;
      }

      this.actorProfile = profile;
      this.actorProfileOpen = true;
    },

    // 设置读写统一走 KeyValueStorage（<游戏目录>/cheat-settings/map-event.json）。
    // NW.js 下所有游戏共用一个用户目录，localStorage 会跨游戏串设置。
    getSettingsStorage() {
      return getSharedSettingsStorage();
    },

    loadSetting(key, defaultValue) {
      try {
        return loadMapEventSetting(
          this.getSettingsStorage(),
          key,
          defaultValue,
        );
      } catch (error: any) {
        console.warn("Failed to load setting:", key, error);
        return defaultValue;
      }
    },

    saveSetting(key, value) {
      try {
        saveMapEventSetting(this.getSettingsStorage(), key, value);
      } catch (error: any) {
        console.warn("Failed to save setting:", key, error);
      }
    },

    // ---------- 事件工具：独立开关 / 公共事件 / 触发事件 ----------

    initializeMapDisplay() {
      // 地图数据是异步加载的（刚读档 / 传送时 $dataMap 还是 null）。
      // 只有数据真正可用时才记录 mapId，否则下个周期不会再重试。
      if (this.updateCurrentMapData()) {
        this.lastKnownMapId = this.currentMapId;
      }
      this.updatePlayerPosition();
      this.updateMapEvents(); // Now handles all event classification in one pass
      this.startRenderLoop();
    },

    startRenderLoop() {
      this.stopRenderLoop();

      if (this.__panelActive === false) {
        return;
      }

      // Update every readInterval to reflect real-time changes
      // store interval id so we can clear it when component is hidden / destroyed
      this.renderIntervalId = setInterval(() => {
        this.checkForMapChange();
        this.updatePlayerPosition();
        this.updateEnemyPositions();

        if (this.isCanvasVisible && this.needsRedraw) {
          this.renderMap();
          this.needsRedraw = false;
        }
      }, this.normalizeReadInterval(this.readInterval));
    },

    stopRenderLoop() {
      try {
        if (this.renderIntervalId) {
          clearInterval(this.renderIntervalId);
          this.renderIntervalId = null;
        }
      } catch (e) {
        // 定时器已失效（例如窗口正在关闭）时忽略，不影响卸载流程
        this.renderIntervalId = null;
      }
    },

    // 设置文件里的值可能是旧版本 / 手改 / 空串，直接进 setInterval
    // 会变成 0ms 忙循环，必须先按界面允许的范围收敛。
    normalizeReadInterval(value) {
      return normalizeReadIntervalValue(value);
    },

    onReadIntervalChange() {
      const valid = this.normalizeReadInterval(this.readInterval);

      if (valid !== this.readInterval) {
        this.readInterval = valid;
      }
      this.saveSetting("mapEventPanel_readInterval", valid);
      this.startRenderLoop();
    },

    openPopout() {
      // 打开只有地图的独立窗口；成功后收起游戏内作弊菜单，方便边看地图边操作。
      if (MapWindowPopout.open()) {
        GeneralCheat.closeCheatModal();
      }
    },

    // $gameMap 在游戏对象创建前是 undefined（例如自动恢复上次面板时）。
    // 返回 0 表示「当前没有地图」，调用方按无数据处理即可。
    getCurrentMapId() {
      try {
        if (typeof $gameMap === "undefined" || !$gameMap) {
          return 0;
        }

        const mapId = Number($gameMap.mapId());
        return Number.isFinite(mapId) && mapId > 0 ? mapId : 0;
      } catch (error: any) {
        return 0;
      }
    },

    // $dataMap 在地图异步加载期间是 null（传送 / 读档 / 新游戏起始的一瞬间）。
    // Vue 3.5 的 markRaw(null) 会直接抛 TypeError，所以先判断数据是否真的可用。
    isMapDataReady(dataMap) {
      return (
        !!dataMap &&
        typeof dataMap === "object" &&
        Number.isFinite(dataMap.width) &&
        Number.isFinite(dataMap.height)
      );
    },

    updateCurrentMapData() {
      try {
        this.currentMapId = this.getCurrentMapId();

        const dataMap = typeof $dataMap === "undefined" ? null : $dataMap;

        // mapId 为 0 表示还没进入地图（标题画面）；此时 $dataMap 可能仍是
        // 上一张地图的残留数据，不能拿来画。
        if (this.currentMapId <= 0 || !this.isMapDataReady(dataMap)) {
          this.clearMapData();
          return false;
        }

        if (this.mapData !== dataMap) {
          this.mapData = markRaw(dataMap);
          this.needsRedraw = true;
          this.updateRealisticUnit();

          try {
            const player =
              typeof $gamePlayer !== "undefined" ? $gamePlayer : null;
            this.realisticCamera = player
              ? { x: Number(player.x) + 0.5, y: Number(player.y) + 0.5 }
              : { x: dataMap.width / 2, y: dataMap.height / 2 };
          } catch (error: any) {
            this.realisticCamera = {
              x: dataMap.width / 2,
              y: dataMap.height / 2,
            };
          }
        }
        this.updateCanvasSize();
        return true;
      } catch (error: any) {
        console.warn("Could not get current map data:", error);
        this.clearMapData();
        return false;
      }
    },

    // 没有可用地图数据时清空面板，避免继续画上一张地图。
    clearMapData() {
      this.mapData = null;
      this.mapEvents = [];
      this.regularEvents = [];
      this.enemies = [];
      this.treasureBoxes = [];
      this.renderedView = null;
      this.needsRedraw = true;
      this.clearCanvas();
    },

    clearCanvas() {
      const canvas = this.$refs.mapCanvas;
      if (!canvas) return;

      try {
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      } catch (error: any) {
        // ignore
      }
    },

    updateCanvasSize() {
      if (!this.mapData) return;

      const customSize = normalizeCanvasSize(this.canvasSize);

      if (this.limitedView) {
        if (customSize > 0) {
          // 用户选了尺寸：限制视图铺满所选方形画布，格子按视图格数均分。
          this.cellSize = Math.max(
            1,
            Math.floor(customSize / this.maxViewSize),
          );
          this.canvasWidth = this.cellSize * this.maxViewSize;
          this.canvasHeight = this.canvasWidth;
        } else {
          // 自动模式：沿用固定格子大小的旧尺寸。
          this.cellSize = this.baseCellSize;
          const maxSize = this.maxViewSize;
          this.canvasWidth = Math.min(600, maxSize * this.cellSize);
          this.canvasHeight = Math.min(600, maxSize * this.cellSize);
        }
      } else {
        // 全图视图：按所选（或默认 600px）画布自适应缩放，整张地图完整显示。
        const maxCanvasSize = customSize > 0 ? customSize : 600;
        const scaleX = maxCanvasSize / this.mapData.width;
        const scaleY = maxCanvasSize / this.mapData.height;

        // Use the smaller scale to ensure the entire map fits
        const dynamicCellSize = Math.max(
          1,
          Math.floor(Math.min(scaleX, scaleY)),
        );

        // Update cellSize for full view rendering
        this.cellSize = dynamicCellSize;

        // Calculate actual canvas size based on dynamic cellSize
        this.canvasWidth = this.mapData.width * this.cellSize;
        this.canvasHeight = this.mapData.height * this.cellSize;
      }
    },

    // Visibility observer setup: use IntersectionObserver when available,
    // otherwise fall back to listening to window scroll/resize and checking
    // bounding rect intersection.
    teardownCanvasVisibilityObserver() {
      try {
        if (
          this.visibilityObserver &&
          typeof this.visibilityObserver.disconnect === "function"
        ) {
          this.visibilityObserver.disconnect();
        }
      } catch (e) {
        // ignore
      }

      this.visibilityObserver = null;
    },

    setupCanvasVisibilityObserver() {
      // activated 可能重复触发（首次挂载 + keep-alive 激活），先断开旧的，
      // 避免 scroll / resize 监听和 IntersectionObserver 越挂越多。
      this.teardownCanvasVisibilityObserver();

      if (this.__panelActive === false) {
        return;
      }

      const canvas = this.$refs.mapCanvas;
      if (!canvas) return;

      // If IntersectionObserver is available, prefer it (efficient)
      if (typeof IntersectionObserver !== "undefined") {
        try {
          this.visibilityObserver = new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                this.setCanvasVisible(
                  entry.isIntersecting && entry.intersectionRatio > 0,
                );
              }
            },
            { root: null, threshold: 0.01 },
          );

          this.visibilityObserver.observe(canvas);
          return;
        } catch (e) {
          // fall through to fallback
        }
      }

      // Fallback: recalculate visibility on scroll/resize at low frequency
      const checkVisibility = () => {
        const rect = canvas.getBoundingClientRect();
        const vw = window.innerWidth || document.documentElement.clientWidth;
        const vh = window.innerHeight || document.documentElement.clientHeight;

        const isVisible =
          rect.width > 0 &&
          rect.height > 0 &&
          rect.bottom >= 0 &&
          rect.right >= 0 &&
          rect.left <= vw &&
          rect.top <= vh;

        this.setCanvasVisible(isVisible);
      };

      // Throttle fallback checks
      let timeout: any = null;
      const throttledCheck = () => {
        if (timeout) return;
        timeout = setTimeout(() => {
          timeout = null;
          checkVisibility();
        }, 200);
      };

      window.addEventListener("scroll", throttledCheck, true);
      window.addEventListener("resize", throttledCheck);

      // store observer-like object so beforeUnmount can cleanup listeners
      this.visibilityObserver = {
        disconnect() {
          window.removeEventListener("scroll", throttledCheck, true);
          window.removeEventListener("resize", throttledCheck);

          // 组件卸载时取消尚未执行的节流回调，避免访问已销毁的 canvas
          if (timeout) {
            clearTimeout(timeout);
            timeout = null;
          }
        },
      };

      // initial check
      checkVisibility();
    },

    setCanvasVisible(visible) {
      if (this.isCanvasVisible === visible) return;
      this.isCanvasVisible = visible;
      if (visible) {
        this.needsRedraw = true;
        this.$nextTick(() => {
          if (this.mapData) this.renderMap();
        });
      }
    },

    updatePlayerPosition() {
      try {
        if ($gamePlayer) {
          const newX = $gamePlayer.x;
          const newY = $gamePlayer.y;
          if (
            newX !== this.playerPosition.x ||
            newY !== this.playerPosition.y
          ) {
            this.playerPosition = { x: newX, y: newY };
            this.needsRedraw = true;
          }
        }
      } catch (error: any) {
        console.warn("Could not get player position:", error);
      }
    },

    updateMapEvents() {
      try {
        const mapEvents: any[] = [];
        const enemies: any[] = [];
        const treasureBoxes: any[] = [];
        const regularEvents: any[] = [];

        if (!this.mapData || !this.mapData.events) {
          this.mapEvents = markRaw(mapEvents);
          this.enemies = enemies;
          this.treasureBoxes = treasureBoxes;
          this.regularEvents = markRaw(regularEvents);
          return;
        }

        // Single pass through events - classify each one
        for (let i = 1; i < this.mapData.events.length; i++) {
          const event = this.mapData.events[i];
          if (!event || event.x === undefined || event.y === undefined)
            continue;

          // Add to main events list
          mapEvents.push(event);

          // Get corresponding game event for dynamic data
          const gameEvent = $gameMap._events[i];

          // Check if it's an enemy first
          if (gameEvent && this.isEnemyEvent(gameEvent)) {
            const page =
              typeof gameEvent.page === "function" ? gameEvent.page() : null;

            enemies.push({
              id: gameEvent._eventId || i,
              x: gameEvent._x !== undefined ? gameEvent._x : event.x,
              y: gameEvent._y !== undefined ? gameEvent._y : event.y,
              direction: gameEvent._direction || 2,
              moving: page ? Number(page.moveType) > 0 : false,
              characterName:
                gameEvent._characterName || page?.image?.characterName || "",
              characterIndex:
                gameEvent._characterIndex ?? page?.image?.characterIndex ?? 0,
            });
          }
          // If not enemy, check if it's a treasure
          else if (this.isTreasureEvent(event)) {
            treasureBoxes.push({
              x: event.x,
              y: event.y,
              id: event.id,
              name: event.name,
            });
          }
          // If neither enemy nor treasure, add to regular events
          else {
            regularEvents.push(event);
          }
        }

        this.mapEvents = markRaw(mapEvents);
        this.enemies = enemies;
        this.treasureBoxes = treasureBoxes;
        this.regularEvents = markRaw(regularEvents);
      } catch (error: any) {
        console.warn("Could not get map events:", error);
      }
    },

    isEnemyEvent(event) {
      return MapEventClassifier.isEnemyEvent(event);
    },

    isTreasureEvent(event) {
      return MapEventClassifier.isTreasureEvent(event);
    },

    updateEnemyPositions() {
      try {
        let changed = false;
        this.enemies.forEach((enemy) => {
          const gameEvent = $gameMap._events[enemy.id];
          if (gameEvent) {
            const page =
              typeof gameEvent.page === "function" ? gameEvent.page() : null;
            const moving = page ? Number(page.moveType) > 0 : false;

            if (
              enemy.x !== gameEvent._x ||
              enemy.y !== gameEvent._y ||
              enemy.direction !== gameEvent._direction ||
              enemy.moving !== moving
            ) {
              changed = true;
            }
            enemy.x = gameEvent._x;
            enemy.y = gameEvent._y;
            enemy.direction = gameEvent._direction || 2;
            enemy.moving = moving;
          }
        });
        if (changed) this.needsRedraw = true;
      } catch (error: any) {
        console.warn("Could not update enemy positions:", error);
      }
    },

    checkForMapChange() {
      try {
        const currentMapId = this.getCurrentMapId();

        if (currentMapId <= 0) {
          // 标题画面等没有当前地图的场景：清空后记下 0，
          // 否则每个周期都会当成「地图正在加载」反复重试。
          if (this.lastKnownMapId !== 0) {
            this.updateCurrentMapData();
            this.lastKnownMapId = 0;
          }
          return;
        }

        const dataMap = typeof $dataMap === "undefined" ? null : $dataMap;
        const mapChanged = currentMapId !== this.lastKnownMapId;
        // 读档回到同一张地图时 mapId 不变，但 $dataMap 已经换成新对象。
        const dataChanged = this.mapData !== dataMap;

        if (mapChanged || dataChanged) {
          const loaded = this.updateCurrentMapData();

          if (!loaded) {
            // 地图数据还没加载完：不记录新的 mapId，下个周期继续重试。
            // 否则面板会一直停在上一张地图上，直到下一次切图。
            this.needsRedraw = true;
            return;
          }

          this.updateMapEvents();
          this.lastKnownMapId = currentMapId;
          this.needsRedraw = true;

          this.$nextTick(() => {
            if (this.isCanvasVisible) this.renderMap();
          });
        }
      } catch (error: any) {
        console.warn("Could not check for map change:", error);
      }
    },
  },
});
</script>
