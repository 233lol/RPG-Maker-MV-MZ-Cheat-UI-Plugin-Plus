<template>
  <v-tooltip
    location="top"
    :open-delay="180"
    :max-width="360"
    content-class="database-tooltip__content"
  >
    <template #activator="{ props }">
      <span v-bind="props" class="database-tooltip__target">
        <slot>{{ label }}</slot>
      </span>
    </template>
    <div class="database-tooltip">
      <div class="database-tooltip__title">{{ name }}</div>
      <div v-if="description" class="database-tooltip__desc">
        {{ description }}
      </div>
      <div v-for="row in rows" :key="row.label" class="database-tooltip__row">
        <span>{{ row.label }}</span>
        <span>{{ row.value }}</span>
      </div>
    </div>
  </v-tooltip>
</template>

<script lang="ts">
import { defineComponent } from "../libs/vue.js";
import { t } from "../js/strings.js";
import { databaseParamNames } from "../js/database/DatabaseDetails.js";

type TooltipKind = "state" | "enemy";

function readData(kind: TooltipKind, id: number): any {
  try {
    const list =
      kind === "state"
        ? typeof $dataStates !== "undefined"
          ? $dataStates
          : null
        : typeof $dataEnemies !== "undefined"
          ? $dataEnemies
          : null;

    return list && list[id] ? list[id] : null;
  } catch (error: any) {
    return null;
  }
}

export default defineComponent({
  name: "DatabaseTooltip",

  props: {
    kind: {
      type: String,
      default: "state",
    },
    recordId: {
      type: Number,
      default: 0,
    },
    label: {
      type: String,
      default: "",
    },
  },

  computed: {
    record() {
      return readData(this.kind === "enemy" ? "enemy" : "state", this.recordId);
    },

    name(): string {
      return String(this.record?.name || this.label || "");
    },

    description(): string {
      return String(this.record?.description || "");
    },

    rows(): Array<{ label: string; value: string }> {
      const record = this.record;

      if (!record) {
        return [];
      }

      if (this.kind === "enemy") {
        const names = databaseParamNames(
          typeof window !== "undefined" ? window : null,
        );
        const params = Array.isArray(record.params) ? record.params : [];
        const paramRows = params.map((value: any, index: number) => ({
          label: names[index] || `#${index + 1}`,
          value: String(Number(value) || 0),
        }));

        return [
          ...paramRows,
          {
            label: t("tooltip.exp"),
            value: String(Number(record.exp) || 0),
          },
          {
            label: t("tooltip.gold"),
            value: String(Number(record.gold) || 0),
          },
          {
            label: t("tooltip.actions"),
            value: String(
              Array.isArray(record.actions) ? record.actions.length : 0,
            ),
          },
          {
            label: t("tooltip.drops"),
            value: String(
              Array.isArray(record.dropItems) ? record.dropItems.length : 0,
            ),
          },
          {
            label: t("tooltip.traits"),
            value: String(
              Array.isArray(record.traits) ? record.traits.length : 0,
            ),
          },
        ];
      }

      return [
        {
          label: t("tooltip.priority"),
          value: String(Number(record.priority) || 0),
        },
        {
          label: t("tooltip.restriction"),
          value: String(Number(record.restriction) || 0),
        },
        {
          label: t("tooltip.traits"),
          value: String(
            Array.isArray(record.traits) ? record.traits.length : 0,
          ),
        },
      ];
    },
  },

  methods: {
    t,
  },
});
</script>
