// 面板注册表：导航、动态组件映射和功能搜索共用的唯一来源。
//
// 之前新增面板要同时改 nav-items.ts（名称 / 图标 / key）、CheatModal.vue
// （async import 映射）和 FeatureCatalog.ts（搜索入口）；漏掉任何一处都会
// 出现「面板能打开但导航没有」或「导航有但点击空白」。这里把面板元数据
// 收口到一处，nav-items.ts 只负责把注册表转成 NavItem。
//
// 面板组件本身仍然用动态 import：注册表在模块顶层只保存 loader 函数，
// 不会把全部面板解析进首屏模块图。
import type { TranslationKey } from "./strings.js";

export interface PanelDefinition {
  // 导航 / 面板状态 / 打开面板时使用的稳定 key（也是 panel-state.json 的 id）。
  key: string;
  // 在 CheatModal 里注册的组件名；多个 key 可以共享同一个组件。
  component: string;
  // 首次打开面板时才执行的动态 import。
  loader: () => Promise<any>;
  labelKey: TranslationKey;
  icon: string;
  // 默认 props，可被 openCheatModal(component, props) 覆盖。
  props?: Record<string, unknown>;
  // 强制 props，调用方无法覆盖（例如数据库编辑器的 kind）。
  fixedProps?: Record<string, unknown>;
}

export interface PanelNavGroup {
  id: string;
  labelKey: TranslationKey;
  icon: string;
  // 组内面板按数组顺序显示。
  children: string[];
}

export type PanelNavNode = { panel: string } | PanelNavGroup;

// 所有面板的元数据。顺序不重要，导航顺序由 PANEL_NAV_TREE 决定。
export const PANEL_DEFINITIONS: readonly PanelDefinition[] = [
  {
    key: "general-panel",
    component: "GeneralPanel",
    loader: () => import("../panels/GeneralPanel.vue"),
    labelKey: "nav.general",
    icon: "mdi-hammer-screwdriver",
  },
  {
    key: "game-system-panel",
    component: "GameSystemPanel",
    loader: () => import("../panels/GameSystemPanel.vue"),
    labelKey: "nav.gameSystem",
    icon: "mdi-chart-box-outline",
  },
  {
    key: "health-setting-panel",
    component: "HealthSettingPanel",
    loader: () => import("../panels/HealthSettingPanel.vue"),
    labelKey: "nav.battle",
    icon: "mdi-battery-70",
  },
  {
    key: "stats-setting-panel",
    component: "StatsSettingPanel",
    loader: () => import("../panels/StatsSettingPanel.vue"),
    labelKey: "nav.stats",
    icon: "mdi-sword-cross",
  },
  {
    key: "party-panel",
    component: "PartyPanel",
    loader: () => import("../panels/PartyPanel.vue"),
    labelKey: "nav.party",
    icon: "mdi-account-group",
  },
  {
    key: "actor-setting-panel",
    component: "StatsSettingPanel",
    loader: () => import("../panels/StatsSettingPanel.vue"),
    labelKey: "nav.actors",
    icon: "mdi-account-details-outline",
    props: { scope: "all" },
  },
  {
    key: "item-setting-panel",
    component: "ItemSettingPanel",
    loader: () => import("../panels/ItemSettingPanel.js"),
    labelKey: "nav.item",
    icon: "mdi-flask-empty-plus",
  },
  {
    key: "weapon-setting-panel",
    component: "WeaponSettingPanel",
    loader: () => import("../panels/WeaponSettingPanel.js"),
    labelKey: "nav.weapon",
    icon: "mdi-sword",
  },
  {
    key: "armor-setting-panel",
    component: "ArmorSettingPanel",
    loader: () => import("../panels/ArmorSettingPanel.js"),
    labelKey: "nav.armor",
    icon: "mdi-shield-plus",
  },
  {
    key: "skill-setting-panel",
    component: "SkillSettingPanel",
    loader: () => import("../panels/SkillSettingPanel.vue"),
    labelKey: "nav.skill",
    icon: "mdi-lightning-bolt",
  },
  {
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.enemyDatabase",
    icon: "mdi-skull-outline",
    fixedProps: { kind: "enemy" },
  },
  {
    key: "troop-panel",
    component: "TroopPanel",
    loader: () => import("../panels/TroopPanel.vue"),
    labelKey: "nav.troopDatabase",
    icon: "mdi-sword-cross",
  },
  {
    key: "item-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.itemDatabase",
    icon: "mdi-flask-empty-plus",
    fixedProps: { kind: "item" },
  },
  {
    key: "weapon-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.weaponDatabase",
    icon: "mdi-sword",
    fixedProps: { kind: "weapon" },
  },
  {
    key: "armor-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.armorDatabase",
    icon: "mdi-shield-plus",
    fixedProps: { kind: "armor" },
  },
  {
    key: "skill-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.skillDatabase",
    icon: "mdi-auto-fix",
    fixedProps: { kind: "skill" },
  },
  {
    key: "class-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.classDatabase",
    icon: "mdi-school",
    fixedProps: { kind: "class" },
  },
  {
    key: "state-database-panel",
    component: "DatabaseEditorPanel",
    loader: () => import("../panels/DatabaseEditorPanel.vue"),
    labelKey: "nav.stateDatabase",
    icon: "mdi-alert-circle-outline",
    fixedProps: { kind: "state" },
  },
  {
    key: "variable-setting-panel",
    component: "VariableSettingPanel",
    loader: () => import("../panels/VariableSettingPanel.vue"),
    labelKey: "nav.variable",
    icon: "mdi-variable",
  },
  {
    key: "global-variable-panel",
    component: "GlobalVariablePanel",
    loader: () => import("../panels/GlobalVariablePanel.vue"),
    labelKey: "nav.globalVariable",
    icon: "mdi-file-tree",
  },
  {
    key: "switch-setting-panel",
    component: "SwitchSettingPanel",
    loader: () => import("../panels/SwitchSettingPanel.vue"),
    labelKey: "nav.switch",
    icon: "mdi-toggle-switch",
  },
  {
    key: "save-recall-panel",
    component: "SaveRecallPanel",
    loader: () => import("../panels/SaveRecallPanel.vue"),
    labelKey: "nav.saveLocation",
    icon: "mdi-map-marker-plus",
  },
  {
    key: "save-slot-panel",
    component: "SaveSlotPanel",
    loader: () => import("../panels/SaveSlotPanel.vue"),
    labelKey: "nav.saveSlots",
    icon: "mdi-content-save-all",
  },
  {
    key: "save-backup-panel",
    component: "SaveBackupPanel",
    loader: () => import("../panels/SaveBackupPanel.vue"),
    labelKey: "nav.saveBackup",
    icon: "mdi-backup-restore",
  },
  {
    key: "teleport-panel",
    component: "TeleportPanel",
    loader: () => import("../panels/TeleportPanel.vue"),
    labelKey: "nav.teleport",
    icon: "mdi-run-fast",
  },
  {
    key: "map-event-panel",
    component: "MapEventPanel",
    loader: () => import("../panels/MapEventPanel.vue"),
    labelKey: "nav.mapEvent",
    icon: "mdi-map-search",
  },
  {
    key: "snapshot-panel",
    component: "SnapshotPanel",
    loader: () => import("../panels/SnapshotPanel.vue"),
    labelKey: "nav.snapshots",
    icon: "mdi-camera-outline",
  },
  {
    key: "message-log-panel",
    component: "MessageLogPanel",
    loader: () => import("../panels/MessageLogPanel.vue"),
    labelKey: "nav.messageLog",
    icon: "mdi-message-text-outline",
  },
  {
    key: "event-analyzer-panel",
    component: "EventAnalyzerPanel",
    loader: () => import("../panels/EventAnalyzerPanel.vue"),
    labelKey: "nav.eventAnalyzer",
    icon: "mdi-transit-connection-variant",
  },
  {
    key: "watcher-panel",
    component: "WatcherPanel",
    loader: () => import("../panels/WatcherPanel.vue"),
    labelKey: "nav.watch",
    icon: "mdi-eye-outline",
  },
  {
    key: "utility-panel",
    component: "UtilityPanel",
    loader: () => import("../panels/UtilityPanel.vue"),
    labelKey: "nav.utility",
    icon: "mdi-toolbox-outline",
  },
  {
    key: "game-options-panel",
    component: "GameOptionsPanel",
    loader: () => import("../panels/GameOptionsPanel.vue"),
    labelKey: "nav.gameOptions",
    icon: "mdi-tune",
  },
  {
    key: "appearance-panel",
    component: "AppearancePanel",
    loader: () => import("../panels/AppearancePanel.vue"),
    labelKey: "nav.appearance",
    icon: "mdi-palette-outline",
  },
  {
    key: "shortcut-panel",
    component: "ShortcutPanel",
    loader: () => import("../panels/ShortcutPanel.vue"),
    labelKey: "nav.shortcut",
    icon: "mdi-keyboard-outline",
  },
  {
    key: "about-panel",
    component: "AboutPanel",
    loader: () => import("../panels/AboutPanel.vue"),
    labelKey: "nav.about",
    icon: "mdi-information-outline",
  },
];

