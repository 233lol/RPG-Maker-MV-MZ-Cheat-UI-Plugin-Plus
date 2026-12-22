<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.teleport')" icon="mdi-run-fast">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <section-card
      :title="t('teleport.currentMap')"
      icon="mdi-map-marker-outline"
    >
      <div class="d-flex align-center">
        <div class="flex-grow-1 text-center">
          <div class="text-body-small text-medium-emphasis">
            {{ t("teleport.currentMap") }}
          </div>
          <div class="text-body-medium font-weight-bold">
            {{ currentMapName }}
          </div>
        </div>
        <v-divider vertical class="mx-2"></v-divider>
        <div class="text-center px-2">
          <div class="text-body-small text-medium-emphasis">X</div>
          <div class="text-body-medium font-weight-bold">{{ currentX }}</div>
        </div>
        <v-divider vertical class="mx-2"></v-divider>
        <div class="text-center px-2">
          <div class="text-body-small text-medium-emphasis">Y</div>
          <div class="text-body-medium font-weight-bold">{{ currentY }}</div>
        </div>
      </div>
    </section-card>

    <div class="cheat-toolbar">
      <v-text-field
        v-model="inputX"
        label="X"
        style="max-width: 100px"
        hide-details
        @focus="$event.target.select()"
        @keydown.stop
      >
      </v-text-field>
      <v-text-field
        v-model="inputY"
        label="Y"
        style="max-width: 100px"
        hide-details
        @focus="$event.target.select()"
        @keydown.stop
      >
      </v-text-field>
      <v-btn
        color="primary"
        variant="tonal"
        size="small"
        @click="sameMapTeleport"
      >
        <v-icon start size="small">mdi-map-marker-path</v-icon>
        {{ t("teleport.currentTeleport") }}
      </v-btn>
    </div>

    <div class="cheat-toolbar">
      <search-field v-model="search" class="flex-grow-1"></search-field>
      <v-checkbox
        v-model="excludeFullPath"
        density="compact"
        hide-details
        :label="t('teleport.hideFullPath')"
      >
      </v-checkbox>
    </div>

    <section-card
      v-if="previewMap"
      :title="t('teleport.previewTitle', { name: previewMap.name })"
      icon="mdi-map-search-outline"
    >
      <map-preview
        :map-id="previewMap.id"
        :x="Number(inputX) || 0"
        :y="Number(inputY) || 0"
        @loaded="onPreviewLoaded"
      ></map-preview>
      <div class="d-flex align-center flex-wrap ga-2 mt-2">
        <v-btn
          size="small"
          variant="tonal"
          :disabled="!previewDimensions"
          @click="selectMapCenter"
        >
          <v-icon start size="small">mdi-crosshairs-gps</v-icon>
          {{ t("teleport.mapCenter") }}
        </v-btn>
        <span class="text-caption text-medium-emphasis">{{
          t("teleport.mapCenterHint")
        }}</span>
      </div>
    </section-card>

    <v-data-table
      v-if="tableHeaders"
      density="compact"
      :no-data-text="t('common.noData')"
      :headers="filteredTableHeaders"
      :items="pagedTableItems"
      :items-per-page="-1"
      :custom-key-sort="sortComparators"
      v-model:sort-by="sortBy"
    >
      <template #item.fullPath="{ item }">
        {{ item.fullPathJoin }}
      </template>
      <template #item.actions="{ item }">
        <v-tooltip location="bottom">
          <template #activator="{ props }">
            <v-btn
              color="primary"
              variant="text"
              size="x-small"
              icon
              v-bind="props"
              :aria-label="t('teleport.preview')"
              @click="previewDestination(item)"
            >
              <v-icon size="small">mdi-map-search-outline</v-icon>
            </v-btn>
          </template>
          <span>{{ t("teleport.preview") }}</span>
        </v-tooltip>
        <v-tooltip location="bottom">
          <template #activator="{ props }">
            <v-btn
              color="success"
              variant="text"
              size="x-small"
              icon
              v-bind="props"
              :aria-label="t('teleport.teleport')"
              @click="teleportLocation(item.id, Number(inputX), Number(inputY))"
            >
              <v-icon size="small">mdi-map-marker</v-icon>
            </v-btn>
          </template>
          <span>{{ t("teleport.teleport") }}</span>
        </v-tooltip>
      </template>
      <template #bottom>
        <pagination-footer
          v-model:page="pagination.page"
          v-model:items-per-page="pagination.itemsPerPage"
          :auto-items-per-page="autoItemsPerPage"
          :total="totalCount"
          :page-count="pageCount"
          :items-per-page-options="itemsPerPageOptions"
          @jump="jumpToPage"
        >
        </pagination-footer>
      </template>
    </v-data-table>
  </v-card>
