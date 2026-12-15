<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.skill')" icon="mdi-lightning-bolt">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <v-tabs v-model="selectedTab" color="primary" show-arrows>
      <v-tab v-for="actor in actors" :key="actor.id" :value="actor.id">
        {{ actor.name }}
      </v-tab>
    </v-tabs>
    <v-window v-model="selectedTab" class="mt-2">
      <v-window-item v-for="actor in actors" :key="actor.id" :value="actor.id">
        <div class="cheat-toolbar">
          <search-field
            v-model="actor.skillSearch"
            :label="t('skill.searchPlaceholder')"
            field-class="flex-grow-1"
            @update:model-value="clampActorPage(actor)"
          >
          </search-field>
          <v-select
            v-model="actor.skillFilter"
            :items="filterOptions"
            item-title="title"
            item-value="value"
            :label="t('skill.filter')"
            hide-details
            class="skill-filter-select"
            @update:model-value="clampActorPage(actor)"
          >
          </v-select>
        </div>

        <v-data-table
          density="compact"
          :headers="skillHeaders"
          :items="getPagedSkills(actor)"
          :items-per-page="-1"
          :sort-by="actor.sortBy || []"
          :custom-key-sort="skillSortComparators"
          :no-data-text="t('skill.noMatch')"
          @update:sort-by="onActorSortChange(actor, $event)"
        >
          <template #header.isLearned="{ column }">
            <span class="text-no-wrap">{{ column.title }}</span>
          </template>
          <template #item.isLearned="{ item }">
            <v-icon size="small" :color="item.isLearned ? 'success' : 'grey'">
              {{ item.isLearned ? "mdi-check-circle" : "mdi-circle-outline" }}
            </v-icon>
          </template>
          <template #item.name="{ item }">
            <tcg-card-tooltip
              kind="skill"
              :record-id="item.id"
              :label="item.name"
            >
              {{ item.name }}
            </tcg-card-tooltip>
          </template>
          <template #item.actions="{ item }">
            <v-btn
              icon
              size="x-small"
              variant="text"
              :title="t('skill.review')"
              :aria-label="t('skill.review')"
              @click.stop="openSkillReview(actor, item)"
            >
              <v-icon size="small">mdi-magnify-scan</v-icon>
            </v-btn>
            <v-btn
              v-if="item.isLearned"
              size="x-small"
              variant="tonal"
              color="error"
              @click="removeSkill(actor, item)"
            >
              <v-icon size="small">mdi-close</v-icon>
              <span class="ml-1">{{ t("skill.remove") }}</span>
            </v-btn>
            <v-btn
              v-else
              size="x-small"
              variant="tonal"
              color="success"
              @click="addSkill(actor, item)"
            >
              <v-icon size="small">mdi-plus</v-icon>
              <span class="ml-1">{{ t("skill.add") }}</span>
            </v-btn>
          </template>
          <template #bottom>
            <pagination-footer
              v-model:page="actor.pagination.page"
              v-model:items-per-page="actor.pagination.itemsPerPage"
              :auto-items-per-page="autoItemsPerPage"
              :total="totalCountFor(actor)"
              :page-count="pageCountFor(actor)"
              :items-per-page-options="itemsPerPageOptions"
              @jump="(page) => jumpToPage(actor, page)"
            >
            </pagination-footer>
          </template>
        </v-data-table>
      </v-window-item>
    </v-window>

    <v-dialog v-model="review.show" max-width="920" scrollable>
      <v-card>
        <v-card-title class="d-flex align-center">
          <span class="text-title-medium">{{
            t("skill.reviewTitle", { name: review.skillName })
          }}</span>
          <v-spacer></v-spacer>
          <v-btn icon size="small" variant="text" @click="closeReview">
            <v-icon>mdi-close</v-icon>
          </v-btn>
        </v-card-title>
        <v-card-text>
          <div class="d-flex align-center flex-wrap ga-2 mb-2">
            <v-btn
              size="x-small"
              color="primary"
              variant="tonal"
              :disabled="review.scanning"
              @click="scanReviewAllMaps"
            >
              {{ t("skill.reviewScanAll") }}
            </v-btn>
            <v-btn
              v-if="review.scanning"
              size="x-small"
              color="warning"
              variant="tonal"
              @click="review.stop = true"
            >
              {{ t("skill.reviewStop") }}
            </v-btn>
            <span class="text-caption text-medium-emphasis">
              {{
                review.scanning
                  ? t("skill.reviewProgress", {
                      done: review.progress,
                      total: review.total,
                    })
                  : t("skill.reviewCount", { count: review.rows.length })
              }}
            </span>
          </div>

          <v-alert
            v-if="review.error"
            type="error"
            density="compact"
            class="mb-2"
            >{{ review.error }}</v-alert
          >

          <v-data-table
            v-if="review.rows.length > 0"
            density="compact"
            :headers="reviewHeaders"
            :items="review.rows"
            item-value="id"
            :items-per-page="20"
          >
            <template #item.kind="{ item }">
              <v-chip
                size="x-small"
                :color="
                  item.kind === 'learn'
                    ? 'success'
                    : item.kind === 'forget'
                      ? 'error'
                      : 'info'
                "
                variant="tonal"
              >
                {{ reviewKindLabel(item.kind) }}
              </v-chip>
            </template>
            <template #item.location="{ item }">
              {{ reviewLocation(item) }}
            </template>
            <template #item.conditions="{ item }">
              <span class="text-caption">{{
                reviewConditions(item.conditions)
              }}</span>
            </template>
          </v-data-table>
          <p v-else class="text-body-small text-medium-emphasis pa-2">
            {{ t("skill.reviewEmpty") }}
          </p>
        </v-card-text>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script lang="ts">
