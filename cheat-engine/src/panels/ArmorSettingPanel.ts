import { createItemDatabasePanel } from "./ItemDatabasePanel.js";
import { defineComponent } from "../libs/vue.js";

export default defineComponent(
  createItemDatabasePanel({
    name: "ArmorSettingPanel",
    stateKey: "armor",
    getItems: () => $dataArmors,
    descTitleKey: "items.armorDesc",
    titleKey: "nav.armor",
    icon: "mdi-shield-plus",
  }),
);
