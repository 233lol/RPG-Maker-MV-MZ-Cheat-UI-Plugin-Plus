<template>
  <v-card class="panel-root ma-0 pa-0" flat>
    <panel-header :title="t('watch.title')" icon="mdi-eye-outline">
      <template #actions>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('watch.refresh')"
          :aria-label="t('watch.refresh')"
          @click="refresh"
        >
          <v-icon size="small">mdi-refresh</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          color="error"
          :title="t('watch.clear')"
          :aria-label="t('watch.clear')"
          :disabled="rows.length === 0"
          @click="clearAll"
        >
          <v-icon size="small">mdi-delete-outline</v-icon>
        </v-btn>
      </template>
    </panel-header>

    <section-card :title="t('watch.add')" icon="mdi-plus-circle-outline">
      <div class="d-flex flex-wrap align-center ga-2">
        <v-select
          v-model="typeToAdd"
          :items="typeOptions"
          item-title="title"
          item-value="value"
          :label="t('watch.type')"
          hide-details
          style="max-width: 150px"
        >
        </v-select>
        <v-text-field
          v-model="idToAdd"
          type="number"
          min="1"
          :label="t('watch.id')"
          hide-details
          style="max-width: 130px"
          @keydown.stop
          @keydown.enter="addWatch"
        >
        </v-text-field>
        <v-btn
          color="primary"
          variant="tonal"
          size="small"
          :disabled="!addCandidate"
          @click="addWatch"
        >
          {{ t("watch.add") }}
        </v-btn>
        <span class="text-caption text-medium-emphasis">{{
          addCandidateName
        }}</span>
      </div>
    </section-card>

    <section-card :title="t('watch.overlayTitle')" icon="mdi-eye-plus-outline">
      <div class="d-flex flex-wrap align-center ga-3">
        <v-checkbox
          v-model="overlay.enabled"
          :label="t('watch.overlayEnabled')"
          density="compact"
          hide-details
          @update:model-value="onOverlayChange('enabled', $event)"
        ></v-checkbox>
        <v-slider
          v-model.number="overlay.opacity"
          :min="0.2"
          :max="1"
          :step="0.05"
          :label="t('watch.overlayOpacity')"
          density="compact"
          hide-details
          style="max-width: 200px"
          @end="onOverlayChange('opacity', overlay.opacity)"
        ></v-slider>
        <span class="text-caption text-medium-emphasis">{{
          t("watch.overlayHint")
        }}</span>
      </div>
    </section-card>

    <v-data-table
      v-if="rows.length > 0"
      density="compact"
      :headers="headers"
      :items="rows"
      item-value="key"
      :items-per-page="20"
    >
      <template #item.type="{ item }">
        <v-chip size="x-small" variant="tonal">
          {{ typeLabel(item.type) }}
        </v-chip>
      </template>
      <template #item.value="{ item }">
        <v-switch
          v-if="item.type === 'switch'"
          v-model="item.value"
          density="compact"
          hide-details
          @update:model-value="onValueChange(item, $event)"
        >
        </v-switch>
        <v-text-field
          v-else
          v-model="item.value"
          hide-details
          class="inline-field"
          style="max-width: 160px"
          @keydown.stop
          @change="onValueChange(item, item.value)"
        >
        </v-text-field>
      </template>
      <template #item.remove="{ item }">
        <v-btn
          icon
          size="x-small"
          variant="text"
          :title="t('watch.remove')"
          :aria-label="t('watch.remove')"
          @click="removeWatch(item)"
        >
          <v-icon size="small">mdi-close</v-icon>
        </v-btn>
      </template>
    </v-data-table>
    <empty-hint
      v-else
      :text="t('watch.empty')"
      icon="mdi-eye-off-outline"
    ></empty-hint>
  </v-card>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import PanelHeader from "../components/PanelHeader.vue";
import SectionCard from "../components/SectionCard.vue";
import EmptyHint from "../components/EmptyHint.vue";
import { t } from "../js/strings.js";
import {
  WatchService,
  readWatchRows,
  resolveGameWindow,
  subscribeWatchOverlay,
} from "../js/WatchService.js";

export default defineComponent({
  name: "WatcherPanel",

  components: { EmptyHint, PanelHeader, SectionCard },

  data() {
    return {
      rows: [] as any[],
      typeToAdd: "switch",
      idToAdd: "",
      timer: null as ReturnType<typeof setInterval> | null,
      overlay: WatchService.readOverlaySettings(),
      unsubscribeOverlay: null as (() => void) | null,
    };
  },

  computed: {
    headers() {
      return [
        { title: t("watch.name"), key: "name" },
        { title: t("watch.type"), key: "type", width: 90 },
        { title: t("watch.value"), key: "value" },
        { title: "", key: "remove", sortable: false, width: 44 },
      ];
    },

    typeOptions() {
      return [
        { title: t("watch.typeSwitch"), value: "switch" },
        { title: t("watch.typeVariable"), value: "variable" },
      ];
    },

    addCandidate() {
      const id = Number(this.idToAdd);
      return Number.isInteger(id) && id > 0;
    },

    addCandidateName() {
      if (!this.addCandidate) {
        return "";
      }

      const game = resolveGameWindow();
      const id = Number(this.idToAdd);

      if (!game || !game.$dataSystem) {
        return "";
      }

      const table =
        this.typeToAdd === "variable"
          ? game.$dataSystem.variables
          : game.$dataSystem.switches;

      return (table && table[id]) || "";
    },
  },

  created() {
    this.refresh();
    this.unsubscribeOverlay = subscribeWatchOverlay((settings) => {
      this.overlay = settings;
    });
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

    if (this.unsubscribeOverlay) {
      this.unsubscribeOverlay();
      this.unsubscribeOverlay = null;
    }
  },

  methods: {
    t,

    startTimer() {
      if (this.timer) {
        return;
      }

      this.timer = setInterval(() => this.refresh(), 500);
    },

    stopTimer() {
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
    },

    refresh() {
      this.rows = readWatchRows(resolveGameWindow());
    },

    onOverlayChange(key: "enabled" | "opacity", value: any) {
      this.overlay = WatchService.writeOverlaySettings({ [key]: value });
    },

    typeLabel(type: string) {
      return type === "variable"
        ? t("watch.typeVariable")
        : t("watch.typeSwitch");
    },

    addWatch() {
      if (!this.addCandidate) {
        return;
      }

      if (!WatchService.has(this.typeToAdd, Number(this.idToAdd))) {
        WatchService.toggle(this.typeToAdd, Number(this.idToAdd));
      }

      this.idToAdd = "";
      this.refresh();
    },

    removeWatch(item: any) {
      WatchService.remove(item.type, item.id);
      this.refresh();
    },

    clearAll() {
      WatchService.clear();
      this.refresh();
    },

    onValueChange(item: any, value: any) {
      const game = resolveGameWindow();

      if (!game) {
        return;
      }

      try {
        if (item.type === "variable") {
          const current = game.$gameVariables.value(item.id);
          const number = Number(value);

          game.$gameVariables.setValue(
            item.id,
            typeof current === "number" && Number.isFinite(number)
              ? number
              : value,
          );
        } else {
          game.$gameSwitches.setValue(item.id, !!value);
        }
      } catch (error: any) {
        // 游戏数据未就绪时保持显示值
      }

      this.refresh();
    },
  },
});
</script>
