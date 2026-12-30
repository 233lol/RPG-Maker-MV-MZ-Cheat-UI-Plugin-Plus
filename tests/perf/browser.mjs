// 真实浏览器里的界面性能测试。
//
// 用无头 Chromium 打开 preview 页面，放大演示数据后真实点击导航 / 搜索框 /
// 分页 / 标签页 / 事件浏览器，测量从触发操作到面板挂载、布局完成以及下一帧
// 绘制的耗时。相比只测单次 JS 调用，这里覆盖 Vue / Vuetify 渲染、DOM 创建、
// 样式布局和真实事件分发，更接近玩家感知到的卡顿。

import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { formatMs, padDisplay, truncateDisplay } from "./format.mjs";

const DEFAULT_SAMPLES = 5;
const DEFAULT_BUDGET_SCALE = 1;
const DEFAULT_COLD_BUDGET_MS = 300;

const PANELS = [
  {
    id: "enemy-database-3000",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库（3000 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "item-database-3000",
    key: "item-database-panel",
    component: "DatabaseEditorPanel",
    title: "物品数据库（3000 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "weapon-database-1000",
    key: "weapon-database-panel",
    component: "DatabaseEditorPanel",
    title: "武器数据库（1000 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "armor-database-1000",
    key: "armor-database-panel",
    component: "DatabaseEditorPanel",
    title: "防具数据库（1000 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "skill-database-3000",
    key: "skill-database-panel",
    component: "DatabaseEditorPanel",
    title: "技能数据库（3000 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "class-database-300",
    key: "class-database-panel",
    component: "DatabaseEditorPanel",
    title: "职业数据库（300 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "state-database-500",
    key: "state-database-panel",
    component: "DatabaseEditorPanel",
    title: "状态数据库（500 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "item-setting-3000",
    key: "item-setting-panel",
    component: "ItemSettingPanel",
    title: "物品面板（3000 行）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "weapon-setting-1000",
    key: "weapon-setting-panel",
    component: "WeaponSettingPanel",
    title: "武器面板（1000 行）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "armor-setting-1000",
    key: "armor-setting-panel",
    component: "ArmorSettingPanel",
    title: "防具面板（1000 行）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "skill-setting-3000",
    key: "skill-setting-panel",
    component: "SkillSettingPanel",
    title: "技能面板（3000 行）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "troop-panel-1500",
    key: "troop-panel",
    component: "TroopPanel",
    title: "敌群面板（1500 敌群 / 500 事件）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "switch-setting-5000",
    key: "switch-setting-panel",
    component: "SwitchSettingPanel",
    title: "开关面板（5000 行）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "variable-setting-5000",
    key: "variable-setting-panel",
    component: "VariableSettingPanel",
    title: "变量面板（5000 行）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "teleport-panel-1000",
    key: "teleport-panel",
    component: "TeleportPanel",
    title: "传送面板（1000 张地图）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "save-recall-1500",
    key: "save-recall-panel",
    component: "SaveRecallPanel",
    title: "存档点面板（1500 个地点）",
    budgetMs: 120,
    maxDomNodes: 3000,
  },
  {
    id: "message-log-1500",
    key: "message-log-panel",
    component: "MessageLogPanel",
    title: "消息记录（1500 条）",
    budgetMs: 120,
    maxDomNodes: 2500,
  },
  {
    id: "map-event-500",
    key: "map-event-panel",
    component: "MapEventPanel",
    title: "地图事件（500 个事件）",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "event-analyzer-500",
    key: "event-analyzer-panel",
    component: "EventAnalyzerPanel",
    title: "事件分析器（500 个事件 / 1000 地图）",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "general-panel",
    key: "general-panel",
    component: "GeneralPanel",
    title: "通用面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "game-system-panel",
    key: "game-system-panel",
    component: "GameSystemPanel",
    title: "游戏系统面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "health-setting-panel",
    key: "health-setting-panel",
    component: "HealthSettingPanel",
    title: "战斗 / 生命面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "stats-setting-panel",
    key: "stats-setting-panel",
    component: "StatsSettingPanel",
    title: "属性面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "party-panel",
    key: "party-panel",
    component: "PartyPanel",
    title: "队伍面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "actor-setting-panel",
    key: "actor-setting-panel",
    component: "StatsSettingPanel",
    title: "角色编辑面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "global-variable-panel",
    key: "global-variable-panel",
    component: "GlobalVariablePanel",
    title: "全局变量面板（5000 变量）",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "save-slot-panel",
    key: "save-slot-panel",
    component: "SaveSlotPanel",
    title: "存档槽面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "save-backup-panel",
    key: "save-backup-panel",
    component: "SaveBackupPanel",
    title: "存档备份面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "snapshot-panel",
    key: "snapshot-panel",
    component: "SnapshotPanel",
    title: "快照面板",
    budgetMs: 60,
    maxDomNodes: 3500,
  },
  {
    id: "watcher-panel",
    key: "watcher-panel",
    component: "WatcherPanel",
    title: "监视面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "utility-panel",
    key: "utility-panel",
    component: "UtilityPanel",
    title: "实用工具面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "game-options-panel",
    key: "game-options-panel",
    component: "GameOptionsPanel",
    title: "游戏选项面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "appearance-panel",
    key: "appearance-panel",
    component: "AppearancePanel",
    title: "外观面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "shortcut-panel",
    key: "shortcut-panel",
    component: "ShortcutPanel",
    title: "快捷键面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
  {
    id: "about-panel",
    key: "about-panel",
    component: "AboutPanel",
    title: "关于面板",
    budgetMs: 120,
    maxDomNodes: 3500,
  },
];

// 面板内的真实交互场景：不直接调用面板方法，而是操作 DOM 输入框 / 按钮，
// 走完整的 v-model → computed → Vue patch → 布局 → 绘制链路。
const INTERACTIONS = [
  {
    id: "switch-search-5000",
    key: "switch-setting-panel",
    component: "SwitchSettingPanel",
    title: "开关面板：搜索过滤 5000 行",
    action: "search",
    query: "Switch 4999",
    expectText: "Switch 4999",
    budgetMs: 80,
    maxDomNodes: 1800,
  },
  {
    id: "switch-pagination-5000",
    key: "switch-setting-panel",
    component: "SwitchSettingPanel",
    title: "开关面板：5000 行翻到下一页",
    action: "pagination",
    budgetMs: 80,
    maxDomNodes: 1800,
  },
  {
    id: "item-search-3000",
    key: "item-setting-panel",
    component: "ItemSettingPanel",
    title: "物品面板：搜索过滤 3000 行",
    action: "search",
    query: "Item 2999",
    expectText: "Item 2999",
    budgetMs: 80,
    maxDomNodes: 2200,
  },
  {
    id: "global-variable-enter-5000",
    key: "global-variable-panel",
    component: "GlobalVariablePanel",
    title: "全局变量：展开 5000 个变量",
    action: "global-variable-enter",
    readyText: "$gameVariables",
    budgetMs: 200,
    maxDomNodes: 2600,
  },
  {
    id: "save-recall-search-1500",
    key: "save-recall-panel",
    component: "SaveRecallPanel",
    title: "存档点面板：搜索筛选 1500 个地点",
    action: "search",
    query: "Location 1499",
    expectText: "Location 1499",
    budgetMs: 80,
    maxDomNodes: 2200,
  },
  {
    id: "teleport-search-1000",
    key: "teleport-panel",
    component: "TeleportPanel",
    title: "传送面板：搜索筛选 1000 张地图",
    action: "search",
    query: "Map 999",
    expectText: "Map 999",
    budgetMs: 80,
    maxDomNodes: 2200,
  },
  {
    id: "troop-search-1500",
    key: "troop-panel",
    component: "TroopPanel",
    title: "敌群面板：搜索筛选 1500 个敌群",
    action: "search",
    query: "Troop 1499",
    expectText: "Troop 1499",
    budgetMs: 80,
    maxDomNodes: 2200,
  },
  {
    id: "message-log-search-1500",
    key: "message-log-panel",
    component: "MessageLogPanel",
    title: "消息记录：搜索过滤 1500 条历史",
    action: "search",
    query: "Line 1499",
    expectText: "Line 1499",
    budgetMs: 80,
    maxDomNodes: 2200,
  },
  {
    id: "database-enemy-search-3000",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：搜索过滤 3000 条记录",
    action: "search",
    query: "Enemy 2999",
    expectText: "Enemy 2999",
    budgetMs: 80,
    maxDomNodes: 1800,
  },
  {
    id: "database-enemy-tab-actions",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：切到行动标签页",
    action: "database-tab",
    tabIndex: 1,
    expectTabValue: "actions",
    budgetMs: 80,
    maxDomNodes: 2500,
  },
  {
    id: "map-event-browser-500",
    key: "map-event-panel",
    component: "MapEventPanel",
    title: "地图事件：打开 500 事件浏览器",
    action: "map-event-browser",
    budgetMs: 700,
    maxDomNodes: 11000,
    domSelector: ".cheat-window *, .v-overlay--active *",
  },
  {
    id: "map-event-browser-search-500",
    key: "map-event-panel",
    component: "MapEventPanel",
    title: "地图事件浏览器：搜索过滤 500 事件",
    action: "map-event-browser-search",
    query: "Event 499",
    expectText: "Event 499",
    budgetMs: 150,
    maxDomNodes: 11000,
    domSelector: ".cheat-window *, .v-overlay--active *",
  },
  {
    id: "map-event-browser-select-500",
    key: "map-event-panel",
    component: "MapEventPanel",
    title: "地图事件浏览器：选择事件查看详情",
    action: "map-event-browser-select",
    budgetMs: 600,
    maxDomNodes: 11000,
    domSelector: ".cheat-window *, .v-overlay--active *",
  },
  {
    id: "event-analyzer-search-500",
    key: "event-analyzer-panel",
    component: "EventAnalyzerPanel",
    title: "事件分析器：浏览模式搜索 500 公共事件",
    action: "event-analyzer-search",
    query: "Common 499",
    expectText: "Common 499",
    budgetMs: 150,
    maxDomNodes: 5000,
  },
  {
    id: "event-analyzer-select-500",
    key: "event-analyzer-panel",
    component: "EventAnalyzerPanel",
    title: "事件分析器：选择公共事件构建详情",
    action: "event-analyzer-select",
    budgetMs: 200,
    maxDomNodes: 5000,
  },
  {
    id: "global-variable-deep-search-5000",
    key: "global-variable-panel",
    component: "GlobalVariablePanel",
    title: "全局变量：深度搜索 5000 项",
    action: "global-variable-deep-search",
    query: "Switch 4999",
    budgetMs: 600,
    maxDomNodes: 2600,
  },
  {
    id: "database-enemy-switch-record",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：切换选中的记录",
    action: "database-switch-record",
    budgetMs: 120,
    maxDomNodes: 1800,
  },
  {
    id: "database-enemy-edit-name",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：编辑名称草稿",
    action: "database-edit-name",
    budgetMs: 120,
    maxDomNodes: 1800,
  },
  {
    id: "database-enemy-apply-draft",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：应用草稿改动",
    action: "database-apply-draft",
    budgetMs: 120,
    maxDomNodes: 1800,
  },
  {
    id: "database-enemy-discard-draft",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：放弃草稿改动",
    action: "database-discard-draft",
    budgetMs: 120,
    maxDomNodes: 1800,
  },
  {
    id: "database-enemy-profile-dialog",
    key: "enemy-database-panel",
    component: "DatabaseEditorPanel",
    title: "敌人数据库：打开敌人档案弹层",
    action: "database-enemy-profile",
    budgetMs: 180,
    maxDomNodes: 2600,
    domSelector: ".cheat-window *, .v-overlay--active *",
  },
  {
    id: "item-only-owned-3000",
    key: "item-setting-panel",
    component: "ItemSettingPanel",
    title: "物品面板：只看持有的物品",
    action: "item-only-owned",
    budgetMs: 100,
    maxDomNodes: 2200,
  },
  {
    id: "item-sort-3000",
    key: "item-setting-panel",
    component: "ItemSettingPanel",
    title: "物品面板：切换排序方式",
    action: "item-sort",
    budgetMs: 120,
    maxDomNodes: 2200,
  },
  {
    id: "item-pagination-3000",
    key: "item-setting-panel",
    component: "ItemSettingPanel",
    title: "物品面板：3000 行翻到下一页",
    action: "pagination",
    budgetMs: 100,
    maxDomNodes: 2200,
  },
  {
    id: "weapon-pagination-1000",
    key: "weapon-setting-panel",
    component: "WeaponSettingPanel",
    title: "武器面板：1000 行翻到下一页",
    action: "pagination",
    budgetMs: 100,
    maxDomNodes: 2200,
  },
  {
    id: "armor-pagination-1000",
    key: "armor-setting-panel",
    component: "ArmorSettingPanel",
    title: "防具面板：1000 行翻到下一页",
    action: "pagination",
    budgetMs: 100,
    maxDomNodes: 2200,
  },
  {
    id: "message-log-scroll-bottom-1500",
    key: "message-log-panel",
    component: "MessageLogPanel",
    title: "消息记录：虚拟列表滚动到底部",
    action: "message-log-scroll",
    budgetMs: 180,
    maxDomNodes: 2200,
  },
  {
    id: "message-log-refresh-noop-1500",
    key: "message-log-panel",
    component: "MessageLogPanel",
    title: "消息记录：版本未变刷新跳过重建",
    action: "message-log-refresh-noop",
    budgetMs: 80,
    maxDomNodes: 2200,
  },
  {
    id: "snapshot-create-5000",
    key: "snapshot-panel",
    component: "SnapshotPanel",
    title: "快照对比：创建当前游戏快照",
    action: "snapshot-create",
    budgetMs: 400,
    maxDomNodes: 2500,
  },
  {
    id: "snapshot-compare-diff-5000",
    key: "snapshot-panel",
    component: "SnapshotPanel",
    title: "快照对比：对比并渲染大量差异",
    action: "snapshot-compare-diff",
    budgetMs: 500,
    maxDomNodes: 3500,
  },
  {
    id: "feature-finder-open",
    key: "general-panel",
    component: "GeneralPanel",
    title: "查找功能：打开搜索弹层",
    action: "feature-finder-open",
    budgetMs: 150,
    maxDomNodes: 2500,
    domSelector: ".cheat-window *, .v-overlay--active *",
  },
  {
    id: "feature-finder-search",
    key: "general-panel",
    component: "GeneralPanel",
    title: "查找功能：搜索并过滤 60 项入口",
    action: "feature-finder-search",
    query: "敌人",
    budgetMs: 120,
    maxDomNodes: 2500,
    domSelector: ".cheat-window *, .v-overlay--active *",
  },
];

const STRESS_CASES = [
  {
    id: "navigation-cycle-stress",
    kind: "stress",
    key: "general-panel",
    component: "GeneralPanel",
    title: "导航压力：两轮遍历全部面板",
    budgetMs: 120,
    maxDomNodes: 8000,
    maxDomGrowthNodes: 500,
    maxHeapGrowthBytes: 8 * 1024 * 1024,
    panelDefs: PANELS.map((panel) => ({
      key: panel.key,
      component: panel.component,
    })),
  },
];

const DATASET = {
  items: 3000,
  weapons: 1000,
  armors: 1000,
  skills: 3000,
  enemies: 3000,
  troops: 1500,
  states: 500,
  commonEvents: 500,
  classes: 300,
  switches: 5000,
  variables: 5000,
  maps: 1000,
  mapEvents: 500,
  locations: 1500,
  messages: 1500,
};

function positiveNumber(value, fallback) {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? number : fallback;
}

function parseArgs(argv) {
  const args = {
    filter: "",
    json: false,
    samples: positiveNumber(process.env.PERF_SAMPLES, DEFAULT_SAMPLES),
    budgetScale: positiveNumber(
      process.env.PERF_BUDGET_SCALE,
      DEFAULT_BUDGET_SCALE,
    ),
    root: "",
  };

  for (const arg of argv) {
    if (arg === "--json") {
      args.json = true;
    } else if (arg.startsWith("--filter=")) {
      args.filter = arg.slice("--filter=".length).toLowerCase();
    } else if (arg.startsWith("--root=")) {
      args.root = arg.slice("--root=".length);
    } else if (arg === "--help" || arg === "-h") {
      console.log(`用法: node tests/perf/browser.mjs [选项]

选项:
  --filter=<文本>   只运行包含匹配文本的面板 / 交互用例
  --root=<目录>     指定要预览的仓库目录（默认当前脚本所在仓库）
  --json            输出 JSON

环境变量:
  CHROME_PATH        指定 Chromium / Chrome 可执行文件
  PERF_SAMPLES       每个用例采样轮数，默认 ${DEFAULT_SAMPLES}
  PERF_BUDGET_SCALE  预算倍率，默认 ${DEFAULT_BUDGET_SCALE}`);
      process.exit(0);
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }

  args.samples = Math.max(1, Math.floor(args.samples));

  return args;
}

function isExecutable(filePath) {
  try {
    const stat = statSync(filePath);

    return stat.isFile();
  } catch (error) {
    return false;
  }
}

function playwrightChromeCandidates(cacheRoot) {
  const candidates = [];

  try {
    const versions = readdirSync(cacheRoot)
      .filter((name) => name.startsWith("chromium-"))
      .sort()
      .reverse();

    for (const version of versions) {
      candidates.push(
        path.join(cacheRoot, version, "chrome-linux64", "chrome"),
        path.join(cacheRoot, version, "chrome-linux", "chrome"),
        path.join(
          cacheRoot,
          version,
          "chrome-mac",
          "Chromium.app",
          "Contents",
          "MacOS",
          "Chromium",
        ),
        path.join(
          cacheRoot,
          version,
          "chrome-mac-arm64",
          "Google Chrome for Testing.app",
          "Contents",
          "MacOS",
          "Google Chrome for Testing",
        ),
        path.join(cacheRoot, version, "chrome-win", "chrome.exe"),
        path.join(cacheRoot, version, "chrome-win64", "chrome.exe"),
      );
    }
  } catch (error) {
    // 目录不存在时忽略
  }

  return candidates;
}

function resolveChromeExecutable() {
  const candidates = [];
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || "";

  if (process.env.CHROME_PATH) {
    candidates.push(process.env.CHROME_PATH);
  }

  candidates.push(
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/microsoft-edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ...playwrightChromeCandidates(path.join(home, ".cache", "ms-playwright")),
    ...playwrightChromeCandidates(
      path.join(home, "Library", "Caches", "ms-playwright"),
    ),
    ...(localAppData
      ? playwrightChromeCandidates(path.join(localAppData, "ms-playwright"))
      : []),
  );

  if (process.env.PROGRAMFILES) {
    candidates.push(
      path.join(
        process.env.PROGRAMFILES,
        "Google",
        "Chrome",
        "Application",
        "chrome.exe",
      ),
      path.join(
        process.env.PROGRAMFILES,
        "Microsoft",
        "Edge",
        "Application",
        "msedge.exe",
      ),
    );
  }

  if (localAppData) {
    candidates.push(
      path.join(localAppData, "Google", "Chrome", "Application", "chrome.exe"),
      path.join(localAppData, "Microsoft", "Edge", "Application", "msedge.exe"),
    );
  }

  const found = candidates.find(
    (candidate) => candidate && isExecutable(candidate),
  );

  if (!found) {
    throw new Error(
      "找不到 Chromium / Chrome。请安装浏览器，或用 CHROME_PATH 环境变量指定可执行文件。",
    );
  }

  return found;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function captureChrome(stderr) {
  const lines = [];

  return {
    push(chunk) {
      for (const line of String(chunk).split(/\r?\n/)) {
        if (!line.trim()) continue;

        lines.push(line);

        if (lines.length > 40) lines.shift();
      }
    },
    text() {
      return lines.join("\n");
    },
  };
}

async function startChrome(executable) {
  const debugPort = 9300 + Math.floor(Math.random() * 500);
  const profileDir = mkdtempSync(
    path.join(os.tmpdir(), "perf-browser-chrome-"),
  );
  const args = [
    "--headless=new",
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--disable-component-update",
    "--disable-sync",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
    "--disable-backgrounding-occluded-windows",
    "--window-size=1280,900",
    "--force-device-scale-factor=1",
  ];

  // Linux / CI 容器里 Chromium 的 zygote / sandbox 经常初始化失败导致启动超时，
  // 即使是非 root 的 GitHub Actions runner 也需要关闭 sandbox 并避开 /dev/shm 限制。
  if (
    process.platform === "linux" ||
    (typeof process.getuid === "function" && process.getuid() === 0)
  ) {
    args.push(
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    );
  }

  args.push("about:blank");

  const child = spawn(executable, args, {
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
  });
  const output = captureChrome();

  child.stderr?.on("data", (chunk) => output.push(chunk));

  const deadline = Date.now() + 20000;
  let target = null;

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Chromium 提前退出（code=${child.exitCode}）\n${output.text()}`,
      );
    }

    try {
      const response = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await response.json();

      target = targets.find((item) => item.type === "page");

      if (target?.webSocketDebuggerUrl) break;
    } catch (error) {
      // 浏览器还没起来
    }

    await sleep(100);
  }

  if (!target) {
    child.kill("SIGKILL");
    rmSync(profileDir, { recursive: true, force: true });
    throw new Error(`等待 Chromium 启动超时\n${output.text()}`);
  }

  const ws = new WebSocket(target.webSocketDebuggerUrl);

  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = (event) =>
      reject(
        new Error(`CDP WebSocket 连接失败: ${event?.message || "unknown"}`),
      );
  });

  let nextId = 0;
  const pending = new Map();
  const errors = [];

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);

    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);

      pending.delete(message.id);

      if (message.error) {
        reject(
          new Error(message.error.message || JSON.stringify(message.error)),
        );
      } else {
        resolve(message.result);
      }

      return;
    }

    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params.exceptionDetails;

      errors.push(
        details?.exception?.description || details?.text || "Unknown exception",
      );
    } else if (
      message.method === "Runtime.consoleAPICalled" &&
      message.params.type === "error"
    ) {
      errors.push(
        (message.params.args || [])
          .map((arg) => arg.value ?? arg.description ?? "")
          .join(" "),
      );
    }
  };

  const send = (method, params = {}) => {
    const id = ++nextId;

    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Performance.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const evaluate = async (fn, arg) => {
    const expression =
      arg === undefined
        ? `(${fn.toString()})()`
        : `(${fn.toString()})(${JSON.stringify(arg)})`;
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });

    if (result.exceptionDetails) {
      throw new Error(
        result.exceptionDetails.exception?.description ||
          result.exceptionDetails.text ||
          "页面脚本执行失败",
      );
    }

    return result.result.value;
  };

  const close = async () => {
    try {
      ws.close();
    } catch (error) {
      // ignore
    }

    child.kill("SIGKILL");
    await sleep(200);
    rmSync(profileDir, { recursive: true, force: true });
  };

  const getMetrics = async () => {
    const response = await send("Performance.getMetrics");
    const values = {};

    for (const metric of response.metrics || []) {
      values[metric.name] = metric.value;
    }

    return values;
  };

  const collectGarbage = async () => {
    try {
      await send("HeapProfiler.collectGarbage");
    } catch (error) {
      // ignore
    }
  };

  return { send, evaluate, close, errors, getMetrics, collectGarbage };
}

async function openPreviewPage(chrome, previewUrl) {
  await chrome.send("Page.navigate", { url: previewUrl });

  const ready = await chrome.evaluate(async () => {
    const deadline = Date.now() + 20000;

    while (Date.now() < deadline) {
      if (
        window.__CHEAT_PREVIEW_BRIDGE__ &&
        document.querySelector(".cheat-window")
      ) {
        return true;
      }

      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    return false;
  });

  if (!ready) {
    const diagnostics = await chrome.evaluate(() => {
      const node = document.getElementById("preview-diagnostics");

      return node ? node.textContent : document.body.innerText.slice(0, 2000);
    });

    throw new Error(`preview 页面没有挂载成功:\n${diagnostics}`);
  }
}

async function forceDefaultLocale(chrome) {
  // 默认语言取决于浏览器 navigator.language；测试里的导航文案 / 搜索关键词
  // 以 zh-CN 为基准，启动后统一固定语言，避免英文环境的 CI 失败。
  await chrome.evaluate(async () => {
    const bridge = window.__CHEAT_PREVIEW_BRIDGE__;

    if (bridge && bridge.getLocale() !== "zh-CN") {
      await bridge.setLocale("zh-CN");
    }
  });
}

async function scaleMockData(chrome) {
  return chrome.evaluate(async (dataset) => {
    const game = window;

    const cloneList = (template, count, prefix) => {
      const list = [null];
      const source = template[1];

      for (let id = 1; id <= count; id++) {
        list.push({
          ...source,
          id,
          name: `${prefix} ${id}`,
          description: `${prefix} ${id} 的演示描述`,
        });
      }

      return list;
    };

    const replace = (key, count, prefix) => {
      const next = cloneList(game[key], count, prefix);

      game[key].length = 0;
      game[key].push(...next);
    };

    replace("$dataItems", dataset.items, "Item");
    replace("$dataWeapons", dataset.weapons, "Weapon");
    replace("$dataArmors", dataset.armors, "Armor");
    replace("$dataSkills", dataset.skills, "Skill");
    replace("$dataEnemies", dataset.enemies, "Enemy");
    replace("$dataTroops", dataset.troops, "Troop");
    replace("$dataStates", dataset.states, "State");
    replace("$dataCommonEvents", dataset.commonEvents, "Common");
    replace("$dataClasses", dataset.classes, "Class");

    game.$dataSystem.switches = [
      "",
      ...Array.from(
        { length: dataset.switches },
        (_, index) => `Switch ${index + 1}`,
      ),
    ];
    game.$dataSystem.variables = [
      "",
      ...Array.from(
        { length: dataset.variables },
        (_, index) => `Variable ${index + 1}`,
      ),
    ];
    game.$gameSwitches._data = Array.from(
      { length: dataset.switches + 1 },
      (_, index) => index % 3 === 0,
    );
    game.$gameVariables._data = Array.from(
      { length: dataset.variables + 1 },
      (_, index) => index * 10,
    );
    game.$gameSwitches.value = (id) =>
      Boolean(game.$gameSwitches._data[Number(id)]);
    game.$gameSwitches.setValue = (id, value) => {
      game.$gameSwitches._data[Number(id)] = Boolean(value);
    };
    game.$gameVariables.value = (id) =>
      game.$gameVariables._data[Number(id)] ?? 0;
    game.$gameVariables.setValue = (id, value) => {
      game.$gameVariables._data[Number(id)] = value;
    };

    const mapInfos = [null];

    for (let id = 1; id <= dataset.maps; id++) {
      mapInfos.push({
        id,
        name: `Map ${id}`,
        parentId: 0,
        order: id,
        scrollX: 0,
        scrollY: 0,
        expanded: false,
      });
    }

    game.$dataMapInfos.length = 0;
    game.$dataMapInfos.push(...mapInfos);

    const locations = Array.from({ length: dataset.locations }, (_, index) => ({
      name: `Location ${index + 1}`,
      mapId: (index % dataset.maps) + 1,
      x: index % 20,
      y: Math.floor(index / 20) % 15,
      tags: index % 7 === 0 ? ["shop"] : [],
      createdAt: "2026-01-01T00:00:00.000Z",
    }));

    for (const key of [
      "./cheat-settings/kv-storage.json:cheat.locations",
      "./www/cheat-settings/kv-storage.json:cheat.locations",
    ]) {
      localStorage.setItem(key, JSON.stringify(locations));
    }

    const mapEvents = [null];

    for (let id = 1; id <= dataset.mapEvents; id++) {
      mapEvents.push({
        id,
        name: `Event ${id}`,
        x: id % 20,
        y: Math.floor(id / 20) % 15,
        pages: [
          {
            conditions: {
              switch1Valid: id % 3 === 0,
              switch1Id: (id % 40) + 1,
              variableValid: false,
            },
            trigger: id % 4,
            priorityType: 1,
            moveType: 0,
            image: {
              characterName: id % 2 === 0 ? "Actor1" : "",
              characterIndex: id % 4,
              tileId: 0,
            },
            list: [
              { code: 401, indent: 0, parameters: [`Hello from event ${id}`] },
              { code: 0, indent: 0, parameters: [] },
            ],
          },
        ],
      });
    }

    game.$dataMap.events.length = 0;
    game.$dataMap.events.push(...mapEvents);

    if (Array.isArray(game.$gameMap._events)) {
      const runtimeEvents = mapEvents.slice(1).map((dataEvent) => ({
        _eventId: dataEvent.id,
        _x: dataEvent.x,
        _y: dataEvent.y,
        _realX: dataEvent.x * 48 + 24,
        _realY: dataEvent.y * 48 + 24,
        _direction: 2,
        _pageIndex: 0,
        _erased: false,
        _through: false,
        eventId() {
          return dataEvent.id;
        },
        page() {
          return dataEvent.pages[0];
        },
        name() {
          return dataEvent.name;
        },
        characterName() {
          return dataEvent.pages[0].image.characterName;
        },
      }));

      game.$gameMap._events.length = 0;
      game.$gameMap._events.push(...runtimeEvents);
    }

    const messageRows = Array.from(
      { length: dataset.messages },
      (_, index) => ({
        id: index + 1,
        text: `Line ${index + 1}`,
        rawText: `Line ${index + 1}`,
        type: "message",
        speaker: index % 5 === 0 ? "Guide" : "",
        speakerDisplay: "",
        textStyle: index % 4 === 0 ? '{"fontSize":18}' : "",
        faceName: "",
        faceIndex: 0,
        actorId: 0,
        speakerIcon: 0,
        pictureName: "",
        mapId: (index % 20) + 1,
        mapName: `Map ${(index % 20) + 1}`,
        timestamp: new Date(2026, 0, 1 + (index % 28), 12, 0, 0).toISOString(),
      }),
    );

    window.__CHEAT_PERF_MESSAGE_CALLS__ = { version: 0, list: 0 };
    window.__CHEAT_MESSAGE_HISTORY__ = {
      version() {
        window.__CHEAT_PERF_MESSAGE_CALLS__.version += 1;
        return 1;
      },
      list(query = "") {
        window.__CHEAT_PERF_MESSAGE_CALLS__.list += 1;
        const words = String(query || "")
          .trim()
          .toLowerCase()
          .split(/\s+/)
          .filter(Boolean);

        if (words.length === 0) {
          return messageRows.slice();
        }

        return messageRows
          .filter((row) => {
            const haystack = [row.text, row.speaker, row.mapName, row.mapId]
              .join(" ")
              .toLowerCase();

            return words.every((word) => haystack.includes(word));
          })
          .map((row) => Object.assign({}, row));
      },
      clear() {},
      configure() {},
      exportText: () => "",
      size: () => messageRows.length,
      flush() {},
      dispose() {},
      install() {},
      getPreferences: () => ({}),
    };

    return true;
  }, DATASET);
}

async function expandNavigation(chrome) {
  return chrome.evaluate(async () => {
    const groups = Array.from(
      document.querySelectorAll(".cheat-nav .cheat-nav-group"),
    );

    for (const group of groups) {
      if (group.getAttribute("aria-expanded") !== "true") {
        group.click();
      }
    }

    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));

    return document.querySelectorAll(".cheat-nav .v-list-item").length;
  });
}

function measureCases(chrome, cases, samples) {
  return chrome.evaluate(
    async ({ cases, samples }) => {
      const bridge = window.__CHEAT_PREVIEW_BRIDGE__;
      const appElement = document.getElementById("app");
      const SCROLL_ROOT = ".cheat-panel-scroll";
      const DEFAULT_DOM_SELECTOR = `${SCROLL_ROOT} *`;
      const generalKey = "general-panel";
      const generalComponent = "GeneralPanel";
      const longTasks = [];
      let longTaskObserver = null;

      try {
        if (typeof PerformanceObserver === "function") {
          longTaskObserver = new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.entryType === "longtask") {
                longTasks.push({
                  startTime: entry.startTime,
                  duration: entry.duration,
                });
              }
            }
          });

          try {
            longTaskObserver.observe({ type: "longtask", buffered: false });
          } catch (error) {
            longTaskObserver.observe({ entryTypes: ["longtask"] });
          }
        }
      } catch (error) {
        longTaskObserver = null;
      }

      function collectLongTasks(offset, startedAt, endedAt) {
        const entries = longTasks
          .slice(offset)
          .filter(
            (entry) =>
              entry.startTime >= startedAt - 1 &&
              entry.startTime <= endedAt + 50,
          );

        return {
          count: entries.length,
          maxMs: entries.reduce(
            (max, entry) => Math.max(max, entry.duration),
            0,
          ),
        };
      }

      function activeRoot() {
        return document.querySelector(SCROLL_ROOT) || document.body;
      }

      function isVisible(element) {
        if (!element || !element.isConnected) return false;

        if (
          typeof element.getClientRects === "function" &&
          element.getClientRects().length === 0
        ) {
          return false;
        }

        const style = window.getComputedStyle(element);

        return style.display !== "none" && style.visibility !== "hidden";
      }

      function walkComponents(name, visitor) {
        const root = appElement ? appElement._vnode : null;
        const seen = new Set();

        function walk(node, depth) {
          if (
            !node ||
            typeof node !== "object" ||
            depth > 120 ||
            seen.has(node)
          ) {
            return false;
          }

          seen.add(node);

          if (node.component) {
            const instance = node.component;

            if (
              instance.type &&
              instance.type.name === name &&
              visitor(instance)
            ) {
              return true;
            }

            if (walk(instance.subTree, depth + 1)) return true;
          }

          if (Array.isArray(node.children)) {
            for (const child of node.children) {
              if (walk(child, depth + 1)) return true;
            }
          }

          if (node.suspense && node.suspense.activeBranch) {
            if (walk(node.suspense.activeBranch, depth + 1)) return true;
          }

          return false;
        }

        walk(root, 0);
      }

      function findComponents(name) {
        const found = [];

        walkComponents(name, (instance) => {
          const proxy = instance.proxy;
          const el = proxy && proxy.$el;

          if (el && el.nodeType === 1 && el.isConnected) {
            found.push(instance);
          }

          return false;
        });

        return found;
      }

      function findComponent(name) {
        return findComponents(name)[0] || null;
      }

      function findNavItem(key) {
        const entry = bridge
          .listPanels()
          .find((item) => item.component === key);

        if (!entry) {
          throw new Error(`导航里找不到面板: ${key}`);
        }

        const items = Array.from(
          document.querySelectorAll(".cheat-nav .v-list-item"),
        );
        // 分组 activator 也是 .v-list-item，且某些语言里分组名和子项同名
        // （例如英文的 Items 分组与 Items 面板），必须排除分组本身。
        const item = items.find(
          (candidate) =>
            !candidate.classList.contains("cheat-nav-group") &&
            candidate
              .querySelector(".v-list-item-title")
              ?.textContent.trim() === entry.name,
        );

        if (!item) {
          throw new Error(`导航 DOM 里找不到面板: ${entry.name}`);
        }

        return item;
      }

      async function waitForPanel(key, component) {
        const deadline = performance.now() + 10000;

        for (;;) {
          if (bridge.currentPanel() === key) {
            const panel = findComponent(component);

            if (
              panel &&
              panel.proxy &&
              panel.proxy.$el &&
              panel.proxy.$el.isConnected
            ) {
              return panel;
            }
          }

          if (performance.now() >= deadline) {
            throw new Error(`等待面板挂载超时: ${key}`);
          }

          await new Promise((resolve) => setTimeout(resolve, 1));
        }
      }

      function nextFrame() {
        return new Promise((resolve) => requestAnimationFrame(resolve));
      }

      async function flushMicrotasks() {
        await Promise.resolve();
        await Promise.resolve();
      }

      async function waitUntil(predicate, message, timeout = 5000) {
        const deadline = performance.now() + timeout;

        for (;;) {
          if (predicate()) return;

          if (performance.now() >= deadline) {
            throw new Error(message);
          }

          await new Promise((resolve) => setTimeout(resolve, 5));
        }
      }

      function setInputValue(input, value) {
        const proto =
          input instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;

        if (setter) {
          setter.call(input, value);
        } else {
          input.value = value;
        }

        input.dispatchEvent(new Event("input", { bubbles: true }));
      }

      function findSearchInput() {
        const inputs = [];

        walkComponents("SearchField", (instance) => {
          const el = instance.proxy && instance.proxy.$el;

          if (!el || el.nodeType !== 1 || !el.isConnected || !isVisible(el)) {
            return false;
          }

          const input = el.querySelector("input, textarea");

          if (
            input &&
            !input.disabled &&
            input.type !== "checkbox" &&
            input.type !== "hidden"
          ) {
            inputs.push(input);
          }

          return false;
        });

        const overlay = document.querySelector(".v-overlay--active");

        if (overlay) {
          const overlayInput = inputs.find((input) => overlay.contains(input));

          if (overlayInput) return overlayInput;
        }

        const root = activeRoot();

        return (
          inputs.find((input) => root.contains(input)) || inputs[0] || null
        );
      }

      function findPaginationFooter() {
        return findComponents("PaginationFooter")[0] || null;
      }

      function footerElement(footer) {
        return (
          (footer && (footer.$el || (footer.proxy && footer.proxy.$el))) || null
        );
      }

      function paginationButton(footer, pattern, iconClass) {
        const element = footerElement(footer);

        if (!element) return null;

        const buttons = Array.from(element.querySelectorAll("button"));

        return (
          buttons.find((button) =>
            pattern.test(button.getAttribute("aria-label") || ""),
          ) ||
          (iconClass
            ? buttons.find((button) => button.querySelector(`.${iconClass}`))
            : null) ||
          null
        );
      }

      function activePage(footer) {
        const element = footerElement(footer);

        if (element) {
          const current = Array.from(element.querySelectorAll("button")).find(
            (button) =>
              /current page/i.test(button.getAttribute("aria-label") || ""),
          );

          if (current) {
            const match = /page\s+(\d+)/i.exec(
              current.getAttribute("aria-label") || "",
            );

            if (match) return Number(match[1]);
          }
        }

        const proxy = footer.proxy;
        const value =
          proxy && proxy.page !== undefined
            ? proxy.page
            : footer.props && footer.props.page;

        return Number(value) || 0;
      }

      function pressSelectField(field) {
        field.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: true,
            button: 0,
            buttons: 1,
            pointerId: 1,
            isPrimary: true,
          }),
        );
        field.dispatchEvent(
          new MouseEvent("mousedown", {
            bubbles: true,
            button: 0,
            buttons: 1,
          }),
        );
        field.dispatchEvent(
          new MouseEvent("mouseup", { bubbles: true, button: 0 }),
        );
        field.click();
      }

      async function chooseSelectOption(selectRoot, optionIndex) {
        if (!selectRoot) throw new Error("找不到下拉选择框");

        await waitUntil(
          () =>
            document.querySelectorAll(".v-overlay--active .v-list-item")
              .length === 0,
          "等待上一个下拉菜单关闭超时",
          2000,
        );

        const field =
          selectRoot.querySelector(".v-field__input") ||
          selectRoot.querySelector(".v-field");

        if (!field) throw new Error("找不到下拉选择框输入区域");

        pressSelectField(field);
        await flushMicrotasks();
        await waitUntil(
          () =>
            document.querySelectorAll(".v-overlay--active .v-list-item")
              .length > optionIndex,
          "等待下拉选项超时",
        );

        const options = Array.from(
          document.querySelectorAll(".v-overlay--active .v-list-item"),
        );

        options[optionIndex].click();
        await flushMicrotasks();
      }

      function mapEventBrowserIsOpen() {
        const panel = findComponent("MapEventPanel");
        const browser = document.querySelector(
          ".v-overlay--active .map-event__browser",
        );

        return Boolean(
          panel &&
          panel.proxy &&
          panel.proxy.eventTools &&
          panel.proxy.eventTools.show &&
          browser,
        );
      }

      async function ensureMapEventSettingsTab() {
        const panel = findComponent("MapEventPanel");

        if (!panel || !panel.proxy) {
          throw new Error("找不到地图事件面板");
        }

        if (panel.proxy.activeTab === "settings") return;

        const tabs = activeRoot().querySelectorAll(".v-tab");

        if (!tabs.length) throw new Error("找不到地图事件标签页");

        tabs[tabs.length - 1].click();
        await flushMicrotasks();
        await waitUntil(() => {
          const current = findComponent("MapEventPanel");

          return Boolean(
            current && current.proxy && current.proxy.activeTab === "settings",
          );
        }, "切换到地图事件设置页超时");
      }

      async function ensureMapEventBrowserOpen() {
        if (mapEventBrowserIsOpen()) return;

        await ensureMapEventSettingsTab();

        const button = activeRoot()
          .querySelector(".mdi-wrench")
          ?.closest("button");

        if (!button) throw new Error("找不到事件浏览器按钮");

        button.click();
        await flushMicrotasks();
        await waitUntil(mapEventBrowserIsOpen, "等待事件浏览器打开超时");
      }

      async function closeMapEventBrowser() {
        const panel = findComponent("MapEventPanel");
        const overlay = document.querySelector(
          ".v-overlay--active .map-event__browser",
        );

        if (
          !overlay &&
          (!panel ||
            !panel.proxy ||
            !panel.proxy.eventTools ||
            !panel.proxy.eventTools.show)
        ) {
          return;
        }

        const closeButton =
          document
            .querySelector(".v-overlay--active .v-card-title .mdi-close")
            ?.closest("button") ||
          document.querySelector(".v-overlay--active .v-card-title button");

        if (closeButton) {
          closeButton.click();
        } else if (panel && panel.proxy && panel.proxy.eventTools) {
          panel.proxy.eventTools.show = false;
        }

        await waitUntil(() => {
          const current = findComponent("MapEventPanel");

          return (
            !current ||
            !current.proxy ||
            !current.proxy.eventTools ||
            current.proxy.eventTools.show === false
          );
        }, "关闭事件浏览器超时");
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      async function ensureGlobalVariableRoot() {
        for (let depth = 0; depth < 4; depth++) {
          const panel = findComponent("GlobalVariablePanel");
          const path = panel && panel.proxy && panel.proxy.path;

          if (!Array.isArray(path) || path.length === 0) return;

          const up = activeRoot()
            .querySelector(".mdi-arrow-up-bold")
            ?.closest("button");

          if (!up || up.disabled) return;

          const previousDepth = path.length;

          up.click();
          await flushMicrotasks();
          await waitUntil(() => {
            const current = findComponent("GlobalVariablePanel");
            const currentPath = current?.proxy?.path;

            return (
              Array.isArray(currentPath) && currentPath.length < previousDepth
            );
          }, "返回全局变量根目录超时");
        }
      }

      async function ensureEventAnalyzerCommonBrowse() {
        const panel = findComponent("EventAnalyzerPanel");

        if (!panel || !panel.proxy) {
          throw new Error("找不到事件分析器面板");
        }

        const proxy = panel.proxy;

        if (proxy.entryMode !== "browse") {
          const rail = activeRoot().querySelector(".event-analyzer__rail");
          const modeRow = rail && rail.children[0];
          const modeButtons = modeRow
            ? Array.from(modeRow.querySelectorAll("button"))
            : [];
          const browseButton = modeButtons[2];

          if (!browseButton) throw new Error("找不到浏览模式按钮");

          browseButton.click();
          await flushMicrotasks();
          await waitUntil(() => {
            const current = findComponent("EventAnalyzerPanel");

            return current?.proxy?.entryMode === "browse";
          }, "切换事件分析器浏览模式超时");
        }

        if (proxy.rootType !== "common") {
          const rail = activeRoot().querySelector(".event-analyzer__rail");
          const select = rail && rail.querySelector(".v-select");

          await chooseSelectOption(select, 1);
          await waitUntil(() => {
            const current = findComponent("EventAnalyzerPanel");

            return current?.proxy?.rootType === "common";
          }, "切换事件分析器公共事件类型超时");
        }

        await waitUntil(() => {
          const current = findComponent("EventAnalyzerPanel");
          const currentProxy = current && current.proxy;

          return (
            currentProxy &&
            currentProxy.rootType === "common" &&
            !currentProxy.loadingMaps &&
            Array.isArray(currentProxy.browseRows) &&
            currentProxy.browseRows.length >= 500
          );
        }, "等待事件分析器公共事件列表超时");
      }

      function clearSearchInput() {
        const input = findSearchInput();

        if (!input) throw new Error("找不到搜索输入框");

        if (input.value !== "") {
          setInputValue(input, "");
          return true;
        }

        return false;
      }

      let databaseExpectedId = 0;
      let databaseBaseOriginalName = "";
      let databasePrevLiveName = "";
      let messageLogRowsRef = null;
      let messageLogListCalls = 0;
      let snapshotVariableBackup = null;

      function databaseProxy() {
        const panel = findComponent("DatabaseEditorPanel");

        if (!panel || !panel.proxy) {
          throw new Error("找不到数据库面板");
        }

        return panel.proxy;
      }

      async function ensureDatabaseOverview() {
        const proxy = databaseProxy();

        if (proxy.detailTab !== "overview") {
          const tab = activeRoot().querySelector(".v-tab");

          if (!tab) throw new Error("找不到数据库基础标签页");

          tab.click();
          await flushMicrotasks();
          await waitUntil(
            () => databaseProxy().detailTab === "overview",
            "切回数据库基础标签页超时",
          );
        }

        if (proxy.hasDraftChanges) {
          proxy.discard();
          await flushMicrotasks();
          await waitUntil(
            () => !databaseProxy().hasDraftChanges,
            "放弃数据库草稿超时",
          );
        }

        return databaseProxy();
      }

      function databaseNameInput() {
        const input = activeRoot().querySelector(
          '.database-editor__inspector input.v-field__input[type="text"]',
        );

        if (!input) throw new Error("找不到数据库名称输入框");

        return input;
      }

      function databaseChoiceButtons() {
        return Array.from(
          activeRoot().querySelectorAll(".database-editor__choice"),
        );
      }

      function parseChoiceId(button) {
        const match = /#(\d+)/.exec(button.textContent || "");

        return match ? Number(match[1]) : 0;
      }

      function itemTableProxy() {
        const panel = findComponent("ItemTableTab");

        if (!panel || !panel.proxy) {
          throw new Error("找不到物品表格面板");
        }

        return panel.proxy;
      }

      function itemFilterCheckbox(index) {
        const inputs = activeRoot().querySelectorAll(
          ".cheat-filter-row input[type=checkbox]",
        );
        const input = inputs[index];

        if (!input) throw new Error(`找不到物品筛选复选框 ${index}`);

        return input;
      }

      function messageLogProxy() {
        const panel = findComponent("MessageLogPanel");

        if (!panel || !panel.proxy) {
          throw new Error("找不到消息记录面板");
        }

        return panel.proxy;
      }

      function messageHistoryElement() {
        const element = activeRoot().querySelector(".message-log__history");

        if (!element) throw new Error("找不到消息记录滚动容器");

        return element;
      }

      function snapshotPanelProxy() {
        const panel = findComponent("SnapshotPanel");

        if (!panel || !panel.proxy) {
          throw new Error("找不到快照面板");
        }

        return panel.proxy;
      }

      function clearSnapshotStorage() {
        for (const key of Object.keys(localStorage)) {
          if (/snapshot/i.test(key)) {
            localStorage.removeItem(key);
          }
        }
      }

      async function refreshSnapshotPanel() {
        const proxy = snapshotPanelProxy();

        if (typeof proxy.refresh === "function") {
          proxy.refresh(false);
          await flushMicrotasks();
        }
      }

      async function createSnapshotThroughDialog() {
        const create = activeRoot()
          .querySelector(".mdi-camera-plus-outline")
          ?.closest("button");

        if (!create || create.disabled) {
          throw new Error("找不到创建快照按钮");
        }

        create.click();
        await flushMicrotasks();
        await waitUntil(
          () =>
            Boolean(
              document.querySelector(".v-overlay--active .v-card-actions"),
            ),
          "等待创建快照对话框超时",
        );

        const buttons = Array.from(
          document.querySelectorAll(
            ".v-overlay--active .v-card-actions button",
          ),
        ).filter((button) => !button.disabled);

        if (buttons.length === 0) {
          throw new Error("创建快照对话框没有确认按钮");
        }

        buttons[buttons.length - 1].click();
        await flushMicrotasks();
        await waitUntil(
          () => snapshotPanelProxy().snapshots.length >= 1,
          "创建快照超时",
        );
      }

      function captureSnapshotVariables() {
        if (snapshotVariableBackup) return;

        const gameVariables = window.$gameVariables;
        snapshotVariableBackup = [];

        if (gameVariables && typeof gameVariables.value === "function") {
          for (let id = 1; id <= 100; id++) {
            snapshotVariableBackup.push([id, gameVariables.value(id)]);
          }
        }
      }

      function restoreSnapshotVariables() {
        if (!snapshotVariableBackup) return;

        const gameVariables = window.$gameVariables;

        if (gameVariables && typeof gameVariables.setValue === "function") {
          for (const [id, value] of snapshotVariableBackup) {
            gameVariables.setValue(id, value);
          }
        }
      }

      function mutateSnapshotVariables(delta) {
        const gameVariables = window.$gameVariables;

        if (
          !gameVariables ||
          typeof gameVariables.value !== "function" ||
          typeof gameVariables.setValue !== "function"
        ) {
          return;
        }

        for (let id = 1; id <= 100; id++) {
          gameVariables.setValue(
            id,
            Number(gameVariables.value(id) || 0) + delta,
          );
        }
      }

      async function closeFeatureFinder() {
        const finder = document.querySelector(".feature-finder");

        if (!finder) return;

        const close = finder.querySelector(".feature-finder__head button");

        if (close) {
          close.click();
        } else {
          document.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: "Escape",
              bubbles: true,
            }),
          );
        }

        await waitUntil(
          () => !document.querySelector(".feature-finder"),
          "关闭查找功能超时",
        );
        await new Promise((resolve) => setTimeout(resolve, 50));
      }

      async function ensureFeatureFinderOpen() {
        if (document.querySelector(".feature-finder")) return;

        const button = document
          .querySelector(".cheat-window-drag .mdi-magnify")
          ?.closest("button");

        if (!button) throw new Error("找不到查找功能按钮");

        button.click();
        await flushMicrotasks();
        await waitUntil(
          () => Boolean(document.querySelector(".feature-finder")),
          "打开查找功能超时",
        );
      }

      function featureFinderInput() {
        const input = document.querySelector(".feature-finder input");

        if (!input) throw new Error("找不到查找功能输入框");

        return input;
      }

      const interactionHandlers = {
        search: {
          async reset() {
            const input = findSearchInput();

            if (!input) throw new Error("找不到搜索输入框");

            if (input.value !== "") {
              setInputValue(input, "");
              await flushMicrotasks();
            }
          },
          async perform(caseDef) {
            const input = findSearchInput();

            if (!input) throw new Error("找不到搜索输入框");

            setInputValue(input, caseDef.query);
          },
          waitFor(caseDef) {
            return (activeRoot().textContent || "").includes(
              caseDef.expectText,
            );
          },
          verify(caseDef) {
            const text = activeRoot().textContent || "";

            if (!text.includes(caseDef.expectText)) {
              throw new Error(`搜索后没有找到预期文本: ${caseDef.expectText}`);
            }

            return `包含 ${caseDef.expectText}`;
          },
        },
        pagination: {
          async reset() {
            const footer = findPaginationFooter();

            if (!footer) throw new Error("找不到分页栏");

            if (activePage(footer) === 1) return;

            const element = footerElement(footer);

            if (!element) throw new Error("找不到分页栏 DOM");

            const first =
              Array.from(element.querySelectorAll("button")).find(
                (button) => button.textContent.trim() === "1",
              ) || paginationButton(footer, /previous/i, "mdi-chevron-left");

            if (!first) throw new Error("找不到第一页按钮");

            first.click();
            await flushMicrotasks();
          },
          async perform() {
            const footer = findPaginationFooter();

            if (!footer) throw new Error("找不到分页栏");

            const next = paginationButton(footer, /next/i, "mdi-chevron-right");

            if (!next) throw new Error("找不到下一页按钮");

            if (activePage(footer) !== 1) {
              throw new Error(`翻页前页码不是 1: ${activePage(footer)}`);
            }

            next.click();
          },
          verify() {
            const footer = findPaginationFooter();

            if (!footer) throw new Error("找不到分页栏");

            const page = activePage(footer);

            if (page !== 2) {
              throw new Error(`翻页后页码应为 2，实际 ${page}`);
            }

            return `第 ${page} 页`;
          },
        },
        "global-variable-enter": {
          async reset() {
            for (let depth = 0; depth < 4; depth++) {
              const panel = findComponent("GlobalVariablePanel");
              const path = panel && panel.proxy && panel.proxy.path;

              if (!Array.isArray(path) || path.length === 0) return;

              const up = activeRoot()
                .querySelector(".mdi-arrow-up-bold")
                ?.closest("button");

              if (!up || up.disabled) return;

              const previousDepth = path.length;

              up.click();
              await flushMicrotasks();
              await waitUntil(() => {
                const current = findComponent("GlobalVariablePanel");
                const currentPath = current?.proxy?.path;

                return (
                  Array.isArray(currentPath) &&
                  currentPath.length < previousDepth
                );
              }, "返回全局变量根目录超时");
            }
          },
          async perform() {
            const findLink = (label) =>
              Array.from(
                activeRoot().querySelectorAll(".global-var-name-link"),
              ).find((element) => (element.textContent || "").trim() === label);

            let target = findLink("$gameVariables");

            if (!target) throw new Error("找不到 $gameVariables 入口");

            target.click();
            await flushMicrotasks();
            await waitUntil(
              () => Boolean(findLink("_data")),
              "等待 _data 入口超时",
            );
            target = findLink("_data");

            if (!target) throw new Error("找不到 $gameVariables._data 入口");

            target.click();
          },
          verify() {
            const panel = findComponent("GlobalVariablePanel");
            const proxy = panel && panel.proxy;

            if (!proxy) throw new Error("找不到全局变量面板");

            const path = Array.isArray(proxy.path) ? proxy.path : [];

            if (!path.includes("$gameVariables") || !path.includes("_data")) {
              throw new Error(`未进入 $gameVariables._data: ${path.join(".")}`);
            }

            const entries = Array.isArray(proxy.entries)
              ? proxy.entries.length
              : 0;

            if (entries < 5000) {
              throw new Error(`展开变量数量不足: ${entries}`);
            }

            return `${entries} 项`;
          },
        },
        "database-tab": {
          async reset() {
            const panel = findComponent("DatabaseEditorPanel");

            if (!panel || !panel.proxy) return;

            if (panel.proxy.detailTab === "overview") return;

            const tab = activeRoot().querySelector(".v-tab");

            if (tab) {
              tab.click();
              await flushMicrotasks();
            }
          },
          async perform(caseDef) {
            const tabs = Array.from(activeRoot().querySelectorAll(".v-tab"));
            const tab = tabs[caseDef.tabIndex];

            if (!tab) {
              throw new Error(`找不到第 ${caseDef.tabIndex} 个标签页`);
            }

            tab.click();
          },
          verify(caseDef) {
            const panel = findComponent("DatabaseEditorPanel");

            if (!panel || !panel.proxy) {
              throw new Error("找不到数据库面板");
            }

            if (panel.proxy.detailTab !== caseDef.expectTabValue) {
              throw new Error(
                `标签页应为 ${caseDef.expectTabValue}，实际 ${panel.proxy.detailTab}`,
              );
            }

            return panel.proxy.detailTab;
          },
        },
        "global-variable-deep-search": {
          async reset() {
            await ensureGlobalVariableRoot();

            const panel = findComponent("GlobalVariablePanel");
            const proxy = panel && panel.proxy;

            if (!proxy) throw new Error("找不到全局变量面板");

            if (!proxy.deepSearch) {
              const toggle = activeRoot()
                .querySelector(".mdi-file-search-outline")
                ?.closest("button");

              if (!toggle) throw new Error("找不到深度搜索开关");

              toggle.click();
              await flushMicrotasks();
              await waitUntil(() => {
                const current = findComponent("GlobalVariablePanel");

                return current?.proxy?.deepSearch === true;
              }, "开启深度搜索超时");
            }

            clearSearchInput();
            await flushMicrotasks();
            await waitUntil(() => {
              const current = findComponent("GlobalVariablePanel");
              const currentProxy = current && current.proxy;

              return (
                currentProxy &&
                currentProxy.searchActive === false &&
                currentProxy.deepSearching === false
              );
            }, "清空深度搜索超时");
          },
          async perform(caseDef) {
            const input = findSearchInput();

            if (!input) throw new Error("找不到搜索输入框");

            setInputValue(input, caseDef.query);
          },
          waitFor() {
            const panel = findComponent("GlobalVariablePanel");
            const proxy = panel && panel.proxy;

            return Boolean(
              proxy &&
              proxy.searchActive &&
              !proxy.deepSearching &&
              Array.isArray(proxy.deepSearchResults) &&
              proxy.deepSearchResults.length > 0,
            );
          },
          verify(caseDef) {
            const panel = findComponent("GlobalVariablePanel");
            const proxy = panel && panel.proxy;

            if (!proxy) throw new Error("找不到全局变量面板");

            const results = Array.isArray(proxy.deepSearchResults)
              ? proxy.deepSearchResults
              : [];
            const matched = results.find(
              (result) =>
                Array.isArray(result.path) &&
                result.path.includes("switches") &&
                String(result.preview || "").includes(caseDef.query),
            );

            if (!matched) {
              throw new Error(`深度搜索未命中 ${caseDef.query}`);
            }

            return `${results.length} 条结果`;
          },
          async cleanup() {
            clearSearchInput();
            await flushMicrotasks();
          },
        },
        "map-event-browser": {
          async reset() {
            await closeMapEventBrowser();
          },
          async perform() {
            await ensureMapEventSettingsTab();

            const button = activeRoot()
              .querySelector(".mdi-wrench")
              ?.closest("button");

            if (!button) throw new Error("找不到事件浏览器按钮");

            button.click();
          },
          verify() {
            const panel = findComponent("MapEventPanel");
            const browser = document.querySelector(
              ".v-overlay--active .map-event__browser",
            );

            if (!browser) throw new Error("事件浏览器对话框未打开");

            const rows = Array.isArray(panel?.proxy?.eventTools?.rows)
              ? panel.proxy.eventTools.rows.length
              : 0;
            const items = browser.querySelectorAll(
              ".map-event__event-list .v-list-item",
            ).length;

            if (rows === 0 && items === 0) {
              throw new Error("事件浏览器列表为空");
            }

            return `${rows || items} 个事件`;
          },
        },
        "map-event-browser-search": {
          async reset() {
            await ensureMapEventBrowserOpen();
            clearSearchInput();
            await flushMicrotasks();
            await waitUntil(() => {
              const panel = findComponent("MapEventPanel");
              const rows = panel?.proxy?.filteredEventRows;

              return Array.isArray(rows) && rows.length >= 500;
            }, "清空事件浏览器搜索超时");
          },
          async perform(caseDef) {
            const input = findSearchInput();

            if (!input) throw new Error("找不到事件浏览器搜索框");

            setInputValue(input, caseDef.query);
          },
          verify(caseDef) {
            const panel = findComponent("MapEventPanel");
            const rows = Array.isArray(panel?.proxy?.filteredEventRows)
              ? panel.proxy.filteredEventRows
              : [];

            if (
              !rows.some((row) =>
                String(row.name || "").includes(caseDef.expectText),
              )
            ) {
              throw new Error(`事件浏览器搜索未找到 ${caseDef.expectText}`);
            }

            return `${rows.length} 个事件`;
          },
          async cleanup() {
            clearSearchInput();
            await flushMicrotasks();
            await closeMapEventBrowser();
          },
        },
        "map-event-browser-select": {
          async reset() {
            await ensureMapEventBrowserOpen();
            clearSearchInput();
            await flushMicrotasks();
            await waitUntil(() => {
              const panel = findComponent("MapEventPanel");
              const rows = panel?.proxy?.filteredEventRows;

              return Array.isArray(rows) && rows.length >= 500;
            }, "清空事件浏览器搜索超时");
          },
          async perform(caseDef, context) {
            const items = Array.from(
              document.querySelectorAll(
                ".v-overlay--active .map-event__event-list .v-list-item",
              ),
            );

            if (items.length === 0) {
              throw new Error("事件浏览器没有可点击的事件");
            }

            const index = (context?.index ?? 0) % items.length;

            items[index].click();
          },
          verify() {
            const panel = findComponent("MapEventPanel");
            const proxy = panel && panel.proxy;

            if (!proxy) throw new Error("找不到地图事件面板");

            const id = Number(proxy.eventTools?.selectedEventId) || 0;

            if (!id || !proxy.selectedEventRow) {
              throw new Error("选择事件后没有构建详情");
            }

            return `#${id}`;
          },
          async cleanup() {
            const panel = findComponent("MapEventPanel");

            if (panel && panel.proxy && panel.proxy.eventTools) {
              panel.proxy.eventTools.selectedEventId = 0;
            }

            await closeMapEventBrowser();
          },
        },
        "event-analyzer-search": {
          async reset() {
            await ensureEventAnalyzerCommonBrowse();
            clearSearchInput();
            await flushMicrotasks();
            await waitUntil(() => {
              const current = findComponent("EventAnalyzerPanel");

              return current?.proxy?.eventSearch === "";
            }, "清空事件分析器搜索超时");
          },
          async perform(caseDef) {
            const input = findSearchInput();

            if (!input) throw new Error("找不到事件分析器搜索框");

            setInputValue(input, caseDef.query);
          },
          verify(caseDef) {
            const panel = findComponent("EventAnalyzerPanel");
            const rows = Array.isArray(panel?.proxy?.filteredBrowseRows)
              ? panel.proxy.filteredBrowseRows
              : [];

            if (
              !rows.some((row) =>
                String(row.name || "").includes(caseDef.expectText),
              )
            ) {
              throw new Error(`事件分析器搜索未找到 ${caseDef.expectText}`);
            }

            return `${rows.length} 个事件`;
          },
        },
        "event-analyzer-select": {
          async reset() {
            await ensureEventAnalyzerCommonBrowse();
            clearSearchInput();
            await flushMicrotasks();
            await waitUntil(() => {
              const current = findComponent("EventAnalyzerPanel");

              return current?.proxy?.eventSearch === "";
            }, "清空事件分析器搜索超时");
          },
          async perform(caseDef, context) {
            const buttons = Array.from(
              activeRoot().querySelectorAll(".event-analyzer__choice"),
            );

            if (buttons.length === 0) {
              throw new Error("事件分析器没有可点击的公共事件");
            }

            const index = (context?.index ?? 0) % buttons.length;

            buttons[index].click();
          },
          verify() {
            const panel = findComponent("EventAnalyzerPanel");
            const proxy = panel && panel.proxy;

            if (!proxy) throw new Error("找不到事件分析器面板");

            if (
              !proxy.hasSelection ||
              !Number(proxy.selectedEventId) ||
              !Array.isArray(proxy.treeRows)
            ) {
              throw new Error("选择公共事件后没有构建详情");
            }

            return `${proxy.selectedTitle || proxy.selectedEventId}（${
              proxy.commandCount || 0
            } 条指令）`;
          },
        },
        "database-switch-record": {
          async reset() {
            const proxy = await ensureDatabaseOverview();
            const buttons = databaseChoiceButtons();

            if (buttons.length === 0) {
              throw new Error("数据库列表没有可见记录");
            }

            const firstId = parseChoiceId(buttons[0]);

            if (firstId && Number(proxy.state?.selectedId) !== firstId) {
              buttons[0].click();
              await flushMicrotasks();
              await waitUntil(
                () => Number(databaseProxy().state?.selectedId) === firstId,
                "重置数据库选中记录超时",
              );
            }
          },
          async perform() {
            const buttons = databaseChoiceButtons();
            const current = Number(databaseProxy().state?.selectedId);
            const target =
              buttons.find((button) => parseChoiceId(button) !== current) ||
              buttons[0];

            databaseExpectedId = parseChoiceId(target);
            target.click();
          },
          verify() {
            const proxy = databaseProxy();

            if (Number(proxy.state?.selectedId) !== databaseExpectedId) {
              throw new Error(
                `记录选中失败: ${proxy.state?.selectedId} != ${databaseExpectedId}`,
              );
            }

            if (Number(proxy.draft?.id) !== databaseExpectedId) {
              throw new Error("草稿没有切换到新选中的记录");
            }

            return `#${databaseExpectedId}`;
          },
          async cleanup() {
            await ensureDatabaseOverview();
          },
        },
        "database-edit-name": {
          async reset() {
            const proxy = await ensureDatabaseOverview();

            databaseBaseOriginalName = String(
              proxy.draft?.name || databaseNameInput().value,
            );
            await flushMicrotasks();
          },
          async perform() {
            const input = databaseNameInput();

            setInputValue(input, `${String(input.value).replace(/ ★$/, "")} ★`);
          },
          verify() {
            const proxy = databaseProxy();

            if (!proxy.hasDraftChanges) {
              throw new Error("编辑名称后没有检测到草稿改动");
            }

            if (!String(proxy.draft?.name || "").endsWith("★")) {
              throw new Error("编辑名称没有写入草稿");
            }

            return String(proxy.draft.name);
          },
          async cleanup() {
            await ensureDatabaseOverview();
          },
        },
        "database-apply-draft": {
          async reset() {
            const proxy = await ensureDatabaseOverview();
            const input = databaseNameInput();

            databaseExpectedId = Number(proxy.state?.selectedId) || 0;
            databaseBaseOriginalName = String(
              proxy.state?.original?.name ?? proxy.draft?.name ?? input.value,
            );
            databasePrevLiveName = String(
              window.$dataEnemies?.[databaseExpectedId]?.name ?? "",
            );
            setInputValue(input, `${databaseBaseOriginalName} ★`);
            await flushMicrotasks();
            await waitUntil(
              () => databaseProxy().hasDraftChanges,
              "准备数据库草稿改动超时",
            );
          },
          async perform() {
            const buttons = Array.from(
              activeRoot().querySelectorAll(".database-editor__apply button"),
            );
            const apply = buttons[0];

            if (!apply || apply.disabled) {
              throw new Error("应用草稿按钮不可用");
            }

            apply.click();
          },
          verify() {
            const proxy = databaseProxy();
            const live = window.$dataEnemies?.[databaseExpectedId];

            if (proxy.hasDraftChanges) {
              throw new Error("应用草稿后仍有未保存改动");
            }

            if (!live || !String(live.name).endsWith("★")) {
              throw new Error("应用草稿后实时数据没有更新");
            }

            return String(live.name);
          },
          async cleanup() {
            const live = window.$dataEnemies?.[databaseExpectedId];

            if (live && databasePrevLiveName) {
              live.name = databasePrevLiveName;
            }

            const panel = findComponent("DatabaseEditorPanel");

            if (panel && panel.proxy && panel.proxy.initializeVariables) {
              panel.proxy.initializeVariables(true);
              await flushMicrotasks();
            }
          },
        },
        "database-discard-draft": {
          async reset() {
            const proxy = await ensureDatabaseOverview();

            databaseBaseOriginalName = String(
              proxy.state?.original?.name ||
                proxy.draft?.name ||
                databaseNameInput().value,
            );
            setInputValue(databaseNameInput(), `${databaseBaseOriginalName} ★`);
            await flushMicrotasks();
            await waitUntil(
              () => databaseProxy().hasDraftChanges,
              "准备数据库草稿改动超时",
            );
          },
          async perform() {
            const buttons = Array.from(
              activeRoot().querySelectorAll(".database-editor__apply button"),
            );
            const discard = buttons[1];

            if (!discard || discard.disabled) {
              throw new Error("放弃草稿按钮不可用");
            }

            discard.click();
          },
          verify() {
            const proxy = databaseProxy();

            if (proxy.hasDraftChanges) {
              throw new Error("放弃草稿后仍有未保存改动");
            }

            if (databaseNameInput().value !== databaseBaseOriginalName) {
              throw new Error("放弃草稿后名称没有恢复");
            }

            return databaseBaseOriginalName;
          },
          async cleanup() {
            await ensureDatabaseOverview();
          },
        },
        "database-enemy-profile": {
          async reset() {
            await ensureDatabaseOverview();

            const close = document.querySelector(
              ".v-overlay--active .profile-sheet__close",
            );

            if (close) {
              close.click();
              await flushMicrotasks();
              await waitUntil(
                () =>
                  !document.querySelector(
                    ".v-overlay--active .profile-sheet--enemy",
                  ),
                "关闭敌人档案超时",
              );
            }
          },
          async perform() {
            const button = activeRoot()
              .querySelector(".mdi-file-document-outline")
              ?.closest("button");

            if (!button || button.disabled) {
              throw new Error("找不到敌人档案按钮");
            }

            button.click();
          },
          verify() {
            const sheet = document.querySelector(
              ".v-overlay--active .profile-sheet--enemy",
            );

            if (!sheet) throw new Error("敌人档案弹层未打开");

            const proxy = databaseProxy();

            if (!proxy.profileOpen) {
              throw new Error("敌人档案状态没有打开");
            }

            return String(proxy.profile?.name || "敌人档案");
          },
          async cleanup() {
            const close = document.querySelector(
              ".v-overlay--active .profile-sheet__close",
            );

            if (close) {
              close.click();
              await flushMicrotasks();
              await waitUntil(
                () =>
                  !document.querySelector(
                    ".v-overlay--active .profile-sheet--enemy",
                  ),
                "关闭敌人档案超时",
              );
            } else {
              const proxy = databaseProxy();

              if (proxy.profileOpen) {
                proxy.profileOpen = false;
                await flushMicrotasks();
              }
            }
          },
        },
        "item-only-owned": {
          async reset() {
            const input = itemFilterCheckbox(2);

            if (input.checked) {
              input.click();
              await flushMicrotasks();
              await waitUntil(
                () => !itemFilterCheckbox(2).checked,
                "取消只看持有筛选超时",
              );
            }
          },
          async perform() {
            const input = itemFilterCheckbox(2);

            if (input.checked) throw new Error("只看持有筛选未复位");

            input.click();
          },
          verify() {
            const input = itemFilterCheckbox(2);

            if (!input.checked) {
              throw new Error("只看持有筛选没有勾选");
            }

            const proxy = itemTableProxy();
            const rows = proxy.filteredTableItems;

            if (
              !Array.isArray(rows) ||
              rows.length === 0 ||
              rows.length >= 3000
            ) {
              throw new Error(`只看持有筛选行数异常: ${rows?.length}`);
            }

            return `${rows.length} 行`;
          },
          async cleanup() {
            const input = itemFilterCheckbox(2);

            if (input.checked) {
              input.click();
              await flushMicrotasks();
            }
          },
        },
        "item-sort": {
          async reset() {
            const proxy = itemTableProxy();

            if (proxy.sortMode !== "id") {
              const select = activeRoot().querySelector(".items-sort-select");

              await chooseSelectOption(select, 0);
              await waitUntil(
                () => itemTableProxy().sortMode === "id",
                "重置物品排序超时",
              );
            }
          },
          async perform() {
            const select = activeRoot().querySelector(".items-sort-select");

            await chooseSelectOption(select, 1);
          },
          verify() {
            const proxy = itemTableProxy();

            if (proxy.sortMode !== "name") {
              throw new Error(`物品排序应为 name，实际 ${proxy.sortMode}`);
            }

            return proxy.sortMode;
          },
          async cleanup() {
            const proxy = itemTableProxy();

            if (proxy.sortMode !== "id") {
              const select = activeRoot().querySelector(".items-sort-select");

              await chooseSelectOption(select, 0);
              await waitUntil(
                () => itemTableProxy().sortMode === "id",
                "重置物品排序超时",
              );
            }
          },
        },
        "message-log-scroll": {
          async reset() {
            const element = messageHistoryElement();

            element.scrollTop = 0;
            element.dispatchEvent(new Event("scroll"));
            await flushMicrotasks();
            await nextFrame();
            await nextFrame();
          },
          async perform() {
            const element = messageHistoryElement();

            element.scrollTop = element.scrollHeight;
            element.dispatchEvent(new Event("scroll"));
          },
          waitFor() {
            const element = messageHistoryElement();

            return (
              element.scrollHeight > element.clientHeight &&
              (element.textContent || "").includes("Line 1500")
            );
          },
          verify() {
            const element = messageHistoryElement();

            if (!(element.textContent || "").includes("Line 1500")) {
              throw new Error("滚动到底部后没有渲染最新消息");
            }

            return `scrollTop ${Math.round(element.scrollTop)}`;
          },
          async cleanup() {
            const element = messageHistoryElement();

            element.scrollTop = 0;
            element.dispatchEvent(new Event("scroll"));
            await flushMicrotasks();
          },
        },
        "message-log-refresh-noop": {
          async reset() {
            const proxy = messageLogProxy();

            messageLogRowsRef = proxy.rows;
            messageLogListCalls = window.__CHEAT_PERF_MESSAGE_CALLS__.list;
            await flushMicrotasks();
          },
          async perform() {
            const button = activeRoot()
              .querySelector(".mdi-refresh")
              ?.closest("button");

            if (!button) throw new Error("找不到消息记录刷新按钮");

            button.click();
          },
          verify() {
            const proxy = messageLogProxy();

            if (proxy.rows !== messageLogRowsRef) {
              throw new Error("版本未变时刷新重建了消息数组");
            }

            if (
              window.__CHEAT_PERF_MESSAGE_CALLS__.list !== messageLogListCalls
            ) {
              throw new Error("版本未变时刷新重复读取了消息列表");
            }

            return "复用 1500 行";
          },
        },
        "snapshot-create": {
          async reset() {
            captureSnapshotVariables();
            restoreSnapshotVariables();
            clearSnapshotStorage();
            await refreshSnapshotPanel();
            await waitUntil(
              () => snapshotPanelProxy().snapshots.length === 0,
              "清空快照超时",
            );
          },
          async perform() {
            await createSnapshotThroughDialog();
          },
          verify() {
            const proxy = snapshotPanelProxy();

            if (!Array.isArray(proxy.snapshots) || proxy.snapshots.length < 1) {
              throw new Error("创建快照后列表为空");
            }

            return `${proxy.snapshots.length} 份快照`;
          },
          async cleanup() {
            restoreSnapshotVariables();
            clearSnapshotStorage();
            await refreshSnapshotPanel();
          },
        },
        "snapshot-compare-diff": {
          async reset() {
            captureSnapshotVariables();
            restoreSnapshotVariables();
            clearSnapshotStorage();
            await refreshSnapshotPanel();
            await createSnapshotThroughDialog();
            mutateSnapshotVariables(1000);
            await flushMicrotasks();
          },
          async perform() {
            const button = activeRoot()
              .querySelector(".mdi-refresh")
              ?.closest("button");

            if (!button) throw new Error("找不到快照刷新按钮");

            button.click();
          },
          verify() {
            const proxy = snapshotPanelProxy();
            const diff = proxy.diff;

            if (!diff || !(diff.total > 0)) {
              throw new Error("刷新对比后没有生成差异结果");
            }

            if (!Array.isArray(diff.variables) || diff.variables.length < 100) {
              throw new Error(`变量差异数量不足: ${diff.variables?.length}`);
            }

            return `${diff.total} 处差异`;
          },
          async cleanup() {
            restoreSnapshotVariables();
            clearSnapshotStorage();
            await refreshSnapshotPanel();
          },
        },
        "feature-finder-open": {
          async reset() {
            await closeFeatureFinder();
          },
          async perform() {
            const button = document
              .querySelector(".cheat-window-drag .mdi-magnify")
              ?.closest("button");

            if (!button) throw new Error("找不到查找功能按钮");

            button.click();
          },
          verify() {
            const finder = document.querySelector(".feature-finder");
            const items = document.querySelectorAll(
              ".feature-finder__item",
            ).length;

            if (!finder) throw new Error("查找功能弹层未打开");

            if (items === 0) throw new Error("查找功能结果为空");

            return `${items} 项`;
          },
          async cleanup() {
            await closeFeatureFinder();
          },
        },
        "feature-finder-search": {
          async reset() {
            await ensureFeatureFinderOpen();

            const input = featureFinderInput();

            if (input.value !== "") {
              setInputValue(input, "");
              await flushMicrotasks();
            }

            await waitUntil(
              () =>
                document.querySelectorAll(".feature-finder__item").length >= 50,
              "重置查找功能搜索超时",
            );
          },
          async perform(caseDef) {
            setInputValue(featureFinderInput(), caseDef.query);
          },
          verify(caseDef) {
            const items = Array.from(
              document.querySelectorAll(".feature-finder__item"),
            );

            if (items.length === 0) {
              throw new Error(`查找功能搜索无结果: ${caseDef.query}`);
            }

            if (items.length >= 50) {
              throw new Error("查找功能搜索没有过滤结果");
            }

            return `${items.length} 项`;
          },
          async cleanup() {
            await closeFeatureFinder();
          },
        },
      };

      async function openPanelForCase(caseDef, item) {
        const general = findNavItem(generalKey);

        general.click();
        await waitForPanel(generalKey, generalComponent);
        await nextFrame();

        const startedAt = performance.now();

        item.click();
        await flushMicrotasks();

        const mounted = await waitForPanel(caseDef.key, caseDef.component);

        void mounted.proxy.$el.offsetHeight;
        const renderedAt = performance.now();
        const domNodes = document.querySelectorAll(
          caseDef.domSelector || DEFAULT_DOM_SELECTOR,
        ).length;

        await nextFrame();
        const framedAt = performance.now();

        return {
          renderMs: renderedAt - startedAt,
          frameMs: framedAt - startedAt,
          domNodes,
          startedAt,
          framedAt,
        };
      }

      function summarizeSamples(renderTimes, frameTimes) {
        const sortedRender = renderTimes.slice().sort((a, b) => a - b);
        const sortedFrame = frameTimes.slice().sort((a, b) => a - b);
        const middle = Math.floor(sortedRender.length / 2);
        const p95Index = Math.min(
          sortedRender.length - 1,
          Math.ceil(sortedRender.length * 0.95) - 1,
        );
        const frameP95Index = Math.min(
          sortedFrame.length - 1,
          Math.ceil(sortedFrame.length * 0.95) - 1,
        );

        return {
          renderMs: Number(sortedRender[middle].toFixed(2)),
          renderP95Ms: Number(sortedRender[p95Index].toFixed(2)),
          frameMs: Number(sortedFrame[middle].toFixed(2)),
          frameP95Ms: Number(sortedFrame[frameP95Index].toFixed(2)),
        };
      }

      const general = findNavItem(generalKey);
      const results = [];

      for (const caseDef of cases) {
        try {
          if (caseDef.kind === "stress" || caseDef.kind === "stress-warmup") {
            const panelDefs = Array.isArray(caseDef.panelDefs)
              ? caseDef.panelDefs
              : [];

            async function runCycle(measure) {
              const renders = [];
              const frames = [];

              for (const def of panelDefs) {
                const item = findNavItem(def.key);
                const startedAt = performance.now();

                item.click();
                await flushMicrotasks();
                const mounted = await waitForPanel(def.key, def.component);

                void mounted.proxy.$el.offsetHeight;
                const renderedAt = performance.now();

                await nextFrame();
                const framedAt = performance.now();

                if (measure) {
                  renders.push(renderedAt - startedAt);
                  frames.push(framedAt - startedAt);
                }
              }

              return {
                renders,
                frames,
                domNodes: document.querySelectorAll("*").length,
              };
            }

            if (caseDef.kind === "stress-warmup") {
              await runCycle(false);
              results.push({ ...caseDef });
              continue;
            }

            const firstCycle = await runCycle(true);
            const secondCycle = await runCycle(true);
            const summary = summarizeSamples(
              firstCycle.renders.concat(secondCycle.renders),
              firstCycle.frames.concat(secondCycle.frames),
            );

            results.push({
              ...caseDef,
              ...summary,
              domNodes: secondCycle.domNodes,
              domGrowthNodes: secondCycle.domNodes - firstCycle.domNodes,
              cycleDomNodes: [firstCycle.domNodes, secondCycle.domNodes],
              detail: `${panelDefs.length} 面板 × 2 轮，DOM ${firstCycle.domNodes} → ${secondCycle.domNodes}`,
            });
            continue;
          }

          const item = findNavItem(caseDef.key);

          if (caseDef.kind === "interaction") {
            const handler = interactionHandlers[caseDef.action];

            if (!handler) {
              throw new Error(`未知交互类型: ${caseDef.action}`);
            }

            general.click();
            await waitForPanel(generalKey, generalComponent);
            await nextFrame();
            item.click();
            await flushMicrotasks();
            await waitForPanel(caseDef.key, caseDef.component);
            await nextFrame();

            if (caseDef.readyText) {
              await waitUntil(
                () =>
                  (activeRoot().textContent || "").includes(caseDef.readyText),
                `等待面板内容超时: ${caseDef.readyText}`,
              );
            }

            for (let warmup = 0; warmup < 2; warmup++) {
              await handler.reset(caseDef);
              await handler.perform(caseDef, { index: warmup });
              await flushMicrotasks();

              if (typeof handler.waitFor === "function") {
                await waitUntil(
                  () => handler.waitFor(caseDef),
                  `等待交互结果超时: ${caseDef.id}`,
                  10000,
                );
              }

              await nextFrame();
            }

            const renderTimes = [];
            const frameTimes = [];
            let domNodes = 0;
            let detail = "";
            let maxLongTaskMs = 0;
            let longTaskCount = 0;

            for (let sample = 0; sample < samples; sample++) {
              await handler.reset(caseDef);
              const longTaskOffset = longTasks.length;
              const startedAt = performance.now();

              await handler.perform(caseDef, { index: sample });
              await flushMicrotasks();

              if (typeof handler.waitFor === "function") {
                await waitUntil(
                  () => handler.waitFor(caseDef),
                  `等待交互结果超时: ${caseDef.id}`,
                  10000,
                );
              }

              void activeRoot().offsetHeight;

              const renderedAt = performance.now();

              detail = handler.verify(caseDef) || "";
              domNodes = document.querySelectorAll(
                caseDef.domSelector || DEFAULT_DOM_SELECTOR,
              ).length;

              await nextFrame();
              const framedAt = performance.now();

              await new Promise((resolve) => setTimeout(resolve, 0));
              const tasks = collectLongTasks(
                longTaskOffset,
                startedAt,
                framedAt,
              );

              maxLongTaskMs = Math.max(maxLongTaskMs, tasks.maxMs);
              longTaskCount += tasks.count;
              renderTimes.push(renderedAt - startedAt);
              frameTimes.push(framedAt - startedAt);
            }

            // 复位交互状态，避免影响后续用例（例如搜索词残留导致分页只有一页）。
            if (typeof handler.cleanup === "function") {
              await handler.cleanup(caseDef);
            } else {
              await handler.reset(caseDef);
            }

            results.push({
              ...caseDef,
              ...summarizeSamples(renderTimes, frameTimes),
              domNodes,
              maxLongTaskMs: Number(maxLongTaskMs.toFixed(2)),
              longTaskCount,
              detail,
            });
            continue;
          }

          let cold = null;

          if (caseDef.key !== generalKey) {
            cold = await openPanelForCase(caseDef, item);
          }

          for (let warmup = 0; warmup < 2; warmup++) {
            await openPanelForCase(caseDef, item);
          }

          const renderTimes = [];
          const frameTimes = [];
          let domNodes = 0;
          let maxLongTaskMs = 0;
          let longTaskCount = 0;

          for (let sample = 0; sample < samples; sample++) {
            const longTaskOffset = longTasks.length;
            const measured = await openPanelForCase(caseDef, item);

            await new Promise((resolve) => setTimeout(resolve, 0));
            const tasks = collectLongTasks(
              longTaskOffset,
              measured.startedAt,
              measured.framedAt,
            );

            maxLongTaskMs = Math.max(maxLongTaskMs, tasks.maxMs);
            longTaskCount += tasks.count;
            renderTimes.push(measured.renderMs);
            frameTimes.push(measured.frameMs);
            domNodes = measured.domNodes;
          }

          const summary = summarizeSamples(renderTimes, frameTimes);
          const result = {
            ...caseDef,
            ...summary,
            domNodes,
            maxLongTaskMs: Number(maxLongTaskMs.toFixed(2)),
            longTaskCount,
          };

          if (cold) {
            result.coldRenderMs = Number(cold.renderMs.toFixed(2));
            result.coldFrameMs = Number(cold.frameMs.toFixed(2));
            result.coldDomNodes = cold.domNodes;
          }

          results.push(result);
        } catch (error) {
          results.push({
            ...caseDef,
            error: error && error.stack ? error.stack : String(error),
          });
        }
      }

      if (longTaskObserver) {
        try {
          longTaskObserver.disconnect();
        } catch (error) {
          // ignore
        }
      }

      return results;
    },
    { cases, samples },
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const scriptRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );
  const root = path.resolve(args.root || scriptRoot);
  const cases = [
    ...PANELS.map((panel) => ({
      kind: "panel",
      coldBudgetMs: DEFAULT_COLD_BUDGET_MS,
      ...panel,
    })),
    ...INTERACTIONS.map((interaction) => ({
      kind: "interaction",
      ...interaction,
    })),
    ...STRESS_CASES,
  ].filter(
    (caseDef) =>
      !args.filter ||
      `${caseDef.id} ${caseDef.title} ${caseDef.key || ""}`
        .toLowerCase()
        .includes(args.filter),
  );

  if (cases.length === 0) {
    console.error(`没有匹配的性能用例: ${args.filter}`);
    process.exit(1);
  }

  const { createPreviewServer } = await import(
    pathToFileURL(path.join(root, "tools", "preview-server.mjs")).href
  );
  const server = createPreviewServer();
  const chromeExecutable = resolveChromeExecutable();
  let chrome = null;

  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = server.address().port;

    if (!args.json) {
      console.log("真实浏览器界面性能测试");
      console.log(`Chromium: ${chromeExecutable}`);
      console.log(`数据规模: ${JSON.stringify(DATASET)}`);
      console.log(
        `用例: ${cases.length} 个，采样轮数: ${args.samples}，预算倍率: ${args.budgetScale}`,
      );
      console.log("");
    }

    chrome = await startChrome(chromeExecutable);
    await openPreviewPage(chrome, `http://127.0.0.1:${port}/preview/?debug=1`);
    await forceDefaultLocale(chrome);
    await scaleMockData(chrome);
    await expandNavigation(chrome);

    if (!args.filter) {
      const navEntries = await chrome.evaluate(() =>
        window.__CHEAT_PREVIEW_BRIDGE__.listPanels(),
      );
      const covered = new Set(PANELS.map((panel) => panel.key));
      const missing = navEntries.filter(
        (entry) => !covered.has(entry.component),
      );

      if (missing.length > 0) {
        throw new Error(
          `性能测试未覆盖导航面板: ${missing
            .map((entry) => entry.component)
            .join(", ")}`,
        );
      }

      const unknown = [...PANELS, ...INTERACTIONS].filter(
        (caseDef) =>
          !navEntries.some((entry) => entry.component === caseDef.key),
      );

      if (unknown.length > 0) {
        throw new Error(
          `性能测试引用了不存在的面板: ${unknown
            .map((caseDef) => caseDef.key)
            .join(", ")}`,
        );
      }
    }

    const measured = [];

    for (const caseDef of cases) {
      if (caseDef.kind === "stress") {
        await measureCases(chrome, [{ ...caseDef, kind: "stress-warmup" }], 1);
        await chrome.collectGarbage();
      }

      const metricsBefore = await chrome.getMetrics();
      const [rawResult] = await measureCases(chrome, [caseDef], args.samples);

      if (caseDef.kind === "stress") {
        await chrome.collectGarbage();
      }

      const metricsAfter = await chrome.getMetrics();
      const delta = (name) =>
        Number(metricsAfter[name] || 0) - Number(metricsBefore[name] || 0);
      const result = rawResult || {
        ...caseDef,
        error: "没有返回性能结果",
      };

      measured.push({
        ...result,
        layoutCount: Math.max(0, Math.round(delta("LayoutCount"))),
        recalcStyleCount: Math.max(0, Math.round(delta("RecalcStyleCount"))),
        layoutMs: Number((delta("LayoutDuration") * 1000).toFixed(2)),
        recalcStyleMs: Number((delta("RecalcStyleDuration") * 1000).toFixed(2)),
        scriptMs: Number((delta("ScriptDuration") * 1000).toFixed(2)),
        taskMs: Number((delta("TaskDuration") * 1000).toFixed(2)),
        heapUsedBytes: Math.round(Number(metricsAfter.JSHeapUsedSize) || 0),
        heapGrowthBytes: Math.round(delta("JSHeapUsedSize")),
        documentNodes: Math.round(Number(metricsAfter.Nodes) || 0),
      });
    }

    const results = measured.map((result) => {
      const failures = [];
      const budget =
        typeof result.budgetMs === "number"
          ? result.budgetMs * args.budgetScale
          : null;

      if (result.error) {
        failures.push(result.error.split("\n")[0]);
      } else {
        if (typeof result.frameMs !== "number") {
          failures.push("没有拿到下一帧耗时");
        } else if (budget !== null && result.frameMs > budget) {
          failures.push(
            `点击到下一帧 ${result.frameMs} ms 超过预算 ${Number(
              budget.toFixed(2),
            )} ms`,
          );
        }

        if (result.domNodes > result.maxDomNodes) {
          failures.push(
            `DOM 节点 ${result.domNodes} 超过预算 ${result.maxDomNodes}`,
          );
        }

        if (
          typeof result.coldFrameMs === "number" &&
          typeof result.coldBudgetMs === "number"
        ) {
          const coldBudget = result.coldBudgetMs * args.budgetScale;

          if (result.coldFrameMs > coldBudget) {
            failures.push(
              `首次打开 ${result.coldFrameMs} ms 超过预算 ${Number(
                coldBudget.toFixed(2),
              )} ms`,
            );
          }
        }

        if (
          typeof result.maxLongTaskMs === "number" &&
          budget !== null &&
          result.maxLongTaskMs > budget
        ) {
          failures.push(
            `最长长任务 ${result.maxLongTaskMs} ms 超过预算 ${Number(
              budget.toFixed(2),
            )} ms`,
          );
        }

        if (
          typeof result.maxDomGrowthNodes === "number" &&
          result.domGrowthNodes > result.maxDomGrowthNodes
        ) {
          failures.push(
            `DOM 增长 ${result.domGrowthNodes} 超过预算 ${result.maxDomGrowthNodes}`,
          );
        }

        if (
          typeof result.maxHeapGrowthBytes === "number" &&
          result.heapGrowthBytes > result.maxHeapGrowthBytes
        ) {
          failures.push(
            `JS Heap 增长 ${result.heapGrowthBytes} 字节超过预算 ${result.maxHeapGrowthBytes} 字节`,
          );
        }
      }

      return {
        ...result,
        ...(budget !== null ? { budgetMs: Number(budget.toFixed(2)) } : {}),
        ...(typeof result.coldBudgetMs === "number"
          ? {
              coldBudgetMs: Number(
                (result.coldBudgetMs * args.budgetScale).toFixed(2),
              ),
            }
          : {}),
        status: failures.length === 0 ? "passed" : "failed",
        error:
          failures.length === 0 ? null : result.error || failures.join("；"),
      };
    });
    const hasPageErrors = chrome.errors.length > 0;

    if (args.json) {
      console.log(
        JSON.stringify(
          {
            node: process.version,
            chrome: chromeExecutable,
            samples: args.samples,
            budgetScale: args.budgetScale,
            dataset: DATASET,
            pageErrors: chrome.errors,
            results,
          },
          null,
          2,
        ),
      );
    } else {
      if (hasPageErrors) {
        console.log(`页面错误: ${chrome.errors.join(" | ")}`);
      }

      const titleWidth = 38;

      console.log(
        [
          padDisplay("用例", titleWidth),
          padDisplay("首次打开", 11, "right"),
          padDisplay("渲染", 11, "right"),
          padDisplay("下一帧", 11, "right"),
          padDisplay("长任务", 9, "right"),
          padDisplay("布局", 7, "right"),
          padDisplay("DOM", 8, "right"),
          padDisplay("预算", 11, "right"),
          "  结果",
        ].join(" "),
      );
      console.log("-".repeat(126));

      for (const result of results) {
        const title = padDisplay(
          truncateDisplay(result.title, titleWidth - 2),
          titleWidth,
        );
        const cold =
          typeof result.coldFrameMs === "number"
            ? formatMs(result.coldFrameMs)
            : "-";
        const render =
          typeof result.renderMs === "number" ? formatMs(result.renderMs) : "-";
        const frame =
          typeof result.frameMs === "number" ? formatMs(result.frameMs) : "-";
        const budget =
          typeof result.budgetMs === "number" ? formatMs(result.budgetMs) : "-";
        const longTask =
          typeof result.maxLongTaskMs === "number" && result.maxLongTaskMs > 0
            ? formatMs(result.maxLongTaskMs)
            : "-";
        const layout =
          typeof result.layoutCount === "number"
            ? String(result.layoutCount)
            : "-";

        console.log(
          [
            title,
            padDisplay(cold, 11, "right"),
            padDisplay(render, 11, "right"),
            padDisplay(frame, 11, "right"),
            padDisplay(longTask, 9, "right"),
            padDisplay(layout, 7, "right"),
            padDisplay(
              typeof result.domNodes === "number"
                ? String(result.domNodes)
                : "-",
              8,
              "right",
            ),
            padDisplay(budget, 11, "right"),
            `  ${result.status === "passed" ? "PASS" : "FAIL"}`,
          ].join(" "),
        );

        if (result.error) {
          console.log(`  ${result.error.split("\n")[0]}`);
        }
      }

      const failed = results.filter((result) => result.status !== "passed");

      console.log("");
      console.log(
        "预算按「点击到下一帧」判断（包含 Vue 渲染、布局和绘制）；首次打开为面板首次挂载耗时；长任务与布局次数来自浏览器 PerformanceObserver / CDP 指标。",
      );
      console.log(
        `结果：${results.length - failed.length}/${results.length} 通过` +
          (failed.length > 0
            ? `，失败：${failed.map((result) => result.id).join(", ")}`
            : "") +
          (hasPageErrors ? "；页面出现运行时错误" : ""),
      );
    }

    if (results.some((result) => result.status !== "passed") || hasPageErrors) {
      process.exitCode = 1;
    }
  } finally {
    if (chrome) {
      await chrome.close();
    }

    server.close();
  }
}

await main();
