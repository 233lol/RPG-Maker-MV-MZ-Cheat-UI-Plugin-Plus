// 真实浏览器里的面板点击性能测试。
//
// 之前的 tests/perf/run.mjs 只测纯 JS 逻辑，看不到 Vue / Vuetify 渲染、
// DOM 节点创建和样式布局的开销。这里用无头 Chromium 打开 preview 页面，
// 放大演示数据后真实点击左侧导航切换面板，测量从点击到面板挂载、布局
// 完成以及下一帧绘制的耗时。

import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const DEFAULT_SAMPLES = 5;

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
    budgetMs: 120,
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

function parseArgs(argv) {
  const args = {
    filter: "",
    json: false,
    samples: Number(process.env.PERF_SAMPLES) || DEFAULT_SAMPLES,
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
  --filter=<文本>   只运行包含匹配文本的面板用例
  --root=<目录>     指定要预览的仓库目录（默认当前脚本所在仓库）
  --json            输出 JSON

环境变量:
  CHROME_PATH       指定 Chromium / Chrome 可执行文件
  PERF_SAMPLES      每个面板采样轮数，默认 ${DEFAULT_SAMPLES}`);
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

  if (typeof process.getuid === "function" && process.getuid() === 0) {
    args.push("--no-sandbox");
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

  return { send, evaluate, close, errors };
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

    window.__CHEAT_MESSAGE_HISTORY__ = {
      version: () => 1,
      list(query = "") {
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

function measurePanels(chrome, panels, samples) {
  return chrome.evaluate(
    async ({ panels, samples }) => {
      const bridge = window.__CHEAT_PREVIEW_BRIDGE__;
      const appElement = document.getElementById("app");

      function findComponent(name) {
        const root = appElement ? appElement._vnode : null;
        const seen = new Set();

        function walk(node, depth) {
          if (
            !node ||
            typeof node !== "object" ||
            depth > 100 ||
            seen.has(node)
          ) {
            return null;
          }

          seen.add(node);

          if (node.component) {
            const instance = node.component;

            if (instance.type && instance.type.name === name) {
              const proxy = instance.proxy;
              const el = proxy && proxy.$el;

              if (!(el && el.nodeType === 1 && el.isConnected === false)) {
                return instance;
              }
            }

            const found = walk(instance.subTree, depth + 1);

            if (found) return found;
          }

          if (Array.isArray(node.children)) {
            for (const child of node.children) {
              const found = walk(child, depth + 1);

              if (found) return found;
            }
          }

          if (node.suspense?.activeBranch) {
            const found = walk(node.suspense.activeBranch, depth + 1);

            if (found) return found;
          }

          return null;
        }

        return walk(root, 0);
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
        const item = items.find(
          (candidate) =>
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

        while (performance.now() < deadline) {
          if (bridge.currentPanel() === key) {
            const panel = findComponent(component);

            if (panel?.proxy?.$el?.isConnected) {
              return panel;
            }
          }

          await new Promise((resolve) => setTimeout(resolve, 1));
        }

        throw new Error(`等待面板挂载超时: ${key}`);
      }

      async function nextFrame() {
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }

      const general = findNavItem("general-panel");
      const results = [];

      for (const panel of panels) {
        const item = findNavItem(panel.key);
        const renderTimes = [];
        const frameTimes = [];
        let domNodes = 0;

        // 预热：触发异步组件加载，并让 keep-alive 建立缓存。
        for (let warmup = 0; warmup < 2; warmup++) {
          general.click();
          await waitForPanel("general-panel", "GeneralPanel");
          await nextFrame();

          item.click();
          await waitForPanel(panel.key, panel.component);
          await nextFrame();
        }

        for (let sample = 0; sample < samples; sample++) {
          general.click();
          await waitForPanel("general-panel", "GeneralPanel");
          await nextFrame();

          const startedAt = performance.now();

          item.click();
          await Promise.resolve();
          await Promise.resolve();

          const mounted = await waitForPanel(panel.key, panel.component);

          void mounted.proxy.$el.offsetHeight;
          const renderedAt = performance.now();

          await nextFrame();
          const framedAt = performance.now();

          renderTimes.push(renderedAt - startedAt);
          frameTimes.push(framedAt - startedAt);
          domNodes = document.querySelectorAll(".cheat-panel-scroll *").length;
        }

        const sortedRender = renderTimes.slice().sort((a, b) => a - b);
        const sortedFrame = frameTimes.slice().sort((a, b) => a - b);
        const middle = Math.floor(sortedRender.length / 2);

        results.push({
          ...panel,
          renderMs: Number(sortedRender[middle].toFixed(2)),
          renderP95Ms: Number(
            sortedRender[
              Math.min(
                sortedRender.length - 1,
                Math.ceil(sortedRender.length * 0.95) - 1,
              )
            ].toFixed(2),
          ),
          frameMs: Number(sortedFrame[middle].toFixed(2)),
          domNodes,
        });
      }

      return results;
    },
    { panels, samples },
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const scriptRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );
  const root = path.resolve(args.root || scriptRoot);
  const panels = PANELS.filter(
    (panel) =>
      !args.filter ||
      `${panel.id} ${panel.title} ${panel.key}`
        .toLowerCase()
        .includes(args.filter),
  );

  if (panels.length === 0) {
    console.error(`没有匹配的面板用例: ${args.filter}`);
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
      console.log("真实浏览器面板点击性能测试");
      console.log(`Chromium: ${chromeExecutable}`);
      console.log(`数据规模: ${JSON.stringify(DATASET)}`);
      console.log(`采样轮数: ${args.samples}`);
      console.log("");
    }

    chrome = await startChrome(chromeExecutable);
    await openPreviewPage(chrome, `http://127.0.0.1:${port}/preview/?debug=1`);
    await scaleMockData(chrome);
    await expandNavigation(chrome);

    const measured = await measurePanels(chrome, panels, args.samples);
    const results = measured.map((result) => {
      const failures = [];

      if (result.frameMs > result.budgetMs) {
        failures.push(
          `点击到下一帧 ${result.frameMs} ms 超过预算 ${result.budgetMs} ms`,
        );
      }

      if (result.domNodes > result.maxDomNodes) {
        failures.push(
          `DOM 节点 ${result.domNodes} 超过预算 ${result.maxDomNodes}`,
        );
      }

      return {
        ...result,
        status: failures.length === 0 ? "passed" : "failed",
        error: failures.length === 0 ? null : failures.join("；"),
      };
    });

    if (args.json) {
      console.log(
        JSON.stringify(
          {
            node: process.version,
            chrome: chromeExecutable,
            samples: args.samples,
            dataset: DATASET,
            pageErrors: chrome.errors,
            results,
          },
          null,
          2,
        ),
      );
    } else {
      if (chrome.errors.length > 0) {
        console.log(`页面错误: ${chrome.errors.join(" | ")}`);
      }

      const titleWidth = 40;

      console.log(
        `${"面板".padEnd(titleWidth)} ${"点击→渲染".padStart(11)} ${"下一帧".padStart(11)} ${"DOM".padStart(8)} ${"预算".padStart(10)}  结果`,
      );
      console.log("-".repeat(96));

      for (const result of results) {
        const title =
          result.title.length > 30
            ? `${result.title.slice(0, 29)}…`
            : result.title;

        console.log(
          `${title.padEnd(titleWidth)} ${`${result.renderMs.toFixed(1)} ms`.padStart(11)} ${`${result.frameMs.toFixed(1)} ms`.padStart(11)} ${String(result.domNodes).padStart(8)} ${`${result.budgetMs} ms`.padStart(10)}  ${result.status === "passed" ? "PASS" : "FAIL"}`,
        );

        if (result.error) {
          console.log(`  ${result.error}`);
        }
      }

      const failed = results.filter((result) => result.status !== "passed");

      console.log("");
      console.log("预算按「点击到下一帧」判断（包含 Vue 渲染、布局和绘制）。");
      console.log(
        `结果：${results.length - failed.length}/${results.length} 通过` +
          (failed.length > 0
            ? `，失败：${failed.map((result) => result.id).join(", ")}`
            : ""),
      );
    }

    if (results.some((result) => result.status !== "passed")) {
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
