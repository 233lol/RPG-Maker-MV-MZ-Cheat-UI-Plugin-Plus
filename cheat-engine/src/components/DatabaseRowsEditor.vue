<template>
  <div class="database-rows" :class="'database-rows--' + type">
    <div v-if="!rows.length" class="text-body-small text-medium-emphasis pa-2">
      {{ t("databaseEditor.noRows") }}
    </div>

    <div v-for="(row, index) in rows" :key="index" class="database-row">
      <div class="database-row__head">
        <span class="database-row__index">{{
          t("databaseEditor.rowNumber", { index: index + 1 })
        }}</span>
        <v-spacer></v-spacer>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :disabled="index === 0"
          :title="t('databaseEditor.moveUp')"
          :aria-label="t('databaseEditor.moveUp')"
          @click="moveRow(index, -1)"
        >
          <v-icon size="small">mdi-arrow-up</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          :disabled="index === rows.length - 1"
          :title="t('databaseEditor.moveDown')"
          :aria-label="t('databaseEditor.moveDown')"
          @click="moveRow(index, 1)"
        >
          <v-icon size="small">mdi-arrow-down</v-icon>
        </v-btn>
        <v-btn
          icon
          size="x-small"
          variant="text"
          color="error"
          :title="t('databaseEditor.removeRow')"
          :aria-label="t('databaseEditor.removeRow')"
          @click="removeRow(index)"
        >
          <v-icon size="small">mdi-trash-can-outline</v-icon>
        </v-btn>
      </div>

      <v-row v-if="type === 'actions'" dense>
        <v-col cols="12" sm="6">
          <v-select
            v-model="row.skillId"
            :items="skillOptions"
            :label="t('databaseEditor.actionSkill')"
            hide-details
            @update:model-value="sync"
          ></v-select>
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="row.rating"
            type="number"
            :min="1"
            :max="9"
            :label="t('databaseEditor.rating')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-model="row.conditionType"
            :items="conditionItems"
            :label="t('databaseEditor.conditionLabel')"
            hide-details
            @update:model-value="onConditionTypeChange(row, $event)"
          ></v-select>
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-if="actionParamOptions(row).length"
            v-model="row.conditionParam1"
            :items="actionParamOptions(row)"
            :label="t('databaseEditor.conditionParam1')"
            hide-details
            @update:model-value="sync"
          ></v-select>
          <v-text-field
            v-else
            v-model.number="row.conditionParam1"
            type="number"
            step="any"
            :label="t('databaseEditor.conditionParam1')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="row.conditionParam2"
            type="number"
            step="any"
            :label="t('databaseEditor.conditionParam2')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
      </v-row>

      <v-row v-else-if="type === 'effects'" dense>
        <v-col cols="12" sm="6">
          <v-select
            v-model="row.code"
            :items="effectCodeItems"
            :label="t('databaseEditor.effectCode')"
            hide-details
            @update:model-value="onEffectCodeChange(row, $event)"
          ></v-select>
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-if="effectParamOptions(row).length"
            v-model="row.dataId"
            :items="effectParamOptions(row)"
            :label="t('databaseEditor.effectData')"
            hide-details
            @update:model-value="sync"
          ></v-select>
          <v-text-field
            v-else
            v-model.number="row.dataId"
            type="number"
            :label="t('databaseEditor.effectData')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="row.value1"
            type="number"
            step="any"
            :label="t('databaseEditor.value1')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="row.value2"
            type="number"
            step="any"
            :label="t('databaseEditor.value2')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
      </v-row>

      <v-row v-else-if="type === 'traits'" dense>
        <v-col cols="12" sm="6">
          <v-select
            v-model="row.code"
            :items="traitCodeItems"
            :label="t('databaseEditor.traitCode')"
            hide-details
            @update:model-value="onTraitCodeChange(row, $event)"
          ></v-select>
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-if="traitParamOptions(row).length"
            v-model="row.dataId"
            :items="traitParamOptions(row)"
            :label="t('databaseEditor.traitData')"
            hide-details
            @update:model-value="sync"
          ></v-select>
          <v-text-field
            v-else
            v-model.number="row.dataId"
            type="number"
            :label="t('databaseEditor.traitData')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="row.value"
            type="number"
            step="any"
            :label="t('databaseEditor.traitValue')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
      </v-row>

      <v-row v-else-if="type === 'learnings'" dense>
        <v-col cols="12" sm="6">
          <v-text-field
            v-model.number="row.level"
            type="number"
            :min="1"
            :max="1000"
            :label="t('databaseEditor.learningLevel')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="6">
          <v-select
            v-model="row.skillId"
            :items="skillOptions"
            :label="t('databaseEditor.learningSkill')"
            hide-details
            @update:model-value="sync"
          ></v-select>
        </v-col>
      </v-row>

      <v-row v-else-if="type === 'dropItems'" dense>
        <v-col cols="12" sm="4">
          <v-select
            v-model="row.kind"
            :items="dropKindItems"
            :label="t('databaseEditor.dropKindLabel')"
            hide-details
            @update:model-value="onDropKindChange(row, $event)"
          ></v-select>
        </v-col>
        <v-col cols="12" sm="5">
          <v-select
            v-if="dropOptions(row).length"
            v-model="row.dataId"
            :items="dropOptions(row)"
            :label="t('databaseEditor.dropItem')"
            hide-details
            @update:model-value="sync"
          ></v-select>
          <v-text-field
            v-else
            v-model.number="row.dataId"
            type="number"
            :disabled="Number(row.kind) === 0"
            :label="t('databaseEditor.dropItem')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
        <v-col cols="12" sm="3">
          <v-text-field
            v-model.number="row.denominator"
            type="number"
            :min="1"
            :label="t('databaseEditor.denominator')"
            hide-details
            @change="sync"
            @keydown.stop
          ></v-text-field>
        </v-col>
      </v-row>
    </div>

    <v-btn
      size="small"
      variant="tonal"
      color="primary"
      prepend-icon="mdi-plus"
      class="mt-2"
      @click="addRow"
    >
      {{ t("databaseEditor.addRow") }}
    </v-btn>
  </div>
