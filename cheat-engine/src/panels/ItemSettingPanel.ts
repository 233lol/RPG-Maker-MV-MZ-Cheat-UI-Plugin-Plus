import { createItemDatabasePanel } from "./ItemDatabasePanel.js";
import { defineComponent } from "../libs/vue.js";

export default defineComponent(
  createItemDatabasePanel({
    name: "ItemSettingPanel",
    stateKey: "item",
    getItems: () => $dataItems,
    descTitleKey: "items.itemDesc",
    titleKey: "nav.item",
    icon: "mdi-flask-empty-plus",
  }),
);
