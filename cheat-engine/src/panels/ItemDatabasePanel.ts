import ItemTableTab from "./ItemTableTab.vue";
import { t } from "../js/strings.js";
import { h, markRaw } from "../libs/vue.js";
import { components } from "../libs/vuetify.js";
import type { TranslationKey } from "../js/strings.js";

const PARAM_LABELS = ["MHP", "MMP", "ATK", "DEF", "MAT", "MDF", "AGI", "LUK"];

const EFFECT_LABELS: Record<number, string> = {
  11: "HP",
  12: "MP",
  13: "TP",
  21: "State +",
  22: "State -",
  31: "Buff",
  32: "Buff",
  41: "Special",
  42: "Grow",
  43: "Learn",
};

function effectLabel(effect: any): string {
  const code = Number(effect && effect.code);
  const dataId = Number(effect && effect.dataId);
  const value1 = Number(effect && effect.value1);

  if (!EFFECT_LABELS[code]) {
    return "";
  }

  if (code === 21 || code === 22) {
    const state =
      typeof $dataStates !== "undefined" && $dataStates
        ? $dataStates[dataId]
        : null;

    return `${EFFECT_LABELS[code]} ${state?.name || "#" + dataId}`;
  }

  if (code === 11 || code === 12 || code === 13 || code === 31 || code === 32) {
    return `${EFFECT_LABELS[code]} ${value1 > 0 ? "+" : ""}${value1}`;
  }

  return EFFECT_LABELS[code] as string;
}

function formatEffects(item: any): string {
  if (!item || !Array.isArray(item.effects) || item.effects.length === 0) {
    return "";
  }

  const labels = item.effects
    .map(effectLabel)
    .filter((label: string) => !!label)
    .slice(0, 3);

  return labels.join(" · ");
}

function formatParams(item: any): string {
  if (!item || !Array.isArray(item.params)) {
    return "";
  }

  const parts: string[] = [];

  item.params.forEach((value: any, index: number) => {
    const number = Number(value);

    if (!Number.isFinite(number) || number === 0) {
      return;
    }

    parts.push(
      `${PARAM_LABELS[index] || "P" + index} ${number > 0 ? "+" : ""}${number}`,
    );
  });

  return parts.join(" · ");
}

/**
 * 物品 / 武器 / 防具三个面板结构完全一致，只有数据源和列名不同。
 * 用工厂生成组件，避免维护三份一模一样的 58 行文件。
 */
export function createItemDatabasePanel({
  name,
  stateKey,
  getItems,
  descTitleKey,
  titleKey,
  icon,
}: {
  name: string;
  stateKey: string;
  getItems: () => Array<unknown>;
  descTitleKey: TranslationKey;
  titleKey: TranslationKey;
  icon: string;
}) {
  return {
    name,

    components: { ItemTableTab },

    props: {
      initialItemId: {
        type: Number,
        default: 0,
      },
    },

    // 三个面板结构完全一致，模板用 render 函数描述，避免工厂再维护字符串模板。
    render(this: any) {
      return h(
        components.VCard,
        { class: "panel-root ma-0 pa-0", flat: true },
        {
          default: () =>
            h(ItemTableTab, {
              ref: "itemTable",
              stateKey: this.stateKey,
              panelTitle: this.panelTitle,
              panelIcon: this.panelIcon,
              items: this.items,
              headers: this.headers,
              asTableData: this.convertToTableData,
              searchableAttrs: ["name", "desc"],
              initialItemId: this.initialItemId,
            }),
        },
      );
    },

    data() {
      return {
        stateKey,
        panelIcon: icon,
        items: [] as Array<unknown>,
      };
    },

    computed: {
      panelTitle() {
        return t(titleKey);
      },

      headers() {
        return [
          {
            title: t("items.name"),
            key: "name",
          },
          {
            title: t(descTitleKey),
            key: "desc",
          },
          {
            title: t("items.price"),
            key: "price",
            align: "end",
          },
          {
            title: t("items.effects"),
            key: "effects",
            sortable: false,
          },
          {
            title: t("items.params"),
            key: "params",
            sortable: false,
          },
        ];
      },
    },

    created() {
      this.initializeVariables();
    },

    activated() {
      // ItemTableTab 是子组件，不会收到 keep-alive 的 deactivated；
      // 由父面板在切回时恢复它的锁定同步定时器。
      const table = this.$refs.itemTable;
      if (table && typeof table.startLockSync === "function") {
        table.startLockSync();
      }
      if (table && typeof table.resumeGameDataRefresh === "function") {
        table.resumeGameDataRefresh();
      }
    },

    deactivated() {
      const table = this.$refs.itemTable;
      if (table && typeof table.stopLockSync === "function") {
        table.stopLockSync();
      }
      if (table && typeof table.pauseGameDataRefresh === "function") {
        table.pauseGameDataRefresh();
      }
    },

    methods: {
      initializeVariables() {
        // markRaw：静态数据库只读展示，无需响应式，避免整张表被包进 deep Proxy
        this.items = markRaw(getItems() || []);
      },

      convertToTableData(item: any) {
        return {
          name: item.name,
          desc: item.description,
          price: Number(item.price) || 0,
          effects: formatEffects(item),
          params: formatParams(item),
        };
      },
    },
  };
}
