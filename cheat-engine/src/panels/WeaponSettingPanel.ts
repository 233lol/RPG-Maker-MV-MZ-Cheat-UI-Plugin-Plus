import { createItemDatabasePanel } from "./ItemDatabasePanel.js";
import { defineComponent } from "../libs/vue.js";

export default defineComponent(
  createItemDatabasePanel({
    name: "WeaponSettingPanel",
    stateKey: "weapon",
    getItems: () => $dataWeapons,
    descTitleKey: "items.weaponDesc",
    titleKey: "nav.weapon",
    icon: "mdi-sword",
  }),
);
