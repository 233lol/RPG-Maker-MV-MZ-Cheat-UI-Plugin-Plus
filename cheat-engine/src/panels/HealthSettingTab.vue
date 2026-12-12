<template>
  <div>
    <v-data-table
      v-if="tableHeaders"
      density="compact"
      :no-data-text="t('common.noData')"
      :headers="tableHeaders"
      :items="editingItems"
      hide-default-footer
    >
      <template #item.name="{ item }">
        <span class="text-body-small">{{ item.name }}</span>
      </template>
      <template #item.hp="{ item }">
        <div
          class="d-flex align-center"
          style="gap: 2px; white-space: nowrap"
          :class="{ 'cheat-watch-highlight': isFocused(item, 'hp') }"
        >
          <v-text-field
            class="inline-field"
            style="width: 70px; flex: none"
            hide-details
            v-model="item.hp.hp"
            @change.stop="onDataChange"
            @focus="$event.target.select()"
            @keydown.stop
          >
          </v-text-field>
          <span class="text-body-small" style="flex: none"
            >/ {{ item.hp.mhp }}</span
          >
          <watch-toggle-button
            v-if="item.actorId"
            :watched="isActorStatWatched(item.actorId, 'hp')"
            @toggle="toggleActorStat(item.actorId, 'hp')"
          />
        </div>
      </template>
      <template #item.mp="{ item }">
        <div
          class="d-flex align-center"
          style="gap: 2px; white-space: nowrap"
          :class="{ 'cheat-watch-highlight': isFocused(item, 'mp') }"
        >
          <v-text-field
            class="inline-field"
            style="width: 70px; flex: none"
            hide-details
            v-model="item.mp.mp"
            @change.stop="onDataChange"
            @focus="$event.target.select()"
            @keydown.stop
          >
          </v-text-field>
          <span class="text-body-small" style="flex: none"
            >/ {{ item.mp.mmp }}</span
          >
          <watch-toggle-button
            v-if="item.actorId"
            :watched="isActorStatWatched(item.actorId, 'mp')"
            @toggle="toggleActorStat(item.actorId, 'mp')"
          />
        </div>
      </template>
      <template #item.tp="{ item }">
        <div
          class="d-flex align-center"
          style="gap: 2px; white-space: nowrap"
          :class="{ 'cheat-watch-highlight': isFocused(item, 'tp') }"
        >
          <v-text-field
            class="inline-field"
            style="width: 70px; flex: none"
            hide-details
            v-model="item.tp.tp"
            @change.stop="onDataChange"
            @focus="$event.target.select()"
            @keydown.stop
          >
          </v-text-field>
          <span class="text-body-small" style="flex: none"
            >/ {{ item.tp.maxTp }}</span
          >
          <watch-toggle-button
            v-if="item.actorId"
            :watched="isActorStatWatched(item.actorId, 'tp')"
            @toggle="toggleActorStat(item.actorId, 'tp')"
          />
        </div>
      </template>
    </v-data-table>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw } from "../libs/vue.js";
import WatchToggleButton from "../components/WatchToggleButton.vue";
import { t } from "../js/strings.js";
import { watchListMixin } from "../js/WatchListMixin.js";

export default defineComponent({
  name: "HealthSettingTab",

  mixins: [watchListMixin],

  components: { WatchToggleButton },

  data() {
    return {
      editingItems: [] as any[],
    };
  },

  computed: {
    tableHeaders() {
      return [
        {
          title: t("battle.memberName"),
          key: "name",
        },
        {
          title: "HP",
          key: "hp",
        },
        {
          title: "MP",
          key: "mp",
        },
        {
          title: "TP",
          key: "tp",
        },
      ];
    },
  },

  props: {
    items: {
      type: Array,
      default: () => [],
    },
    focusActorId: {
      type: Number,
      default: 0,
    },
    focusStat: {
      type: String,
      default: "",
    },
  },

  watch: {
    items: {
      immediate: true,
      handler() {
        this.editingItems = this.items.map((member) => {
          const maxTp =
            typeof member.maxTp === "function"
              ? Number(member.maxTp())
              : Number(member.maxTp);

          return {
            _member: markRaw(member),
            actorId:
              typeof member.actorId === "function"
                ? Number(member.actorId()) || 0
                : Number(member._actorId) || 0,
            name: member.name(),
            hp: {
              hp: Number(member.hp),
              mhp: Number(member.mhp),
            },
            mp: {
              mp: Number(member.mp),
              mmp: Number(member.mmp),
            },
            tp: {
              tp: Number(member.tp) || 0,
              maxTp: Number.isFinite(maxTp) && maxTp > 0 ? maxTp : 0,
            },
          };
        });
      },
    },
  },

  methods: {
    t,

    isFocused(item: any, field: string): boolean {
      return (
        item &&
        Number(item.actorId) === Number(this.focusActorId) &&
        this.focusStat === field
      );
    },

    isActorStatWatched(actorId: number, field: string): boolean {
      return this.isWatched("actor", actorId, { field });
    },

    toggleActorStat(actorId: number, field: string) {
      if (!actorId || !field) {
        return;
      }

      this.toggleWatch("actor", actorId, { field });
    },

    onDataChange() {
      if (!Array.isArray(this.editingItems)) return;
      this.$emit("change", this.editingItems);
    },
  },
});
</script>
