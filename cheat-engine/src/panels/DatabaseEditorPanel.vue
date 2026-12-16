<template>
  <v-card class="panel-root ma-0 pa-0 database-editor" flat>
    <panel-header :title="title" :icon="icon">
      <template #actions>
        <span class="text-body-small text-medium-emphasis">
          {{ filteredRows.length }} / {{ rows.length }}
        </span>
        <refresh-button variant="text" @click="reload"></refresh-button>
      </template>
    </panel-header>

    <v-alert v-if="error" type="error" density="compact" class="mb-2">
      {{ error }}
    </v-alert>

    <empty-hint
      v-if="!state"
      :text="t('databaseEditor.noRecords')"
      icon="mdi-database-off-outline"
    >
    </empty-hint>

    <div
      v-else
      class="database-editor__layout"
      :class="{ 'is-stacked': narrowLayout }"
    >
      <aside class="database-editor__rail">
        <search-field
          v-model="search"
          :label="t('databaseEditor.search')"
          field-class="flex-grow-0"
          clearable
        >
        </search-field>
        <div class="d-flex flex-wrap align-center ga-2">
          <table-display-toggles
            v-model:hide-ids="hideIds"
            v-model:hide-images="hideImages"
          ></table-display-toggles>
        </div>
        <v-virtual-scroll
          v-if="filteredRows.length"
          class="database-editor__list hide-scrollbar"
          :style="choiceListStyle"
          :items="choiceRowChunks"
          item-key="key"
          :item-height="choiceRowHeight"
          :overscan="4"
        >
          <template #default="{ item: chunk }">
            <div class="database-editor__choice-row">
              <button
                v-for="row in chunk.rows"
                :key="row.id"
                type="button"
                class="database-editor__choice"
                :class="{ 'is-selected': state.selectedId === row.id }"
                :aria-pressed="state.selectedId === row.id"
                @click="choose(row)"
              >
                <span class="database-editor__choice-main">
                  <game-asset
                    v-if="kind !== 'class' && !hideImages"
                    :kind="kind"
                    :record-id="row.id"
                    :label="row.name"
                    :size="20"
                  >
                  </game-asset>
                  <span class="database-editor__choice-name">{{
                    row.name
                  }}</span>
                </span>
                <small>
                  <template v-if="!hideIds">#{{ row.id }}</template>
                  <span v-if="row.edited" class="database-editor__edited">{{
                    t("databaseEditor.edited")
                  }}</span>
                </small>
              </button>
            </div>
          </template>
        </v-virtual-scroll>
        <p
          v-if="!filteredRows.length"
          class="text-body-small text-medium-emphasis pa-2"
        >
          {{ t("databaseEditor.noMatch") }}
        </p>
      </aside>

      <div class="database-editor__inspector">
        <template v-if="draft">
          <div class="database-editor__heading">
            <game-asset
              v-if="kind !== 'class' && !hideImages"
              :kind="kind"
              :record-id="state.selectedId"
              :label="draft.name"
              :size="48"
            >
            </game-asset>
            <div class="database-editor__heading-body">
              <database-tooltip
                v-if="kind === 'enemy'"
                kind="enemy"
                :record-id="state.selectedId"
                :label="draft.name"
              >
                <span class="text-title-medium">{{ draft.name }}</span>
              </database-tooltip>
              <div v-else class="text-title-medium">{{ draft.name }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ kindLabel }}
                <template v-if="!hideIds">#{{ state.selectedId }}</template>
                <span v-if="state.edited">
                  · {{ t("databaseEditor.edited") }}</span
                >
              </div>
            </div>
            <tcg-card-tooltip
              v-if="kind === 'skill'"
              :kind="kind"
              :record-id="state.selectedId"
              :label="draft.name"
            >
              <v-btn
                icon
                size="small"
                variant="text"
                :title="t('tcg.open')"
                :aria-label="t('tcg.open')"
              >
                <v-icon>mdi-cards-outline</v-icon>
              </v-btn>
            </tcg-card-tooltip>
            <v-btn
              v-if="kind === 'enemy'"
              size="small"
              variant="tonal"
              prepend-icon="mdi-file-document-outline"
              @click="openProfile"
            >
              {{ t("databaseEditor.profile") }}
            </v-btn>
          </div>

          <div class="database-editor__apply">
            <v-btn
              color="primary"
              size="small"
              :disabled="!hasDraftChanges"
              @click="apply"
            >
              {{ t("databaseEditor.apply") }}
            </v-btn>
            <v-btn
              variant="text"
              size="small"
              :disabled="!hasDraftChanges"
              @click="discard"
            >
              {{ t("databaseEditor.discard") }}
            </v-btn>
            <v-btn
              variant="text"
              size="small"
              color="warning"
              @click="confirmReset"
            >
              {{ t("databaseEditor.reset") }}
            </v-btn>
            <span class="text-caption text-medium-emphasis">
              {{
                status ||
                (hasDraftChanges
                  ? t("databaseEditor.applyHint")
                  : t("databaseEditor.hint"))
              }}
            </span>
          </div>

          <v-tabs v-model="detailTab" density="compact" color="primary">
            <v-tab v-for="tab in tabs" :key="tab.value" :value="tab.value">
              {{ tab.title }}
            </v-tab>
          </v-tabs>

          <v-window v-model="detailTab" class="mt-2">
            <v-window-item value="overview">
              <section-card
                :title="t('databaseEditor.identity')"
                icon="mdi-card-account-details-outline"
              >
                <v-row dense>
                  <v-col cols="12" sm="6">
                    <v-text-field
                      v-model="draft.name"
                      :label="t('common.name')"
                      hide-details
                      @keydown.stop
                    ></v-text-field>
                  </v-col>
                  <v-col v-if="kind !== 'class'" cols="12">
                    <v-textarea
                      v-model="draft.description"
                      :label="t('databaseEditor.description')"
                      :hint="t('databaseEditor.descriptionHint')"
                      rows="2"
                      hide-details
                      class="mt-2"
                      @keydown.stop
                    ></v-textarea>
                  </v-col>
                </v-row>
              </section-card>

              <template v-if="kind === 'enemy'">
                <section-card
                  :title="t('databaseEditor.rewards')"
                  icon="mdi-gift-outline"
                >
                  <v-row dense>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.exp"
                        type="number"
                        :min="0"
                        :label="t('databaseEditor.exp')"
                        hide-details
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.gold"
                        type="number"
                        :min="0"
                        :label="t('databaseEditor.gold')"
                        hide-details
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                  </v-row>
                </section-card>
                <section-card
                  :title="t('databaseEditor.params')"
                  icon="mdi-chart-box-outline"
                >
                  <v-row dense>
                    <v-col
                      v-for="(_, index) in draft.params"
                      :key="index"
                      cols="12"
                      sm="6"
                    >
                      <v-text-field
                        v-model.number="draft.params[index]"
                        type="number"
                        :min="0"
                        :label="paramLabel(index)"
                        hide-details
                        class="mt-1"
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                  </v-row>
                </section-card>
              </template>

              <template v-if="kind === 'skill'">
                <section-card
                  :title="t('databaseEditor.costs')"
                  icon="mdi-flash-outline"
                >
                  <v-row dense>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.mpCost"
                        type="number"
                        :min="0"
                        :label="t('databaseEditor.mpCost')"
                        hide-details
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.tpCost"
                        type="number"
                        :min="0"
                        :label="t('databaseEditor.tpCost')"
                        hide-details
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.successRate"
                        type="number"
                        :min="0"
                        :max="100"
                        :label="t('databaseEditor.successRate')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.repeats"
                        type="number"
                        :min="1"
                        :max="100"
                        :label="t('databaseEditor.repeats')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.speed"
                        type="number"
                        :label="t('databaseEditor.speed')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-text-field
                        v-model.number="draft.tpGain"
                        type="number"
                        :label="t('databaseEditor.tpGain')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                  </v-row>
                </section-card>
                <section-card
                  :title="t('databaseEditor.targeting')"
                  icon="mdi-target"
                >
                  <v-row dense>
                    <v-col cols="12" sm="6">
                      <v-select
                        v-model="draft.scope"
                        :items="scopeOptions"
                        :label="t('databaseEditor.scope')"
                        hide-details
                        @keydown.stop
                      ></v-select>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-select
                        v-model="draft.hitType"
                        :items="hitTypeOptions"
                        :label="t('databaseEditor.hitType')"
                        hide-details
                        @keydown.stop
                      ></v-select>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-select
                        v-model="draft.stypeId"
                        :items="stypeOptions"
                        :label="t('databaseEditor.stype')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-select>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-select
                        v-model="draft.occasion"
                        :items="occasionOptions"
                        :label="t('databaseEditor.occasion')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-select>
                    </v-col>
                    <v-col cols="12" sm="6">
                      <v-select
                        v-model="draft.animationId"
                        :items="animationOptions"
                        :label="t('databaseEditor.animation')"
                        hide-details
                        class="mt-2"
                        @keydown.stop
                      ></v-select>
                    </v-col>
                  </v-row>
                </section-card>
              </template>

              <template v-if="kind === 'class'">
                <section-card
                  :title="t('databaseEditor.params')"
                  icon="mdi-chart-line"
                >
                  <v-text-field
                    v-model.number="level"
                    type="number"
                    :min="1"
                    :max="maxLevel"
                    :label="t('databaseEditor.level')"
                    hide-details
                    class="database-editor__level"
                    @change="normalizeLevel"
                    @keydown.stop
                  ></v-text-field>
                  <v-row dense>
                    <v-col
                      v-for="(_, index) in draft.params"
                      :key="index"
                      cols="12"
                      sm="6"
                    >
                      <v-text-field
                        :model-value="curveValue(index)"
                        type="number"
                        :label="
                          paramLabel(index) +
                          ' · ' +
                          t('databaseEditor.levelValue', { level: validLevel })
                        "
                        hide-details
                        class="mt-1"
                        @change="setCurve(index, $event)"
                        @keydown.stop
                      ></v-text-field>
                    </v-col>
                  </v-row>
                </section-card>
              </template>
            </v-window-item>

            <v-window-item v-if="kind === 'enemy'" value="actions">
              <section-card
                :title="t('databaseEditor.actions')"
                icon="mdi-script-text-outline"
              >
                <database-rows-editor
                  v-model="draft.actions"
                  type="actions"
                  :references="state.references"
                ></database-rows-editor>
              </section-card>
            </v-window-item>

            <v-window-item v-if="kind === 'enemy'" value="drops">
              <section-card
                :title="t('databaseEditor.drops')"
                icon="mdi-package-variant-closed"
              >
                <database-rows-editor
                  v-model="draft.dropItems"
                  type="dropItems"
                  :references="state.references"
                ></database-rows-editor>
              </section-card>
            </v-window-item>

            <v-window-item v-if="kind === 'skill'" value="damage">
              <section-card
                :title="t('databaseEditor.damage')"
                icon="mdi-sword"
              >
                <v-row v-if="draft.damage" dense>
                  <v-col cols="12" sm="6">
                    <v-select
                      v-model="draft.damage.type"
                      :items="damageTypeOptions"
                      :label="t('databaseEditor.damageType')"
                      hide-details
                      @keydown.stop
                    ></v-select>
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-select
                      v-model="draft.damage.elementId"
                      :items="elementOptions"
                      :label="t('databaseEditor.element')"
                      hide-details
                      @keydown.stop
                    ></v-select>
                  </v-col>
                  <v-col cols="12">
                    <v-textarea
                      v-model="draft.damage.formula"
                      :label="t('databaseEditor.formula')"
                      :hint="t('databaseEditor.formulaHint')"
                      rows="2"
                      hide-details
                      class="mt-2"
                      @keydown.stop
                    ></v-textarea>
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-text-field
                      v-model.number="draft.damage.variance"
                      type="number"
                      :min="0"
                      :max="100"
                      :label="t('databaseEditor.variance')"
                      hide-details
                      class="mt-2"
                      @keydown.stop
                    ></v-text-field>
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-checkbox
                      v-model="draft.damage.critical"
                      density="compact"
                      hide-details
                      :label="t('databaseEditor.critical')"
                      class="mt-2"
                    ></v-checkbox>
                  </v-col>
                </v-row>
              </section-card>
            </v-window-item>

            <v-window-item v-if="kind === 'skill'" value="effects">
              <section-card
                :title="t('databaseEditor.effects')"
                icon="mdi-flask-outline"
              >
                <database-rows-editor
                  v-model="draft.effects"
                  type="effects"
                  :references="state.references"
                ></database-rows-editor>
              </section-card>
            </v-window-item>

            <v-window-item v-if="kind === 'class'" value="progression">
              <section-card
                :title="t('databaseEditor.expCurve')"
                icon="mdi-chart-bell-curve"
              >
                <v-row dense>
                  <v-col
                    v-for="(_, index) in draft.expParams"
                    :key="index"
                    cols="12"
                    sm="6"
                  >
                    <v-text-field
                      v-model.number="draft.expParams[index]"
                      type="number"
                      :min="0"
                      :label="expParamLabel(index)"
                      hide-details
                      @keydown.stop
                    ></v-text-field>
                  </v-col>
                </v-row>
              </section-card>
              <section-card
                :title="t('databaseEditor.learnings')"
                icon="mdi-school-outline"
              >
                <database-rows-editor
                  v-model="draft.learnings"
                  type="learnings"
                  :references="state.references"
                ></database-rows-editor>
              </section-card>
            </v-window-item>

            <v-window-item value="traits">
              <section-card
                :title="t('databaseEditor.traits')"
                icon="mdi-star-outline"
              >
                <database-rows-editor
                  v-model="draft.traits"
                  type="traits"
                  :references="state.references"
                ></database-rows-editor>
              </section-card>
            </v-window-item>
          </v-window>

          <p class="text-caption text-medium-emphasis mt-3">
            {{ t("databaseEditor.hint") }}
          </p>
        </template>

        <empty-hint
          v-else
          :text="t('databaseEditor.selectHint')"
          icon="mdi-database-search-outline"
        >
        </empty-hint>
      </div>
    </div>

    <v-dialog
      :model-value="!!confirmation"
      max-width="440"
      @update:model-value="!$event && cancelConfirmation()"
    >
      <v-card>
        <v-card-text class="pt-4">{{ confirmation }}</v-card-text>
        <v-card-actions>
          <v-spacer></v-spacer>
          <v-btn variant="text" @click="cancelConfirmation">{{
            t("common.cancel")
          }}</v-btn>
          <v-btn color="primary" variant="tonal" @click="proceed">{{
            t("common.confirm")
          }}</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <enemy-profile-dialog
      v-model="profileOpen"
      :profile="profile"
    ></enemy-profile-dialog>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import PanelHeader from "../components/PanelHeader.vue";
