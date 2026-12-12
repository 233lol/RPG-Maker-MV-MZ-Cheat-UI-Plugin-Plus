<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.stats')" icon="mdi-sword-cross">
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('profile.openActor')"
          :aria-label="t('profile.openActor')"
          @click="openActorProfile"
        >
          <v-icon size="small">mdi-card-account-details-outline</v-icon>
        </v-btn>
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
        <v-tabs
          v-model="selectedSubTab"
          density="compact"
          color="primary"
          show-arrows
        >
          <v-tab value="attributes">{{ t("stats.tabAttributes") }}</v-tab>
          <v-tab value="equipment">{{ t("stats.tabEquipment") }}</v-tab>
          <v-tab value="states">{{ t("stats.tabStates") }}</v-tab>
        </v-tabs>

        <v-window v-model="selectedSubTab" class="mt-2">
          <v-window-item value="attributes">
            <div class="cheat-toolbar">
              <v-checkbox
                v-model="actor.godMode"
                density="compact"
                hide-details
                :label="t('stats.godMode')"
                @change="onGodModeChange(actor)"
              >
              </v-checkbox>
            </div>

            <section-card
              :title="t('stats.identity')"
              icon="mdi-card-account-details-outline"
            >
              <v-row dense>
                <v-col cols="12" sm="6">
                  <v-text-field
                    :label="t('stats.name')"
                    v-model="actor.name"
                    hide-details
                    @change="onNameChange(actor)"
                    @focus="$event.target.select()"
                    @keydown.stop
                  ></v-text-field>
                </v-col>
                <v-col cols="12" sm="6">
                  <v-text-field
                    :label="t('stats.nickname')"
                    v-model="actor.nickname"
                    hide-details
                    @change="onNicknameChange(actor)"
                    @focus="$event.target.select()"
                    @keydown.stop
                  ></v-text-field>
                </v-col>
                <v-col cols="12">
                  <v-textarea
                    :label="t('stats.profile')"
                    v-model="actor.profile"
                    rows="2"
                    hide-details
                    @change="onProfileChange(actor)"
                    @keydown.stop
                  ></v-textarea>
                </v-col>
                <v-col cols="12" sm="6">
                  <div class="d-flex align-center" style="gap: 4px">
                    <v-select
                      :label="t('stats.class')"
                      :items="classOptions"
                      :model-value="actor.classId"
                      hide-details
                      class="flex-grow-1"
                      @update:model-value="onClassChange(actor, $event)"
                    >
                    </v-select>
                    <tcg-card-tooltip
                      v-if="actor.classId > 0"
                      kind="class"
                      :record-id="actor.classId"
                      :label="classLabel(actor)"
                    >
                      <v-btn
                        icon
                        size="x-small"
                        variant="text"
                        :title="t('tcg.open')"
                        :aria-label="t('tcg.open')"
                      >
                        <v-icon size="small">mdi-cards-outline</v-icon>
                      </v-btn>
                    </tcg-card-tooltip>
                  </div>
                </v-col>
              </v-row>
            </section-card>

            <section-card
              :title="t('stats.levelExp')"
              icon="mdi-arrow-up-bold-circle-outline"
            >
              <v-row dense>
                <v-col cols="12" sm="6">
                  <div
                    class="d-flex align-center ga-1"
                    :class="{
                      'cheat-watch-highlight': highlightStat === 'level',
                    }"
                  >
                    <v-text-field
                      :label="t('stats.level')"
                      v-model="actor.level"
                      hide-details
                      class="flex-grow-1"
                      @change="onLevelChange(actor)"
                      @focus="$event.target.select()"
                      @keydown.stop
                    ></v-text-field>
                    <watch-toggle-button
                      :watched="isActorStatWatched(actor.id, 'level')"
                      @toggle="toggleActorStat(actor.id, 'level')"
                    />
                  </div>
                </v-col>
                <v-col cols="12" sm="6">
                  <div
                    class="d-flex align-center ga-1"
                    :class="{
                      'cheat-watch-highlight': highlightStat === 'exp',
                    }"
                  >
                    <v-text-field
                      :label="t('stats.exp')"
                      v-model="actor.exp"
                      hide-details
                      class="flex-grow-1"
                      @change="onExpChange(actor)"
                      @focus="$event.target.select()"
                      @keydown.stop
                    ></v-text-field>
                    <watch-toggle-button
                      :watched="isActorStatWatched(actor.id, 'exp')"
                      @toggle="toggleActorStat(actor.id, 'exp')"
                    />
                  </div>
                </v-col>
              </v-row>
            </section-card>

            <section-card :title="t('stats.params')" icon="mdi-radar">
              <v-row dense>
                <v-col
                  v-for="(_, paramIdx) in actor.param.length"
                  :key="paramIdx"
                  cols="12"
                  sm="6"
                >
                  <div
                    class="d-flex align-center ga-1 mt-1"
                    :class="{
                      'cheat-watch-highlight':
                        highlightStat === paramField(paramIdx),
                    }"
                  >
                    <v-text-field
                      :label="paramNames[paramIdx]"
                      v-model="actor.param[paramIdx]"
                      hide-details
                      class="flex-grow-1"
                      @change="onParamChange(actor, paramIdx)"
                      @focus="$event.target.select()"
                      @keydown.stop
                    ></v-text-field>
                    <watch-toggle-button
                      v-if="paramField(paramIdx)"
                      :watched="
                        isActorStatWatched(actor.id, paramField(paramIdx))
                      "
                      @toggle="toggleActorStat(actor.id, paramField(paramIdx))"
                    />
                  </div>
                </v-col>
              </v-row>
            </section-card>
          </v-window-item>

          <v-window-item value="equipment">
            <section-card
              :title="t('stats.tabEquipment')"
              icon="mdi-shield-sword-outline"
            >
              <empty-hint
                v-if="actor.equipment.length === 0"
                :text="t('stats.noEquipment')"
                icon="mdi-shield-off-outline"
              >
              </empty-hint>
              <v-row
                v-for="slot in actor.equipment"
                :key="slot.slotId"
                dense
                class="align-center"
              >
                <v-col cols="12" sm="4" class="text-body-medium">
                  {{
                    slot.slotName ||
                    t("stats.equipSlot", { index: slot.slotId + 1 })
                  }}
                </v-col>
                <v-col cols="12" sm="8">
                  <v-select
                    :items="slot.options"
                    :model-value="slot.equipId"
                    hide-details
                    @update:model-value="onEquipChange(actor, slot, $event)"
                  >
                  </v-select>
                </v-col>
              </v-row>
            </section-card>
          </v-window-item>

          <v-window-item value="states">
            <section-card
              :title="t('stats.currentStates')"
              icon="mdi-flash-outline"
            >
              <div v-if="actor.activeStates.length > 0">
                <span
                  v-for="state in actor.activeStates"
                  :key="state.id"
                  class="d-inline-flex align-center mr-1 mb-1"
                >
                  <v-chip
                    class="mr-1"
                    :closable="!state.locked"
                    @click:close="onRemoveState(actor, state.id)"
                  >
                    {{ state.name }}
                  </v-chip>
                  <v-btn
                    icon
                    size="x-small"
                    variant="text"
                    :color="state.locked ? 'warning' : 'grey'"
                    :title="
                      state.locked
                        ? t('stats.unlockState')
                        : t('stats.lockState')
                    "
                    :aria-label="
                      state.locked
                        ? t('stats.unlockState')
                        : t('stats.lockState')
                    "
                    @click="onToggleStateLock(actor, state.id)"
                  >
                    <v-icon size="small">{{
                      state.locked ? "mdi-lock" : "mdi-lock-open-variant"
                    }}</v-icon>
                  </v-btn>
                </span>
              </div>
              <empty-hint
                v-else
                :text="t('stats.noStates')"
                icon="mdi-flash-off-outline"
              >
              </empty-hint>
            </section-card>

            <section-card
              :title="t('stats.addState')"
              icon="mdi-plus-circle-outline"
            >
              <div class="d-flex align-center" style="gap: 8px">
                <v-select
                  v-model="actor.stateToAdd"
                  :items="actor.availableStateOptions"
                  :label="t('stats.statePlaceholder')"
                  hide-details
                  clearable
                  class="flex-grow-1"
                ></v-select>
                <v-btn
                  color="primary"
                  variant="tonal"
                  size="small"
                  :disabled="actor.stateToAdd == null"
                  @click="onAddState(actor)"
                >
                  {{ t("common.add") }}
                </v-btn>
              </div>
            </section-card>
          </v-window-item>
        </v-window>
      </v-window-item>
    </v-window>
    <actor-profile-dialog
      v-model="profileOpen"
      :profile="profile"
    ></actor-profile-dialog>
  </v-card>