const DEFINITIONS_BY_KEY = new Map(
  PANEL_DEFINITIONS.map((definition) => [definition.key, definition]),
);

export function getPanelDefinition(key: string): PanelDefinition | undefined {
  return DEFINITIONS_BY_KEY.get(key);
}

export function isPanelKey(key: string): boolean {
  return DEFINITIONS_BY_KEY.has(key);
}

// 导航树只保存分组结构和面板 key；名称 / 图标从面板定义读取，避免重复。
// 面板 key 必须且只能出现在一个分组里（单测会校验）。
export const PANEL_NAV_TREE: readonly PanelNavNode[] = [
  { panel: "general-panel" },
  { panel: "game-system-panel" },
  { panel: "health-setting-panel" },
  { panel: "stats-setting-panel" },
  { panel: "party-panel" },
  { panel: "actor-setting-panel" },
  {
    id: "items",
    labelKey: "nav.items",
    icon: "mdi-bag-personal-outline",
    children: [
      "item-setting-panel",
      "weapon-setting-panel",
      "armor-setting-panel",
    ],
  },
  { panel: "skill-setting-panel" },
  {
    id: "database",
    labelKey: "nav.database",
    icon: "mdi-database-outline",
    children: [
      "enemy-database-panel",
      "troop-panel",
      "item-database-panel",
      "weapon-database-panel",
      "armor-database-panel",
      "skill-database-panel",
      "class-database-panel",
      "state-database-panel",
    ],
  },
  { panel: "variable-setting-panel" },
  { panel: "global-variable-panel" },
  { panel: "switch-setting-panel" },
  {
    id: "saves",
    labelKey: "nav.saves",
    icon: "mdi-content-save-outline",
    children: ["save-recall-panel", "save-slot-panel", "save-backup-panel"],
  },
  { panel: "teleport-panel" },
  { panel: "map-event-panel" },
  { panel: "snapshot-panel" },
  { panel: "message-log-panel" },
  { panel: "event-analyzer-panel" },
  { panel: "watcher-panel" },
  { panel: "utility-panel" },
  {
    id: "settings",
    labelKey: "nav.settings",
    icon: "mdi-cog-outline",
    children: [
      "game-options-panel",
      "appearance-panel",
      "shortcut-panel",
      "about-panel",
    ],
  },
];