import SearchField from "../components/SearchField.vue";
import TableDisplayToggles from "../components/TableDisplayToggles.vue";
import RefreshButton from "../components/RefreshButton.vue";
import SectionCard from "../components/SectionCard.vue";
import EmptyHint from "../components/EmptyHint.vue";
import GameAsset from "../components/GameAsset.vue";
import TcgCardTooltip from "../components/TcgCardTooltip.vue";
import DatabaseTooltip from "../components/DatabaseTooltip.vue";
import DatabaseRowsEditor from "../components/DatabaseRowsEditor.vue";
import EnemyProfileDialog from "../components/EnemyProfileDialog.vue";
import { t } from "../js/strings.js";
import { getGameWindow } from "../js/message/MessageLogRuntime.js";
import {
  notifyGameDataChanged,
  subscribeGameData,
} from "../js/GameDataState.js";
import {
  installDatabaseOverrides,
  type DatabaseKind,
} from "../js/database/DatabaseOverrides.js";
import {
  applyDatabaseDraft,
  createDatabaseEditorState,
  discardDatabaseDraft,
  getCachedDatabaseReferences,
  hasDatabaseDraftChanges,
  invalidateDatabaseReferenceCache,
  resetDatabaseRecord,
  selectDatabaseRecord,
} from "../js/database/DatabaseEditorState.js";
import {
  animationOptions,
  damageTypeOptions,
  hitTypeOptions,
  occasionOptions,
  scopeOptions,
  skillTypeOptions,
} from "../js/database/DatabaseEditorOptions.js";
import { readEnemyProfile } from "../js/profile/EnemyProfile.js";