</template>

<script lang="ts">
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import EmptyHint from "../components/EmptyHint.vue";
import ActorProfileDialog from "../components/ActorProfileDialog.vue";
import TcgCardTooltip from "../components/TcgCardTooltip.vue";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import { readActorProfile } from "../js/profile/ActorProfile.js";
import { GeneralCheat } from "../js/CheatHelper.js";
import { isPartyReady, requirePartyReady } from "../js/GameState.js";
import { LockService } from "../js/LockService.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { panelStateMixin } from "../js/PanelState.js";
import { watchListMixin } from "../js/WatchListMixin.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import { t } from "../js/strings.js";
import { getClassOptions } from "../js/actor/actors.js";
import { getEquipItem, getEquipmentRows } from "../js/actor/equipment.js";
import { getActiveStates, getAvailableStates } from "../js/actor/states.js";
import { parseNumberInput } from "../js/Tools.js";

const SUB_TABS = ["attributes", "equipment", "states"];
const ACTOR_PARAM_FIELDS = [
  "mhp",
  "mmp",
  "atk",
  "def",
  "mat",
  "mdf",
  "agi",
  "luk",
];

type StatsActorRow = {
  _actor: any;
  id: number;
  name: string;
  nickname: string;
  profile: string;
  classId: number;
  godMode: boolean;
  level: number;
  exp: number;
  param: number[];
  equipment: Array<{
    slotId: number;
    slotTypeId: number;
    slotName: string;
    equipId: number;
    options: Array<{ title: string; value: number }>;
  }>;
  activeStates: Array<{
    id: number;
    name: string;
    iconIndex: number;
    locked?: boolean;
  }>;
  availableStateOptions: Array<{ title: string; value: number }>;
  stateToAdd: number | null;
};

