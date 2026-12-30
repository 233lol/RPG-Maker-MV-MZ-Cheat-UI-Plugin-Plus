<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="panelTitle" :icon="panelIcon">
      <template #actions>
        <v-btn
          v-if="isAllActors && selectedActorId > 0"
          size="x-small"
          variant="tonal"
          :color="selectedActorInParty ? 'error' : 'primary'"
          :disabled="selectedActorInParty ? !canRemoveSelectedActor : false"
          @click="
            selectedActorInParty
              ? removeSelectedActorFromParty()
              : addSelectedActorToParty()
          "
        >
          {{ selectedActorInParty ? t("party.remove") : t("party.add") }}
        </v-btn>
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

    <div v-if="isAllActors" class="cheat-toolbar">
      <search-field
        v-model="actorSearch"
        :label="t('stats.actorSearch')"
        field-class="flex-grow-1"
      >
      </search-field>
      <v-select
        v-model="actorGroup"
        :items="actorGroupOptions"
        :label="t('stats.actorGroup')"
        hide-details
        class="actor-group-select"
      >
      </v-select>
    </div>

    <div
      v-if="isAllActors && selectedActorId > 0"
      class="d-flex align-center flex-wrap ga-2 mb-2"
    >
      <v-chip size="small" variant="tonal">
        {{ t("stats.actorId") }} #{{ selectedActorId }}
      </v-chip>
      <v-chip
        size="small"
        variant="tonal"
        :color="selectedActorInParty ? 'primary' : undefined"
      >
        {{ selectedActorInParty ? t("stats.inParty") : t("stats.notInParty") }}
      </v-chip>
    </div>

    <v-tabs v-model="selectedTab" color="primary" show-arrows>
      <v-tab v-for="actor in visibleActors" :key="actor.id" :value="actor.id">
        <game-asset
          kind="actor"
          :record-id="actor.id"
          :label="actor.name"
          :size="20"
          class="mr-1"
        >
        </game-asset>
        {{ actor.name }}
      </v-tab>
    </v-tabs>
    <empty-hint
      v-if="isAllActors && visibleActors.length === 0"
      :text="t('stats.noActorMatch')"
      icon="mdi-account-search-outline"
    >
    </empty-hint>
    <v-window v-model="selectedTab" class="mt-2">
      <v-window-item
        v-for="actor in visibleActors"
        :key="actor.id"
        :value="actor.id"
      >
        <v-tabs
          v-model="selectedSubTab"
          density="compact"
          color="primary"
          show-arrows
        >
          <v-tab value="attributes">{{ t("stats.tabAttributes") }}</v-tab>
          <v-tab value="equipment">{{ t("stats.tabEquipment") }}</v-tab>
          <v-tab value="skills">{{ t("stats.tabSkills") }}</v-tab>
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
              v-if="isAllActors"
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
                  <v-checkbox
                    v-model="keepLevel"
                    density="compact"
                    hide-details
                    :label="t('stats.keepLevel')"
                  >
                  </v-checkbox>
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

            <section-card
              :title="t('stats.paramBreakdown')"
              icon="mdi-format-list-bulleted"
            >
              <div class="text-caption text-medium-emphasis mb-1">
                {{ t("stats.paramBreakdownHint") }}
              </div>
              <div style="overflow-x: auto">
                <v-table density="compact" class="stats-breakdown-table">
                  <thead>
                    <tr>
                      <th>{{ t("stats.breakdownParam") }}</th>
                      <th>{{ t("stats.breakdownBase") }}</th>
                      <th>{{ t("stats.breakdownPlus") }}</th>
                      <th>{{ t("stats.breakdownEquipment") }}</th>
                      <th>{{ t("stats.breakdownTraits") }}</th>
                      <th>{{ t("stats.breakdownStates") }}</th>
                      <th>{{ t("stats.breakdownTotal") }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="row in actor.paramBreakdown" :key="row.id">
                      <td>{{ row.name }}</td>
                      <td>{{ row.base }}</td>
                      <td>{{ formatBreakdownDelta(row.paramPlus) }}</td>
                      <td>{{ formatBreakdownDelta(row.equipment) }}</td>
                      <td>{{ formatBreakdownDelta(row.traits) }}</td>
                      <td>{{ formatBreakdownDelta(row.states) }}</td>
                      <td>{{ row.total }}</td>
                    </tr>
                  </tbody>
                </v-table>
              </div>
              <div class="text-caption text-medium-emphasis mt-1">
                {{ t("stats.breakdownRoundingHint") }}
              </div>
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
                <v-col cols="12" sm="8" class="d-flex align-center">
                  <v-select
                    :items="slot.options"
                    :model-value="slot.equipId"
                    hide-details
                    class="flex-grow-1"
                    :disabled="isEquipLocked(actor, slot)"
                    @update:model-value="onEquipChange(actor, slot, $event)"
                  >
                  </v-select>
                  <v-btn
                    icon
                    size="x-small"
                    variant="text"
                    :color="isEquipLocked(actor, slot) ? 'warning' : 'grey'"
                    :title="
                      isEquipLocked(actor, slot)
                        ? t('stats.unlockEquip')
                        : t('stats.lockEquip')
                    "
                    :aria-label="
                      isEquipLocked(actor, slot)
                        ? t('stats.unlockEquip')
                        : t('stats.lockEquip')
                    "
                    @click="onToggleEquipLock(actor, slot)"
                  >
                    <v-icon size="small">{{
                      isEquipLocked(actor, slot)
                        ? "mdi-lock"
                        : "mdi-lock-open-variant"
                    }}</v-icon>
                  </v-btn>
                </v-col>
                <v-col
                  v-if="slot.equipId"
                  cols="12"
                  class="pt-0 text-caption text-medium-emphasis"
                >
                  {{ equipBonusText(slot) }}
                </v-col>
              </v-row>
            </section-card>
          </v-window-item>

          <v-window-item value="skills">
            <section-card
              :title="t('stats.skillTypes')"
              icon="mdi-shape-outline"
            >
              <div v-if="actor.skillTypes.length > 0">
                <div
                  v-for="type in actor.skillTypes"
                  :key="type.id"
                  class="d-flex align-center flex-wrap ga-2 mb-1"
                >
                  <v-chip
                    size="small"
                    variant="tonal"
                    :color="type.usable ? 'success' : 'grey'"
                  >
                    {{ type.name }}
                  </v-chip>
                  <span class="text-caption text-medium-emphasis">
                    {{
                      type.usable
                        ? t("stats.skillTypeUsable")
                        : type.sealed
                          ? t("stats.skillTypeSealed")
                          : t("stats.skillTypeHidden")
                    }}
                  </span>
                  <v-btn
                    size="x-small"
                    variant="text"
                    :prepend-icon="
                      type.usable ? 'mdi-lock-outline' : 'mdi-lock-open-variant'
                    "
                    @click="onToggleSkillType(actor, type)"
                  >
                    {{
                      type.usable
                        ? t("stats.sealSkillType")
                        : t("stats.openSkillType")
                    }}
                  </v-btn>
                </div>
                <div class="text-caption text-medium-emphasis mt-1">
                  {{ t("stats.skillTypeHint") }}
                </div>
              </div>
              <empty-hint
                v-else
                :text="t('stats.noSkillTypes')"
                icon="mdi-shape-outline"
              >
              </empty-hint>
            </section-card>

            <section-card
              :title="t('stats.learnedSkills')"
              icon="mdi-lightning-bolt-outline"
            >
              <v-checkbox
                v-model="onlyUsableSkills"
                density="compact"
                hide-details
                :label="t('stats.onlyUsableSkills')"
                class="mb-1"
              >
              </v-checkbox>
              <div v-if="visibleSkills(actor).length > 0">
                <span
                  v-for="skill in visibleSkills(actor)"
                  :key="skill.id"
                  class="d-inline-flex align-center mr-1 mb-1"
                >
                  <v-chip
                    class="mr-1"
                    closable
                    @click:close="onRemoveSkill(actor, skill.id)"
                  >
                    {{ skill.name }}
                  </v-chip>
                </span>
              </div>
              <empty-hint
                v-else
                :text="
                  onlyUsableSkills
                    ? t('stats.noUsableSkills')
                    : t('stats.noSkills')
                "
                icon="mdi-lightning-bolt-off-outline"
              >
              </empty-hint>
            </section-card>

            <section-card
              :title="t('stats.classLearnings')"
              icon="mdi-school-outline"
            >
              <div v-if="actor.classLearnings.length > 0">
                <div
                  v-for="learning in actor.classLearnings"
                  :key="learning.skillId"
                  class="d-flex align-center flex-wrap ga-2 mb-1"
                >
                  <v-chip size="x-small" variant="tonal">
                    {{ t("stats.learningLevel", { level: learning.level }) }}
                  </v-chip>
                  <span class="text-body-small">{{ learning.name }}</span>
                  <v-chip
                    v-if="learning.learned"
                    size="x-small"
                    color="success"
                    variant="tonal"
                  >
                    {{ t("stats.learned") }}
                  </v-chip>
                </div>
              </div>
              <empty-hint
                v-else
                :text="t('stats.noClassLearnings')"
                icon="mdi-school-outline"
              >
              </empty-hint>
            </section-card>

            <section-card
              :title="t('stats.addSkill')"
              icon="mdi-plus-circle-outline"
            >
              <div class="d-flex align-center" style="gap: 8px">
                <v-select
                  v-model="actor.skillToAdd"
                  :items="actor.availableSkillOptions"
                  :label="t('stats.skillPlaceholder')"
                  hide-details
                  clearable
                  class="flex-grow-1"
                ></v-select>
                <v-btn
                  color="primary"
                  variant="tonal"
                  size="small"
                  :disabled="actor.skillToAdd == null"
                  @click="onAddSkill(actor)"
                >
                  {{ t("skill.add") }}
                </v-btn>
              </div>
            </section-card>
          </v-window-item>

          <v-window-item value="states">
            <section-card :title="t('stats.buffs')" icon="mdi-trending-up">
              <template #actions>
                <v-btn
                  size="x-small"
                  variant="text"
                  color="warning"
                  @click="onClearBuffs(actor)"
                >
                  {{ t("stats.clearBuffs") }}
                </v-btn>
              </template>
              <div class="text-caption text-medium-emphasis mb-1">
                {{ t("stats.buffsHint") }}
              </div>
              <div
                v-for="buff in actor.buffs"
                :key="buff.id"
                class="cheat-buff-row d-flex align-center flex-wrap ga-2 mb-1"
                :class="{
                  'cheat-watch-highlight':
                    highlightStat === buffWatchField(buff) ||
                    highlightStat === buffWatchField(buff, true),
                }"
              >
                <span class="cheat-buff-row__name text-body-small">{{
                  buff.name
                }}</span>
                <v-select
                  :items="buffLevelOptions"
                  :model-value="buff.level"
                  hide-details
                  class="cheat-buff-row__level"
                  :aria-label="`${buff.name} ${t('stats.buffLevel')}`"
                  @update:model-value="onBuffLevelChange(actor, buff, $event)"
                ></v-select>
                <watch-toggle-button
                  :watched="
                    isActorStatWatched(actor.id, buffWatchField(buff, false))
                  "
                  @toggle="
                    toggleActorStat(actor.id, buffWatchField(buff, false))
                  "
                />
                <v-text-field
                  v-model="buff.turns"
                  type="number"
                  min="1"
                  max="999"
                  hide-details
                  class="cheat-buff-row__turns"
                  :disabled="buff.level === 0"
                  :label="t('stats.buffTurns')"
                  @change="onBuffTurnsChange(actor, buff)"
                  @keydown.stop
                ></v-text-field>
                <watch-toggle-button
                  :watched="
                    isActorStatWatched(actor.id, buffWatchField(buff, true))
                  "
                  @toggle="
                    toggleActorStat(actor.id, buffWatchField(buff, true))
                  "
                />
                <span
                  class="cheat-buff-row__rate text-caption text-medium-emphasis"
                >
                  {{
                    t("stats.buffRate", {
                      rate: Number(buff.rate || 1).toFixed(2),
                    })
                  }}
                </span>
              </div>
            </section-card>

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
                  <database-tooltip
                    kind="state"
                    :record-id="state.id"
                    :label="state.name"
                  >
                    <v-chip
                      class="mr-1"
                      :closable="!state.locked"
                      @click:close="onRemoveState(actor, state.id)"
                    >
                      {{ state.name }}
                    </v-chip>
                  </database-tooltip>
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
import SearchField from "../components/SearchField.vue";
import SectionCard from "../components/SectionCard.vue";
import EmptyHint from "../components/EmptyHint.vue";
import ActorProfileDialog from "../components/ActorProfileDialog.vue";
import TcgCardTooltip from "../components/TcgCardTooltip.vue";
import DatabaseTooltip from "../components/DatabaseTooltip.vue";
import GameAsset from "../components/GameAsset.vue";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import { Alert } from "../js/AlertHelper.js";
import { ConfirmDialog } from "../js/DialogHelper.js";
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
import {
  formatBreakdownDelta,
  readActorParamBreakdowns,
  readEquipmentParamBonus,
} from "../js/actor/StatBreakdown.js";
import {
  canRemovePartyActor,
  getPartyMemberIds,
  isPartyInBattle,
} from "../js/actor/party.js";
import {
  getActorSkillTypes,
  getClassLearnings,
  isActorSkillTypeUsable,
  setActorSkillTypeEnabled,
} from "../js/actor/SkillTypes.js";
import type {
  ActorSkillTypeRow,
  ClassLearningRow,
} from "../js/actor/SkillTypes.js";
import { getActiveStates, getAvailableStates } from "../js/actor/states.js";
import {
  buffRateForLevel,
  clearActorBuffs,
  readActorBuffs,
  setActorBuff,
} from "../js/actor/buffs.js";
import type { ActorBuffRow } from "../js/actor/buffs.js";
import { parseNumberInput } from "../js/Tools.js";