const TITLES: Record<DatabaseKind, string> = {
  enemy: "databaseEditor.title.enemy",
  skill: "databaseEditor.title.skill",
  class: "databaseEditor.title.class",
};
const KIND_LABELS: Record<DatabaseKind, string> = {
  enemy: "databaseEditor.kindLabel.enemy",
  skill: "databaseEditor.kindLabel.skill",
  class: "databaseEditor.kindLabel.class",
};
const ICONS: Record<DatabaseKind, string> = {
  enemy: "mdi-skull-outline",
  skill: "mdi-auto-fix",
  class: "mdi-school",
};

// 低于该宽度时改成上下布局，避免右侧详情被左侧列表挤得过窄。
const STACKED_MAX_WIDTH = 780;
// 窄布局下把列表改成多列网格，利用横向空间并缩短纵向占用。
const CHOICE_MIN_WIDTH = 148;
const CHOICE_GAP = 4;
const MAX_CHOICE_COLUMNS = 4;
const WIDE_ROW_HEIGHT = 48;
const STACKED_ROW_HEIGHT = 36;
// 窄布局最多直接展示 4 行选项，其余继续在列表内部滚动（虚拟滚动）。
const MAX_STACKED_ROWS = 4;

type DatabaseTab = { title: string; value: string };

type DatabaseEditorData = {
  search: string;
  state: any;
  detailTab: string;
  level: number;
  error: string;
  status: string;
  confirmation: string;
  pending: any;
  profileOpen: boolean;
  profile: any;
  narrowLayout: boolean;
  layoutWidth: number;
  hideIds: boolean;
  hideImages: boolean;
  __unsubscribe: (() => void) | null;
  __layoutObserver: ResizeObserver | null;
  __externalDirty: boolean;
};

