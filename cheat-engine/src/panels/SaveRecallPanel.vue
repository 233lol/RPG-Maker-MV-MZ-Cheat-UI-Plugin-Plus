<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.saveLocation')" icon="mdi-map-marker-plus">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <section-card
      :title="t('saveRecall.saveCurrent')"
      icon="mdi-map-marker-radius-outline"
    >
      <div class="d-flex align-center mb-2">
        <v-icon color="success" size="small" class="mr-2"
          >mdi-map-marker</v-icon
        >
        <span class="text-body-medium"
          >{{ t("saveRecall.mapLabel") }} : {{ currentMapName }}</span
        >
      </div>
      <v-text-field
        ref="locationAliasField"
        :label="t('saveRecall.alias')"
        v-model="locationAliasInput"
        hide-details
        @keydown="onLocationAliasKeyDown"
        @focus="$event.target.select()"
        @keydown.stop
      >
        <template #append>
          <v-tooltip location="bottom">
            <template #activator="{ props }">
              <v-btn
                color="primary"
                variant="tonal"
                size="x-small"
                icon
                v-bind="props"
                :aria-label="t('saveRecall.saveCurrent')"
                @click="onAddLocation"
              >
                <v-icon>mdi-plus</v-icon>
              </v-btn>
            </template>
            <span>{{ t("saveRecall.saveCurrent") }}</span>
          </v-tooltip>
        </template>
      </v-text-field>
      <v-combobox
        v-model="locationTagsInput"
        :items="tagOptions"
        item-title="title"
        item-value="value"
        :label="t('saveRecall.tags')"
        multiple
        chips
        closable-chips
        hide-details
        class="mt-2"
        @keydown.stop
      ></v-combobox>
    </section-card>

    <section-card
      v-if="previewLocation"
      :title="t('saveRecall.previewTitle', { name: previewLocation.name })"
      icon="mdi-map-search-outline"
    >
      <map-preview
        :map-id="previewLocation.mapId"
        :x="previewLocation.x"
        :y="previewLocation.y"
      ></map-preview>
    </section-card>

    <section-card
      :title="t('saveRecall.searchSaved')"
      icon="mdi-map-search-outline"
      flush
    >
      <div class="cheat-toolbar" style="padding: 6px 10px 0">
        <search-field v-model="search" class="flex-grow-1"></search-field>
      </div>
      <v-data-table
        v-if="tableHeaders"
        density="compact"
        :no-data-text="t('common.noData')"
        :headers="tableHeaders"
        :items="pagedTableItems"
        :items-per-page="-1"
        :custom-key-sort="sortComparators"
        v-model:sort-by="sortBy"
      >
        <template #item.coord="{ item }">
          {{ item.coord.x }}, {{ item.coord.y }}
        </template>
        <template #item.tags="{ item }">
          <v-chip
            v-for="tag in item.tags"
            :key="tag"
            size="x-small"
            variant="tonal"
            class="mr-1"
          >
            {{ tagLabel(tag) }}
          </v-chip>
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
                :aria-label="t('saveRecall.teleport')"
                @click="
                  teleportLocation(item.mapId, item.coord.x, item.coord.y)
                "
              >
                <v-icon size="small">mdi-map-marker</v-icon>
              </v-btn>
            </template>
            <span>{{ t("saveRecall.teleport") }}</span>
          </v-tooltip>
          <v-tooltip location="bottom">
            <template #activator="{ props }">
              <v-btn
                color="primary"
                variant="text"
                size="x-small"
                icon
                v-bind="props"
                :aria-label="t('saveRecall.preview')"
                @click="showLocationPreview(item)"
              >
                <v-icon size="small">mdi-map-search-outline</v-icon>
              </v-btn>
            </template>
            <span>{{ t("saveRecall.preview") }}</span>
          </v-tooltip>
          <v-tooltip location="bottom">
            <template #activator="{ props }">
              <v-btn
                color="primary"
                variant="text"
                size="x-small"
                icon
                v-bind="props"
                :aria-label="t('saveRecall.copy')"
                @click="copyLocation(item)"
              >
                <v-icon size="small">mdi-content-copy</v-icon>
              </v-btn>
            </template>
            <span>{{ t("saveRecall.copy") }}</span>
          </v-tooltip>
          <v-tooltip location="bottom">
            <template #activator="{ props }">
              <v-btn
                color="error"
                variant="text"
                size="x-small"
                icon
                v-bind="props"
                :aria-label="t('saveRecall.delete')"
                @click="removeLocation(item.locationIndex)"
              >
                <v-icon size="small">mdi-delete</v-icon>
              </v-btn>
            </template>
            <span>{{ t("saveRecall.delete") }}</span>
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
    </section-card>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import PaginationFooter from "../components/PaginationFooter.vue";
