// 侧栏导航定义。放在独立模块里，让主窗口、功能搜索和预览共用同一份
// 面板目录，避免新增面板时只改一处、搜索里找不到。
import { t } from "./strings.js";

export interface NavItem {
  id?: string;
  name: string;
  icon: string;
  component?: string;
  children?: NavItem[];
}

export function buildNavTreeItems(): NavItem[] {
  return [
    {
      name: t("nav.general"),
      icon: "mdi-hammer-screwdriver",
      component: "general-panel",
    },
    {
      name: t("nav.gameSystem"),
      icon: "mdi-chart-box-outline",
      component: "game-system-panel",
    },
    {
      name: t("nav.battle"),
      icon: "mdi-battery-70",
      component: "health-setting-panel",
    },
    {
      name: t("nav.stats"),
      icon: "mdi-sword-cross",
      component: "stats-setting-panel",
    },
    {
      name: t("nav.party"),
      icon: "mdi-account-group",
      component: "party-panel",
    },
    {
      name: t("nav.actors"),
      icon: "mdi-account-details-outline",
      component: "actor-setting-panel",
    },
    {
      id: "items",
      name: t("nav.items"),
      icon: "mdi-bag-personal-outline",
      children: [
        {
          name: t("nav.item"),
          icon: "mdi-flask-empty-plus",
          component: "item-setting-panel",
        },
        {
          name: t("nav.weapon"),
          icon: "mdi-sword",
          component: "weapon-setting-panel",
        },
        {
          name: t("nav.armor"),
          icon: "mdi-shield-plus",
          component: "armor-setting-panel",
        },
      ],
    },
    {
      name: t("nav.skill"),
      icon: "mdi-lightning-bolt",
      component: "skill-setting-panel",
    },
    {
      id: "database",
      name: t("nav.database"),
      icon: "mdi-database-outline",
      children: [
        {
          name: t("nav.enemyDatabase"),
          icon: "mdi-skull-outline",
          component: "enemy-database-panel",
        },
        {
          name: t("nav.troopDatabase"),
          icon: "mdi-sword-cross",
          component: "troop-panel",
        },
        {
          name: t("nav.skillDatabase"),
          icon: "mdi-auto-fix",
          component: "skill-database-panel",
        },
        {
          name: t("nav.classDatabase"),
          icon: "mdi-school",
          component: "class-database-panel",
        },
      ],
    },
    {
      name: t("nav.variable"),
      icon: "mdi-variable",
      component: "variable-setting-panel",
    },
    {
      name: t("nav.globalVariable"),
      icon: "mdi-file-tree",
      component: "global-variable-panel",
    },
    {
      name: t("nav.switch"),
      icon: "mdi-toggle-switch",
      component: "switch-setting-panel",
    },
    {
      id: "saves",
      name: t("nav.saves"),
      icon: "mdi-content-save-outline",
      children: [
        {
          name: t("nav.saveLocation"),
          icon: "mdi-map-marker-plus",
          component: "save-recall-panel",
        },
        {
          name: t("nav.saveSlots"),
          icon: "mdi-content-save-all",
          component: "save-slot-panel",
        },
        {
          name: t("nav.saveBackup"),
          icon: "mdi-backup-restore",
          component: "save-backup-panel",
        },
      ],
    },
    {
      name: t("nav.teleport"),
      icon: "mdi-run-fast",
      component: "teleport-panel",
    },
    {
      name: t("nav.mapEvent"),
      icon: "mdi-map-search",
      component: "map-event-panel",
    },
    {
      name: t("nav.snapshots"),
      icon: "mdi-camera-outline",
      component: "snapshot-panel",
    },
    {
      name: t("nav.messageLog"),
      icon: "mdi-message-text-outline",
      component: "message-log-panel",
    },
    {
      name: t("nav.eventAnalyzer"),
      icon: "mdi-transit-connection-variant",
      component: "event-analyzer-panel",
    },
    {
      name: t("nav.watch"),
      icon: "mdi-eye-outline",
      component: "watcher-panel",
    },
    {
      name: t("nav.utility"),
      icon: "mdi-toolbox-outline",
      component: "utility-panel",
    },
    {
      id: "settings",
      name: t("nav.settings"),
      icon: "mdi-cog-outline",
      children: [
        {
          name: t("nav.gameOptions"),
          icon: "mdi-tune",
          component: "game-options-panel",
        },
        {
          name: t("nav.appearance"),
          icon: "mdi-palette-outline",
          component: "appearance-panel",
        },
        {
          name: t("nav.shortcut"),
          icon: "mdi-keyboard-outline",
          component: "shortcut-panel",
        },
        {
          name: t("nav.about"),
          icon: "mdi-information-outline",
          component: "about-panel",
        },
      ],
    },
  ];
}