export default defineComponent({
  name: "DatabaseEditorPanel",

  components: {
    PanelHeader,
    SearchField,
    TableDisplayToggles,
    RefreshButton,
    SectionCard,
    EmptyHint,
    GameAsset,
    TcgCardTooltip,
    DatabaseTooltip,
    DatabaseRowsEditor,
    EnemyProfileDialog,
  },

  props: {
    kind: {
      type: String,
      default: "enemy",
    },
  },

  data(): DatabaseEditorData {
    return {
      search: "",
      state: null as any,
      detailTab: "overview",
      level: 1,
      error: "",
      status: "",
      confirmation: "",
      pending: null as any,
      profileOpen: false,
      profile: null as any,
      narrowLayout: false,
      layoutWidth: 0,
      hideIds: false,
      hideImages: false,
      __unsubscribe: null,
      __layoutObserver: null,
      __externalDirty: false,
    };
  },

  computed: {
    databaseKind(): DatabaseKind {
      return (
        ["enemy", "skill", "class"].includes(this.kind) ? this.kind : "enemy"
      ) as DatabaseKind;
    },

    title(): string {
      return t((TITLES as Record<string, any>)[this.databaseKind]);
    },

    icon(): string {
      return ICONS[this.databaseKind as DatabaseKind];
    },

    kindLabel(): string {
      return t((KIND_LABELS as Record<string, any>)[this.databaseKind]);
    },

    rows(): any[] {
      return this.state && Array.isArray(this.state.rows)
        ? this.state.rows
        : [];
    },

    filteredRows(): any[] {
      const term = String(this.search || "")
        .trim()
        .toLowerCase();

      if (!term) {
        return this.rows;
      }

      return this.rows.filter((row: any) =>
        `${row.id} ${row.name}`.toLowerCase().includes(term),
      );
    },

    // 窄布局按面板宽度决定网格列数；宽布局的左侧轨道固定 230px，保持单列。
    choiceColumns(): number {
      if (!this.narrowLayout) {
        return 1;
      }

      const width = Number(this.layoutWidth) || 0;

      if (width <= 0) {
        return 1;
      }

      const columns = Math.floor(
        (width + CHOICE_GAP) / (CHOICE_MIN_WIDTH + CHOICE_GAP),
      );

      return Math.max(1, Math.min(MAX_CHOICE_COLUMNS, columns));
    },

    // v-virtual-scroll 以「行」为单位：每行放 choiceColumns 个选项，
    // 这样多列网格仍然只渲染可见区域，不会一次创建全部条目按钮。
    choiceRowChunks(): Array<{ key: string; rows: any[] }> {
      const rows = this.filteredRows;
      const columns = this.choiceColumns;

      if (columns <= 1) {
        return rows.map((row: any) => ({ key: `row-${row.id}`, rows: [row] }));
      }

      const chunks: Array<{ key: string; rows: any[] }> = [];

      for (let index = 0; index < rows.length; index += columns) {
        const slice = rows.slice(index, index + columns);

        chunks.push({ key: `row-${slice[0].id}`, rows: slice });
      }

      return chunks;
    },

    choiceRowHeight(): number {
      return this.narrowLayout ? STACKED_ROW_HEIGHT : WIDE_ROW_HEIGHT;
    },

    choiceListStyle(): Record<string, string> {
      const style: Record<string, string> = {
        "--database-editor-columns": String(this.choiceColumns),
      };

      if (this.narrowLayout) {
        // 条目少时按实际行数收缩，避免列表下方留出大片空白。
        const rows = Math.max(
          1,
          Math.min(this.choiceRowChunks.length, MAX_STACKED_ROWS),
        );

        style.height = `${rows * this.choiceRowHeight}px`;
      }

      return style;
    },

    draft(): any {
      return this.state && this.state.draft ? this.state.draft : null;
    },

    hasDraftChanges(): boolean {
      return hasDatabaseDraftChanges(this.state);
    },

    tabs(): DatabaseTab[] {
      if (this.databaseKind === "enemy") {
        return [
          { title: t("databaseEditor.overview"), value: "overview" },
          { title: t("databaseEditor.actionsTab"), value: "actions" },
          { title: t("databaseEditor.dropsTab"), value: "drops" },
          { title: t("databaseEditor.traitsTab"), value: "traits" },
        ];
      }

      if (this.databaseKind === "skill") {
        return [
          { title: t("databaseEditor.overview"), value: "overview" },
          { title: t("databaseEditor.damageTab"), value: "damage" },
          { title: t("databaseEditor.effectsTab"), value: "effects" },
          { title: t("databaseEditor.traitsTab"), value: "traits" },
        ];
      }

      return [
        { title: t("databaseEditor.overview"), value: "overview" },
        { title: t("databaseEditor.progressionTab"), value: "progression" },
        { title: t("databaseEditor.traitsTab"), value: "traits" },
      ];
    },

    paramNames(): string[] {
      const refs = this.state && this.state.references;

      return refs && Array.isArray(refs.params)
        ? refs.params.map((row: any) => row.name)
        : [];
    },

    scopeOptions() {
      return scopeOptions();
    },

    hitTypeOptions() {
      return hitTypeOptions();
    },

    damageTypeOptions() {
      return damageTypeOptions();
    },

    occasionOptions() {
      return occasionOptions();
    },

    stypeOptions() {
      return skillTypeOptions(this.state.references);
    },

    animationOptions() {
      return animationOptions(this.state.references);
    },

    elementOptions() {
      const refs = this.state.references;
      const options = [
        { title: t("databaseEditor.normalAttackElements"), value: -1 },
        { title: t("databaseEditor.noElement"), value: 0 },
      ];

      return options.concat(
        (refs.elements || []).map((row: any) => ({
          title: row.name,
          value: row.id,
        })),
      );
    },

    maxLevel(): number {
      const params = this.draft && this.draft.params;

      return Array.isArray(params) && Array.isArray(params[0])
        ? Math.max(1, params[0].length - 1)
        : 99;
    },

    validLevel(): number {
      return Math.max(
        1,
        Math.min(this.maxLevel, Math.floor(Number(this.level) || 1)),
      );
    },
  },

  created() {
    installDatabaseOverrides();
    this.initializeVariables();

    this.__unsubscribe = subscribeGameData((reason) => {
      invalidateDatabaseReferenceCache();

      if (reason === "database-edit") {
        return;
      }

      this.__externalDirty = true;

      if (!this.hasDraftChanges) {
        this.initializeVariables(true);
      } else {
        this.status = t("databaseEditor.externalChanged");
      }
    });
  },

  mounted() {
    const element = this.$el as HTMLElement | null;

    if (!element) {
      return;
    }

    this.layoutWidth = element.clientWidth > 0 ? element.clientWidth : 0;
    this.narrowLayout =
      element.clientWidth > 0 && element.clientWidth < STACKED_MAX_WIDTH;

    // 面板可能被嵌在可调整大小的作弊窗口里，媒体查询看的是整个游戏视口，
    // 无法反映面板自身的宽度；这里直接观察面板尺寸。
    if (typeof ResizeObserver === "undefined") {
      return;
    }

    this.__layoutObserver = new ResizeObserver((entries) => {
      const width =
        entries[0] && entries[0].contentRect
          ? entries[0].contentRect.width
          : element.clientWidth;

      this.layoutWidth = width > 0 ? width : 0;
      this.narrowLayout = width > 0 && width < STACKED_MAX_WIDTH;
    });
    this.__layoutObserver.observe(element);
  },

  deactivated() {
    this.profileOpen = false;
    this.cancelConfirmation();
  },

  activated() {
    if (this.__externalDirty && !this.hasDraftChanges) {
      this.__externalDirty = false;
      this.initializeVariables(true);
    }
  },

  beforeUnmount() {
    if (this.__unsubscribe) {
      this.__unsubscribe();
      this.__unsubscribe = null;
    }

    if (this.__layoutObserver) {
      this.__layoutObserver.disconnect();
      this.__layoutObserver = null;
    }
  },

  methods: {
    t,

    initializeVariables(preserve = true) {
      this.error = "";
      this.status = "";
      this.profileOpen = false;
      this.__externalDirty = false;

      try {
        installDatabaseOverrides();
        const game = getGameWindow();
        const previous = preserve && this.state ? this.state.selectedId : null;
        const state = createDatabaseEditorState(
          this.databaseKind,
          getCachedDatabaseReferences(game),
        );

        this.state = state;

        const target =
          previous && state.rows.some((row: any) => row.id === previous)
            ? previous
            : state.rows[0] && state.rows[0].id;

        if (target) {
          this.select(target);
        } else {
          this.detailTab = "overview";
        }
      } catch (error: any) {
        this.state = null;
        this.error = String(error && error.message ? error.message : error);
      }
    },

    reload() {
      if (this.hasDraftChanges) {
        this.confirmAction(t("databaseEditor.reloadConfirm"), {
          type: "reload",
        });
        return;
      }

      invalidateDatabaseReferenceCache();
      this.initializeVariables(true);
    },

    choose(row: any) {
      if (!row || (this.state && this.state.selectedId === row.id)) {
        return;
      }

      if (this.hasDraftChanges) {
        this.confirmAction(t("databaseEditor.selectConfirm"), {
          type: "select",
          id: row.id,
        });
        return;
      }

      this.select(row.id);
    },

    select(id: number) {
      try {
        selectDatabaseRecord(this.state, id);
        this.level = 1;
        this.detailTab = "overview";
        this.error = "";
        this.profileOpen = false;
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
      }
    },

    apply() {
      try {
        applyDatabaseDraft(this.state);
        invalidateDatabaseReferenceCache();
        this.error = "";
        this.status = t("databaseEditor.applied");
        notifyGameDataChanged("database-edit");
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
      }
    },

    discard() {
      try {
        discardDatabaseDraft(this.state);
        this.error = "";
        this.status = "";
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
      }
    },

    confirmReset() {
      this.confirmAction(t("databaseEditor.resetConfirm"), { type: "reset" });
    },

    confirmAction(message: string, action: any) {
      this.pending = action;
      this.confirmation = message;
    },

    cancelConfirmation() {
      this.confirmation = "";
      this.pending = null;
    },

    proceed() {
      const action = this.pending;

      this.pending = null;
      this.confirmation = "";

      try {
        if (!action) {
          return;
        }

        if (action.type === "reload") {
          invalidateDatabaseReferenceCache();
          this.initializeVariables(true);
          return;
        }

        if (action.type === "select") {
          this.select(action.id);
          return;
        }

        if (action.type === "reset") {
          resetDatabaseRecord(this.state);
          invalidateDatabaseReferenceCache();
          this.error = "";
          this.status = t("databaseEditor.resetStatus");
          notifyGameDataChanged("database-edit");
        }
      } catch (error: any) {
        this.error = String(error && error.message ? error.message : error);
      }
    },

    openProfile() {
      if (!this.state || this.state.selectedId == null) {
        return;
      }

      const profile = readEnemyProfile(this.state.selectedId);

      if (!profile) {
        return;
      }

      this.profile = profile;
      this.profileOpen = true;
    },

    normalizeLevel() {
      this.level = this.validLevel;
    },

    paramLabel(index: number | string): string {
      const position = Number(index);

      return this.paramNames[position] || `Param ${position + 1}`;
    },

    curveValue(index: number | string): number {
      const position = Number(index);
      const params = this.draft && this.draft.params;

      return Array.isArray(params) && Array.isArray(params[position])
        ? Number(params[position][this.validLevel]) || 0
        : 0;
    },

    setCurve(index: number | string, value: any) {
      const position = Number(index);
      const params = this.draft && this.draft.params;

      if (!Array.isArray(params) || !Array.isArray(params[position])) {
        return;
      }

      params[position][this.validLevel] = value;
    },

    expParamLabel(index: number | string): string {
      return [
        t("databaseEditor.expBase"),
        t("databaseEditor.expExtra"),
        t("databaseEditor.expAccelerationA"),
        t("databaseEditor.expAccelerationB"),
      ][Number(index)] as string;
    },
  },
});
</script>