import MapPreview from "../components/MapPreview.vue";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import SearchField from "../components/SearchField.vue";
import { KEY_VALUE_STORAGE } from "../js/KeyValueStorage.js";
import { isGameReady, requireGameReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { paginate } from "../js/PaginationHelper.js";
import { filterByKeyword } from "../js/SearchFilter.js";
import { compareTableValues, sortTableItems } from "../js/TableSort.js";
import { tablePanelMixin } from "../js/TablePanelMixin.js";
import { t } from "../js/strings.js";
import { Alert } from "../js/AlertHelper.js";
import {
  isInsideMapBounds,
  mapExists,
  normalizeTeleportTarget,
} from "../js/map/TeleportTarget.js";

export default defineComponent({
  name: "SaveRecallPanel",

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
      locationAliasInput: "",
      locationTagsInput: [] as string[],
      previewLocation: null as any,

      locations: [] as any[],

      // 保存点/地图可能很多，去掉「全部」避免一次渲染全部行。
      allItemsPerPageOption: false,
      currentMapName: "",
      sortBy: [] as Array<{
        key: string;
        order?: "asc" | "desc" | boolean;
      }>,
    };
  },

  mounted() {
    this.initializeVariables();
    (this.$refs as any).locationAliasField.focus();
  },

  activated() {
    // 保持缓存期间，便携设置导入可能修改了 cheat.locations；切回面板时重新读取，
    // 避免下一次新增位置用旧列表覆盖导入结果。
    if (typeof this.loadLocations === "function") {
      this.loadLocations();
    }
  },

  watch: {
    sortBy() {
      this.pagination.page = 1;
    },
  },

  computed: {
    panelStateId() {
      return "save-recall";
    },

    tableHeaders() {
      return [
        {
          title: t("saveRecall.aliasHeader"),
          key: "name",
        },
        {
          title: t("saveRecall.tagsHeader"),
          key: "tags",
          sortable: false,
        },
        {
          title: t("saveRecall.mapNameHeader"),
          key: "mapName",
        },
        {
          title: t("saveRecall.coordHeader"),
          key: "coord",
        },
        {
          title: t("saveRecall.actionsHeader"),
          key: "actions",
        },
      ];
    },

    tableItems() {
      return this.locations.map((location: any, idx: any) => {
        return {
          // 保留原始下标：删除必须按原始数组位置，
          // 而 #item.actions 里的 index 是过滤后 / 当前页的下标
          locationIndex: idx,
          name: String(location.name ?? ""),
          mapName:
            typeof $dataMapInfos !== "undefined" &&
            $dataMapInfos &&
            $dataMapInfos[location.mapId]
              ? String($dataMapInfos[location.mapId].name ?? "NULL")
              : "NULL",
          mapId: location.mapId,
          tags: Array.isArray(location.tags)
            ? location.tags.filter((tag: any) => typeof tag === "string")
            : [],
          coord: {
            x: location.x,
            y: location.y,
          },
        };
      });
    },

    filteredTableItems(): any[] {
      const items = this.tableItems as any[];
      return filterByKeyword(items, this.search, (item) => [
        item.name,
        item.mapName,
        ...(item.tags || []),
      ]);
    },

    sortedTableItems(): any[] {
      return sortTableItems(
        this.filteredTableItems,
        this.sortBy,
        (item, key) => {
          if (key === "coord") {
            return `${item.coord.x},${item.coord.y}`;
          }

          return item[key];
        },
      );
    },

    pagedTableItems(): any[] {
      return paginate(
        this.sortedTableItems,
        this.pagination.page,
        this.resolvedItemsPerPage ?? this.pagination.itemsPerPage,
      );
    },

    sortComparators() {
      return {
        name: (left: any, right: any) => compareTableValues(left, right),
        mapName: (left: any, right: any) => compareTableValues(left, right),
        coord: (left: any, right: any) => {
          const a = left || {};
          const b = right || {};
          return compareTableValues(a.x, b.x) || compareTableValues(a.y, b.y);
        },
      };
    },

    tagOptions() {
      return [
        { title: t("saveRecall.tagShop"), value: "shop" },
        { title: t("saveRecall.tagBoss"), value: "boss" },
        { title: t("saveRecall.tagCheckpoint"), value: "checkpoint" },
        { title: t("saveRecall.tagNpc"), value: "npc" },
        { title: t("saveRecall.tagFarming"), value: "farming" },
        { title: t("saveRecall.tagDanger"), value: "danger" },
      ];
    },
  },

  methods: {
    t,

    async initializeVariables() {
      this.loadLocations();

      if (!isGameReady()) {
        this.currentMapName = "";
        return;
      }

      this.currentMapName = await this.getMapFullPath($gameMap.mapId());
    },

    async getMapFullPath(id: any) {
      if (!id || !$dataMapInfos[id]) {
        return "NULL";
      }

      let fullPath: any[] = [];
      this.getMapAncestors(id, fullPath);

      return fullPath.map((id) => $dataMapInfos[id].name).join(" / ");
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

    saveLocations() {
      KEY_VALUE_STORAGE.setItem(
        "cheat.locations",
        JSON.stringify(this.locations),
      );
    },

    loadLocations() {
      const data = KEY_VALUE_STORAGE.getItem("cheat.locations");

      if (!data) {
        this.locations = [];
        return;
      }

      try {
        const parsed = JSON.parse(data);
        // 结构校验：损坏 / 被改写的文件不应让面板崩溃
        //（否则 computed 里的 item.name.toLowerCase() 会抛 TypeError）
        if (
          Array.isArray(parsed) &&
          parsed.every(
            (it) =>
              it &&
              typeof it === "object" &&
              typeof it.name === "string" &&
              Number.isFinite(it.mapId) &&
              Number.isFinite(it.x) &&
              Number.isFinite(it.y),
          )
        ) {
          this.locations = parsed;
        } else {
          this.backupCorruptLocations(data);
          console.warn(
            "[cheat plugin] cheat.locations has unexpected structure, ignored",
          );
          this.locations = [];
        }
      } catch (error: any) {
        this.backupCorruptLocations(data);
        console.warn(
          "[cheat plugin] Can't parse cheat.locations, reset to empty",
          error,
        );
        this.locations = [];
      }
    },

    // 用户随后新增一个位置就会把空数组合写回 cheat.locations，
    // 先把原始损坏内容另存一份，避免手工恢复的机会也被抹掉。
    backupCorruptLocations(raw: any) {
      try {
        KEY_VALUE_STORAGE.setItem(
          `cheat.locations.corrupt-${Date.now()}`,
          typeof raw === "string" ? raw : JSON.stringify(raw),
        );
      } catch (error: any) {
        console.warn("[cheat plugin] 备份损坏的保存位置数据失败", error);
      }
    },

    tagLabel(tag: string) {
      const labels: Record<string, string> = {
        shop: t("saveRecall.tagShop"),
        boss: t("saveRecall.tagBoss"),
        checkpoint: t("saveRecall.tagCheckpoint"),
        npc: t("saveRecall.tagNpc"),
        farming: t("saveRecall.tagFarming"),
        danger: t("saveRecall.tagDanger"),
      };

      return labels[String(tag || "").toLowerCase()] || String(tag || "");
    },

    normalizeTags(tags: unknown): string[] {
      if (!Array.isArray(tags)) {
        return [];
      }

      const seen = new Set<string>();

      return tags.reduce((result: string[], value) => {
        const tag = String(value ?? "").trim();

        if (!tag || seen.has(tag)) {
          return result;
        }

        seen.add(tag);
        result.push(tag);
        return result;
      }, []);
    },

    onLocationAliasKeyDown(e: any) {
      if (e.code === "Enter") {
        this.onAddLocation();
      }
    },

    onAddLocation() {
      this.addLocation(this.locationAliasInput);
      this.locationAliasInput = "";
      (this.$refs as any).locationAliasField.blur();
    },

    addLocation(locationAlias: any) {
      if (!requireGameReady(t("saveRecall.saveFeature"))) return;

      this.locations.push({
        name: locationAlias,
        tags: this.normalizeTags(this.locationTagsInput),
        mapId: $gameMap.mapId(),
        x: $gamePlayer.x,
        y: $gamePlayer.y,
      });
      this.locationTagsInput = [];
      this.saveLocations();
    },

    removeLocation(index: any) {
      this.locations.splice(index, 1);
      this.saveLocations();
    },

    showLocationPreview(item: any) {
      if (!item) {
        return;
      }

      this.previewLocation = {
        name: item.name || t("saveRecall.untitled"),
        mapId: item.mapId,
        x: item.coord.x,
        y: item.coord.y,
      };
    },

    copyLocation(item: any) {
      if (!item) {
        return;
      }
      const source = this.locations[item.locationIndex];

      if (!source) {
        return;
      }

      this.locations.push({
        ...source,
        name: `${String(source.name || t("saveRecall.untitled"))} (copy)`,
        tags: Array.isArray(source.tags) ? source.tags.slice() : [],
      });
      this.saveLocations();
    },

    teleportLocation(mapId: any, x: any, y: any) {
      if (!requireGameReady(t("saveRecall.teleportFeature"))) return;

      const target = normalizeTeleportTarget(mapId, x, y);

      if (!target) {
        Alert.warn(t("teleport.invalidCoord"));
        return;
      }

      if (
        typeof $dataMapInfos === "undefined" ||
        !$dataMapInfos ||
        !mapExists($dataMapInfos, target.mapId)
      ) {
        Alert.warn(t("teleport.mapNotExist", { id: target.mapId }));
        return;
      }

      if (
        typeof $gameMap !== "undefined" &&
        $gameMap &&
        $gameMap.mapId() === target.mapId &&
        !isInsideMapBounds($gameMap, target.x, target.y)
      ) {
        Alert.warn(t("teleport.outOfRange", { x: target.x, y: target.y }));
        return;
      }

      $gamePlayer.reserveTransfer(
        target.mapId,
        target.x,
        target.y,
        $gamePlayer.direction(),
        0,
      );
      $gamePlayer.setPosition(target.x, target.y);
    },
  },
});
</script>
