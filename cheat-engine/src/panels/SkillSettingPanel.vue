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
          :items="getFilteredSkills(actor)"
          v-model:page="actor.pagination.page"
          v-model:items-per-page="actor.pagination.itemsPerPage"
          :items-per-page-options="itemsPerPageOptions"
          :no-data-text="t('skill.noMatch')"
        >
          <template #header.isLearned="{ column }">
            <span class="text-no-wrap">{{ column.title }}</span>
          </template>
          <template #item.isLearned="{ item }">
            <v-icon size="small" :color="item.isLearned ? 'success' : 'grey'">
              {{ item.isLearned ? "mdi-check-circle" : "mdi-circle-outline" }}
            </v-icon>
          </template>
          <template #item.actions="{ item }">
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
  </v-card>
</template>

<script lang="ts">
import PaginationFooter from "../components/PaginationFooter.vue";
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import { defineComponent, markRaw } from "../libs/vue.js";
import {
  getItemsPerPageOptions,
  getPageCount,
} from "../js/PaginationHelper.js";
import { isPartyReady, requirePartyReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { panelStateMixin } from "../js/PanelState.js";
import { t } from "../js/strings.js";

// 模块级缓存：getFilteredSkills 每轮渲染被调用 5 次（表格 items + 4 个分页方法），
// 缓存过滤结果避免重复全量 map+filter；搜索/过滤开关/已学技能/刷新数据任一变化即失效。
// 按 actor.id 存储，entry 内校验 actor 引用，重建 actors 后自动重算，不会堆积泄漏。
const filteredSkillsCache = new Map<any, any>();

export default defineComponent({
  name: "SkillSettingPanel",

  mixins: [gameDataWatcherMixin, panelStateMixin],

  components: { PaginationFooter, PanelHeader, RefreshButton, SearchField },

  data() {
    return {
      selectedTab: null as any,
      actors: [] as any[],
      allSkills: [] as any[],
    };
  },

  created() {
    this.initializeVariables();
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
  },

  methods: {
    t,

    getPanelStateSnapshot() {
      return {
        selectedTab: this.selectedTab,
        actors: this.actors.map((actor) => ({
          id: actor.id,
          skillFilter: actor.skillFilter,
          skillSearch: actor.skillSearch,
          pagination: actor.pagination,
        })),
      };
    },

    applyPanelState(state: any) {
      this.selectedTab = state.selectedTab;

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
        .filter((s) => !!s)
        .map((s) => s.id);

      return {
        _actor: markRaw(actor),
        id: actor._actorId,
        name: String(actor._name ?? actor.name?.() ?? ""),
        level: actor.level,
        skillFilter: "all",
        skillSearch: "",
        learnedSkillIds: learnedSkillIds,
        pagination: { page: 1, itemsPerPage: 5 },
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
          .filter((skill) => !!skill && skill.name)
          .map((skill) => this.extractSkillData(skill)),
      );

      // 保留刷新前的筛选 / 分页状态：读档后 Game_Actor 会重建，
      // 但玩家正在看的过滤条件不应该跟着重置。
      const previousById = new Map<any, any>(
        this.actors.map((actor) => [
          actor.id,
          {
            skillFilter: actor.skillFilter,
            skillSearch: actor.skillSearch,
            pagination: actor.pagination,
          },
        ]),
      );

      // Load actors
      this.actors = $gameParty.members().map((actor) => {
        const data = this.extractActorData(actor);
        const previous = previousById.get(data.id);

        if (previous) {
          data.skillFilter = previous.skillFilter;
          data.skillSearch = previous.skillSearch;
          data.pagination = previous.pagination;
        }

        return data;
      });

      if (!this.actors.some((actor) => actor.id === this.selectedTab)) {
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
        .map((skill) => {
          const isLearned = actor.learnedSkillIds.includes(skill.id);
          return {
            ...skill,
            isLearned: isLearned,
          };
        })
        .filter((skill) => {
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

    jumpToPage(actor: any, page: any) {
      actor.pagination.page = page;
    },

    totalCountFor(actor: any) {
      return this.getFilteredSkills(actor).length;
    },

    pageCountFor(actor: any) {
      return getPageCount(
        this.totalCountFor(actor),
        actor.pagination.itemsPerPage,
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
        .filter((s) => !!s)
        .map((s) => s.id);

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
        .filter((s) => !!s)
        .map((s) => s.id);

      this.clampActorPage(actor);
    },
  },
});
</script>
