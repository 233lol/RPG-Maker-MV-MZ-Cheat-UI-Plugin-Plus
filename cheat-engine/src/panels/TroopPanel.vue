<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.troopDatabase')" icon="mdi-sword-cross">
      <template #actions>
        <refresh-button variant="text" @click="refresh"></refresh-button>
      </template>
    </panel-header>

    <v-alert :type="statusType" variant="tonal" density="compact" class="mb-2">
      {{ statusText }}
    </v-alert>

    <section-card :title="t('troop.list')" icon="mdi-account-group-outline">
      <search-field
        v-model="search"
        :label="t('troop.search')"
        class="mb-2"
        clearable
      ></search-field>
      <v-data-table
        v-if="filteredTroops.length > 0"
        density="compact"
        :headers="headers"
        :items="pagedTroops"
        item-value="id"
        :items-per-page="-1"
        :sort-by="sortBy"
        :custom-key-sort="sortComparators"
        @update:sort-by="onSortChange"
      >
        <template #item.members="{ item }">
          <span class="text-body-small">{{ memberSummary(item) }}</span>
        </template>
        <template #item.actions="{ item }">
          <v-btn
            size="x-small"
            color="primary"
            variant="tonal"
            :disabled="!canStartBattle"
            @click="confirmStartTroop(item)"
          >
            {{ t("troop.startTroop") }}
          </v-btn>
        </template>
        <template #bottom>
          <pagination-footer
            v-model:page="pagination.page"
            :items-per-page="pagination.itemsPerPage"
            :total="filteredTroops.length"
            :page-count="pageCount"
            :items-per-page-options="itemsPerPageOptions"
            @jump="jumpToPage"
          >
          </pagination-footer>
        </template>
      </v-data-table>
      <empty-hint
        v-else
        :text="t('troop.empty')"
        icon="mdi-sword-cross"
      ></empty-hint>
    </section-card>

    <section-card :title="t('troop.mapEvents')" icon="mdi-map-marker-path">
      <div v-if="mapBattleEvents.length > 0">
        <div
          v-for="row in mapBattleEvents"
          :key="row.eventId + ':' + row.troopId + ':' + row.pageIndex"
          class="d-flex align-center flex-wrap ga-2 mb-1"
        >
          <v-icon size="small" color="primary">mdi-script-text-outline</v-icon>
          <span class="text-body-small">{{ row.name }}</span>
          <v-chip size="x-small" variant="tonal">
            {{ troopLabel(row.troopId) }}
          </v-chip>
          <v-spacer></v-spacer>
          <v-btn
            size="x-small"
            variant="tonal"
            :disabled="!canStartBattle"
            @click="confirmRunMapEvent(row)"
          >
            {{ t("troop.runEvent") }}
          </v-btn>
        </div>
      </div>
      <div v-else class="text-body-small text-medium-emphasis">
        {{ t("troop.noMapEvents") }}
      </div>
    </section-card>

    <section-card :title="t('troop.customBattle')" icon="mdi-sword">
      <v-select
        v-model="customEnemyIds"
        :items="enemyOptions"
        item-title="name"
        item-value="id"
        :label="t('troop.selectEnemies')"
        multiple
        chips
        closable-chips
        hide-details
        class="mb-2"
      ></v-select>
      <div class="d-flex align-center flex-wrap ga-2">
        <v-btn
          color="primary"
          variant="tonal"
          :disabled="!canStartBattle || customEnemyIds.length === 0"
          @click="confirmStartCustom"
        >
          {{ t("troop.startCustom") }}
        </v-btn>
        <span class="text-caption text-medium-emphasis">{{
          t("troop.customHint")
        }}</span>
      </div>
    </section-card>

    <section-card
      :title="t('troop.reinforce')"
      icon="mdi-account-multiple-plus"
    >
      <div class="d-flex align-center flex-wrap ga-2">
        <v-select
          v-model="reinforceEnemyId"
          :items="enemyOptions"
          item-title="name"
          item-value="id"
          :label="t('troop.selectEnemy')"
          hide-details
          style="max-width: 240px"
        ></v-select>
        <v-btn
          size="small"
          color="primary"
          variant="tonal"
          :disabled="!canReinforceNow || !reinforceEnemyId"
          @click="doReinforce"
        >
          {{ t("troop.summon") }}
        </v-btn>
        <span class="text-caption text-medium-emphasis">{{
          canReinforceNow
            ? t("troop.reinforceHint")
            : t("troop.reinforceUnavailable")
        }}</span>
      </div>
    </section-card>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import PanelHeader from "../components/PanelHeader.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import RefreshButton from "../components/RefreshButton.vue";
