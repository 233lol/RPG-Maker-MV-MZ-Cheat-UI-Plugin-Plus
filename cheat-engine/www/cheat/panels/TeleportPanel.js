// @ts-check
import PaginationFooter from "../components/PaginationFooter.js";
import RefreshButton from "../components/RefreshButton.js";
import SearchField from "../components/SearchField.js";
import PanelHeader from "../components/PanelHeader.js";
import SectionCard from "../components/SectionCard.js";
import { Alert } from "../js/AlertHelper.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { filterByKeyword } from "../js/SearchFilter.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";
import { t } from "../js/strings.js";

export default {
  name: "TeleportPanel",

  mixins: [tablePanelMixin, gameDataWatcherMixin],

  components: {
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    SectionCard,
  },

  template: `
<v-card class="panel-root ma-0 pa-0" flat>
    <panel-header
        :title="t('nav.teleport')"
        icon="mdi-run-fast">
        <template #actions>
            <refresh-button
                variant="text"
                @click="initializeVariables">
            </refresh-button>
        </template>
    </panel-header>

    <section-card
        :title="t('teleport.currentMap')"
        icon="mdi-map-marker-outline">
        <div class="d-flex align-center">
            <div class="flex-grow-1 text-center">
                <div class="text-body-small text-medium-emphasis">{{ t("teleport.currentMap") }}</div>
                <div class="text-body-medium font-weight-bold">{{ currentMapName }}</div>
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
            style="max-width: 100px;"
            hide-details
            @focus="$event.target.select()"
            @keydown.stop>
        </v-text-field>
        <v-text-field
            v-model="inputY"
            label="Y"
            style="max-width: 100px;"
            hide-details
            @focus="$event.target.select()"
            @keydown.stop>
        </v-text-field>
        <v-btn
            color="primary"
            variant="tonal"
            size="small"
            @click="sameMapTeleport">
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
            :label="t('teleport.hideFullPath')">
        </v-checkbox>
    </div>

    <v-data-table
        v-if="tableHeaders"
        density="compact"
        :no-data-text="t('common.noData')"
        :headers="filteredTableHeaders"
        :items="filteredMaps"
        v-model:page="pagination.page"
        v-model:items-per-page="pagination.itemsPerPage"
        :items-per-page-options="itemsPerPageOptions">
        <template #item.fullPath="{ item }">
            {{ item.fullPathJoin }}
        </template>
        <template #item.actions="{ item }">
            <v-tooltip location="bottom">
                <template #activator="{ props }">
                    <v-btn
                        color="success"
                        variant="text"
                        size="x-small"
                        icon
                        v-bind="props"
                        @click="teleportLocation(item.id, Number(inputX), Number(inputY))">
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
                :total="totalCount"
                :page-count="pageCount"
                :items-per-page-options="[5, 10, 15, 20]"
                @jump="jumpToPage">
            </pagination-footer>
        </template>
    </v-data-table>
</v-card>
    `,

  data() {
    return {
      inputX: "0",
      inputY: "0",

      currentX: 0,
      currentY: 0,
      currentMapName: "",
      updateTimer: null,

      excludeFullPath: false,

      maps: [],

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

    filteredTableHeaders() {
      const headers = /** @type {any} */ (this.tableHeaders);

      if (this.excludeFullPath) {
        return headers.filter((header) => header.key !== "fullPath");
      }

      return headers;
    },

    filteredMaps() {
      return filterByKeyword(this.maps, this.search, (item) => [
        item.name,
        item.fullPathJoin,
        item.id,
      ]);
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

      this.updateTimer = setInterval(() => {
        this.updateCurrentPosition();
      }, 1000);
    },

    stopUpdateTimer() {
      if (this.updateTimer) {
        clearInterval(this.updateTimer);
        this.updateTimer = null;
      }
    },

    async initializeVariables() {
      if (
        typeof $dataMapInfos === "undefined" ||
        !Array.isArray($dataMapInfos)
      ) {
        this.maps = [];
        return;
      }

      const mapNames = await this.getMapNames($dataMapInfos);

      this.maps = $dataMapInfos
        .filter((mapInfo) => !!mapInfo)
        .map((mapInfo) => {
          let fullPath = [];

          this.getMapAncestors(mapInfo.id, fullPath);
          fullPath = fullPath.map((id) => mapNames[id]);

          return {
            _mapInfo: mapInfo,
            id: mapInfo.id,
            fullPath: fullPath,
            fullPathJoin: fullPath.join(" / "),
            name: mapNames[mapInfo.id],
          };
        });
    },

    async getMapNames(dataMapInfos) {
      return dataMapInfos.map((m) => String(m?.name ?? ""));
    },

    getMapAncestors(id, path) {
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

    teleportLocation(mapId, x, y) {
      const targetMapId = Number(mapId);

      if (
        !Number.isInteger(targetMapId) ||
        targetMapId <= 0 ||
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        y < 0
      ) {
        Alert.warn(t("teleport.invalidCoord"));
        return false;
      }

      if (
        typeof $dataMapInfos === "undefined" ||
        !$dataMapInfos ||
        !$dataMapInfos[targetMapId]
      ) {
        Alert.warn(t("teleport.mapNotExist", { id: targetMapId }));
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
        $gameMap.mapId() === targetMapId
      ) {
        const valid =
          typeof $gameMap.isValid === "function"
            ? $gameMap.isValid(x, y)
            : x < $gameMap.width() && y < $gameMap.height();

        if (!valid) {
          Alert.warn(t("teleport.outOfRange", { x, y }));
          return false;
        }
      }

      $gamePlayer.reserveTransfer(
        targetMapId,
        x,
        y,
        $gamePlayer.direction(),
        0,
      );
      $gamePlayer.setPosition(x, y);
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
};