type StatsSettingData = {
  selectedTab: number | null;
  selectedSubTab: string;
  paramNames: string[];
  classOptions: Array<{ title: string; value: number }>;
  actors: StatsActorRow[];
  profileOpen: boolean;
  profile: any;
  highlightStat: string;
};

export default defineComponent({
  name: "StatsSettingPanel",

  mixins: [gameDataWatcherMixin, panelStateMixin, watchListMixin],

  props: {
    initialActorId: {
      type: Number,
      default: 0,
    },
    initialStat: {
      type: String,
      default: "",
    },
  },

  components: {
    RefreshButton,
    PanelHeader,
    SectionCard,
    EmptyHint,
    ActorProfileDialog,
    TcgCardTooltip,
    WatchToggleButton,
  },

  data(): StatsSettingData {
    return {
      selectedTab: null as any,
      selectedSubTab: "attributes",
      paramNames: [] as any[], // name of stats (Max HP, ATK, ...)
      classOptions: [] as any[],
      actors: [] as any[],
      profileOpen: false,
      profile: null as any,
      highlightStat: "",
    };
  },

  created() {
    this.initializeVariables();

    if (typeof this.selectActor === "function") {
      this.selectActor(this.initialActorId);
    }

    if (typeof this.focusInitialStat === "function") {
      this.focusInitialStat(this.initialStat);
    }
  },

  watch: {
    initialActorId(value: number) {
      this.selectActor(value);
    },
    initialStat(value: string) {
      this.focusInitialStat(value);
    },
  },

  mounted() {
    if (typeof this.focusInitialStat === "function") {
      this.focusInitialStat(this.initialStat);
    }
  },

  deactivated() {
    this.profileOpen = false;
  },

  computed: {
    panelStateId() {
      return "stats";
    },
  },

  methods: {
    t,

    getPanelStateSnapshot() {
      return {
        selectedTab: this.selectedTab,
        selectedSubTab: this.selectedSubTab,
      };
    },

    applyPanelState(state: any) {
      this.selectedTab = state.selectedTab;
      this.selectedSubTab = SUB_TABS.includes(state.selectedSubTab)
        ? state.selectedSubTab
        : "attributes";
    },

    extractActorData(actor: any): StatsActorRow {
      // get actor param
      const paramSize = actor._paramPlus.length;
      const param = new Array(paramSize);

      for (let paramId = 0; paramId < paramSize; ++paramId) {
        param[paramId] = actor.param(paramId);
      }

      const equipment = getEquipmentRows(
        actor,
        typeof $dataSystem !== "undefined" ? $dataSystem : null,
        typeof $dataWeapons !== "undefined" ? $dataWeapons : [],
        typeof $dataArmors !== "undefined" ? $dataArmors : [],
      ).map((slot) => ({
        ...slot,
        options: [{ title: t("stats.none"), value: 0 }, ...slot.options],
      }));

      return {
        _actor: markRaw(actor),
        id: actor._actorId,
        name: actor._name,
        nickname: actor._nickname,
        profile: actor._profile,
        classId: Number(actor._classId) || 0,
        godMode: GeneralCheat.isGodMode(actor),
        level: actor.level,
        exp: actor.currentExp(),
        param: param,
        equipment,
        activeStates: getActiveStates(
          actor,
          typeof $dataStates !== "undefined" ? $dataStates : [],
        ).map((state) => ({
          ...state,
          locked: LockService.hasActorStateLock(actor._actorId, state.id),
        })),
        availableStateOptions: getAvailableStates(
          actor,
          typeof $dataStates !== "undefined" ? $dataStates : [],
        ),
        stateToAdd: null as any,
      };
    },

    initializeVariables() {
      if (!isPartyReady()) {
        this.paramNames = [];
        this.classOptions = [];
        this.actors = [];
        return;
      }
      this.paramNames =
        typeof $dataSystem !== "undefined" && $dataSystem?.terms?.params
          ? $dataSystem.terms.params
          : [];
      this.classOptions = getClassOptions(
        typeof $dataClasses !== "undefined" ? $dataClasses : [],
      );
      this.actors = $gameParty
        .members()
        .map((actor) => this.extractActorData(actor));

      if (!this.actors.some((actor) => actor.id === this.selectedTab)) {
        this.selectedTab = this.actors[0]?.id ?? null;
      }

      if (!SUB_TABS.includes(this.selectedSubTab)) {
        this.selectedSubTab = "attributes";
      }
    },

    selectActor(actorId: number) {
      const id = Number(actorId);

      if (!Number.isInteger(id) || id <= 0) {
        return;
      }

      if (!this.actors.some((actor) => actor.id === id)) {
        this.initializeVariables();
      }

      if (this.actors.some((actor) => actor.id === id)) {
        this.selectedTab = id;
      }
    },

    paramField(index: unknown): string {
      return ACTOR_PARAM_FIELDS[Number(index)] || "";
    },

    isActorStatWatched(actorId: number, field: string): boolean {
      return this.isWatched("actor", actorId, { field });
    },

    toggleActorStat(actorId: number, field: string) {
      if (!field) {
        return;
      }

      this.toggleWatch("actor", actorId, { field });
    },

    focusInitialStat(stat: string) {
      const field = String(stat || "").trim();

      if (!field) {
        return;
      }

      this.selectedSubTab = "attributes";
      this.highlightStat = field;
    },

    openActorProfile() {
      const actor =
        this.actors.find((row) => row.id === this.selectedTab) ||
        this.actors[0] ||
        null;

      if (!actor) {
        return;
      }

      const profile = readActorProfile(actor.id);

      if (!profile) {
        return;
      }

      this.profile = profile;
      this.profileOpen = true;
    },

    classLabel(actor: StatsActorRow) {
      const option = this.classOptions.find(
        (item) => Number(item.value) === Number(actor.classId),
      );

      return option ? String(option.title) : `#${actor.classId}`;
    },

    onNameChange(item: StatsActorRow) {
      if (!requirePartyReady(t("features.modifyActor"))) return;

      item._actor.setName(String(item.name ?? ""));
      this.initializeVariables();
    },

    onNicknameChange(item: StatsActorRow) {
      if (!requirePartyReady(t("features.modifyActor"))) return;

      item._actor.setNickname(String(item.nickname ?? ""));
      this.initializeVariables();
    },

    onProfileChange(item: StatsActorRow) {
      if (!requirePartyReady(t("features.modifyActor"))) return;

      item._actor.setProfile(String(item.profile ?? ""));
      this.initializeVariables();
    },

    onClassChange(item: StatsActorRow, classId: number) {
      if (!requirePartyReady(t("features.modifyActor"))) return;

      const id = Number(classId) || 0;
      if (id <= 0 || id === item.classId) {
        this.initializeVariables();
        return;
      }

      if (
        typeof $dataClasses !== "undefined" &&
        $dataClasses &&
        !$dataClasses[id]
      ) {
        this.initializeVariables();
        return;
      }

      item._actor.changeClass(id, true);
      this.initializeVariables();
    },

    onLevelChange(item: StatsActorRow) {
      if (!requirePartyReady(t("features.modifyLevel"))) return;

      const level = parseNumberInput(item.level);
      if (level !== null && Number.isInteger(level) && level >= 1) {
        item._actor.changeLevel(level, false);
      }
      this.initializeVariables();
    },

    onExpChange(item: StatsActorRow) {
      if (!requirePartyReady(t("features.modifyExp"))) return;

      const exp = parseNumberInput(item.exp);
      if (exp !== null && Number.isInteger(exp) && exp >= 0) {
        item._actor.changeExp(exp, false);
      }
      this.initializeVariables();
    },

    onParamChange(item: StatsActorRow, paramIndex: number) {
      if (!requirePartyReady(t("features.modifyParam"))) return;

      const newVal = parseNumberInput(item.param[paramIndex]);
      if (newVal === null) {
        this.initializeVariables();
        return;
      }
      const base = item._actor.paramBase(paramIndex);
      const growth =
        typeof item._actor.paramGrowth === "function"
          ? item._actor.paramGrowth(paramIndex)
          : 0;
      const equipBonus = item._actor
        .equips()
        .reduce((sum, eq) => sum + (eq ? eq.params[paramIndex] : 0), 0);
      // 引擎显示的是 (base + paramPlus) * paramBuffRate；不除掉 Buff 倍率，
      // 有增益/减益时输入 100 会变成 125 / 75，和用户输入不一致。
      const buffRate =
        typeof item._actor.paramBuffRate === "function"
          ? Number(item._actor.paramBuffRate(paramIndex))
          : 1;
      const rate = Number.isFinite(buffRate) && buffRate > 0 ? buffRate : 1;
      item._actor._paramPlus[paramIndex] =
        newVal / rate - base - equipBonus - growth;
      this.initializeVariables();
    },

    onGodModeChange(item: StatsActorRow) {
      GeneralCheat.toggleGodMode(item._actor);
      this.initializeVariables();
    },

    onEquipChange(item: StatsActorRow, slot: any, equipId: number) {
      if (!requirePartyReady(t("features.modifyEquipment"))) return;

      const numericId = Number(equipId) || 0;
      const equip = getEquipItem(
        slot.slotId,
        numericId,
        typeof $dataWeapons !== "undefined" ? $dataWeapons : [],
        typeof $dataArmors !== "undefined" ? $dataArmors : [],
        slot.slotTypeId,
      );

      if (numericId > 0 && !equip) {
        this.initializeVariables();
        return;
      }

      // 作弊面板允许直接换上数据库里的任意装备，不要求背包中已有该物品。
      // 引擎的 changeEquip() 会先走物品交易；未持有装备时会静默失败，
      // 表现为下拉框选了装备但角色身上没有变化。
      if (typeof item._actor.forceChangeEquip === "function") {
        item._actor.forceChangeEquip(slot.slotId, equip);
      } else {
        item._actor.changeEquip(slot.slotId, equip);
      }
      this.initializeVariables();
    },

    onAddState(item: StatsActorRow) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const stateId = Number(item.stateToAdd) || 0;
      if (stateId <= 0) {
        return;
      }

      if (
        typeof $dataStates !== "undefined" &&
        $dataStates &&
        !$dataStates[stateId]
      ) {
        return;
      }

      item._actor.addState(stateId);
      this.initializeVariables();
    },

    onRemoveState(item: StatsActorRow, stateId: number) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const id = Number(stateId) || 0;
      if (id <= 0) {
        return;
      }

      item._actor.removeState(id);
      this.initializeVariables();
    },

    onToggleStateLock(item: StatsActorRow, stateId: number) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const id = Number(stateId) || 0;

      if (id <= 0) {
        return;
      }

      LockService.toggleActorStateLock(item.id, id);
      this.initializeVariables();
    },
  },
});
</script>
