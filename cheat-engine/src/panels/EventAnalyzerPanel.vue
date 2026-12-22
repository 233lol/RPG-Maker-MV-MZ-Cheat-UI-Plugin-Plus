<template>
  <v-card class="panel-root ma-0 pa-0 event-analyzer" flat>
    <panel-header
      :title="t('eventAnalyzer.title')"
      icon="mdi-transit-connection-variant"
    >
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('eventAnalyzer.reload')"
          :aria-label="t('eventAnalyzer.reload')"
          @click="reload"
        >
          <v-icon size="small">mdi-refresh</v-icon>
        </v-btn>
      </template>
    </panel-header>

    <v-alert v-if="error" type="error" density="compact" class="mb-2">{{
      error
    }}</v-alert>

    <div class="event-analyzer__layout">
      <div class="event-analyzer__rail">
        <div class="d-flex align-center flex-wrap ga-1 mb-2">
          <v-btn
            v-for="mode in entryModes"
            :key="mode.value"
            size="x-small"
            :variant="entryMode === mode.value ? 'flat' : 'text'"
            :color="entryMode === mode.value ? 'primary' : undefined"
            @click="setEntryMode(mode.value)"
          >
            {{ mode.title }}
          </v-btn>
        </div>

        <template v-if="entryMode === 'facing'">
          <v-card v-if="facingEvent" variant="tonal" class="panel-section mb-2">
            <div class="pa-2">
              <div class="text-body-medium">{{ facingEvent.name }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ t("eventAnalyzer.eventNumber", { id: facingEvent.id }) }}
              </div>
            </div>
            <v-card-actions class="pt-0">
              <v-btn size="small" color="primary" @click="inspectFacing">
                {{ t("eventAnalyzer.inspect") }}
              </v-btn>
            </v-card-actions>
          </v-card>
          <div v-else class="text-body-small text-medium-emphasis pa-2">
            {{ t("eventAnalyzer.nothingInFront") }}
          </div>
          <v-btn size="x-small" variant="text" @click="setEntryMode('nearby')">
            {{ t("eventAnalyzer.browseNearby") }}
          </v-btn>
        </template>

        <template v-else-if="entryMode === 'nearby'">
          <search-field
            v-model="nearbySearch"
            :label="t('eventAnalyzer.findEvent')"
            clearable
          >
          </search-field>
          <div class="event-analyzer__list">
            <button
              v-for="event in filteredNearbyEvents"
              :key="event.id"
              type="button"
              class="event-analyzer__choice"
              :class="{ 'is-selected': selectedEventId === event.id }"
              @click="selectEvent(event.mapId, event.id)"
            >
              <span>{{ event.name }}</span>
              <small>
                {{
                  t("eventAnalyzer.eventDistance", {
                    id: event.id,
                    distance: event.distance,
                  })
                }}
              </small>
            </button>
            <p
              v-if="filteredNearbyEvents.length === 0"
              class="text-body-small text-medium-emphasis pa-2"
            >
              {{ t("eventAnalyzer.noEvents") }}
            </p>
          </div>
        </template>

        <template v-else-if="entryMode === 'recent'">
          <div class="d-flex align-center flex-wrap ga-2 mb-2">
            <span class="text-caption text-medium-emphasis">{{
              t("eventAnalyzer.recentHint")
            }}</span>
            <v-spacer></v-spacer>
            <v-btn
              size="x-small"
              variant="text"
              :disabled="recentEvents.length === 0"
              @click="clearRecentEvents"
            >
              {{ t("eventAnalyzer.recentClear") }}
            </v-btn>
          </div>
          <div class="event-analyzer__list">
            <button
              v-for="entry in recentEvents"
              :key="entry.id"
              type="button"
              class="event-analyzer__choice"
              @click="openRecentEvent(entry)"
            >
              <span>{{ entry.name }}</span>
              <small>{{ recentEventDetail(entry) }}</small>
            </button>
            <p
              v-if="recentEvents.length === 0"
              class="text-body-small text-medium-emphasis pa-2"
            >
              {{ t("eventAnalyzer.recentEmpty") }}
            </p>
          </div>
        </template>

        <template v-else-if="entryMode === 'search'">
          <v-text-field
            v-model="globalQuery"
            :label="t('eventAnalyzer.globalQuery')"
            :placeholder="t('eventAnalyzer.globalQueryPlaceholder')"
            hide-details
            clearable
            :disabled="globalSearch.running"
            @keydown.stop
            @keydown.enter.prevent="runGlobalSearch"
          >
            <template #prepend-inner>
              <v-icon size="small">mdi-magnify</v-icon>
            </template>
          </v-text-field>
          <v-select
            v-model="globalScope"
            :items="globalScopes"
            item-title="title"
            item-value="value"
            :label="t('eventAnalyzer.globalScope')"
            hide-details
            class="mt-2"
            :disabled="globalSearch.running"
          >
          </v-select>
          <div class="d-flex align-center flex-wrap ga-2 mt-2">
            <v-btn
              size="small"
              color="primary"
              variant="tonal"
              :disabled="globalSearch.running || !globalQuery.trim()"
              @click="runGlobalSearch"
            >
              <v-icon start size="small">mdi-database-search-outline</v-icon>
              {{ t("eventAnalyzer.globalSearchRun") }}
            </v-btn>
            <v-btn
              v-if="globalSearch.running"
              size="small"
              variant="text"
              color="warning"
              @click="stopGlobalSearch"
            >
              {{ t("eventAnalyzer.globalSearchStop") }}
            </v-btn>
          </div>
          <div
            v-if="globalSearch.running || globalSearch.scanned"
            class="event-analyzer__search-status text-caption text-medium-emphasis mt-2"
          >
            <template v-if="globalSearch.running">
              {{
                t("eventAnalyzer.globalSearchProgress", {
                  done: globalSearch.done,
                  total: globalSearch.total,
                })
              }}
            </template>
            <template v-else>
              {{
                t("eventAnalyzer.globalSearchDone", {
                  count: globalResults.length,
                  maps: globalSearch.done,
                })
              }}
            </template>
          </div>
          <p
            v-if="searchStale"
            class="event-analyzer__search-hint text-caption text-medium-emphasis mt-1"
          >
            {{ t("eventAnalyzer.globalSearchStale") }}
          </p>
          <p
            v-if="globalSearch.truncated"
            class="event-analyzer__search-hint text-caption text-medium-emphasis mt-1"
          >
            {{
              t("eventAnalyzer.globalSearchTruncated", {
                limit: globalSearchLimit,
              })
            }}
          </p>
          <div
            v-if="globalResults.length > 0"
            class="event-analyzer__list event-analyzer__search-results"
          >
            <button
              v-for="row in pagedGlobalResults"
              :key="row.id"
              type="button"
              class="event-analyzer__choice event-analyzer__search-choice"
              :class="{ 'is-selected': selectedSearchRowId === row.id }"
              @click="openGlobalResult(row)"
            >
              <span class="event-analyzer__search-title">
                <span>{{ row.eventName }}</span>
                <span class="event-analyzer__search-kind">{{
                  globalKindLabel(row.kind)
                }}</span>
              </span>
              <small>{{ globalResultLocation(row) }}</small>
              <code class="event-analyzer__search-snippet">{{
                row.evidence
              }}</code>
            </button>
          </div>
          <p
            v-else-if="
              globalSearch.scanned && !searchStale && !globalSearch.running
            "
            class="text-body-small text-medium-emphasis pa-2"
          >
            {{ t("eventAnalyzer.globalSearchEmpty") }}
          </p>
          <div v-if="globalSearchPageCount > 1" class="event-analyzer__pager">
            <v-btn
              icon
              size="x-small"
              variant="text"
              :disabled="searchPage <= 1"
              :aria-label="t('eventAnalyzer.globalSearchPrev')"
              @click="searchPage -= 1"
            >
              <v-icon size="small">mdi-chevron-left</v-icon>
            </v-btn>
            <span class="text-caption text-medium-emphasis">
              {{
                t("eventAnalyzer.globalSearchPage", {
                  page: searchPage,
                  pages: globalSearchPageCount,
                })
              }}
            </span>
            <v-btn
              icon
              size="x-small"
              variant="text"
              :disabled="searchPage >= globalSearchPageCount"
              :aria-label="t('eventAnalyzer.globalSearchNext')"
              @click="searchPage += 1"
            >
              <v-icon size="small">mdi-chevron-right</v-icon>
            </v-btn>
          </div>
        </template>

        <template v-else>
          <v-select
            v-model="rootType"
            :items="rootTypes"
            item-title="title"
            item-value="value"
            :label="t('eventAnalyzer.eventType')"
            hide-details
            class="mb-2"
            @update:model-value="onRootTypeChange"
          >
          </v-select>
          <v-select
            v-if="rootType === 'map'"
            v-model="selectedMapId"
            :items="availableMaps"
            item-title="name"
            item-value="id"
            :label="t('eventAnalyzer.map')"
            hide-details
            class="mb-2"
            @update:model-value="onMapChange"
          >
          </v-select>
          <search-field
            v-model="eventSearch"
            :label="t('eventAnalyzer.searchEvent')"
            clearable
          >
          </search-field>
          <div class="d-flex align-center flex-wrap ga-2 mb-2">
            <v-btn
              size="x-small"
              variant="tonal"
              color="primary"
              :disabled="preload.running"
              @click="preloadAllMaps"
            >
              {{ t("eventAnalyzer.preloadMaps") }}
            </v-btn>
            <v-btn
              v-if="preload.running"
              size="x-small"
              variant="text"
              color="warning"
              @click="preload.stop = true"
            >
              {{ t("eventAnalyzer.preloadStop") }}
            </v-btn>
            <span class="text-caption text-medium-emphasis">
              {{
                preload.running
                  ? t("eventAnalyzer.preloadProgress", {
                      done: preload.done,
                      total: preload.total,
                    })
                  : ""
              }}
            </span>
          </div>
          <div
            v-if="loadingMaps"
            class="text-body-small text-medium-emphasis pa-2"
          >
            {{ t("eventAnalyzer.loadingEvents") }}
          </div>
          <div class="event-analyzer__list">
            <button
              v-for="row in filteredBrowseRows"
              :key="row.id"
              type="button"
              class="event-analyzer__choice"
              :class="{ 'is-selected': selectedEventId === row.id }"
              @click="selectBrowse(row)"
            >
              <span>{{ row.name }}</span>
              <small>{{
                t("eventAnalyzer.eventNumber", { id: row.id })
              }}</small>
            </button>
            <p
              v-if="!loadingMaps && filteredBrowseRows.length === 0"
              class="text-body-small text-medium-emphasis pa-2"
            >
              {{ t("eventAnalyzer.noEvents") }}
            </p>
          </div>
        </template>
      </div>

      <div class="event-analyzer__inspector">
        <template v-if="hasSelection">
          <div class="d-flex align-center flex-wrap ga-2 mb-2">
            <div>
              <div class="text-body-medium">{{ selectedTitle }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ selectedSubtitle }}
              </div>
            </div>
            <v-spacer></v-spacer>
            <v-select
              v-if="pageOptions.length > 1"
              v-model="selectedPageIndex"
              :items="pageOptions"
              item-title="title"
              item-value="value"
              :label="t('eventAnalyzer.page')"
              hide-details
              class="event-analyzer__page"
              @update:model-value="buildInspector"
            >
            </v-select>
          </div>

          <div class="d-flex align-center flex-wrap ga-1 mb-2">
            <v-btn
              v-for="tab in tabs"
              :key="tab.value"
              size="x-small"
              :variant="detailTab === tab.value ? 'flat' : 'text'"
              :color="detailTab === tab.value ? 'primary' : undefined"
              @click="detailTab = tab.value"
            >
              {{ tab.title }}
            </v-btn>
          </div>

          <template v-if="detailTab === 'overview'">
            <v-table density="compact" class="mb-2">
              <tbody>
                <tr>
                  <td class="font-weight-bold">
                    {{ t("eventAnalyzer.trigger") }}
                  </td>
                  <td>{{ triggerLabel }}</td>
                </tr>
                <tr>
                  <td class="font-weight-bold">
                    {{ t("eventAnalyzer.commandsCount") }}
                  </td>
                  <td>{{ commandCount }}</td>
                </tr>
              </tbody>
            </v-table>
            <div
              v-if="selectedKind === 'common'"
              class="d-flex align-center flex-wrap ga-2 mt-3"
            >
              <v-btn
                size="x-small"
                color="primary"
                variant="tonal"
                prepend-icon="mdi-play"
                @click="confirmTriggerCommonEvent"
              >
                {{ t("eventAnalyzer.triggerCommonEvent") }}
              </v-btn>
              <span class="text-caption text-medium-emphasis">{{
                t("eventAnalyzer.triggerCommonEventHint")
              }}</span>
            </div>
            <div class="text-body-small font-weight-bold mb-1 mt-3">
              {{ t("eventAnalyzer.conditions") }}
            </div>
            <ul v-if="conditionLines.length" class="event-analyzer__conditions">
              <li v-for="(line, index) in conditionLines" :key="index">
                {{ line }}
              </li>
            </ul>
            <p v-else class="text-body-small text-medium-emphasis">
              {{ t("eventAnalyzer.noConditions") }}
            </p>
            <div
              v-if="selectedKind === 'battle' && enemyMembers.length"
              class="mt-3"
            >
              <div class="text-body-small font-weight-bold mb-1">
                {{ t("profile.enemyMembers") }}
              </div>
              <div class="d-flex flex-wrap ga-1">
                <v-chip
                  v-for="member in enemyMembers"
                  :key="member.index"
                  size="small"
                  link
                  :title="t('profile.openEnemy')"
                  @click="openEnemyProfile(member.enemyId)"
                >
                  {{ member.name }}
                </v-chip>
              </div>
            </div>
          </template>

          <template v-else-if="detailTab === 'references'">
            <search-field
              v-model="referenceSearch"
              :label="t('eventAnalyzer.searchReference')"
              clearable
            >
            </search-field>
            <div class="event-analyzer__references">
              <div
                v-for="row in filteredReferenceRows"
                :key="row.type + ':' + row.id + ':' + row.ch"
                class="event-analyzer__reference"
              >
                <div class="event-analyzer__reference-label">
                  <span>{{ row.label }}</span>
                  <small>{{ row.source }}</small>
                </div>
                <watch-toggle-button
                  :watched="row.watched"
                  @toggle="toggleWatch(row)"
                />
                <v-checkbox
                  v-if="row.type !== 'variable'"
                  :model-value="!!row.value"
                  density="compact"
                  hide-details
                  @update:model-value="onReferenceChange(row, $event)"
                >
                </v-checkbox>
                <v-text-field
                  v-else
                  :model-value="row.value"
                  hide-details
                  class="event-analyzer__reference-value"
                  @keydown.stop
                  @change="onReferenceChange(row, $event)"
                >
                </v-text-field>
              </div>
              <p
                v-if="filteredReferenceRows.length === 0"
                class="text-body-small text-medium-emphasis pa-2"
              >
                {{ t("eventAnalyzer.noReferences") }}
              </p>
            </div>
          </template>

          <template v-else>
            <div class="d-flex align-center flex-wrap ga-2 mb-2">
              <v-btn
                size="x-small"
                color="warning"
                variant="tonal"
                :disabled="!canRunSelected"
                @click="runWholePage"
              >
                {{ t("eventAnalyzer.runCommands") }}
              </v-btn>
              <v-checkbox
                v-model="runEnabled"
                density="compact"
                hide-details
                :label="t('eventAnalyzer.runEnable')"
              >
              </v-checkbox>
              <span class="text-caption text-medium-emphasis">{{
                t("eventAnalyzer.runHint")
              }}</span>
            </div>
            <div ref="commandsList" class="event-analyzer__commands">
              <div
                v-for="row in paginatedTreeRows"
                :key="row.id"
                class="event-analyzer__command"
                :style="{ paddingLeft: row.depth * 14 + 'px' }"
              >
                <v-icon size="x-small" class="mr-1">{{ row.icon }}</v-icon>
                <span>{{ row.label }}</span>
                <v-btn
                  v-if="runEnabled && row.commandIndex != null"
                  icon
                  size="x-small"
                  variant="text"
                  class="ml-1"
                  :title="t('eventAnalyzer.runFromHere')"
                  :aria-label="t('eventAnalyzer.runFromHere')"
                  @click.stop="runFromNode(row)"
                >
                  <v-icon size="x-small">mdi-play</v-icon>
                </v-btn>
              </div>
              <p
                v-if="treeRows.length === 0"
                class="text-body-small text-medium-emphasis pa-2"
              >
                {{ t("eventAnalyzer.noCommands") }}
              </p>
            </div>
            <pagination-footer
              v-if="showCommandsPaging"
              :page="commandsPage"
              :items-per-page="commandsPerPage"
              :items-per-page-options="commandsPageSizes"
              :total="treeRows.length"
              select-width="88px"
              wrapper-class="pt-1"
              @update:page="onCommandsPageChange"
              @update:items-per-page="setCommandsPerPage"
              @jump="onCommandsPageChange"
            >
            </pagination-footer>
          </template>
        </template>
        <div v-else class="text-body-small text-medium-emphasis pa-4">
          {{ t("eventAnalyzer.selectHint") }}
        </div>
      </div>
    </div>

    <v-dialog v-model="confirmRun" max-width="440">
      <v-card>
        <v-card-title class="text-title-medium">{{
          t("eventAnalyzer.runConfirmTitle")
        }}</v-card-title>
        <v-card-text>
          {{ t("eventAnalyzer.runConfirmText") }}
        </v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="confirmRun = false">{{
            t("common.cancel")
          }}</v-btn>
          <v-btn color="warning" variant="tonal" @click="runCommands">{{
            t("eventAnalyzer.runCommands")
          }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <enemy-profile-dialog
      v-model="enemyProfileOpen"
      :profile="enemyProfile"
    ></enemy-profile-dialog>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { PollingTimer, stopPollingTimer } from "../js/PollingTimer.js";
import type { PollingTimerHandle } from "../js/PollingTimer.js";
import SearchField from "../components/SearchField.vue";
import PanelHeader from "../components/PanelHeader.vue";
import PaginationFooter from "../components/PaginationFooter.vue";
import EnemyProfileDialog from "../components/EnemyProfileDialog.vue";
import { Alert } from "../js/AlertHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
import { isGameReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { filterByKeyword, normalizeKeyword } from "../js/SearchFilter.js";
import { paginate } from "../js/PaginationHelper.js";
import { t } from "../js/strings.js";
import { EventDatabase } from "../js/event-analyzer/EventDatabase.js";
import {
  searchBattleTroop,
  searchCommonEvent,
  searchMapEvents,
} from "../js/event-analyzer/GlobalEventSearch.js";
import type {
  GlobalEventSearchKind,
  GlobalEventSearchRow,
  GlobalEventSearchScope,
} from "../js/event-analyzer/GlobalEventSearch.js";
import { SequenceTracer } from "../js/event-analyzer/SequenceTracer.js";
import { runEventCommands } from "../js/event-analyzer/EventRunner.js";
import {
  clearEventTrace,
  getEventTraceEntries,
  subscribeEventTrace,
} from "../js/event-analyzer/EventTrace.js";
import type { EventTraceEntry } from "../js/event-analyzer/EventTrace.js";
import { readEnemyProfile } from "../js/profile/EnemyProfile.js";
import { WatchService } from "../js/WatchService.js";
import { watchListMixin } from "../js/WatchListMixin.js";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import {
  battleConditionLines,
  extractReferences,
  facingEventId,
  readNearbyEvents,
  readReferenceValue,
  sameNearbyEvents,
  writeReferenceValue,
} from "../js/event-analyzer/EventExplorerState.js";
import {
  formatPageConditions,
  getCommandIcon,
  getCommandLabel,
} from "../js/event-analyzer/EventAnalyzerCommands.js";
import { resolveGameWindow as gameWindow } from "../js/Runtime.js";

const TRIGGER_KEYS = ["none", "autorun", "parallel"] as const;

// 事件指令可能成千上万条，一次性渲染会卡死界面。指令树按页渲染，
// 页大小保持和表格面板一致的可选范围。
const COMMAND_PAGE_SIZES = [50, 100, 200, 500];
const DEFAULT_COMMAND_PAGE_SIZE = 100;

// 全图检索一次最多保留 500 条命中，避免脚本关键词（如 "if"）扫出上万行把
// 左栏 DOM 和响应式数组撑爆；达到上限后提前停止并提示缩小关键词。
const GLOBAL_SEARCH_LIMIT = 500;
const GLOBAL_SEARCH_PAGE_SIZE = 50;
const GLOBAL_SEARCH_YIELD_EVERY = 8;

interface GlobalSearchState {
  running: boolean;
  stop: boolean;
  done: number;
  total: number;
  truncated: boolean;
  scanned: boolean;
  scannedQuery: string;
  scannedScope: string;
}

function createGlobalSearchState(): GlobalSearchState {
  return {
    running: false,
    stop: false,
    done: 0,
    total: 0,
    truncated: false,
    scanned: false,
    scannedQuery: "",
    scannedScope: "all",
  };
}

interface NearbyEventRow {
  id: number;
  mapId: number;
  name: string;
  x: number;
  y: number;
  distance: number;
  page: number;
}

interface BrowseRow {
  id: number;
  name: string;
}

interface EventReferenceRow {
  type: string;
  id: number;
  label: string;
  source: string;
  value: any;
  mapId?: number;
  eventId?: number;
  ch?: string;
  [key: string]: any;
}

interface TreeRow {
  id: number;
  depth: number;
  icon: string;
  label: string;
  commandIndex?: number;
  eventKey?: string;
  node?: any;
}

interface PageOption {
  title: string;
  value: number;
}

type EventAnalyzerData = {
  entryMode: string;
  rootType: string;
  selectedMapId: number;
  selectedEventId: number;
  selectedPageIndex: number;
  eventSearch: string;
  nearbySearch: string;
  referenceSearch: string;
  availableMaps: Array<{ id: number; name: string }>;
  browseRows: BrowseRow[];
  nearbyEvents: NearbyEventRow[];
  facingEvent: NearbyEventRow | null;
  loadingMaps: boolean;
  hasSelection: boolean;
  selectedTitle: string;
  selectedSubtitle: string;
  selectedRecord: any;
  selectedKind: string;
  pageOptions: PageOption[];
  detailTab: string;
  treeRows: TreeRow[];
  commandsPage: number;
  commandsPerPage: number;
  referenceRows: EventReferenceRow[];
  conditionLines: string[];
  commandCount: number;
  selectedCommandList: any[];
  confirmRun: boolean;
  runEnabled: boolean;
  recentEvents: EventTraceEntry[];
  __unsubscribeEventTrace: (() => void) | null;
  pendingRunRow: TreeRow | null;
  enemyProfileOpen: boolean;
  enemyProfile: any;
  preload: {
    running: boolean;
    stop: boolean;
    done: number;
    total: number;
  };
  globalQuery: string;
  globalScope: string;
  globalResults: GlobalEventSearchRow[];
  searchPage: number;
  selectedSearchRowId: string;
  globalSearch: GlobalSearchState;
  globalSearchRunId: number;
  triggerLabel: string;
  error: string;
  db: EventDatabase | null;
  tracer: SequenceTracer | null;
  timer: PollingTimerHandle;
};

export default defineComponent({
  name: "EventAnalyzerPanel",

  mixins: [gameDataWatcherMixin, watchListMixin],

  components: {
    PanelHeader,
    SearchField,
    PaginationFooter,
    EnemyProfileDialog,
    WatchToggleButton,
  },

  props: {
    // 从地图事件浏览器直接打开某张地图上的某个事件。
    initialMapId: {
      type: Number,
      default: 0,
    },
    initialEventId: {
      type: Number,
      default: 0,
    },
  },

  data(): EventAnalyzerData {
    return {
      entryMode: "facing",
      rootType: "map",
      selectedMapId: 0,
      selectedEventId: 0,
      selectedPageIndex: 0,
      eventSearch: "",
      nearbySearch: "",
      referenceSearch: "",
      availableMaps: [] as any[],
      browseRows: [] as any[],
      nearbyEvents: [] as any[],
      facingEvent: null as any,
      loadingMaps: false,
      hasSelection: false,
      selectedTitle: "",
      selectedSubtitle: "",
      selectedRecord: null as any,
      selectedKind: "map",
      pageOptions: [] as any[],
      detailTab: "overview",
      treeRows: [] as any[],
      commandsPage: 1,
      commandsPerPage: DEFAULT_COMMAND_PAGE_SIZE,
      referenceRows: [] as any[],
      conditionLines: [] as any[],
      commandCount: 0,
      selectedCommandList: [] as any[],
      confirmRun: false,
      runEnabled: false,
      recentEvents: [] as EventTraceEntry[],
      __unsubscribeEventTrace: null,
      pendingRunRow: null as any,
      enemyProfileOpen: false,
      enemyProfile: null as any,
      preload: {
        running: false,
        stop: false,
        done: 0,
        total: 0,
      },
      globalQuery: "",
      globalScope: "all",
      globalResults: [] as GlobalEventSearchRow[],
      searchPage: 1,
      selectedSearchRowId: "",
      globalSearch: createGlobalSearchState(),
      globalSearchRunId: 0,
      triggerLabel: "",
      error: "",
      db: null as any,
      tracer: null as any,
      timer: null as PollingTimerHandle,
    };
  },

  computed: {
    entryModes() {
      return [
        { title: t("eventAnalyzer.facing"), value: "facing" },
        { title: t("eventAnalyzer.nearby"), value: "nearby" },
        { title: t("eventAnalyzer.browse"), value: "browse" },
        { title: t("eventAnalyzer.recent"), value: "recent" },
        { title: t("eventAnalyzer.globalSearch"), value: "search" },
      ];
    },

    globalScopes() {
      return [
        { title: t("eventAnalyzer.globalScopeAll"), value: "all" },
        { title: t("eventAnalyzer.globalScopeMessage"), value: "message" },
        { title: t("eventAnalyzer.globalScopeScript"), value: "script" },
        { title: t("eventAnalyzer.globalScopePlugin"), value: "plugin" },
        { title: t("eventAnalyzer.globalScopeEvent"), value: "event" },
      ];
    },

    globalSearchLimit() {
      return GLOBAL_SEARCH_LIMIT;
    },

    globalSearchPageCount(): number {
      return Math.max(
        1,
        Math.ceil(this.globalResults.length / GLOBAL_SEARCH_PAGE_SIZE),
      );
    },

    pagedGlobalResults(): GlobalEventSearchRow[] {
      const page = Math.min(
        this.globalSearchPageCount,
        Math.max(1, Math.floor(Number(this.searchPage) || 1)),
      );
      const start = (page - 1) * GLOBAL_SEARCH_PAGE_SIZE;

      return this.globalResults.slice(start, start + GLOBAL_SEARCH_PAGE_SIZE);
    },

    // 检索完成后又改了关键词 / 范围时提示结果已过期，而不是假装结果对应当前输入。
    searchStale(): boolean {
      return (
        this.globalSearch.scanned &&
        (normalizeKeyword(this.globalQuery) !==
          this.globalSearch.scannedQuery ||
          this.globalScope !== this.globalSearch.scannedScope)
      );
    },

    rootTypes() {
      return [
        { title: t("eventAnalyzer.mapEvents"), value: "map" },
        { title: t("eventAnalyzer.commonEvents"), value: "common" },
        { title: t("eventAnalyzer.battleEvents"), value: "battle" },
      ];
    },

    tabs() {
      return [
        { title: t("eventAnalyzer.details"), value: "overview" },
        { title: t("eventAnalyzer.references"), value: "references" },
        { title: t("eventAnalyzer.commands"), value: "commands" },
      ];
    },

    enemyMembers(): Array<{
      index: number;
      enemyId: number;
      name: string;
    }> {
      if (this.selectedKind !== "battle" || !this.db) {
        return [];
      }

      const troop = this.db.getBattleTroop(this.selectedEventId);
      const members = Array.isArray(troop && troop.members)
        ? troop.members
        : [];
      const game = gameWindow();
      const dataEnemies = game && game.$dataEnemies;

      return members
        .map((member: any, index: number) => {
          const enemyId = Number(member && member.enemyId) || 0;
          const record = dataEnemies && dataEnemies[enemyId];

          return {
            index,
            enemyId,
            name:
              record && record.name ? String(record.name) : `Enemy #${enemyId}`,
          };
        })
        .filter((member: any) => member.enemyId > 0);
    },

    filteredNearbyEvents() {
      return filterByKeyword<any>(
        this.nearbyEvents,
        this.nearbySearch,
        (row) => [`${row.name} #${row.id}`],
      );
    },

    filteredBrowseRows() {
      return filterByKeyword<any>(this.browseRows, this.eventSearch, (row) => [
        `${row.name} #${row.id}`,
      ]);
    },

    filteredReferenceRows() {
      return filterByKeyword<any>(
        this.referenceRows,
        this.referenceSearch,
        (row) => [row.label, row.source, row.type, row.id],
      );
    },

    commandsPageSizes() {
      return COMMAND_PAGE_SIZES;
    },

    paginatedTreeRows(): TreeRow[] {
      return paginate(
        this.treeRows,
        this.commandsPage,
        this.commandsPerPage,
      ) as TreeRow[];
    },

    // 大事件才显示分页栏；小事件整棵树直接显示，不额外占一行控件。
    showCommandsPaging(): boolean {
      return (
        this.treeRows.length >
        Math.min(this.commandsPerPage, DEFAULT_COMMAND_PAGE_SIZE)
      );
    },

    canRunSelected() {
      if (!this.hasSelection || this.selectedKind === "battle") {
        return false;
      }

      if (!Array.isArray(this.selectedCommandList)) {
        return false;
      }

      if (this.selectedCommandList.length === 0) {
        return false;
      }

      if (this.selectedKind !== "map") {
        return true;
      }

      const game = gameWindow();
      const currentMapId =
        game && game.$gameMap && typeof game.$gameMap.mapId === "function"
          ? Number(game.$gameMap.mapId())
          : 0;

      return currentMapId === Number(this.selectedMapId);
    },
  },

  created() {
    this.reload();

    if (this.initialEventId > 0) {
      this.applyInitialSelection();
    }

    this.recentEvents = getEventTraceEntries();
    this.__unsubscribeEventTrace = subscribeEventTrace(() => {
      this.recentEvents = getEventTraceEntries();
    });
    this.startTimer();
  },

  watch: {
    initialEventId(value: number) {
      if (value > 0) {
        this.applyInitialSelection();
      }
    },
    initialMapId() {
      if (this.initialEventId > 0) {
        this.applyInitialSelection();
      }
    },
  },

  deactivated() {
    this.stopTimer();
    this.enemyProfileOpen = false;
  },

  activated() {
    this.startTimer();
    this.refreshContext();
  },

  beforeUnmount() {
    this.stopTimer();

    if (this.__unsubscribeEventTrace) {
      this.__unsubscribeEventTrace();
      this.__unsubscribeEventTrace = null;
    }
  },

  methods: {
    t,

    startTimer() {
      if (this.timer) {
        return;
      }

      this.timer = new PollingTimer(() => this.refreshContext(), 1000);
      this.timer.start();
    },

    stopTimer() {
      this.timer = stopPollingTimer(this.timer);
    },

    createDatabase(): { game: any; db: EventDatabase } | null {
      const game = gameWindow();

      if (!game) {
        return null;
      }

      const db = new EventDatabase(game);
      db.loadFromGlobals();

      return { game, db };
    },

    reload() {
      const context = this.createDatabase();

      if (!context) {
        this.error = t("eventAnalyzer.gameNotReady");
        return;
      }

      this.error = "";
      this.db = context.db;
      this.tracer = new SequenceTracer(context.db, context.game.$dataSystem);
      this.availableMaps = context.db.getAllMapInfos();

      const currentMapId = context.db.getCurrentMapId();

      if (!this.selectedMapId) {
        this.selectedMapId = currentMapId;
      }

      if (this.entryMode === "search") {
        // 旧检索结果是上一局 / 上一张地图文件的命中，换数据后必须清空重扫。
        this.resetGlobalSearch();
        this.hasSelection = false;
        this.selectedEventId = 0;
        return;
      }

      this.refreshContext();
      this.refreshBrowse();

      // 读档 / 新游戏后数据库和地图名都会换掉；保持当前选择，但用新数据
      // 重新构建详情，避免继续显示上一局的事件内容。
      if (this.hasSelection && this.selectedEventId) {
        this.buildInspector();
      }
    },

    async applyInitialSelection() {
      const eventId = Number(this.initialEventId) || 0;

      if (eventId <= 0) {
        return;
      }

      if (!this.db) {
        this.reload();
      }

      if (!this.db) {
        return;
      }

      this.entryMode = "browse";
      this.rootType = "map";
      this.selectedMapId =
        Number(this.initialMapId) ||
        Number(this.selectedMapId) ||
        this.db.getCurrentMapId();
      this.selectedEventId = eventId;
      this.selectedPageIndex = 0;
      this.eventSearch = "";

      await this.refreshBrowse();
      await this.buildInspector();
    },

    refreshContext() {
      // browse 模式不显示附近列表；每秒还去扫描整张地图的事件纯属浪费。
      if (this.entryMode !== "facing" && this.entryMode !== "nearby") {
        return;
      }

      const game = gameWindow();

      if (!game || !isGameReady()) {
        this.facingEvent = null;
        this.nearbyEvents = [];
        return;
      }

      const rows = readNearbyEvents(game);
      const rowsChanged = !sameNearbyEvents(this.nearbyEvents, rows);

      if (rowsChanged) {
        this.nearbyEvents = rows;
      }

      const facing = facingEventId(game);
      const nextFacing = rows.find((row) => row.id === facing) || null;

      // 列表没变且朝向事件 id 不变时保留旧引用，避免每秒触发模板重渲染。
      if (
        rowsChanged ||
        (this.facingEvent?.id ?? 0) !== (nextFacing?.id ?? 0)
      ) {
        this.facingEvent = nextFacing;
      }
    },

    setEntryMode(mode: string) {
      this.entryMode = mode;

      if (mode === "facing" && this.facingEvent) {
        this.selectEvent(this.facingEvent.mapId, this.facingEvent.id);
      }

      if (mode === "browse") {
        this.refreshBrowse();
      }
    },

    async onRootTypeChange() {
      this.eventSearch = "";
      this.selectedEventId = 0;
      this.hasSelection = false;
      await this.refreshBrowse();
    },

    async onMapChange() {
      this.eventSearch = "";
      this.selectedEventId = 0;
      this.hasSelection = false;
      await this.refreshBrowse();
    },

    async refreshBrowse() {
      if (!this.db || this.entryMode !== "browse") {
        return;
      }

      this.loadingMaps = true;

      try {
        if (this.rootType === "common") {
          this.browseRows = this.db.getAllCommonEvents();
        } else if (this.rootType === "battle") {
          this.browseRows = this.db.getAllBattleTroops();
        } else {
          if (this.selectedMapId) {
            await this.db.loadMap(this.selectedMapId);
          }

          this.browseRows = this.db
            .getMapEvents(this.selectedMapId)
            .map((event: any) => ({
              id: event.id,
              name: event.name || "Event " + event.id,
            }));
        }
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
      } finally {
        this.loadingMaps = false;
      }
    },

    clearRecentEvents() {
      clearEventTrace();
      this.recentEvents = getEventTraceEntries();
    },

    recentEventDetail(entry: EventTraceEntry): string {
      if (entry.kind === "common") {
        return t("eventAnalyzer.commonEventSubtitle", {
          id: entry.eventId,
        });
      }

      return t("eventAnalyzer.recentMapEvent", {
        map: entry.mapId || "?",
        id: entry.eventId,
        x: entry.x == null ? "?" : entry.x,
        y: entry.y == null ? "?" : entry.y,
      });
    },

    async openRecentEvent(entry: EventTraceEntry) {
      if (!entry || !this.db) {
        return;
      }

      if (entry.kind === "common") {
        this.selectedKind = "common";
        this.selectedMapId = entry.mapId || this.selectedMapId;
        this.selectedEventId = entry.eventId;
        this.selectedPageIndex = 0;
        this.selectedSearchRowId = "";
        await this.buildInspector();
        return;
      }

      if (entry.kind === "map" && entry.mapId > 0) {
        this.selectEvent(entry.mapId, entry.eventId);
      }
    },

    selectBrowse(row: BrowseRow) {
      this.selectEvent(this.selectedMapId, row.id);
    },

    inspectFacing() {
      if (this.facingEvent) {
        this.selectEvent(this.facingEvent.mapId, this.facingEvent.id);
      }
    },

    selectEvent(mapId: number, eventId: number) {
      this.selectedMapId = Number(mapId) || 0;
      this.selectedEventId = Number(eventId) || 0;
      this.selectedPageIndex = 0;
      this.selectedKind = "map";
      this.selectedSearchRowId = "";
      this.buildInspector();
    },

    resetGlobalSearch() {
      this.globalSearchRunId += 1;
      this.globalSearch = createGlobalSearchState();
      this.globalResults = [];
      this.searchPage = 1;
      this.selectedSearchRowId = "";
    },

    stopGlobalSearch() {
      this.globalSearch.stop = true;
    },

    async runGlobalSearch() {
      if (this.globalSearch.running) {
        return;
      }

      const query = normalizeKeyword(this.globalQuery);

      if (!query) {
        Alert.warn(t("eventAnalyzer.globalQueryRequired"));
        return;
      }

      if (!this.db) {
        this.reload();
      }

      const db = this.db;

      if (!db) {
        return;
      }

      const scope: GlobalEventSearchScope = (
        ["all", "message", "script", "plugin", "event"] as const
      ).includes(this.globalScope as GlobalEventSearchScope)
        ? (this.globalScope as GlobalEventSearchScope)
        : "all";
      const maps =
        typeof db.getAllMapInfos === "function" ? db.getAllMapInfos() : [];
      const runId = ++this.globalSearchRunId;
      const state = createGlobalSearchState();
      state.running = true;
      state.total = maps.length;
      state.scannedQuery = query;
      state.scannedScope = scope;
      this.globalSearch = state;
      this.globalResults = [];
      this.searchPage = 1;
      this.selectedSearchRowId = "";

      const criteria = { query, scope };
      const collected: GlobalEventSearchRow[] = [];
      let truncated = false;
      const isActive = () => this.globalSearchRunId === runId && !state.stop;
      const append = (rows: GlobalEventSearchRow[]) => {
        for (const row of rows) {
          if (collected.length >= GLOBAL_SEARCH_LIMIT) {
            truncated = true;
            return;
          }

          collected.push(row);
        }
      };
      const full = () => {
        if (collected.length >= GLOBAL_SEARCH_LIMIT) {
          truncated = true;
          return true;
        }

        return false;
      };

      try {
        // 公共事件与敌群事件常驻内存，先扫它们，地图文件随后异步读取。
        if (
          typeof db.getAllCommonEvents === "function" &&
          typeof db.getCommonEvent === "function"
        ) {
          for (const info of db.getAllCommonEvents()) {
            if (!isActive() || full()) {
              break;
            }

            append(searchCommonEvent(db.getCommonEvent(info.id), criteria));
          }
        }

        if (
          isActive() &&
          !truncated &&
          typeof db.getAllBattleTroops === "function" &&
          typeof db.getBattleTroop === "function"
        ) {
          for (const info of db.getAllBattleTroops()) {
            if (!isActive() || full()) {
              break;
            }

            append(searchBattleTroop(db.getBattleTroop(info.id), criteria));
          }
        }

        if (isActive() && !truncated) {
          for (const map of maps) {
            if (!isActive() || full()) {
              break;
            }

            const mapId = Number(map.id) || 0;
            let events: any[] = [];

            if (
              typeof db.isMapLoaded === "function" &&
              db.isMapLoaded(mapId) &&
              typeof db.getMapEvents === "function"
            ) {
              // 已加载的地图（当前地图 / 浏览过的地图）直接用内存事件，
              // 浏览器预览也能检索当前地图。
              events = db.getMapEvents(mapId);
            } else if (typeof db.loadMapData === "function") {
              // 其余地图只读原始 JSON，不把全图事件塞进 EventDatabase 的索引。
              const data = await db.loadMapData(mapId);

              if (this.globalSearchRunId !== runId) {
                return;
              }

              events = data && Array.isArray(data.events) ? data.events : [];
            }

            append(searchMapEvents(events, mapId, map.name, criteria));
            state.done += 1;

            if (full() || state.done % GLOBAL_SEARCH_YIELD_EVERY === 0) {
              // 分批让出主线程，避免扫描几百张地图时界面卡住。
              await new Promise((resolve) => setTimeout(resolve, 0));

              if (this.globalSearchRunId !== runId) {
                return;
              }
            }
          }
        }
      } catch (error: any) {
        if (this.globalSearchRunId === runId) {
          this.error = String(error && error.message ? error.message : error);
        }
      } finally {
        if (this.globalSearchRunId === runId) {
          state.running = false;
          state.stop = false;
          state.scanned = true;
          state.truncated = truncated;
          this.globalResults = collected;
          this.searchPage = 1;
        }
      }
    },

    async openGlobalResult(row: GlobalEventSearchRow) {
      if (!row || !this.db) {
        return;
      }

      this.selectedSearchRowId = row.id;
      this.selectedKind = row.source;
      this.selectedMapId =
        row.source === "map" ? Number(row.mapId) || 0 : this.selectedMapId;
      this.selectedEventId = Number(row.eventId) || 0;
      this.selectedPageIndex = Math.max(0, (Number(row.page) || 1) - 1);
      await this.buildInspector();
    },

    globalKindLabel(kind: GlobalEventSearchKind): string {
      switch (kind) {
        case "message":
          return t("eventAnalyzer.globalKindMessage");
        case "script":
          return t("eventAnalyzer.globalKindScript");
        case "comment":
          return t("eventAnalyzer.globalKindComment");
        case "plugin":
          return t("eventAnalyzer.globalKindPlugin");
        default:
          return t("eventAnalyzer.globalKindEvent");
      }
    },

    globalResultLocation(row: GlobalEventSearchRow): string {
      const base =
        row.source === "common"
          ? t("eventAnalyzer.commonEventSubtitle", { id: row.eventId })
          : row.source === "battle"
            ? t("eventAnalyzer.battleEventSubtitle", { id: row.eventId })
            : t("eventAnalyzer.globalResultMapLocation", {
                map: row.mapName || row.mapId,
                event: row.eventId,
              });

      return row.page > 0
        ? `${base} · ${t("eventAnalyzer.pageNumber", { page: row.page })}`
        : base;
    },

    async buildInspector() {
      if (!this.db || !this.tracer || !this.selectedEventId) {
        this.hasSelection = false;
        return;
      }

      this.error = "";

      try {
        // 浏览模式由 rootType 决定；全图检索模式由命中的行来源决定。
        const kind =
          this.entryMode === "browse" ? this.rootType : this.selectedKind;

        if (kind === "common") {
          this.buildCommonInspector();
          return;
        }

        if (kind === "battle") {
          this.buildBattleInspector();
          return;
        }

        await this.db.loadMap(this.selectedMapId);
        const event = this.db.getMapEvent(
          this.selectedMapId,
          this.selectedEventId,
        );

        if (!event) {
          this.hasSelection = false;
          return;
        }

        this.selectedKind = "map";
        this.selectedRecord = event;
        this.selectedTitle = event.name || "Event " + event.id;
        this.selectedSubtitle = t("eventAnalyzer.mapEventSubtitle", {
          id: event.id,
          map: this.selectedMapId,
        });
        this.pageOptions = (event.pages || []).map(
          (_page: any, index: any) => ({
            title: t("eventAnalyzer.pageNumber", { page: index + 1 }),
            value: index,
          }),
        );

        const page = event.pages && event.pages[this.selectedPageIndex];
        this.selectedCommandList =
          page && Array.isArray(page.list) ? page.list : [];
        const trace = this.tracer.traceMapEvent(
          this.selectedMapId,
          this.selectedEventId,
          this.selectedPageIndex,
        );

        this.applyTrace(trace, page, event.list);
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
        this.hasSelection = false;
      }
    },

    buildCommonInspector() {
      const record = this.db.getCommonEvent(this.selectedEventId);

      if (!record) {
        this.hasSelection = false;
        return;
      }

      this.selectedKind = "common";
      this.selectedRecord = record;
      this.selectedTitle = record.name || "Common Event " + record.id;
      this.selectedSubtitle = t("eventAnalyzer.commonEventSubtitle", {
        id: record.id,
      });
      this.pageOptions = [];

      this.selectedCommandList = Array.isArray(record.list) ? record.list : [];
      const trace = this.tracer.traceCommonEvent(record.id);
      this.applyTrace(trace, null, record.list);
      this.triggerLabel = t(
        `eventAnalyzer.triggerKind.${TRIGGER_KEYS[record.trigger] || "none"}`,
      );
    },

    buildBattleInspector() {
      const record = this.db.getBattleTroop(this.selectedEventId);

      if (!record) {
        this.hasSelection = false;
        return;
      }

      this.selectedKind = "battle";
      this.selectedRecord = record;
      this.selectedTitle = record.name || "Troop " + record.id;
      this.selectedSubtitle = t("eventAnalyzer.battleEventSubtitle", {
        id: record.id,
      });
      this.pageOptions = (record.pages || []).map((_page: any, index: any) => ({
        title: t("eventAnalyzer.pageNumber", { page: index + 1 }),
        value: index,
      }));

      this.selectedCommandList = [];
      const page = record.pages && record.pages[this.selectedPageIndex];
      const trace = this.tracer.traceBattleEvent(
        record.id,
        this.selectedPageIndex,
      );

      this.applyTrace(trace, page, record.list);
      this.conditionLines = battleConditionLines(
        page && page.conditions,
        gameWindow().$dataSystem,
      );
      this.triggerLabel = t("eventAnalyzer.triggerKind.battle");
    },

    applyTrace(trace: any, page: any, fallbackList: any) {
      if (!trace) {
        this.hasSelection = false;
        return;
      }

      this.hasSelection = true;
      this.selectedRecord = trace;
      this.treeRows = flattenNodes(trace.nodes || []);
      this.commandsPage = 1;
      this.commandCount = countNodes(trace.nodes || []);
      this.conditionLines = formatPageConditions(
        trace.conditions,
        gameWindow().$dataSystem,
      );
      this.triggerLabel =
        trace.eventKind === "map"
          ? this.mapTriggerLabel(page)
          : this.triggerLabel || t("eventAnalyzer.triggerKind.none");

      const list = page && Array.isArray(page.list) ? page.list : fallbackList;
      const references = extractReferences(
        list || [],
        trace.conditions,
        {
          mapId: this.selectedMapId,
          eventId: this.selectedEventId,
        },
        gameWindow().$dataSystem,
      );

      this.referenceRows = references.map((row) => ({
        ...row,
        value: readReferenceValue(row, gameWindow()),
        watched: WatchService.has(row.type, row.id),
      }));
    },

    mapTriggerLabel(page: any) {
      if (!page) {
        return t("eventAnalyzer.triggerKind.none");
      }

      if (page.trigger === 1) {
        return t("eventAnalyzer.triggerKind.playerTouch");
      }

      if (page.trigger === 2) {
        return t("eventAnalyzer.triggerKind.eventTouch");
      }

      if (page.trigger === 3) {
        return t("eventAnalyzer.triggerKind.autorun");
      }

      if (page.trigger === 4) {
        return t("eventAnalyzer.triggerKind.parallel");
      }

      return t("eventAnalyzer.triggerKind.action");
    },

    onReferenceChange(row: EventReferenceRow, value: any) {
      const game = gameWindow();

      if (!game) {
        return;
      }

      if (!writeReferenceValue(row, value, game)) {
        Alert.warn(t("eventAnalyzer.referenceWriteFailed"));
      }

      row.value = readReferenceValue(row, game);
    },

    toggleWatch(row: EventReferenceRow) {
      if (!row || (row.type !== "switch" && row.type !== "variable")) {
        return;
      }

      row.watched = WatchService.toggle(row.type, row.id);

      if (typeof this.refreshWatchKeys === "function") {
        this.refreshWatchKeys();
      }
    },

    onWatchListChanged() {
      for (const row of this.referenceRows) {
        row.watched = this.isWatched(row.type, row.id);
      }
    },

    async preloadAllMaps() {
      if (!this.db || this.preload.running) {
        return;
      }

      const maps = this.db.getAllMapInfos();

      this.preload.running = true;
      this.preload.stop = false;
      this.preload.done = 0;
      this.preload.total = maps.length;

      try {
        for (const map of maps) {
          if (this.preload.stop) {
            break;
          }

          await this.db.loadMap(map.id);
          this.preload.done += 1;
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
      } finally {
        this.preload.running = false;
        this.preload.stop = false;

        if (this.entryMode === "browse" && this.rootType === "map") {
          await this.refreshBrowse();
        }
      }
    },

    openEnemyProfile(enemyId: number) {
      const profile = readEnemyProfile(Number(enemyId));

      if (!profile) {
        return;
      }

      this.enemyProfile = profile;
      this.enemyProfileOpen = true;
    },

    onCommandsPageChange(value: number) {
      this.commandsPage = Math.max(1, Math.floor(Number(value) || 1));
      this.resetCommandsScroll();
    },

    resetCommandsScroll() {
      const refs = this.$refs as Record<string, any>;
      const element = refs && refs.commandsList;

      if (element && typeof element.scrollTo === "function") {
        element.scrollTo({ top: 0 });
      }
    },

    setCommandsPerPage(value: number) {
      const perPage = Number(value);

      this.commandsPerPage =
        Number.isFinite(perPage) && perPage > 0
          ? Math.floor(perPage)
          : DEFAULT_COMMAND_PAGE_SIZE;
      this.commandsPage = 1;
      this.resetCommandsScroll();
    },

    confirmTriggerCommonEvent() {
      const id = Number(this.selectedEventId);
      const record =
        this.db && typeof this.db.getCommonEvent === "function"
          ? this.db.getCommonEvent(id)
          : null;

      if (!Number.isInteger(id) || id <= 0 || !record) {
        Alert.warn(t("eventAnalyzer.triggerCommonEventFailed"));
        return false;
      }

      const self = this;

      ConfirmDialog.show({
        width: 460,
        message: t("eventAnalyzer.triggerCommonEventConfirm", {
          id,
          name: record.name || "#" + id,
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
            label: t("eventAnalyzer.triggerCommonEvent"),
            action() {
              self.triggerCommonEvent();
              ConfirmDialog.close();
            },
          },
        ],
      });

      return true;
    },

    triggerCommonEvent() {
      const id = Number(this.selectedEventId);
      const game = gameWindow();
      const temp = game && game.$gameTemp;

      if (
        !Number.isInteger(id) ||
        id <= 0 ||
        !temp ||
        typeof temp.reserveCommonEvent !== "function"
      ) {
        Alert.error(t("eventAnalyzer.triggerCommonEventFailed"));
        return false;
      }

      try {
        temp.reserveCommonEvent(id);
        Alert.success(t("eventAnalyzer.triggerCommonEventQueued", { id }));
        return true;
      } catch (error: any) {
        Alert.error(t("eventAnalyzer.triggerCommonEventFailed"), error);
        return false;
      }
    },

    runWholePage() {
      this.pendingRunRow = null;
      this.confirmRun = true;
    },

    runFromNode(row: TreeRow) {
      if (!row || row.commandIndex == null) {
        return;
      }

      this.pendingRunRow = row;
      this.confirmRun = true;
    },

    sourceListForRow(row: TreeRow | null): any[] {
      if (!row) {
        return this.selectedCommandList;
      }

      const key = String(row.eventKey || "");

      if (key.startsWith("common:") && this.db) {
        const id = Number(key.split(":")[1]) || 0;
        const common = this.db.getCommonEvent(id);

        return common && Array.isArray(common.list) ? common.list : [];
      }

      return this.selectedCommandList;
    },

    runCommands() {
      this.confirmRun = false;
      const row = this.pendingRunRow;
      const list = this.sourceListForRow(row);
      const start = row && row.commandIndex != null ? row.commandIndex : 0;
      const commands = Array.isArray(list) ? list.slice(start) : [];
      const kind =
        row && String(row.eventKey || "").startsWith("common:")
          ? "common"
          : this.selectedKind;

      this.pendingRunRow = null;

      const game = gameWindow();
      const result = runEventCommands(game, kind, commands, {
        mapId: this.selectedMapId,
        eventId: this.selectedEventId,
      });

      if (result.ok) {
        Alert.success(t("eventAnalyzer.runStarted"));
        return;
      }

      const key =
        result.reason === "other-map"
          ? "eventAnalyzer.runOtherMap"
          : result.reason === "busy"
            ? "eventAnalyzer.runBusy"
            : result.reason === "battle"
              ? "eventAnalyzer.runBattle"
              : "eventAnalyzer.runFailed";

      Alert.warn(t(key));
    },
  },
});

export function flattenNodes(
  nodes: any[],
  depth = 0,
  nextId = { value: 1 },
): TreeRow[] {
  const rows: any[] = [];

  const row = (icon: string, label: string, node: any, level = depth) => ({
    id: nextId.value++,
    depth: level,
    icon,
    label,
    commandIndex: node ? node.commandIndex : undefined,
    eventKey: node ? node.eventKey : undefined,
    node,
  });

  // 不能写 rows.push(...child)：公共事件展开后的子树可能有十万级节点，
  // 展开运算符会抛出「Maximum call stack size exceeded」。
  const append = (child: TreeRow[]) => {
    for (const childRow of child) {
      rows.push(childRow);
    }
  };

  for (const node of nodes || []) {
    if (!node) {
      continue;
    }

    if (node.kind === "command") {
      rows.push(
        row(
          getCommandIcon(node.code),
          node.label || getCommandLabel(node.code),
          node,
        ),
      );
    } else if (node.kind === "branch") {
      rows.push(row("mdi-source-branch", "IF: " + node.condition, node));
      append(flattenNodes(node.trueNodes, depth + 1, nextId));

      if (node.falseNodes && node.falseNodes.length) {
        rows.push(row("mdi-source-branch", "ELSE", node));
        append(flattenNodes(node.falseNodes, depth + 1, nextId));
      }
    } else if (node.kind === "loop") {
      rows.push(row("mdi-repeat", "LOOP", node));
      append(flattenNodes(node.bodyNodes, depth + 1, nextId));
    } else if (node.kind === "choices") {
      rows.push(
        row(
          "mdi-format-list-bulleted",
          "CHOICES: " + (node.choiceTexts || []).join(" / "),
          node,
        ),
      );

      for (const branch of node.branches || []) {
        rows.push(
          row("mdi-menu-right", "WHEN: " + branch.label, node, depth + 1),
        );
        append(flattenNodes(branch.nodes, depth + 2, nextId));
      }
    } else if (node.kind === "battle" || node.kind === "battle-ref") {
      rows.push(row("mdi-sword-cross", node.label || "BATTLE", node));

      for (const section of node.sections || []) {
        rows.push(row("mdi-chevron-right", section.label, node, depth + 1));
        append(flattenNodes(section.nodes, depth + 2, nextId));
      }
    } else if (node.kind === "event-ref" || node.kind === "cycle-ref") {
      rows.push(
        row(
          node.kind === "cycle-ref"
            ? "mdi-sync-alert"
            : node.truncated
              ? "mdi-alert-circle-outline"
              : "mdi-link-variant",
          node.label || "Common Event",
          node,
        ),
      );
      append(flattenNodes(node.nodes, depth + 1, nextId));
    }
  }

  return rows;
}

export function countNodes(nodes: any[]): number {
  let count = 0;

  for (const node of nodes || []) {
    if (!node) {
      continue;
    }

    count++;

    if (node.kind === "branch") {
      count += countNodes(node.trueNodes) + countNodes(node.falseNodes);
    } else if (node.kind === "loop") {
      count += countNodes(node.bodyNodes);
    } else if (node.kind === "choices") {
      for (const branch of node.branches || []) {
        count += countNodes(branch.nodes);
      }
    } else if (node.kind === "battle") {
      for (const section of node.sections || []) {
        count += countNodes(section.nodes);
      }
    } else if (node.kind === "event-ref") {
      count += countNodes(node.nodes);
    }
  }

  return count;
}
</script>
