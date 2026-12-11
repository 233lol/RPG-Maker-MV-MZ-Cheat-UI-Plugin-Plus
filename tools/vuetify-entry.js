// Vuetify vendor 入口：只打包界面实际用到的组件。
//
// 之前 `import * as components from "vuetify/components"` 会把全部 195 个
// 组件打进 bundle，即使模板里只出现其中几十个。这里显式列出 `<v-*>` 标签
// 对应的组件，让 esbuild 能 tree-shake；新增标签时记得同步补到这里
// （tests/unit/vuetify-components.test.mjs 会扫描源码校验）。
//
// 指令（v-ripple / v-click-outside 等）当前界面没有使用，所以 directives
// 保持空对象；需要时再按同样方式单独导入。
import { createVuetify, useTheme } from "vuetify";
import {
  VAlert,
  VAutocomplete,
  VBadge,
  VBtn,
  VBtnToggle,
  VCard,
  VCardActions,
  VCardItem,
  VCardText,
  VCardTitle,
  VCheckbox,
  VChip,
  VCol,
  VCombobox,
  VDataTable,
  VDialog,
  VDivider,
  VIcon,
  VList,
  VListGroup,
  VListItem,
  VListItemSubtitle,
  VListItemTitle,
  VMenu,
  VPagination,
  VRow,
  VSelect,
  VSheet,
  VSlider,
  VSnackbar,
  VSpacer,
  VSwitch,
  VTab,
  VTable,
  VTabs,
  VTextarea,
  VTextField,
  VTooltip,
  VWindow,
  VWindowItem,
  VApp,
  VMain,
} from "vuetify/components";
import { aliases, mdi } from "vuetify/iconsets/mdi";

const components = {
  VAlert,
  VAutocomplete,
  VBadge,
  VBtn,
  VBtnToggle,
  VCard,
  VCardActions,
  VCardItem,
  VCardText,
  VCardTitle,
  VCheckbox,
  VChip,
  VCol,
  VCombobox,
  VDataTable,
  VDialog,
  VDivider,
  VIcon,
  VList,
  VListGroup,
  VListItem,
  VListItemSubtitle,
  VListItemTitle,
  VMenu,
  VPagination,
  VRow,
  VSelect,
  VSheet,
  VSlider,
  VSnackbar,
  VSpacer,
  VSwitch,
  VTab,
  VTable,
  VTabs,
  VTextarea,
  VTextField,
  VTooltip,
  VWindow,
  VWindowItem,
  VApp,
  VMain,
};

const directives = {};

export { createVuetify, components, directives, aliases, mdi, useTheme };
