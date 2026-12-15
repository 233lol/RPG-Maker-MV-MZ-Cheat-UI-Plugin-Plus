<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('nav.party')" icon="mdi-account-group">
      <template #actions>
        <span class="text-body-small text-medium-emphasis">
          {{ t("party.battleMembers", { count: battleMemberCount }) }}
        </span>
        <refresh-button variant="text" @click="initializeVariables">
        </refresh-button>
      </template>
    </panel-header>

    <section-card
      :title="t('party.current')"
      icon="mdi-account-multiple-outline"
      flush
    >
      <empty-hint
        v-if="partyRows.length === 0"
        :text="t('party.empty')"
        icon="mdi-account-off-outline"
      >
      </empty-hint>
      <v-table v-else density="compact">
        <thead>
          <tr>
            <th>{{ t("party.name") }}</th>
            <th>{{ t("party.className") }}</th>
            <th>{{ t("party.level") }}</th>
            <th>{{ t("party.battleMember") }}</th>
            <th class="text-right">{{ t("common.actions") }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in partyRows" :key="row.id">
            <td>{{ row.name }}</td>
            <td>{{ row.className }}</td>
            <td>{{ row.level }}</td>
            <td>
              <v-icon v-if="row.battleMember" color="primary" size="small"
                >mdi-sword-cross</v-icon
              >
            </td>
            <td class="text-no-wrap text-right">
              <v-menu location="bottom">
                <template #activator="{ props }">
                  <v-btn
                    v-bind="props"
                    icon
                    size="x-small"
                    variant="text"
                    :color="rowWatched(row) ? 'warning' : 'grey'"
                    :title="t('watch.toggleOn')"
                    :aria-label="t('watch.toggleOn')"
                    @click.stop
                  >
                    <v-icon size="small">{{
                      rowWatched(row) ? "mdi-eye" : "mdi-eye-outline"
                    }}</v-icon>
                  </v-btn>
                </template>
                <v-list density="compact">
                  <v-list-item
                    v-for="field in partyWatchFields"
                    :key="field"
                    @click.stop="togglePartyWatch(row, field)"
                  >
                    <template #prepend>
                      <v-icon size="small">{{
                        isActorStatWatched(row.id, field)
                          ? "mdi-eye"
                          : "mdi-eye-outline"
                      }}</v-icon>
                    </template>
                    <v-list-item-title>{{
                      actorFieldLabel(field)
                    }}</v-list-item-title>
                  </v-list-item>
                </v-list>
              </v-menu>
              <v-btn
                icon
                size="x-small"
                variant="text"
                :title="t('profile.openActor')"
                :aria-label="t('profile.openActor')"
                @click="openActorProfile(row)"
              >
                <v-icon size="small">mdi-card-account-details-outline</v-icon>
              </v-btn>
              <v-btn
                icon
                size="x-small"
                variant="text"
                :disabled="!row.canMoveUp"
                :title="t('party.moveUp')"
                :aria-label="t('party.moveUp')"
                @click="moveMember(row, -1)"
              >
                <v-icon size="small">mdi-arrow-up</v-icon>
              </v-btn>
              <v-btn
                icon
                size="x-small"
                variant="text"
                :disabled="!row.canMoveDown"
                :title="t('party.moveDown')"
                :aria-label="t('party.moveDown')"
                @click="moveMember(row, 1)"
              >
                <v-icon size="small">mdi-arrow-down</v-icon>
              </v-btn>
              <v-btn
                icon
                size="x-small"
                variant="text"
                color="error"
                :disabled="!canRemoveMember"
                :title="t('party.remove')"
                :aria-label="t('party.remove')"
                @click="removeMember(row)"
              >
                <v-icon size="small">mdi-account-minus</v-icon>
              </v-btn>
            </td>
          </tr>
        </tbody>
      </v-table>
    </section-card>

    <section-card :title="t('party.add')" icon="mdi-account-plus-outline">
      <empty-hint
        v-if="availableOptions.length === 0"
        :text="t('party.noAvailable')"
        icon="mdi-account-search-outline"
      >
      </empty-hint>
      <div v-else class="d-flex align-center" style="gap: 8px">
        <v-select
          v-model="selectedAddId"
          :items="availableOptions"
          :label="t('party.addPlaceholder')"
          hide-details
          class="flex-grow-1"
        ></v-select>
        <v-btn
          color="primary"
          variant="tonal"
          size="small"
          :disabled="selectedAddId == null"
          @click="addMember"
        >
          {{ t("common.add") }}
        </v-btn>
      </div>
    </section-card>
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
import { Alert } from "../js/AlertHelper.js";
import { readActorProfile } from "../js/profile/ActorProfile.js";
import { isPartyReady, requirePartyReady } from "../js/GameState.js";
import { gameDataWatcherMixin } from "../js/GameDataWatcher.js";
import { panelStateMixin } from "../js/PanelState.js";
import { t } from "../js/strings.js";
import {
  canRemovePartyMember,
  getAvailableActors,
  getMaxBattleMembers,
  getPartyRows,
  getSwapTargetIndex,
} from "../js/actor/party.js";
import { watchListMixin } from "../js/WatchListMixin.js";
import { actorFieldLabel } from "../js/watch/WatchSources.js";
import { defineComponent } from "../libs/vue.js";

type PartyRow = ReturnType<typeof getPartyRows>[number];
type AvailableActor = ReturnType<typeof getAvailableActors>[number];

export default defineComponent({
  name: "PartyPanel",

  mixins: [gameDataWatcherMixin, panelStateMixin, watchListMixin],

  components: {
    RefreshButton,
    PanelHeader,
    SectionCard,
    EmptyHint,
    ActorProfileDialog,
  },

  data() {
    return {
      partyRows: [] as PartyRow[],
      availableRows: [] as AvailableActor[],
      battleMemberCount: 0,
      selectedAddId: null as number | null,
      profileOpen: false,
      profile: null as any,
      partyWatchFields: ["hp", "mp", "level", "exp"] as string[],
    };
  },

  created() {
    this.initializeVariables();
  },

  deactivated() {
    this.profileOpen = false;
  },

  computed: {
    panelStateId() {
      return "party";
    },

    availableOptions() {
      return this.availableRows.map((actor: any) => ({
        title: actor.name,
        value: actor.id,
      }));
    },

    canRemoveMember() {
      return this.partyRows.length > 1;
    },
  },

  methods: {
    t,
    actorFieldLabel,

    isActorStatWatched(actorId: number, field: string): boolean {
      return this.isWatched("actor", actorId, { field });
    },

    togglePartyWatch(row: PartyRow, field: string) {
      if (!row || !field) {
        return;
      }

      this.toggleWatch("actor", row.id, { field });
    },

    rowWatched(row: PartyRow): boolean {
      return this.partyWatchFields.some((field: any) =>
        this.isActorStatWatched(row.id, field),
      );
    },

    getPanelStateSnapshot() {
      return {
        selectedAddId: this.selectedAddId,
      };
    },

    applyPanelState(state: any) {
      this.selectedAddId = state.selectedAddId ?? null;
    },

    openActorProfile(row: PartyRow) {
      if (!row) {
        return;
      }

      const profile = readActorProfile(row.id);

      if (!profile) {
        return;
      }

      this.profile = profile;
      this.profileOpen = true;
    },

    initializeVariables() {
      if (!isPartyReady()) {
        this.partyRows = [];
        this.availableRows = [];
        this.battleMemberCount = 0;
        return;
      }

      const dataActors = typeof $dataActors !== "undefined" ? $dataActors : [];
      const dataClasses =
        typeof $dataClasses !== "undefined" ? $dataClasses : [];

      this.partyRows = getPartyRows($gameParty, dataActors, dataClasses);
      this.availableRows = getAvailableActors($gameParty, dataActors);
      this.battleMemberCount = getMaxBattleMembers($gameParty);

      if (
        !this.availableRows.some((row: any) => row.id === this.selectedAddId)
      ) {
        this.selectedAddId = this.availableRows[0]?.id ?? null;
      }
    },

    moveMember(row: PartyRow, offset: number) {
      if (!requirePartyReady(t("features.modifyParty"))) return;

      const target = getSwapTargetIndex(
        this.partyRows.length,
        row.index,
        offset,
      );

      if (target === null) {
        return;
      }

      if (typeof $gameParty.swapOrder !== "function") {
        Alert.warn(t("party.reorderUnsupported"));
        return;
      }

      $gameParty.swapOrder(row.index, target);
      this.initializeVariables();
    },

    removeMember(row: PartyRow) {
      if (!requirePartyReady(t("features.modifyParty"))) return;

      if (!canRemovePartyMember($gameParty)) {
        Alert.warn(t("party.lastMember"));
        return;
      }

      $gameParty.removeActor(row.id);
      Alert.success(t("party.removed", { name: row.name }));
      this.initializeVariables();
    },

    addMember() {
      if (!requirePartyReady(t("features.modifyParty"))) return;

      const actorId = Number(this.selectedAddId) || 0;
      if (actorId <= 0) {
        return;
      }

      const dataActors = typeof $dataActors !== "undefined" ? $dataActors : [];
      const actor = dataActors[actorId];
      $gameParty.addActor(actorId);
      Alert.success(
        t("party.added", {
          name: actor?.name ? String(actor.name) : `#${actorId}`,
        }),
      );
      this.initializeVariables();
    },
  },
});
</script>