</template>

<script lang="ts">
import { defineComponent, toRaw } from "../libs/vue.js";
import { t } from "../js/strings.js";
import type { DatabaseReferences } from "../js/database/DatabaseEditorState.js";
import {
  actionConditionParamOptions,
  conditionOptions,
  dropDataOptions,
  dropKindOptions,
  effectCodeOptions,
  effectDataOptions,
  traitCodeOptions,
  traitDataOptions,
} from "../js/database/DatabaseEditorOptions.js";

function clone(value: any): any {
  return value === undefined ? [] : JSON.parse(JSON.stringify(value));
}

function firstId(rows: any[]): number {
  return rows && rows.length ? Number(rows[0].id) || 0 : 0;
}

interface DatabaseRowsEditorData {
  rows: any[];
  __lastEmitted?: any[];
  __optionCacheRefs?: any;
  __optionCache?: Map<string, any[]>;
}

export default defineComponent({
  name: "DatabaseRowsEditor",

  props: {
    modelValue: {
      type: Array,
      default: () => [],
    },
    type: {
      type: String,
      default: "traits",
    },
    references: {
      type: Object,
      default: () => ({}),
    },
  },

  emits: ["update:modelValue"],

  data(): DatabaseRowsEditorData {
    return {
      rows: [] as any[],
    };
  },

  computed: {
    refs(): DatabaseReferences {
      return (this.references || {}) as DatabaseReferences;
    },

    skillOptions() {
      return (this.refs.skills || []).map((row: any) => ({
        title: row.name,
        value: row.id,
      }));
    },

    conditionItems() {
      return conditionOptions();
    },

    effectCodeItems() {
      return effectCodeOptions();
    },

    traitCodeItems() {
      return traitCodeOptions();
    },

    dropKindItems() {
      return dropKindOptions();
    },
  },

  watch: {
    modelValue: {
      immediate: true,
      handler(value: any) {
        // sync() emit 出去的值被父组件通过 v-model 回传时会触发这个 watcher；
        // 本地 rows 已经是这份数据，不需要再整表 JSON 克隆一次。
        if (
          value &&
          this.__lastEmitted &&
          toRaw(value) === toRaw(this.__lastEmitted)
        ) {
          return;
        }

        this.rows = clone(value || []);
      },
    },
  },

  methods: {
    t,

    sync() {
      const next = clone(this.rows);
      this.__lastEmitted = next;
      this.$emit("update:modelValue", next);
    },

    cachedOptions(key: string, build: () => any[]): any[] {
      const refs = this.refs;

      if (this.__optionCacheRefs !== refs) {
        this.__optionCacheRefs = refs;
        this.__optionCache = new Map<string, any[]>();
      }

      const cache = this.__optionCache as Map<string, any[]>;

      if (cache.has(key)) {
        return cache.get(key) as any[];
      }

      const options = build();
      cache.set(key, options);
      return options;
    },

    addRow() {
      const references = this.refs;

      if (this.type === "actions") {
        this.rows.push({
          skillId: firstId(references.skills || []),
          rating: 5,
          conditionType: 0,
          conditionParam1: 0,
          conditionParam2: 0,
        });
      } else if (this.type === "effects") {
        this.rows.push({ code: 11, dataId: 0, value1: 1, value2: 0 });
      } else if (this.type === "traits") {
        this.rows.push({
          code: 11,
          dataId: firstId(references.elements || []),
          value: 1,
        });
      } else if (this.type === "learnings") {
        this.rows.push({
          level: 1,
          skillId: firstId(references.skills || []),
        });
      } else if (this.type === "dropItems") {
        this.rows.push({
          kind: 1,
          dataId: firstId(references.items || []),
          denominator: 1,
        });
      }

      this.sync();
    },

    removeRow(index: number) {
      this.rows.splice(index, 1);
      this.sync();
    },

    moveRow(index: number, offset: number) {
      const target = index + offset;

      if (target < 0 || target >= this.rows.length) {
        return;
      }

      const row = this.rows.splice(index, 1)[0];

      this.rows.splice(target, 0, row);
      this.sync();
    },

    traitParamOptions(row: any) {
      const code = Number(row.code);

      return this.cachedOptions(
        `trait:${code}`,
        () => traitDataOptions(code, this.refs) || [],
      );
    },

    effectParamOptions(row: any) {
      const code = Number(row.code);

      return this.cachedOptions(
        `effect:${code}`,
        () => effectDataOptions(code, this.refs) || [],
      );
    },

    actionParamOptions(row: any) {
      const type = Number(row.conditionType);

      return this.cachedOptions(
        `action:${type}`,
        () => actionConditionParamOptions(type, this.refs) || [],
      );
    },

    dropOptions(row: any) {
      const kind = Number(row.kind);

      return this.cachedOptions(
        `drop:${kind}`,
        () => dropDataOptions(kind, this.refs) || [],
      );
    },

    onTraitCodeChange(row: any, code: number) {
      row.code = Number(code);
      const options = this.traitParamOptions(row);

      if (options[0]) {
        row.dataId = options[0].value;
      }

      this.sync();
    },

    onEffectCodeChange(row: any, code: number) {
      row.code = Number(code);
      const options = this.effectParamOptions(row);

      row.dataId = options[0] ? options[0].value : 0;
      this.sync();
    },

    onConditionTypeChange(row: any, type: number) {
      row.conditionType = Number(type);
      const options = this.actionParamOptions(row);

      row.conditionParam1 = options.length ? options[0].value : 0;
      row.conditionParam2 = 0;
      this.sync();
    },

    onDropKindChange(row: any, kind: number) {
      row.kind = Number(kind);
      const options = this.dropOptions(row);

      row.dataId = options[0] ? options[0].value : 0;
      this.sync();
    },
  },
});
</script>