const SUB_TABS = ["attributes", "equipment", "skills", "states"];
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
  paramBreakdown: Array<{
    id: number;
    name: string;
    total: number;
    base: number;
    paramPlus: number;
    equipment: number;
    traits: number;
    states: number;
    rounding: number;
    paramRate: number;
    buffRate: number;
  }>;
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
  buffs: ActorBuffRow[];
  inParty: boolean;
  skills: Array<{
    id: number;
    name: string;
    iconIndex: number;
    stypeId: number;
    usable: boolean;
  }>;
  skillTypes: ActorSkillTypeRow[];
  classLearnings: ClassLearningRow[];
  availableSkillOptions: Array<{ title: string; value: number }>;
  skillToAdd: number | null;
};

type StatsSettingData = {
  selectedTab: number | null;
  selectedSubTab: string;
  actorSearch: string;
  actorGroup: string;
  paramNames: string[];
  classOptions: Array<{ title: string; value: number }>;
  actors: StatsActorRow[];
  profileOpen: boolean;
  profile: any;
  highlightStat: string;
  keepLevel: boolean;
  onlyUsableSkills: boolean;
};

export default defineComponent({
  name: "StatsSettingPanel",

  mixins: [gameDataWatcherMixin, panelStateMixin, watchListMixin],

  props: {
    // "party"：只看队伍成员（等级/属性面板）；"all"：遍历数据库中的全部角色
    // （角色面板）。两个导航项共用本组件，避免复制整套编辑逻辑。
    scope: {
      type: String,
      default: "party",
    },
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
    SearchField,
    SectionCard,
    EmptyHint,
    ActorProfileDialog,
    TcgCardTooltip,
    DatabaseTooltip,
    GameAsset,
    WatchToggleButton,
  },

  data(): StatsSettingData {
    return {
      selectedTab: null as any,
      selectedSubTab: "attributes",
      actorSearch: "",
      actorGroup: "all",
      paramNames: [] as any[], // name of stats (Max HP, ATK, ...)
      classOptions: [] as any[],
      actors: [] as any[],
      profileOpen: false,
      profile: null as any,
      highlightStat: "",
      keepLevel: true,
      onlyUsableSkills: false,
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
    actorSearch() {
      this.clampSelectedActor();
    },
    actorGroup() {
      this.clampSelectedActor();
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
      return this.scope === "all" ? "actors" : "stats";
    },

    isAllActors(): boolean {
      return this.scope === "all";
    },

    panelTitle(): string {
      return this.isAllActors ? t("nav.actors") : t("nav.stats");
    },

    panelIcon(): string {
      return this.isAllActors
        ? "mdi-account-details-outline"
        : "mdi-sword-cross";
    },

    actorGroupOptions() {
      return [
        { title: t("stats.actorGroupAll"), value: "all" },
        { title: t("stats.actorGroupParty"), value: "party" },
        { title: t("stats.actorGroupOther"), value: "other" },
      ];
    },

    buffLevelOptions() {
      return [-2, -1, 0, 1, 2].map((level) => ({
        title:
          level === 0
            ? t("stats.buffNone")
            : `${level > 0 ? "+" : ""}${level} (×${buffRateForLevel(level).toFixed(2)})`,
        value: level,
      }));
    },

    visibleActors(): StatsActorRow[] {
      if (!this.isAllActors) {
        return this.actors;
      }

      return this.filterActors(this.actors);
    },

    selectedActorRow(): StatsActorRow | null {
      return (
        this.visibleActors.find((row: any) => row.id === this.selectedTab) ||
        null
      );
    },

    selectedActorId(): number {
      return this.selectedActorRow ? this.selectedActorRow.id : 0;
    },

    selectedActorInParty(): boolean {
      return !!this.selectedActorRow && this.selectedActorRow.inParty;
    },

    canRemoveSelectedActor(): boolean {
      try {
        const row = this.selectedActorRow;

        return canRemovePartyActor(
          typeof $gameParty !== "undefined" ? $gameParty : null,
          row ? Number(row.id) : 0,
        );
      } catch (error: any) {
        return false;
      }
    },
  },

  methods: {
    t,

    getPanelStateSnapshot() {
      return {
        selectedTab: this.selectedTab,
        selectedSubTab: this.selectedSubTab,
        // 只有「角色」面板需要记住搜索 / 分组；「等级/属性」保持原状态格式，
        // 避免旧存档和单测里的快照对象多出字段。
        ...(this.scope === "all"
          ? {
              actorSearch: this.actorSearch,
              actorGroup: this.actorGroup,
            }
          : {}),
      };
    },

    applyPanelState(state: any) {
      this.selectedTab = state.selectedTab;
      this.selectedSubTab = SUB_TABS.includes(state.selectedSubTab)
        ? state.selectedSubTab
        : "attributes";

      if (this.scope === "all") {
        this.actorSearch =
          typeof state.actorSearch === "string" ? state.actorSearch : "";
        this.actorGroup = ["all", "party", "other"].includes(state.actorGroup)
          ? state.actorGroup
          : "all";
      }
    },

    extractActorData(actor: any, partyIds?: Set<number>): StatsActorRow {
      // get actor param
      const paramPlus = Array.isArray(actor._paramPlus) ? actor._paramPlus : [];
      const paramSize = paramPlus.length;
      const param = new Array(paramSize);

      for (let paramId = 0; paramId < paramSize; ++paramId) {
        param[paramId] = actor.param(paramId);
      }

      const actorId = Number(actor._actorId) || 0;
      const memberIds =
        partyIds ||
        new Set(
          getPartyMemberIds(
            typeof $gameParty !== "undefined" ? $gameParty : null,
          ),
        );
      const dataSkills =
        typeof $dataSkills !== "undefined" && Array.isArray($dataSkills)
          ? $dataSkills
          : [];
      let learnedSkillIds: number[] = [];

      try {
        if (typeof actor.skills === "function") {
          learnedSkillIds = (actor.skills() || [])
            .filter((skill: any) => !!skill)
            .map((skill: any) => Number(skill.id))
            .filter((id: number) => id > 0);
        }
      } catch (error: any) {
        learnedSkillIds = [];
      }

      const learnedSet = new Set(learnedSkillIds);
      const skills = dataSkills
        .filter((skill: any) => skill && learnedSet.has(Number(skill.id)))
        .map((skill: any) => ({
          id: Number(skill.id),
          name: String(skill.name || `#${skill.id}`),
          iconIndex: Number(skill.iconIndex) || 0,
          stypeId: Number(skill.stypeId) || 0,
          usable: isActorSkillTypeUsable(actor, skill.stypeId),
        }));
      const availableSkillOptions = dataSkills
        .filter(
          (skill: any) =>
            skill && Number(skill.id) > 0 && !learnedSet.has(Number(skill.id)),
        )
        .map((skill: any) => ({
          title: String(skill.name || `#${skill.id}`),
          value: Number(skill.id),
        }));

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
        id: actorId,
        name: actor._name,
        nickname: actor._nickname,
        profile: actor._profile,
        classId: Number(actor._classId) || 0,
        godMode: GeneralCheat.isGodMode(actor),
        level: actor.level,
        exp: actor.currentExp(),
        param: param,
        paramBreakdown: readActorParamBreakdowns(
          actor,
          this.paramNames && this.paramNames.length
            ? this.paramNames
            : undefined,
        ),
        inParty: memberIds.has(actorId),
        skills,
        skillTypes: getActorSkillTypes(
          actor,
          typeof $dataSystem !== "undefined" ? $dataSystem : null,
        ),
        classLearnings: getClassLearnings(actor, dataSkills),
        availableSkillOptions,
        skillToAdd: null as any,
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
        buffs: readActorBuffs(actor, this.paramNames),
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

      const allActors = this.scope === "all";
      const memberIds = new Set(getPartyMemberIds($gameParty));
      let sourceActors: any[] = [];

      if (allActors) {
        const dataActors =
          typeof $dataActors !== "undefined" && Array.isArray($dataActors)
            ? $dataActors
            : [];
        const gameActors =
          typeof $gameActors !== "undefined" ? $gameActors : null;

        sourceActors = dataActors
          .filter((actor: any) => actor && Number(actor.id) > 0)
          .map((actor: any) => {
            try {
              return gameActors && typeof gameActors.actor === "function"
                ? gameActors.actor(Number(actor.id))
                : null;
            } catch (error: any) {
              return null;
            }
          })
          .filter((actor: any) => !!actor);
      } else {
        sourceActors = $gameParty.members();
      }

      this.actors = sourceActors.map((actor) =>
        this.extractActorData(actor, memberIds),
      );

      const visible = allActors ? this.filterActors(this.actors) : this.actors;

      if (!visible.some((actor: any) => actor.id === this.selectedTab)) {
        this.selectedTab = visible[0]?.id ?? null;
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

      if (!this.actors.some((actor: any) => actor.id === id)) {
        this.initializeVariables();
      }

      if (!this.actors.some((actor: any) => actor.id === id)) {
        return;
      }

      // 地图 / 监视等入口可能带着一个当前搜索过滤掉的角色跳转过来，
      // 先清空过滤，保证目标角色在标签栏里可见。
      if (this.scope === "all") {
        const filtered = this.filterActors(this.actors);
        if (!filtered.some((actor: any) => actor.id === id)) {
          this.actorSearch = "";
          this.actorGroup = "all";
        }
      }

      this.selectedTab = id;
    },

    filterActors(rows: StatsActorRow[]): StatsActorRow[] {
      const search = String(this.actorSearch || "")
        .toLowerCase()
        .trim();
      const group = this.actorGroup || "all";

      return rows.filter((row) => {
        if (group === "party" && !row.inParty) {
          return false;
        }

        if (group === "other" && row.inParty) {
          return false;
        }

        if (!search) {
          return true;
        }

        return (
          String(row.name || "")
            .toLowerCase()
            .includes(search) || String(row.id).includes(search)
        );
      });
    },

    clampSelectedActor() {
      const visible =
        this.scope === "all" ? this.filterActors(this.actors) : this.actors;

      if (!visible.some((row: any) => row.id === this.selectedTab)) {
        this.selectedTab = visible[0]?.id ?? null;
      }
    },

    addSelectedActorToParty() {
      if (!requirePartyReady(t("features.modifyParty"))) return;

      const row = this.selectedActorRow;
      if (!row || row.inParty) {
        return;
      }

      const self = this;

      ConfirmDialog.show({
        width: 460,
        message: t("stats.addToPartyWarning", { name: row.name }),
        actions: [
          {
            icon: "mdi-close",
            label: t("common.cancel"),
            color: "white",
            action: ConfirmDialog.close,
          },
          {
            icon: "mdi-account-plus",
            color: "green",
            label: t("stats.addToPartyConfirm"),
            action() {
              if (!isPartyInBattle($gameParty)) {
                $gameParty.addActor(row.id);
                Alert.success(t("party.added", { name: row.name }));
                self.initializeVariables();
              }
              ConfirmDialog.close();
            },
          },
        ],
      });
    },

    removeSelectedActorFromParty() {
      if (!requirePartyReady(t("features.modifyParty"))) return;

      const row = this.selectedActorRow;
      if (!row || !row.inParty) {
        return;
      }

      if (isPartyInBattle($gameParty)) {
        Alert.warn(t("stats.partyLockedInBattle"));
        return;
      }

      if (!canRemovePartyActor($gameParty, row.id)) {
        Alert.warn(t("stats.lastAliveMemberWarning"));
        return;
      }

      $gameParty.removeActor(row.id);
      Alert.success(t("party.removed", { name: row.name }));
      this.initializeVariables();
    },

    paramField(index: unknown): string {
      return ACTOR_PARAM_FIELDS[Number(index)] || "";
    },

    buffWatchField(buff: ActorBuffRow, turns: boolean = false): string {
      const field = String(buff && buff.field ? buff.field : "").toLowerCase();

      if (!field) {
        return "";
      }

      return `${turns ? "buffturns" : "buff"}${field}`;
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

      this.selectedSubTab = field.toLowerCase().startsWith("buff")
        ? "states"
        : "attributes";
      this.highlightStat = field;
    },

    openActorProfile() {
      const actor =
        this.actors.find((row: any) => row.id === this.selectedTab) ||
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
        (item: any) => Number(item.value) === Number(actor.classId),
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

      const actor = item._actor;
      const oldLevel = Number(actor.level) || 0;
      const oldEquipCount = this.countEquippedItems(actor);
      const actorName = String(item.name || actor.name?.() || "");

      actor.changeClass(id, this.keepLevel !== false);

      const newLevel = Number(actor.level) || 0;
      const newEquipCount = this.countEquippedItems(actor);
      const unequipped = Math.max(0, oldEquipCount - newEquipCount);
      const message = t("stats.classChanged", {
        name: actorName,
        before: oldLevel,
        after: newLevel,
      });

      if (unequipped > 0) {
        Alert.success(
          `${message} · ${t("stats.classUnequipped", { count: unequipped })}`,
        );
      } else {
        Alert.success(message);
      }

      this.initializeVariables();
    },

    countEquippedItems(actor: any): number {
      try {
        const equips =
          actor && typeof actor.equips === "function" ? actor.equips() : [];

        return (Array.isArray(equips) ? equips : []).filter(Boolean).length;
      } catch (error: any) {
        return 0;
      }
    },

    visibleSkills(actor: StatsActorRow): StatsActorRow["skills"] {
      if (!this.onlyUsableSkills) {
        return actor.skills;
      }

      return actor.skills.filter((skill) => skill.usable);
    },

    onToggleSkillType(actor: StatsActorRow, type: ActorSkillTypeRow): void {
      if (!requirePartyReady(t("features.modifyActor"))) return;

      const next = !type.usable;

      if (!setActorSkillTypeEnabled(actor._actor, type.id, next)) {
        Alert.warn(t("stats.skillTypeFailed", { name: type.name }));
        return;
      }

      Alert.success(
        t(next ? "stats.skillTypeOpened" : "stats.skillTypeSealedDone", {
          name: type.name,
        }),
      );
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

    formatBreakdownDelta(value: number) {
      return formatBreakdownDelta(value);
    },

    equipBonusText(slot: any) {
      const item = getEquipItem(
        slot.slotId,
        slot.equipId,
        typeof $dataWeapons !== "undefined" ? $dataWeapons : [],
        typeof $dataArmors !== "undefined" ? $dataArmors : [],
        slot.slotTypeId,
      );
      const bonus = readEquipmentParamBonus(
        item,
        this.paramNames && this.paramNames.length ? this.paramNames : undefined,
      );

      if (!bonus.length) {
        return t("stats.equipNoParamBonus");
      }

      const summary = bonus
        .map((row) => `${row.name} ${formatBreakdownDelta(row.value)}`)
        .join(" / ");

      return t("stats.equipParamBonus", { bonus: summary });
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
        .reduce(
          (sum: any, eq: any) => sum + (eq ? eq.params[paramIndex] : 0),
          0,
        );
      // 引擎显示的是 (base + paramPlus) * paramRate * paramBuffRate + flatBonus；
      // 不除掉倍率 / 固定加值，有增益或 VisuStella 等插件改写公式时，
      // 输入 100 会变成 125 / 75 或直接不生效。
      const paramRate =
        typeof item._actor.paramRate === "function"
          ? Number(item._actor.paramRate(paramIndex))
          : 1;
      const buffRate =
        typeof item._actor.paramBuffRate === "function"
          ? Number(item._actor.paramBuffRate(paramIndex))
          : 1;
      const flatBonus =
        typeof item._actor.paramFlatBonus === "function"
          ? Number(item._actor.paramFlatBonus(paramIndex))
          : 0;
      const rate =
        (Number.isFinite(paramRate) && paramRate > 0 ? paramRate : 1) *
        (Number.isFinite(buffRate) && buffRate > 0 ? buffRate : 1);
      const flat = Number.isFinite(flatBonus) ? flatBonus : 0;
      item._actor._paramPlus[paramIndex] =
        (newVal - flat) / rate - base - equipBonus - growth;
      // RPG Maker MZ + VisuStella CoreEngine 会缓存 param 结果，修改
      // _paramPlus 后必须 refresh()，否则面板显示 / 游戏读到的还是旧值。
      if (typeof item._actor.refresh === "function") {
        item._actor.refresh();
      }
      this.initializeVariables();
    },

    onGodModeChange(item: StatsActorRow) {
      GeneralCheat.toggleGodMode(item._actor);
      this.initializeVariables();
    },

    isEquipLocked(item: StatsActorRow, slot: any): boolean {
      const actorId = Number(item._actor && item._actor._actorId) || 0;

      return LockService.hasEquipmentLock(actorId, slot.slotId);
    },

    onToggleEquipLock(item: StatsActorRow, slot: any) {
      if (!requirePartyReady(t("features.modifyEquipment"))) return;

      const actorId = Number(item._actor && item._actor._actorId) || 0;

      if (!actorId) {
        return;
      }

      LockService.toggleEquipmentLock(actorId, slot.slotId);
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

    onAddSkill(item: StatsActorRow) {
      if (!requirePartyReady(t("features.addSkill"))) return;

      const skillId = Number(item.skillToAdd) || 0;
      if (skillId <= 0) {
        return;
      }

      if (
        typeof $dataSkills !== "undefined" &&
        $dataSkills &&
        !$dataSkills[skillId]
      ) {
        return;
      }

      if (
        typeof item._actor.isLearnedSkill === "function" &&
        item._actor.isLearnedSkill(skillId)
      ) {
        this.initializeVariables();
        return;
      }

      item._actor.learnSkill(skillId);
      this.initializeVariables();
    },

    onRemoveSkill(item: StatsActorRow, skillId: number) {
      if (!requirePartyReady(t("features.removeSkill"))) return;

      const id = Number(skillId) || 0;
      if (id <= 0) {
        return;
      }

      item._actor.forgetSkill(id);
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

    onBuffLevelChange(
      item: StatsActorRow,
      buff: ActorBuffRow,
      level: unknown,
    ): void {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const nextLevel = Number(level);
      const turns = nextLevel === 0 ? 0 : buff.turns || 1;

      setActorBuff(item._actor, buff.id, nextLevel, turns);
      this.initializeVariables();
    },

    onBuffTurnsChange(item: StatsActorRow, buff: ActorBuffRow): void {
      if (!requirePartyReady(t("features.modifyState"))) return;

      if (buff.level === 0) {
        return;
      }

      const parsed = parseNumberInput(buff.turns);

      setActorBuff(item._actor, buff.id, buff.level, parsed ?? 1);
      this.initializeVariables();
    },

    onClearBuffs(item: StatsActorRow): void {
      if (!requirePartyReady(t("features.modifyState"))) return;

      clearActorBuffs(item._actor);
      Alert.success(t("stats.buffsCleared"));
      this.initializeVariables();
    },
  },
});
</script>