import SectionCard from "../components/SectionCard.vue";
import SearchField from "../components/SearchField.vue";
import EmptyHint from "../components/EmptyHint.vue";
import { Alert } from "../js/AlertHelper.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import {
  getItemsPerPageOptions,
  getPageCount,
  paginate,
} from "../js/PaginationHelper.js";
import { compareTableValues, sortTableItems } from "../js/TableSort.js";
import { filterByKeyword } from "../js/SearchFilter.js";
import { t } from "../js/strings.js";
import {
  battleBlockReason,
  canReinforce as canReinforceNow,
  findMapBattleEvents,
  isInBattle,
  readEnemyOptions,
  readTroops,
  reinforceEnemy,
  runMapBattleEvent,
  startCustomBattle,
  startTroopBattle,
} from "../js/battle/EncounterTools.js";
import type {
  BattleBlockReason,
  EnemyOption,
  MapBattleEventRow,
  TroopRow,
} from "../js/battle/EncounterTools.js";

const REFRESH_MS = 1000;

function gameWindow() {
  try {
    if (
      typeof window !== "undefined" &&
      (window as any).__CHEAT_STANDALONE__ &&
      window.opener
    ) {
      return window.opener;
    }
  } catch (error: any) {
    // 跨窗口访问失败时退回当前窗口
  }

  return typeof window !== "undefined" ? window : null;
}

interface TroopPanelData {
  troops: TroopRow[];
  enemyOptions: EnemyOption[];
  mapBattleEvents: MapBattleEventRow[];
  search: string;
  customEnemyIds: number[];
  reinforceEnemyId: number | null;
  inBattle: boolean;
  blockReason: BattleBlockReason;
  canReinforceNow: boolean;
  timer: ReturnType<typeof setInterval> | null;
  pagination: { page: number; itemsPerPage: number };
  sortBy: Array<{
    key: string;
    order?: "asc" | "desc" | boolean;
  }>;
  __troopDataSource?: any;
  __troopEnemySource?: any;
  __troopById?: Map<number, TroopRow> | null;
  __mapBattleDataMap?: any;
  __mapBattleSignature?: string | null;
}

