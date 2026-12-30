<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('battle.title')" icon="mdi-battery-70">
      <template #actions>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <section-card
      :title="t('common.sectionStatus')"
      icon="mdi-gamepad-variant-outline"
    >
      <div class="d-flex flex-wrap align-center ga-4">
        <v-checkbox
          v-model="disableRandomEncounter"
          hide-details
          density="compact"
          class="mt-0"
          :label="t('battle.disableRandomEncounter')"
          @change="onDisableRandomEncounterChange"
        >
        </v-checkbox>
        <v-checkbox
          v-model="oneHitKill"
          hide-details
          density="compact"
          class="mt-0"
          :label="t('battle.oneHitKill')"
          @change="onOneHitKillChange"
        >
        </v-checkbox>
        <v-checkbox
          v-model="freezeEncounterCount"
          hide-details
          density="compact"
          class="mt-0"
          :label="t('battle.freezeEncounterCount')"
          @change="onFreezeEncounterCountChange"
        >
        </v-checkbox>
      </div>
      <div class="d-flex flex-wrap align-center ga-2 mt-2">
        <v-text-field
          v-model.number="encounterSteps"
          type="number"
          min="1"
          max="9999"
          hide-details
          style="width: 150px; flex: 0 0 150px"
          :label="t('battle.encounterSteps')"
          @keydown.stop
        ></v-text-field>
        <v-btn size="small" variant="tonal" @click="applyEncounterSteps">{{
          t("battle.applyEncounterSteps")
        }}</v-btn>
      </div>
      <div class="cheat-action-grid mt-1">
        <v-btn
          color="primary"
          variant="tonal"
          @click.prevent="encounterBattle"
          >{{ t("battle.encounter") }}</v-btn
        >
        <v-btn color="primary" variant="tonal" @click.prevent="victory">{{
          t("battle.victory")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click.prevent="defeat">{{
          t("battle.defeat")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click.prevent="escape">{{
          t("battle.escape")
        }}</v-btn>
        <v-btn color="primary" variant="tonal" @click.prevent="abort">{{
          t("battle.abort")
        }}</v-btn>
      </div>
    </section-card>

    <section-card :title="t('battle.enemy')" icon="mdi-skull-outline">
      <div class="cheat-action-grid">
        <v-btn
          color="error"
          variant="tonal"
          @click.prevent="changeAllEnemyHealth(0)"
          >{{ t("battle.hpZero") }}</v-btn
        >
        <v-btn
          color="warning"
          variant="tonal"
          @click.prevent="changeAllEnemyHealth(1)"
          >{{ t("battle.hpOne") }}</v-btn
        >
        <v-btn
          color="error"
          variant="tonal"
          @click.prevent="changeAllEnemyMp(0)"
          >{{ t("battle.mpZero") }}</v-btn
        >
        <v-btn
          color="warning"
          variant="tonal"
          @click.prevent="changeAllEnemyMp(1)"
          >{{ t("battle.mpOne") }}</v-btn
        >
        <v-btn
          color="error"
          variant="tonal"
          @click.prevent="changeAllEnemyTp(0)"
          >{{ t("battle.tpZero") }}</v-btn
        >
        <v-btn
          color="warning"
          variant="tonal"
          @click.prevent="changeAllEnemyTp(1)"
          >{{ t("battle.tpOne") }}</v-btn
        >
        <v-btn
          color="success"
          variant="tonal"
          @click.prevent="recoverAllEnemy"
          >{{ t("battle.recover") }}</v-btn
        >
        <v-btn
          color="primary"
          variant="tonal"
          @click.prevent="fillMpAllEnemy"
          >{{ t("battle.fillMp") }}</v-btn
        >
        <v-btn
          color="primary"
          variant="tonal"
          @click.prevent="fillTpAllEnemy"
          >{{ t("battle.fillTp") }}</v-btn
        >
      </div>
      <div class="d-flex align-center flex-wrap ga-2 mt-2">
        <span class="text-body-small text-medium-emphasis">{{
          t("battle.hpPercent")
        }}</span>
        <v-btn
          v-for="preset in hpPercentPresets"
          :key="preset"
          size="x-small"
          variant="tonal"
          @click="changeAllEnemyHealthPercent(preset)"
        >
          {{ preset }}%
        </v-btn>
        <v-text-field
          v-model.number="enemyHpPercent"
          type="number"
          min="0"
          max="100"
          hide-details
          style="width: 76px; flex: 0 0 76px"
          :aria-label="t('battle.hpPercent')"
          @keydown.stop
        >
        </v-text-field>
        <v-btn
          size="x-small"
          variant="text"
          @click="changeAllEnemyHealthPercent(enemyHpPercent)"
        >
          {{ t("battle.applyHpPercent") }}
        </v-btn>
      </div>
      <div v-if="enemy && enemy.length > 0" class="mt-2">
        <health-setting-tab
          battle-kind="enemy"
          :items="enemy"
          @change="onDetailChange"
        >
        </health-setting-tab>
      </div>
    </section-card>

    <section-card
      v-if="enemyStateRows.length > 0"
      :title="t('battle.enemyStates')"
      icon="mdi-flash-outline"
    >
      <template #actions>
        <v-btn
          size="x-small"
          variant="text"
          color="warning"
          @click="clearEnemyStates"
          >{{ t("battle.clearStates") }}</v-btn
        >
      </template>
      <div v-for="row in enemyStateRows" :key="row.id" class="mb-2">
        <div class="d-flex align-center flex-wrap">
          <span class="text-body-small mr-2">{{ row.name }}</span>
          <database-tooltip
            v-for="state in row.activeStates"
            :key="state.id"
            kind="state"
            :record-id="state.id"
            :label="state.name"
          >
            <v-chip
              size="small"
              class="mr-1 mb-1"
              closable
              @click:close="removeEnemyState(row, state.id)"
            >
              {{ state.name }}
            </v-chip>
          </database-tooltip>
          <span
            v-if="row.activeStates.length === 0"
            class="text-body-small text-medium-emphasis"
          >
            {{ t("stats.noStates") }}
          </span>
        </div>
        <div class="d-flex align-center mt-1" style="gap: 8px">
          <v-select
            v-model="row.stateToAdd"
            :items="row.availableStateOptions"
            :label="t('stats.statePlaceholder')"
            hide-details
            clearable
            class="flex-grow-1"
          ></v-select>
          <v-btn
            color="primary"
            variant="tonal"
            size="small"
            :disabled="row.stateToAdd == null"
            @click="addEnemyState(row)"
          >
            {{ t("common.add") }}
          </v-btn>
        </div>
      </div>
    </section-card>

    <section-card
      v-if="enemyStateRows.length > 0"
      :title="t('battle.enemyBuffs')"
      icon="mdi-trending-up"
    >
      <template #actions>
        <v-btn
          size="x-small"
          variant="text"
          color="warning"
          @click="clearEnemyBuffs"
          >{{ t("stats.clearBuffs") }}</v-btn
        >
      </template>
      <div v-for="row in enemyStateRows" :key="`buff-${row.id}`" class="mb-2">
        <div class="text-body-small text-medium-emphasis mb-1">
          {{ row.name }}
        </div>
        <div
          v-for="buff in row.buffs"
          :key="buff.id"
          class="d-flex align-center flex-wrap ga-2 mb-1"
        >
          <span class="text-caption" style="min-width: 80px">{{
            buff.name
          }}</span>
          <v-select
            :items="buffLevelOptions"
            :model-value="buff.level"
            hide-details
            style="max-width: 120px; flex: 0 0 120px"
            :aria-label="`${buff.name} ${t('stats.buffLevel')}`"
            @update:model-value="onBuffLevelChange(row, buff, $event)"
          ></v-select>
          <v-text-field
            v-model="buff.turns"
            type="number"
            min="1"
            max="999"
            hide-details
            style="max-width: 88px; flex: 0 0 88px"
            :disabled="buff.level === 0"
            :label="t('stats.buffTurns')"
            @change="onBuffTurnsChange(row, buff)"
            @keydown.stop
          ></v-text-field>
          <span class="text-caption text-medium-emphasis">
            {{
              t("stats.buffRate", {
                rate: Number(buff.rate || 1).toFixed(2),
              })
            }}
          </span>
        </div>
      </div>
    </section-card>

    <section-card :title="t('battle.party')" icon="mdi-account-group-outline">
      <div class="cheat-action-grid">
        <v-btn
          color="error"
          variant="tonal"
          @click.prevent="changeAllPartyHealth(0)"
          >{{ t("battle.hpZero") }}</v-btn
        >
        <v-btn
          color="warning"
          variant="tonal"
          @click.prevent="changeAllPartyHealth(1)"
          >{{ t("battle.hpOne") }}</v-btn
        >
        <v-btn
          color="error"
          variant="tonal"
          @click.prevent="changeAllPartyMp(0)"
          >{{ t("battle.mpZero") }}</v-btn
        >
        <v-btn
          color="warning"
          variant="tonal"
          @click.prevent="changeAllPartyMp(1)"
          >{{ t("battle.mpOne") }}</v-btn
        >
        <v-btn
          color="error"
          variant="tonal"
          @click.prevent="changeAllPartyTp(0)"
          >{{ t("battle.tpZero") }}</v-btn
        >
        <v-btn
          color="warning"
          variant="tonal"
          @click.prevent="changeAllPartyTp(1)"
          >{{ t("battle.tpOne") }}</v-btn
        >
        <v-btn
          color="success"
          variant="tonal"
          @click.prevent="recoverAllParty"
          >{{ t("battle.recover") }}</v-btn
        >
        <v-btn
          color="primary"
          variant="tonal"
          @click.prevent="fillMpAllParty"
          >{{ t("battle.fillMp") }}</v-btn
        >
        <v-btn
          color="primary"
          variant="tonal"
          @click.prevent="fillTpAllParty"
          >{{ t("battle.fillTp") }}</v-btn
        >
      </div>
      <div class="d-flex align-center flex-wrap ga-2 mt-2">
        <span class="text-body-small text-medium-emphasis">{{
          t("battle.hpPercent")
        }}</span>
        <v-btn
          v-for="preset in hpPercentPresets"
          :key="preset"
          size="x-small"
          variant="tonal"
          @click="changeAllPartyHealthPercent(preset)"
        >
          {{ preset }}%
        </v-btn>
        <v-text-field
          v-model.number="partyHpPercent"
          type="number"
          min="0"
          max="100"
          hide-details
          style="width: 76px; flex: 0 0 76px"
          :aria-label="t('battle.hpPercent')"
          @keydown.stop
        >
        </v-text-field>
        <v-btn
          size="x-small"
          variant="text"
          @click="changeAllPartyHealthPercent(partyHpPercent)"
        >
          {{ t("battle.applyHpPercent") }}
        </v-btn>
      </div>
      <div v-if="party && party.length > 0" class="mt-2">
        <health-setting-tab
          battle-kind="actor"
          :items="party"
          :focus-actor-id="initialActorId"
          :focus-stat="initialStat"
          @change="onDetailChange"
        >
        </health-setting-tab>
      </div>
    </section-card>

    <section-card
      v-if="partyStateRows.length > 0"
      :title="t('battle.partyStates')"
      icon="mdi-flash-outline"
    >
      <template #actions>
        <v-btn
          size="x-small"
          variant="text"
          color="warning"
          @click="clearPartyStates"
          >{{ t("battle.clearStates") }}</v-btn
        >
      </template>
      <div v-for="row in partyStateRows" :key="row.id" class="mb-2">
        <div class="d-flex align-center flex-wrap">
          <span class="text-body-small mr-2">{{ row.name }}</span>
          <database-tooltip
            v-for="state in row.activeStates"
            :key="state.id"
            kind="state"
            :record-id="state.id"
            :label="state.name"
          >
            <v-chip
              size="small"
              class="mr-1 mb-1"
              closable
              @click:close="removePartyState(row, state.id)"
            >
              {{ state.name }}
            </v-chip>
          </database-tooltip>
          <span
            v-if="row.activeStates.length === 0"
            class="text-body-small text-medium-emphasis"
          >
            {{ t("stats.noStates") }}
          </span>
        </div>
        <div class="d-flex align-center mt-1" style="gap: 8px">
          <v-select
            v-model="row.stateToAdd"
            :items="row.availableStateOptions"
            :label="t('stats.statePlaceholder')"
            hide-details
            clearable
            class="flex-grow-1"
          ></v-select>
          <v-btn
            color="primary"
            variant="tonal"
            size="small"
            :disabled="row.stateToAdd == null"
            @click="addPartyState(row)"
          >
            {{ t("common.add") }}
          </v-btn>
        </div>
      </div>
    </section-card>

    <section-card
      v-if="partyStateRows.length > 0"
      :title="t('battle.partyBuffs')"
      icon="mdi-trending-up"
    >
      <template #actions>
        <v-btn
          size="x-small"
          variant="text"
          color="warning"
          @click="clearPartyBuffs"
          >{{ t("stats.clearBuffs") }}</v-btn
        >
      </template>
      <div v-for="row in partyStateRows" :key="`buff-${row.id}`" class="mb-2">
        <div class="text-body-small text-medium-emphasis mb-1">
          {{ row.name }}
        </div>
        <div
          v-for="buff in row.buffs"
          :key="buff.id"
          class="d-flex align-center flex-wrap ga-2 mb-1"
        >
          <span class="text-caption" style="min-width: 80px">{{
            buff.name
          }}</span>
          <v-select
            :items="buffLevelOptions"
            :model-value="buff.level"
            hide-details
            style="max-width: 120px; flex: 0 0 120px"
            :aria-label="`${buff.name} ${t('stats.buffLevel')}`"
            @update:model-value="onBuffLevelChange(row, buff, $event)"
          ></v-select>
          <v-text-field
            v-model="buff.turns"
            type="number"
            min="1"
            max="999"
            hide-details
            style="max-width: 88px; flex: 0 0 88px"
            :disabled="buff.level === 0"
            :label="t('stats.buffTurns')"
            @change="onBuffTurnsChange(row, buff)"
            @keydown.stop
          ></v-text-field>
          <span class="text-caption text-medium-emphasis">
            {{
              t("stats.buffRate", {
                rate: Number(buff.rate || 1).toFixed(2),
              })
            }}
          </span>
        </div>
      </div>
    </section-card>
  </v-card>
</template>

<script lang="ts">
import RefreshButton from "../components/RefreshButton.vue";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import HealthSettingTab from "./HealthSettingTab.vue";
import DatabaseTooltip from "../components/DatabaseTooltip.vue";
import { BattleCheat } from "../js/CheatHelper.js";
import { isPartyReady, requirePartyReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { getActiveStates, getAvailableStates } from "../js/actor/states.js";
import {
  buffRateForLevel,
  clearActorBuffs,
  readActorBuffs,
  setActorBuff,
} from "../js/actor/buffs.js";
import type { ActorBuffRow } from "../js/actor/buffs.js";
import { defineComponent, markRaw } from "../libs/vue.js";
import { t } from "../js/strings.js";
import { clampNumber, parseNumberInput } from "../js/Tools.js";

interface PartyStateRow {
  id: number | string;
  _member: any;
  name: string;
  stateToAdd: number | null;
  activeStates: ReturnType<typeof getActiveStates>;
  availableStateOptions: ReturnType<typeof getAvailableStates>;
  buffs: ActorBuffRow[];
}

interface HealthEditItem {
  _member?: any;
  hp: { hp: any; mhp?: any };
  mp: { mp: any; mmp?: any };
  tp?: { tp: any; maxTp?: any };
}

export default defineComponent({
  name: "HealthSettingPanel",

  mixins: [gameDataWatcherMixin],

  components: {
    HealthSettingTab,
    DatabaseTooltip,
    RefreshButton,
    PanelHeader,
    SectionCard,
  },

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

  data() {
    return {
      disableRandomEncounter: false,
      oneHitKill: false,
      encounterSteps: 30,
      freezeEncounterCount: false,
      enemy: [] as any[],
      party: [] as any[],
      enemyHpPercent: 50,
      partyHpPercent: 50,
      enemyStateRows: [] as PartyStateRow[],
      partyStateRows: [] as PartyStateRow[],
    };
  },

  created() {
    this.initializeVariables();
  },

  computed: {
    hpPercentPresets(): number[] {
      return [25, 50, 75];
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
  },

  methods: {
    t,

    initializeVariables() {
      if (!isPartyReady() || typeof $gameTroop === "undefined" || !$gameTroop) {
        this.enemy = [];
        this.party = [];
        this.enemyStateRows = [];
        this.partyStateRows = [];
        this.disableRandomEncounter = BattleCheat.isDisableRandomEncounter();
        this.oneHitKill = BattleCheat.isOneHitKillEnabled();
        this.encounterSteps = BattleCheat.getEncounterSteps();
        this.freezeEncounterCount = BattleCheat.isEncounterCountFrozen();
        return;
      }

      this.enemy = markRaw($gameTroop.members().slice());
      this.party = markRaw($gameParty.members().slice());
      const dataStates =
        typeof $dataStates !== "undefined" ? $dataStates : null;
      this.enemyStateRows = this.buildStateRows(
        this.enemy,
        "enemy",
        dataStates,
      );
      this.partyStateRows = this.buildStateRows(
        this.party,
        "party",
        dataStates,
      );
      this.disableRandomEncounter = BattleCheat.isDisableRandomEncounter();
      this.oneHitKill = BattleCheat.isOneHitKillEnabled();
      this.encounterSteps = BattleCheat.getEncounterSteps();
      this.freezeEncounterCount = BattleCheat.isEncounterCountFrozen();
    },

    buildStateRows(
      members: any[],
      kind: "enemy" | "party",
      dataStates: any,
    ): PartyStateRow[] {
      const paramNames =
        typeof $dataSystem !== "undefined" && $dataSystem?.terms?.params
          ? $dataSystem.terms.params
          : [];

      return members.map((member, index) => {
        const actorId =
          typeof member.actorId === "function"
            ? Number(member.actorId()) || 0
            : 0;
        const enemyIndex =
          typeof member.index === "function"
            ? Number(member.index()) || 0
            : index;

        return {
          id:
            kind === "enemy"
              ? `enemy-${enemyIndex}`
              : actorId || `party-${index}`,
          _member: markRaw(member),
          name:
            typeof member.name === "function"
              ? String(member.name())
              : `#${kind === "enemy" ? enemyIndex + 1 : actorId || index + 1}`,
          stateToAdd: null as any,
          activeStates: getActiveStates(member, dataStates),
          availableStateOptions: getAvailableStates(member, dataStates),
          buffs: readActorBuffs(member, paramNames),
        };
      });
    },

    applyEncounterSteps() {
      if (BattleCheat.setEncounterSteps(this.encounterSteps)) {
        this.encounterSteps = BattleCheat.getEncounterSteps();
      }
    },

    onFreezeEncounterCountChange() {
      this.freezeEncounterCount = BattleCheat.setFreezeEncounterCount(
        !!this.freezeEncounterCount,
      );
    },

    recoverAllEnemy() {
      BattleCheat.recoverAllEnemy();
      this.initializeVariables();
    },

    recoverAllParty() {
      BattleCheat.recoverAllParty();
      this.initializeVariables();
    },

    fillTpAllEnemy() {
      BattleCheat.fillTpAllEnemy();
      this.initializeVariables();
    },

    fillTpAllParty() {
      BattleCheat.fillTpAllParty();
      this.initializeVariables();
    },

    fillMpAllEnemy() {
      BattleCheat.fillMpAllEnemy();
      this.initializeVariables();
    },

    fillMpAllParty() {
      BattleCheat.fillMpAllParty();
      this.initializeVariables();
    },

    changeAllEnemyMp(newMp: number) {
      BattleCheat.changeAllEnemyMp(newMp);
      this.initializeVariables();
    },

    changeAllPartyMp(newMp: number) {
      BattleCheat.changeAllPartyMp(newMp);
      this.initializeVariables();
    },

    changeAllEnemyTp(newTp: number) {
      BattleCheat.changeAllEnemyTp(newTp);
      this.initializeVariables();
    },

    changeAllPartyTp(newTp: number) {
      BattleCheat.changeAllPartyTp(newTp);
      this.initializeVariables();
    },

    clearEnemyStates() {
      BattleCheat.clearAllEnemyStates();
      this.initializeVariables();
    },

    clearPartyStates() {
      BattleCheat.clearAllPartyStates();
      this.initializeVariables();
    },

    changeAllEnemyHealth(newHp: number) {
      BattleCheat.changeAllEnemyHealth(newHp);
      this.initializeVariables();
    },

    changeAllPartyHealth(newHp: number) {
      BattleCheat.changeAllPartyHealth(newHp);
      this.initializeVariables();
    },

    changeAllEnemyHealthPercent(percent: any) {
      if (BattleCheat.changeAllEnemyHealthPercent(percent) !== false) {
        this.enemyHpPercent = Math.max(0, Math.min(100, Number(percent) || 0));
        this.initializeVariables();
      }
    },

    changeAllPartyHealthPercent(percent: any) {
      if (BattleCheat.changeAllPartyHealthPercent(percent) !== false) {
        this.partyHpPercent = Math.max(0, Math.min(100, Number(percent) || 0));
        this.initializeVariables();
      }
    },

    encounterBattle() {
      BattleCheat.encounterBattle();
    },

    victory() {
      BattleCheat.victory();
    },

    defeat() {
      BattleCheat.defeat();
    },

    escape() {
      BattleCheat.escape();
    },

    abort() {
      BattleCheat.abort();
    },

    onDisableRandomEncounterChange() {
      BattleCheat.toggleDisableRandomEncounter();
      this.initializeVariables();
    },

    onOneHitKillChange() {
      BattleCheat.setOneHitKill(!!this.oneHitKill);
      this.initializeVariables();
    },

    onDetailChange(items: HealthEditItem[]) {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        const member = item._member;
        if (!member) continue;

        // 清空文本框时 Number("") 是 0；这里必须先识别空输入，否则会把
        // 「清空 HP」当成「HP 设为 0」，直接把角色打倒。
        const hp = parseNumberInput(item.hp && item.hp.hp);
        const mp = parseNumberInput(item.mp && item.mp.mp);
        const tp = parseNumberInput(item.tp && item.tp.tp);

        if (hp !== null) {
          const maxHp = parseNumberInput(item.hp && item.hp.mhp);
          const next = clampNumber(hp, 0, maxHp === null ? Infinity : maxHp);
          if (next !== Number(member.hp)) {
            member.setHp(next);
          }
        }

        if (mp !== null) {
          const maxMp = parseNumberInput(item.mp && item.mp.mmp);
          const next = clampNumber(mp, 0, maxMp === null ? Infinity : maxMp);
          if (next !== Number(member.mp)) {
            member.setMp(next);
          }
        }

        if (tp !== null && typeof member.setTp === "function") {
          const maxTp = parseNumberInput(item.tp && item.tp.maxTp);
          const next = clampNumber(tp, 0, maxTp === null ? Infinity : maxTp);
          if (next !== Number(member.tp)) {
            member.setTp(next);
          }
        }
      }
      this.initializeVariables();
    },

    addEnemyState(row: PartyStateRow) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const stateId = Number(row && row.stateToAdd) || 0;
      const member = row && row._member;
      if (stateId <= 0 || !member || typeof member.addState !== "function") {
        return;
      }

      if (
        typeof $dataStates !== "undefined" &&
        $dataStates &&
        !$dataStates[stateId]
      ) {
        return;
      }

      member.addState(stateId);
      this.initializeVariables();
    },

    removeEnemyState(row: PartyStateRow, stateId: any) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const id = Number(stateId) || 0;
      const member = row && row._member;
      if (id <= 0 || !member || typeof member.removeState !== "function") {
        return;
      }

      member.removeState(id);
      this.initializeVariables();
    },

    addPartyState(row: PartyStateRow) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const stateId = Number(row && row.stateToAdd) || 0;
      const member = row && row._member;
      if (stateId <= 0 || !member || typeof member.addState !== "function") {
        return;
      }

      if (
        typeof $dataStates !== "undefined" &&
        $dataStates &&
        !$dataStates[stateId]
      ) {
        return;
      }

      member.addState(stateId);
      this.initializeVariables();
    },

    removePartyState(row: PartyStateRow, stateId: any) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const id = Number(stateId) || 0;
      const member = row && row._member;
      if (id <= 0 || !member || typeof member.removeState !== "function") {
        return;
      }

      member.removeState(id);
      this.initializeVariables();
    },

    onBuffLevelChange(row: PartyStateRow, buff: ActorBuffRow, level: unknown) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const member = row && row._member;
      if (!member) return;

      const nextLevel = Number(level);
      const turns = nextLevel === 0 ? 0 : buff.turns || 1;

      setActorBuff(member, buff.id, nextLevel, turns);
      this.initializeVariables();
    },

    onBuffTurnsChange(row: PartyStateRow, buff: ActorBuffRow) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      const member = row && row._member;
      if (!member || buff.level === 0) return;

      const parsed = parseNumberInput(buff.turns);

      setActorBuff(member, buff.id, buff.level, parsed ?? 1);
      this.initializeVariables();
    },

    clearRowBuffs(rows: PartyStateRow[]) {
      if (!requirePartyReady(t("features.modifyState"))) return;

      for (const row of Array.isArray(rows) ? rows : []) {
        if (row && row._member) {
          clearActorBuffs(row._member);
        }
      }
      this.initializeVariables();
    },

    clearEnemyBuffs() {
      this.clearRowBuffs(this.enemyStateRows);
    },

    clearPartyBuffs() {
      this.clearRowBuffs(this.partyStateRows);
    },
  },
});
</script>