</template>

<script lang="ts">
import { defineComponent, markRaw } from "../libs/vue.js";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import PaginationFooter from "../components/PaginationFooter.vue";
import MapPreview from "../components/MapPreview.vue";
import RefreshButton from "../components/RefreshButton.vue";
import SearchField from "../components/SearchField.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import { Alert } from "../js/AlertHelper.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { paginate } from "../js/PaginationHelper.js";
import { createKeywordMatcher } from "../js/SearchFilter.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";

const SORT_COLLATOR = new Intl.Collator(undefined, {
  sensitivity: "accent",
  usage: "sort",
});

function compareText(left: unknown, right: unknown): number {
  const a =
    left === null || left === undefined ? "" : String(left).toLowerCase();
  const b =
    right === null || right === undefined ? "" : String(right).toLowerCase();

  if (a === b) {
    return 0;
  }

  if (a === "") {
    return -1;
  }

  if (b === "") {
    return 1;
  }

  const numA = Number(a);
  const numB = Number(b);

  if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
    return numA - numB;
  }

  return SORT_COLLATOR.compare(a, b);
}
import { t } from "../js/strings.js";
import {
  isInsideMapBounds,
  mapExists,
  normalizeTeleportTarget,
} from "../js/map/TeleportTarget.js";

export default defineComponent({
  name: "TeleportPanel",

  mixins: [tablePanelMixin, gameDataWatcherMixin],

  components: {
    MapPreview,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    SectionCard,
  },

  data() {
    return {
      inputX: "0",
      inputY: "0",
      previewMap: null as any,
      previewDimensions: null as {
        mapId: number;
        width: number;
        height: number;
      } | null,

      currentX: 0,
      currentY: 0,
      currentMapName: "",
      updateTimer: null as PollingTimerHandle,

      excludeFullPath: false,

      maps: [] as any[],
      sortBy: [] as Array<{
        key: string;
        order?: "asc" | "desc" | boolean;
      }>,

      // 地图数量可能接近 9999，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
      panelStateExtraKeys: ["excludeFullPath"],
    };
  },

  created() {
    this.initializeVariables();
    this.updateCurrentPosition();
    this.startUpdateTimer();
  },

  activated() {
    this.updateCurrentPosition();
    this.startUpdateTimer();
  },

  deactivated() {
    this.stopUpdateTimer();
  },

  beforeUnmount() {
    this.stopUpdateTimer();
  },

  watch: {
    sortBy() {
      this.pagination.page = 1;
    },
  },

  computed: {
    panelStateId() {
      return "teleport";
    },

    tableHeaders() {
      return [
        {
          title: "ID",
          key: "id",
        },
        {
          title: t("teleport.nameHeader"),
          key: "name",
        },
        {
          title: t("teleport.fullPathHeader"),
          key: "fullPath",
        },
        {
          title: t("teleport.actionsHeader"),
          key: "actions",
        },
      ];
    },

    filteredTableHeaders(): any[] {
      const headers = this.tableHeaders as any;

      if (this.excludeFullPath) {
        return headers.filter((header: any) => header.key !== "fullPath");
      }

      return headers;
    },

    filteredMaps(): any[] {
      const matcher = createKeywordMatcher(this.search);
      const maps = Array.isArray(this.maps) ? this.maps : [];

      return maps.filter((item: any) =>
        matcher(item.name, item.fullPathJoin, item.id),
      );
    },

    sortedMaps(): any[] {
      const maps = this.filteredMaps;
      const sort = Array.isArray(this.sortBy) ? this.sortBy[0] : null;

      if (!sort || !sort.key || sort.order === false) {
        return maps;
      }

      const key = sort.key;
      const desc = sort.order === "desc";

      return maps.slice().sort((left: any, right: any) => {
        let result;

        if (key === "id") {
          result = (Number(left.id) || 0) - (Number(right.id) || 0);
        } else if (key === "fullPath") {
          result = compareText(left.fullPathJoin, right.fullPathJoin);
        } else if (key === "name") {
          result = compareText(left.name, right.name);
        } else {
          result = compareText(left[key], right[key]);
        }

        return desc ? -result : result;
      });
    },

    sortComparators() {
      return {
        id: (left: any, right: any) =>
          (Number(left) || 0) - (Number(right) || 0),
        name: (left: any, right: any) => compareText(left, right),
        fullPath: (left: any, right: any) =>
          compareText(
            Array.isArray(left) ? left.join(" / ") : left,
            Array.isArray(right) ? right.join(" / ") : right,
          ),
      };
    },

    pagedTableItems(): any[] {
      return paginate(
        this.sortedMaps,
        this.pagination.page,
        this.resolvedItemsPerPage ?? this.pagination.itemsPerPage,
      );
    },

    totalCount() {
      return this.filteredMaps.length;
    },
  },

  methods: {
    t,

    startUpdateTimer() {
      if (this.updateTimer) {
        return;
      }

      this.updateTimer = new PollingTimer(() => {
        this.updateCurrentPosition();
      }, 1000);
      this.updateTimer.start();
    },

    stopUpdateTimer() {
      this.updateTimer = stopPollingTimer(this.updateTimer);
    },

    initializeVariables() {
      if (
        typeof $dataMapInfos === "undefined" ||
        !Array.isArray($dataMapInfos)
      ) {
        this.maps = [];
        return;
      }

      const dataMapInfos = $dataMapInfos;
      const mapNames = this.getMapNames(dataMapInfos) as string[];
      const pathCache = new Map<any, any[]>();
      const buildPath = (id: any, stack: Set<any>): any[] => {
        const cached = pathCache.get(id);

        if (cached) {
          return cached;
        }

        const mapInfo = dataMapInfos[id];

        if (!id || !mapInfo || stack.has(id)) {
          return [];
        }

        stack.add(id);
        const parentPath = mapInfo.parentId
          ? buildPath(mapInfo.parentId, stack)
          : [];
        stack.delete(id);

        const path = parentPath.concat(id);
        pathCache.set(id, path);
        return path;
      };

      this.maps = dataMapInfos
        .filter((mapInfo) => !!mapInfo)
        .map((mapInfo) => {
          const fullPath = buildPath(mapInfo.id, new Set()).map(
            (id) => mapNames[id],
          );

          return {
            _mapInfo: markRaw(mapInfo),
            id: mapInfo.id,
            fullPath: fullPath,
            fullPathJoin: fullPath.join(" / "),
            name: mapNames[mapInfo.id],
          };
        });
    },

    getMapNames(dataMapInfos: any[]) {
      return dataMapInfos.map((m) => String(m?.name ?? ""));
    },

    getMapAncestors(id: any, path: any[]) {
      // 迭代实现：父链可能指向已删除的地图（$dataMapInfos[id] 为 undefined），
      // 或在异常数据下成环，两者都会让递归版本崩溃 / 栈溢出
      const visited = new Set();
      let current = id;

      while (current && !visited.has(current) && $dataMapInfos[current]) {
        visited.add(current);
        path.push(current);
        current = $dataMapInfos[current].parentId;
      }

      path.reverse();
    },

    previewDestination(item: any) {
      if (!item) {
        return;
      }

      const id = Number(item.id) || 0;
      const changed = !this.previewMap || Number(this.previewMap.id) !== id;

      this.previewMap = {
        id,
        name: String(item.name || item.fullPathJoin || ""),
      };

      if (changed) {
        this.previewDimensions = null;
      }
    },

    onPreviewLoaded(dimensions: any) {
      if (
        !dimensions ||
        !this.previewMap ||
        Number(dimensions.mapId) !== Number(this.previewMap.id)
      ) {
        return;
      }

      this.previewDimensions = {
        mapId: Number(dimensions.mapId) || 0,
        width: Number(dimensions.width) || 0,
        height: Number(dimensions.height) || 0,
      };
    },

    // 只把坐标填成地图中心，真正的传送仍由「传送」按钮触发。
    selectMapCenter() {
      const dimensions = this.previewDimensions;

      if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0) {
        return;
      }

      this.inputX = String(Math.floor(dimensions.width / 2));
      this.inputY = String(Math.floor(dimensions.height / 2));
    },

    teleportLocation(mapId: any, x: any, y: any) {
      const target = normalizeTeleportTarget(mapId, x, y);

      if (!target) {
        Alert.warn(t("teleport.invalidCoord"));
        return false;
      }

      if (typeof $dataMapInfos === "undefined" || !$dataMapInfos) {
        Alert.warn(t("teleport.mapNotExist", { id: target.mapId }));
        return false;
      }

      if (!mapExists($dataMapInfos, target.mapId)) {
        Alert.warn(t("teleport.mapNotExist", { id: target.mapId }));
        return false;
      }

      if (typeof $gamePlayer === "undefined" || !$gamePlayer) {
        Alert.warn(t("teleport.playerNotReady"));
        return false;
      }

      // 只有当前地图能拿到宽高；其他地图的 $dataMap 不能为了取尺寸而加载，
      // 那会覆盖当前地图数据，所以只做非负整数 + 地图存在性校验。
      if (
        typeof $gameMap !== "undefined" &&
        $gameMap &&
        $gameMap.mapId() === target.mapId
      ) {
        if (!isInsideMapBounds($gameMap, target.x, target.y)) {
          Alert.warn(t("teleport.outOfRange", { x: target.x, y: target.y }));
          return false;
        }
      }

      $gamePlayer.reserveTransfer(
        target.mapId,
        target.x,
        target.y,
        $gamePlayer.direction(),
        0,
      );
      $gamePlayer.setPosition(target.x, target.y);
      this.updateCurrentPosition();
      return true;
    },

    updateCurrentPosition() {
      if (typeof $gamePlayer !== "undefined" && $gamePlayer) {
        this.currentX = $gamePlayer.x;
        this.currentY = $gamePlayer.y;
      }
      if (typeof $gameMap !== "undefined" && $gameMap) {
        const mapId = $gameMap.mapId();
        if ($dataMapInfos && $dataMapInfos[mapId]) {
          this.currentMapName = $dataMapInfos[mapId].name;
        }
      }
    },

    sameMapTeleport() {
      const x = Number(this.inputX);
      const y = Number(this.inputY);

      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) {
        Alert.warn(t("teleport.invalidCoord"));
        return;
      }

      if (
        typeof $gamePlayer === "undefined" ||
        !$gamePlayer ||
        typeof $gameMap === "undefined" ||
        !$gameMap
      ) {
        Alert.warn(t("teleport.playerNotReady"));
        return;
      }

      if (x >= $gameMap.width() || y >= $gameMap.height()) {
        Alert.warn(t("teleport.outOfRange", { x, y }));
        return;
      }

      $gamePlayer.setPosition(x, y);
      $gamePlayer.center(x, y);
      $gamePlayer.makeEncounterCount();
      this.updateCurrentPosition();
    },
  },
});
</script>