import PaginationFooter from "../components/PaginationFooter.vue";
import TcgCardTooltip from "../components/TcgCardTooltip.vue";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import { defineComponent, markRaw } from "../libs/vue.js";
import {
  AUTO_ITEMS_PER_PAGE,
  getItemsPerPageOptions,
  getPageCount,
  paginate,
} from "../js/PaginationHelper.js";
import { compareTableValues, sortTableItems } from "../js/TableSort.js";
import { autoPageSizeMixin } from "../js/AutoPageSizeMixin.js";
import { resolveItemsPerPage } from "../js/AutoPageSize.js";
import { isPartyReady, requirePartyReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { panelStateMixin } from "../js/PanelState.js";
import { t } from "../js/strings.js";
import { EventDatabase } from "../js/event-analyzer/EventDatabase.js";
import {
  scanSkillCommonEvent,
  scanSkillEvent,
  scanSkillTroop,
} from "../js/skill/SkillReview.js";

// 模块级缓存：getFilteredSkills 每轮渲染被调用 5 次（表格 items + 4 个分页方法），
// 缓存过滤结果避免重复全量 map+filter；搜索/过滤开关/已学技能/刷新数据任一变化即失效。
// 按 actor.id 存储，entry 内校验 actor 引用，重建 actors 后自动重算，不会堆积泄漏。
const filteredSkillsCache = new Map<any, any>();
const pagedSkillsCache = new Map<any, any>();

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
  name: "SkillSettingPanel",

  mixins: [gameDataWatcherMixin, panelStateMixin, autoPageSizeMixin],

  components: {
    PaginationFooter,
    PanelHeader,
    RefreshButton,
    SearchField,
    TcgCardTooltip,
  },

  data() {
    return {
      selectedTab: null as any,
      actors: [] as any[],
      allSkills: [] as any[],
      review: {
        show: false,
        skillName: "",
        skill: null as any,
        rows: [] as any[],
        scanning: false,
        stop: false,
        progress: 0,
        total: 0,
        error: "",
      },
      reviewDb: null as any,
    };
  },

  created() {
    this.initializeVariables();
  },

  deactivated() {
    this.review.stop = true;
    this.review.show = false;
  },

  computed: {
    panelStateId() {
      return "skills";
    },

    // 「全部」选项按当前语言实时生成，和其它分页面板保持一致。
    itemsPerPageOptions() {
      return getItemsPerPageOptions();
    },

    skillHeaders(): any[] {
      return [
        {
          title: t("skill.learned"),
          key: "isLearned",
          sortable: false,
          align: "center",
          width: 50,
        },
        {
          title: t("skill.name"),
          key: "name",
          sortable: true,
        },
        {
          title: t("skill.description"),
          key: "description",
          sortable: false,
        },
        {
          title: t("skill.actions"),
          key: "actions",
          sortable: false,
          align: "center",
        },
      ];
    },

    filterOptions() {
      return [
        { title: t("skill.filterAll"), value: "all" },
        { title: t("skill.filterAvailable"), value: "available" },
        { title: t("skill.filterLearned"), value: "learned" },
      ];
    },

    skillSortComparators() {
      return {
        name: (left: any, right: any) => compareTableValues(left, right),
      };
    },

    reviewHeaders() {
      return [
        { title: t("skill.reviewKind"), key: "kind", width: 90 },
        { title: t("skill.reviewLocation"), key: "location" },
        { title: t("skill.reviewEvidence"), key: "evidence" },
        { title: t("skill.reviewConditions"), key: "conditions" },
      ];
    },
  },

  methods: {
    t,

    getPanelStateSnapshot() {
      return {
        selectedTab: this.selectedTab,
        paginationVersion: 2,
        actors: this.actors.map((actor: any) => ({
          id: actor.id,
          skillFilter: actor.skillFilter,
          skillSearch: actor.skillSearch,
          pagination: actor.pagination,
        })),
      };
    },

    applyPanelState(state: any) {
      this.selectedTab = state.selectedTab;

      // 旧版默认页大小是 5；升级后把未改动过的 5 迁移成「自动」。
      const legacyDefaultPageSize = Number(state.paginationVersion) !== 2;
      const savedById = new Map<any, any>(
        (state.actors || []).map((entry: any) => [entry.id, entry]),
      );

      for (const actor of this.actors) {
        const saved = savedById.get(actor.id);
        if (!saved) {
          continue;
        }

        if (typeof saved.skillFilter === "string") {
          actor.skillFilter = saved.skillFilter;
        } else if (saved.onlyLearned === true) {
          // 旧版只有「只看已学」开关，迁移成新的筛选值。
          actor.skillFilter = "learned";
        }

        if (typeof saved.skillSearch === "string") {
          actor.skillSearch = saved.skillSearch;
        }

        if (saved.pagination && typeof saved.pagination === "object") {
          actor.pagination = { ...actor.pagination, ...saved.pagination };

          if (
            legacyDefaultPageSize &&
            Number(actor.pagination.itemsPerPage) === 5
          ) {
            actor.pagination.itemsPerPage = AUTO_ITEMS_PER_PAGE;
          }
        }
      }
    },

    extractSkillData(skill: any) {
      return {
        _skill: markRaw(skill),
        id: skill.id,
        name: String(skill.name ?? ""),
        description: String(skill.description ?? ""),
        iconIndex: skill.iconIndex,
      };
    },

    extractActorData(actor: any) {
      const learnedSkillIds = actor
        .skills()
        .filter((s: any) => !!s)
        .map((s: any) => s.id);

      return {
        _actor: markRaw(actor),
        id: actor._actorId,
        name: String(actor._name ?? actor.name?.() ?? ""),
        level: actor.level,
        skillFilter: "all",
        skillSearch: "",
        learnedSkillIds: learnedSkillIds,
        sortBy: [] as Array<{ key: string; order?: string | boolean }>,
        pagination: { page: 1, itemsPerPage: AUTO_ITEMS_PER_PAGE },
      };
    },

    initializeVariables() {
      if (!isPartyReady()) {
        this.allSkills = [];
        this.actors = [];
        return;
      }

      // Load all skills from game data.
      // markRaw：技能表只读展示且结构静态，无需 deep Proxy 响应式化
      this.allSkills = markRaw(
        ($dataSkills || [])
          .filter((skill: any) => !!skill && skill.name)
          .map((skill: any) => this.extractSkillData(skill)),
      );

      // 保留刷新前的筛选 / 分页状态：读档后 Game_Actor 会重建，
      // 但玩家正在看的过滤条件不应该跟着重置。
      const previousById = new Map<any, any>(
        this.actors.map((actor: any) => [
          actor.id,
          {
            skillFilter: actor.skillFilter,
            skillSearch: actor.skillSearch,
            pagination: actor.pagination,
          },
        ]),
      );

      // Load actors
      this.actors = $gameParty.members().map((actor: any) => {
        const data = this.extractActorData(actor);
        const previous = previousById.get(data.id);

        if (previous) {
          data.skillFilter = previous.skillFilter;
          data.skillSearch = previous.skillSearch;
          data.pagination = previous.pagination;
        }

        return data;
      });

      if (!this.actors.some((actor: any) => actor.id === this.selectedTab)) {
        this.selectedTab = this.actors[0]?.id ?? null;
      }
    },

    getFilteredSkills(actor: any): any[] {
      const search = (actor.skillSearch || "").toLowerCase().trim();
      const skillFilter = actor.skillFilter || "all";
      const onlyLearned = skillFilter === "learned";
      const onlyAvailable = skillFilter === "available";
      const learnedKey = Array.isArray(actor.learnedSkillIds)
        ? actor.learnedSkillIds.join(",")
        : "";
      const allSkills = this.allSkills;

      const cached = filteredSkillsCache.get(actor.id);
      if (
        cached &&
        cached.actor === actor &&
        cached.allSkills === allSkills &&
        cached.search === search &&
        cached.skillFilter === skillFilter &&
        cached.learnedKey === learnedKey
      ) {
        return cached.result;
      }

      const result = allSkills
        .map((skill: any) => {
          const isLearned = actor.learnedSkillIds.includes(skill.id);
          return {
            ...skill,
            isLearned: isLearned,
          };
        })
        .filter((skill: any) => {
          // Learned / Available filters
          if (onlyLearned && !skill.isLearned) {
            return false;
          }
          if (onlyAvailable && skill.isLearned) {
            return false;
          }
          // Search filter: 名称、描述或 ID
          if (
            search &&
            !String(skill.name ?? "")
              .toLowerCase()
              .includes(search) &&
            !String(skill.description ?? "")
              .toLowerCase()
              .includes(search) &&
            !String(skill.id).includes(search)
          ) {
            return false;
          }
          return true;
        });

      filteredSkillsCache.set(actor.id, {
        actor,
        allSkills,
        search,
        skillFilter,
        learnedKey,
        result,
      });

      return result;
    },

    onActorSortChange(actor: any, sortBy: any) {
      actor.sortBy = Array.isArray(sortBy) ? sortBy : [];
      actor.pagination.page = 1;
    },

    getPagedSkills(actor: any): any[] {
      const skills = this.getFilteredSkills(actor);
      const page = Number(actor?.pagination?.page) || 1;
      const perPage = this.resolvedItemsPerPageFor(actor);
      const sortBy = Array.isArray(actor?.sortBy) ? actor.sortBy : [];
      const sortKey = sortBy
        .map((entry: any) => `${entry.key}:${entry.order ?? "asc"}`)
        .join("|");
      const cached = pagedSkillsCache.get(actor.id);

      if (
        cached &&
        cached.actor === actor &&
        cached.skills === skills &&
        cached.page === page &&
        cached.perPage === perPage &&
        cached.sortKey === sortKey
      ) {
        return cached.result;
      }

      const sorted = sortTableItems(skills, sortBy);
      const result = paginate(sorted, page, perPage);

      pagedSkillsCache.set(actor.id, {
        actor,
        skills,
        page,
        perPage,
        sortKey,
        result,
      });

      return result;
    },

    jumpToPage(actor: any, page: any) {
      actor.pagination.page = page;
    },

    totalCountFor(actor: any) {
      return this.getFilteredSkills(actor).length;
    },

    pageCountFor(actor: any) {
      return getPageCount(
        this.totalCountFor(actor),
        this.resolvedItemsPerPageFor(actor),
      );
    },

    // 「自动」时用面板测量出的行数，其它值（含 -1 = 全部）原样使用。
    resolvedItemsPerPageFor(actor: any) {
      if (!actor || !actor.pagination) {
        return this.autoItemsPerPage;
      }

      return resolveItemsPerPage(
        actor.pagination.itemsPerPage,
        this.autoItemsPerPage,
      );
    },

    clampActorPage(actor: any) {
      if (!actor || !actor.pagination) {
        return;
      }

      const pageCount = this.pageCountFor(actor);
      if (actor.pagination.page > pageCount) {
        actor.pagination.page = pageCount;
      }
    },

    openSkillReview(_actor: any, skillItem: any) {
      const skill = skillItem && skillItem._skill;

      if (!skill) {
        return;
      }

      const game = gameWindow();
      this.review = {
        show: true,
        skillName: String(skill.name || `Skill ${skill.id}`),
        skill,
        rows: [],
        scanning: false,
        stop: false,
        progress: 0,
        total: 0,
        error: "",
      };

      if (!game) {
        this.review.error = t("skill.reviewNoGame");
        return;
      }

      const db = new EventDatabase(game);
      db.loadFromGlobals();
      this.reviewDb = db;
      this.review.rows = this.scanReviewInDatabase(skill);
    },

    scanReviewInDatabase(skill: any) {
      const db = this.reviewDb;

      if (!db) {
        return [];
      }

      const game = gameWindow();
      const dataSystem = game && game.$dataSystem;
      const rows: any[] = [];
      const mapId = db.getCurrentMapId();

      for (const event of db.getMapEvents(mapId)) {
        rows.push(...scanSkillEvent(event, skill, dataSystem, game, mapId));
      }

      for (const info of db.getAllCommonEvents()) {
        rows.push(
          ...scanSkillCommonEvent(
            db.getCommonEvent(info.id),
            skill,
            dataSystem,
            game,
          ),
        );
      }

      for (const info of db.getAllBattleTroops()) {
        rows.push(
          ...scanSkillTroop(
            db.getBattleTroop(info.id),
            skill,
            dataSystem,
            game,
          ),
        );
      }

      return rows;
    },

    async scanReviewAllMaps() {
      if (!this.reviewDb || !this.review.skill || this.review.scanning) {
        return;
      }

      const db = this.reviewDb;
      const game = gameWindow();
      const dataSystem = game && game.$dataSystem;
      const infos = db.getAllMapInfos();
      const seen = new Set(this.review.rows.map((row: any) => row.id));

      this.review.scanning = true;
      this.review.stop = false;
      this.review.progress = 0;
      this.review.total = infos.length;
      this.review.error = "";

      try {
        for (const info of infos) {
          if (this.review.stop) {
            break;
          }

          this.review.progress += 1;

          if (!db.isMapLoaded(info.id)) {
            await db.loadMap(info.id);
          }

          for (const event of db.getMapEvents(info.id)) {
            for (const row of scanSkillEvent(
              event,
              this.review.skill,
              dataSystem,
              game,
              info.id,
            )) {
              if (!seen.has(row.id)) {
                seen.add(row.id);
                this.review.rows.push(row);
              }
            }
          }

          // 让出主线程，避免连续解析大量地图时界面卡死。
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      } catch (error: any) {
        this.review.error = String(
          error && error.message ? error.message : error,
        );
      } finally {
        this.review.scanning = false;
        this.review.stop = false;
      }
    },

    closeReview() {
      this.review.stop = true;
      this.review.show = false;
    },

    reviewKindLabel(kind: string) {
      if (kind === "learn") {
        return t("skill.reviewKindLearn");
      }

      if (kind === "forget") {
        return t("skill.reviewKindForget");
      }

      return t("skill.reviewKindName");
    },

    reviewLocation(row: any) {
      if (row.source === "common") {
        return `${t("skill.reviewCommon")} #${row.eventId} ${
          row.eventName || ""
        }`;
      }

      if (row.source === "battle") {
        return `${t("skill.reviewBattle")} #${row.eventId} ${
          row.eventName || ""
        } · ${t("eventAnalyzer.pageNumber", { page: row.page })}`;
      }

      const mapName =
        typeof $dataMapInfos !== "undefined" &&
        $dataMapInfos &&
        $dataMapInfos[row.mapId]
          ? $dataMapInfos[row.mapId].name
          : `Map ${row.mapId}`;

      return `${mapName} · ${row.eventName || "Event"} #${row.eventId} · ${t(
        "eventAnalyzer.pageNumber",
        { page: row.page },
      )}`;
    },

    reviewConditions(conditions: any[]) {
      if (!Array.isArray(conditions) || conditions.length === 0) {
        return "—";
      }

      return conditions
        .map((condition) => {
          if (condition.type === "variable") {
            return `${condition.label}: ${condition.value}`;
          }

          return `${condition.label}: ${condition.value ? "ON" : "OFF"}`;
        })
        .join(" · ");
    },

    addSkill(actor: any, skillItem: any) {
      if (!requirePartyReady(t("features.addSkill"))) return;

      const actorObj = actor._actor;
      const skill = skillItem._skill;

      // Check if actor already knows this skill
      if (actorObj.isLearnedSkill(skill.id)) {
        return;
      }

      // Learn the skill
      actorObj.learnSkill(skill.id);

      // Refresh the actor's learned skill ids
      actor.learnedSkillIds = actorObj
        .skills()
        .filter((s: any) => !!s)
        .map((s: any) => s.id);

      this.clampActorPage(actor);
    },

    removeSkill(actor: any, skillItem: any) {
      if (!requirePartyReady(t("features.removeSkill"))) return;

      const actorObj = actor._actor;
      const skill = skillItem._skill;

      // Forget the skill
      actorObj.forgetSkill(skill.id);

      // Refresh the actor's learned skill ids
      actor.learnedSkillIds = actorObj
        .skills()
        .filter((s: any) => !!s)
        .map((s: any) => s.id);

      this.clampActorPage(actor);
    },
  },
});
</script>
