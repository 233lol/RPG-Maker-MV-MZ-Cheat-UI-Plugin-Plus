import ItemTableTab from "./ItemTableTab.vue";
import { t } from "../js/strings.js";
import { h, markRaw } from "../libs/vue.js";
import { components } from "../libs/vuetify.js";
import type { TranslationKey } from "../js/strings.js";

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
        };
      },
    },
  };
}