export default defineComponent({
  name: "TroopPanel",

  components: {
    EmptyHint,
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    SectionCard,
  },

  data(): TroopPanelData {
    return {
      troops: [] as TroopRow[],
      enemyOptions: [] as EnemyOption[],
      mapBattleEvents: [] as MapBattleEventRow[],
      search: "",
      customEnemyIds: [] as number[],
      reinforceEnemyId: null as number | null,
      inBattle: false,
      blockReason: "" as BattleBlockReason,
      canReinforceNow: false,
      timer: null as ReturnType<typeof setInterval> | null,
      pagination: { page: 1, itemsPerPage: 10 },
      sortBy: [] as Array<{
        key: string;
        order?: "asc" | "desc" | boolean;
      }>,
    };
  },

  created() {
    this.refresh();
  },

  mounted() {
    this.startTimer();
  },

  activated() {
    this.refresh();
    this.startTimer();
  },

  deactivated() {
    this.stopTimer();
  },

  beforeUnmount() {
    this.stopTimer();
  },

  watch: {
    search() {
      this.pagination.page = 1;
    },
    sortBy() {
      this.pagination.page = 1;
    },
    pageCount(value: number) {
      if (this.pagination.page > value) {
        this.pagination.page = value;
      }
    },
  },

  computed: {
    itemsPerPageOptions() {
      return getItemsPerPageOptions(false, false);
    },

    pageCount(): number {
      return getPageCount(
        this.filteredTroops.length,
        this.pagination.itemsPerPage,
      );
    },

    sortedTroops(): TroopRow[] {
      return sortTableItems(this.filteredTroops, this.sortBy);
    },

    pagedTroops(): TroopRow[] {
      return paginate(
        this.sortedTroops,
        this.pagination.page,
        this.pagination.itemsPerPage,
      );
    },

    sortComparators() {
      return {
        name: (left: any, right: any) => compareTableValues(left, right),
      };
    },

    headers() {
      return [
        { title: t("troop.name"), key: "name" },
        { title: t("troop.members"), key: "members", sortable: false },
        {
          title: t("common.actions"),
          key: "actions",
          sortable: false,
          width: 110,
        },
      ];
    },

    filteredTroops(): TroopRow[] {
      return filterByKeyword(this.troops, this.search, (troop) => [
        troop.name,
        troop.id,
        ...troop.members.map((member) => member.name),
      ]);
    },

    canStartBattle(): boolean {
      return this.blockReason === "";
    },

    statusText(): string {
      if (this.inBattle) {
        return t("troop.statusInBattle");
      }

      if (this.blockReason) {
        return this.reasonLabel(this.blockReason);
      }

      return t("troop.statusReady");
    },

    statusType(): "info" | "warning" | "success" {
      if (this.inBattle) {
        return "info";
      }

      return this.blockReason ? "warning" : "success";
    },
  },

  methods: {
    t,

    onSortChange(sortBy: any) {
      this.sortBy = Array.isArray(sortBy) ? sortBy : [];
    },

    jumpToPage(page: any) {
      this.pagination.page = page;
    },

    startTimer() {
      if (this.timer) {
        return;
      }

      this.timer = setInterval(() => this.refresh(), REFRESH_MS);
    },

    stopTimer() {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    },

    mapBattleEventsSignature(game: any): string {
      let mapId = 0;

      try {
        mapId = Number(game.$gameMap.mapId()) || 0;
      } catch (error: any) {
        mapId = 0;
      }

      let events: any[] | null = null;

      try {
        if (game.$gameMap && typeof game.$gameMap.events === "function") {
          events = game.$gameMap.events();
        }
      } catch (error: any) {
        events = null;
      }

      const parts = [String(mapId)];

      if (Array.isArray(events)) {
        parts.push(`live:${events.length}`);

        for (const event of events) {
          if (!event) {
            parts.push("-");
            continue;
          }

          const id =
            event._eventId ??
            (typeof event.eventId === "function" ? event.eventId() : "");
          parts.push(
            `${id}:${event._pageIndex}:${event._erased ? 1 : 0}:${
              event._through ? 1 : 0
            }`,
          );
        }
      } else {
        parts.push("static");
      }

      return parts.join("|");
    },

    refresh() {
      const game = gameWindow();
      const self = this;

      if (!game) {
        this.troops = [];
        this.enemyOptions = [];
        this.mapBattleEvents = [];
        this.inBattle = false;
        this.blockReason = "no-game";
        this.canReinforceNow = false;
        self.__troopDataSource = null;
        self.__troopEnemySource = null;
        self.__troopById = null;
        self.__mapBattleDataMap = null;
        self.__mapBattleSignature = null;
        return;
      }

      // 静态数据库表只在换游戏 / 读档后重建；每秒刷新只更新运行状态。
      if (
        self.__troopDataSource !== game.$dataTroops ||
        self.__troopEnemySource !== game.$dataEnemies
      ) {
        this.troops = readTroops(game.$dataTroops, game.$dataEnemies);
        this.enemyOptions = readEnemyOptions(game.$dataEnemies);
        self.__troopDataSource = game.$dataTroops;
        self.__troopEnemySource = game.$dataEnemies;
        self.__troopById = new Map<number, TroopRow>(
          this.troops.map((row: any) => [Number(row.id), row]),
        );
      }

      // 地图战斗事件只和地图数据、事件当前页 / 擦除状态有关；签名不变就
      // 不每秒重新解析事件指令列表。
      const dataMap = game.$dataMap || null;
      const signature = this.mapBattleEventsSignature(game);

      if (
        self.__mapBattleDataMap !== dataMap ||
        self.__mapBattleSignature !== signature
      ) {
        this.mapBattleEvents = findMapBattleEvents(game);
        self.__mapBattleDataMap = dataMap;
        self.__mapBattleSignature = signature;
      }

      const nextInBattle = isInBattle(game);
      const nextBlockReason = battleBlockReason(game);
      const nextCanReinforce = canReinforceNow(game);

      if (this.inBattle !== nextInBattle) {
        this.inBattle = nextInBattle;
      }

      if (this.blockReason !== nextBlockReason) {
        this.blockReason = nextBlockReason;
      }

      if (this.canReinforceNow !== nextCanReinforce) {
        this.canReinforceNow = nextCanReinforce;
      }

      if (
        this.reinforceEnemyId != null &&
        !this.enemyOptions.some(
          (option: any) => option.id === this.reinforceEnemyId,
        )
      ) {
        this.reinforceEnemyId = null;
      }
    },

    reasonLabel(reason: string): string {
      if (reason === "in-battle") {
        return t("troop.reasonInBattle");
      }

      if (reason === "not-map") {
        return t("troop.reasonNotMap");
      }

      if (reason === "event-running") {
        return t("troop.reasonEventRunning");
      }

      if (reason === "message") {
        return t("troop.reasonMessage");
      }

      if (reason === "transferring") {
        return t("troop.reasonTransferring");
      }

      if (reason === "no-game") {
        return t("troop.reasonNoGame");
      }

      return t("troop.reasonFailed");
    },

    memberSummary(troop: TroopRow): string {
      if (!troop.members.length) {
        return t("troop.noMembers");
      }

      return troop.members
        .map(
          (member) =>
            member.name + (member.hidden ? ` (${t("troop.hidden")})` : ""),
        )
        .join(", ");
    },

    troopLabel(troopId: number): string {
      const id = Number(troopId);
      const byId = this.__troopById;
      const troop = byId
        ? byId.get(id)
        : this.troops.find((row: any) => row.id === id);

      return troop ? troop.name : `#${troopId}`;
    },

    confirmStartTroop(troop: TroopRow) {
      if (!this.canStartBattle) {
        Alert.warn(this.reasonLabel(this.blockReason));
        return;
      }

      const self = this;

      ConfirmDialog.show({
        width: 500,
        message: t("troop.confirmTroop", {
          name: troop.name,
          members: this.memberSummary(troop),
        }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-sword",
            color: "deep-purple",
            label: t("troop.startTroop"),
            action() {
              self.doStartTroop(troop);
              ConfirmDialog.close();
            },
          },
        ],
      });
    },

    doStartTroop(troop: TroopRow) {
      const result = startTroopBattle(gameWindow(), troop.id);

      if (result.ok) {
        Alert.success(t("troop.started", { name: troop.name }));
        this.refresh();
        GeneralCheat.closeCheatModal();
        return;
      }

      Alert.warn(this.reasonLabel(result.reason));
    },

    confirmStartCustom() {
      if (!this.canStartBattle) {
        Alert.warn(this.reasonLabel(this.blockReason));
        return;
      }

      if (this.customEnemyIds.length === 0) {
        return;
      }

      const self = this;
      const names = this.customEnemyIds
        .map((id: any) => {
          const option = this.enemyOptions.find((row: any) => row.id === id);
          return option ? option.name : `#${id}`;
        })
        .join(", ");

      ConfirmDialog.show({
        width: 480,
        message: t("troop.confirmCustom", { members: names }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-sword",
            color: "deep-purple",
            label: t("troop.startCustom"),
            action() {
              self.doStartCustom();
              ConfirmDialog.close();
            },
          },
        ],
      });
    },

    doStartCustom() {
      const result = startCustomBattle(gameWindow(), this.customEnemyIds);

      if (result.ok) {
        Alert.success(t("troop.customStarted"));
        this.refresh();
        GeneralCheat.closeCheatModal();
        return;
      }

      Alert.warn(this.reasonLabel(result.reason));
    },

    confirmRunMapEvent(row: MapBattleEventRow) {
      if (!this.canStartBattle) {
        Alert.warn(this.reasonLabel(this.blockReason));
        return;
      }

      const self = this;

      ConfirmDialog.show({
        width: 520,
        message: t("troop.confirmRunEvent", {
          event: row.name,
          troop: this.troopLabel(row.troopId),
        }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-play",
            color: "deep-purple",
            label: t("troop.runEvent"),
            action() {
              self.doRunMapEvent(row);
              ConfirmDialog.close();
            },
          },
        ],
      });
    },

    doRunMapEvent(row: MapBattleEventRow) {
      const result = runMapBattleEvent(gameWindow(), row.eventId, row.troopId);

      if (result.ok) {
        Alert.success(t("troop.eventStarted", { event: row.name }));
        GeneralCheat.closeCheatModal();
        return;
      }

      Alert.warn(this.reasonLabel(result.reason));
    },

    doReinforce() {
      if (this.reinforceEnemyId == null) {
        return;
      }

      const result = reinforceEnemy(gameWindow(), this.reinforceEnemyId);

      if (result.ok) {
        Alert.success(t("troop.reinforced"));
        this.refresh();
        return;
      }

      Alert.warn(this.reasonLabel(result.reason));
    },
  },
});
</script>
