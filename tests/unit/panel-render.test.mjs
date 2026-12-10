import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// 模板在构建期编译成 render 函数，单测通常只调用 methods / data，不会真正
// 执行模板。这里用自定义 host renderer 挂载全部面板（Vuetify 标签用轻量
// stub 代替），把模板里的拼写错误、未定义 helper、slot 表达式异常挡在 CI 里。
//
// 引擎全局 / DOM / 定时器都替换成最小桩：面板的 created / mounted 可以正常
// 跑完，但不会真的扫描 window、写文件或启动轮询。

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const srcPanels = path.join(repoRoot, "cheat-engine/src/panels");
const srcComponents = path.join(repoRoot, "cheat-engine/src/components");
const builtPanels = path.join(repoRoot, "cheat-engine/www/cheat/panels");
const vueLib = path.join(repoRoot, "cheat-engine/www/cheat/libs/vue.js");

const noop = () => {};

function makeElement() {
  return {
    style: {},
    classList: { add: noop, remove: noop },
    setAttribute: noop,
    appendChild: noop,
    removeChild: noop,
    select: noop,
    focus: noop,
    querySelector: () => null,
    contains: () => false,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    getContext: () => null,
  };
}

// 在 import 面板之前准备好全局环境：面板模块加载时会读 Utils / localStorage，
// created / mounted 会访问 window、document 与定时器。
const originalGlobals = new Map();
const runtimeGlobals = {
  Utils: { isNwjs: () => false, RPGMAKER_NAME: "MZ" },
  localStorage: { getItem: () => null, setItem: noop },
  window: globalThis,
  document: {
    activeElement: null,
    addEventListener: noop,
    removeEventListener: noop,
    documentElement: { lang: "" },
    querySelector: () => null,
    createElement: makeElement,
    body: { appendChild: noop, removeChild: noop },
  },
  addEventListener: noop,
  removeEventListener: noop,
  dispatchEvent: noop,
  // Vuetify 在浏览器环境会探测 CSS.supports；Node 没有这个全局对象。
  CSS: { supports: () => false },
  setInterval: () => 0,
  clearInterval: noop,
  setTimeout: () => 0,
  clearTimeout: noop,
  requestAnimationFrame: noop,
  cancelAnimationFrame: noop,
  requestIdleCallback: noop,
  cancelIdleCallback: noop,
  IntersectionObserver: class {
    observe() {}
    disconnect() {}
  },
};

const ENGINE_GLOBALS = [
  "$gamePlayer",
  "$gameParty",
  "$gameMap",
  "$gameSystem",
  "$gameActors",
  "$gameTroop",
  "$gameSwitches",
  "$gameVariables",
  "$gameTemp",
  "$gameScreen",
  "$gameTimer",
  "$dataMap",
  "$dataMapInfos",
  "$dataActors",
  "$dataClasses",
  "$dataSkills",
  "$dataItems",
  "$dataWeapons",
  "$dataArmors",
  "$dataStates",
  "$dataEnemies",
  "$dataTroops",
  "$dataCommonEvents",
  "$dataTilesets",
  "DataManager",
  "SceneManager",
  "BattleManager",
  "Scene_Title",
  "Scene_Boot",
  "Scene_Map",
  "Scene_Battle",
  "Scene_Save",
  "Scene_Load",
  "Scene_Debug",
  "Window_Message",
  "Window_ScrollText",
  "Window_BattleLog",
  "Game_Actor",
  "Game_Player",
  "Input",
  "TouchInput",
  "Graphics",
  "ImageManager",
  "AudioManager",
  "SoundManager",
  "TextManager",
  "ConfigManager",
  "StorageManager",
  "PluginManager",
  "JsonEx",
  "LZString",
  "pako",
];

function setGlobal(name, value) {
  if (!originalGlobals.has(name)) {
    originalGlobals.set(
      name,
      Object.getOwnPropertyDescriptor(globalThis, name) || null,
    );
  }

  // 直接赋值会经过 Node 自带的 localStorage getter（会打印实验性警告），
  // 这里用 defineProperty 覆盖掉 getter / setter。
  Object.defineProperty(globalThis, name, {
    configurable: true,
    writable: true,
    value,
  });
}

for (const [name, value] of Object.entries(runtimeGlobals)) {
  setGlobal(name, value);
}

for (const name of ENGINE_GLOBALS) {
  setGlobal(name, undefined);
}

after(() => {
  for (const [name, descriptor] of originalGlobals) {
    if (descriptor) {
      Object.defineProperty(globalThis, name, descriptor);
    } else {
      delete globalThis[name];
    }
  }
});

function collectVuetifyTags(dirs) {
  const tags = new Set();

  for (const dir of dirs) {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith(".vue")) continue;

      const source = readFileSync(path.join(dir, name), "utf8");
      for (const match of source.matchAll(/<(v-[a-z0-9-]+)/g)) {
        tags.add(match[1]);
      }
    }
  }

  return [...tags];
}

function createHostRenderer(createRenderer) {
  const nodeOps = {
    createElement: (tag) => ({ tag, children: [], props: {} }),
    createText: (text) => ({ text }),
    createComment: (text) => ({ comment: text }),
    setText: (node, text) => {
      node.text = text;
    },
    setElementText: (el, text) => {
      el.text = text;
    },
    insert: (child, parent, anchor) => {
      child.parent = parent;
      const index = anchor ? parent.children.indexOf(anchor) : -1;
      if (index >= 0) parent.children.splice(index, 0, child);
      else parent.children.push(child);
    },
    remove: (child) => {
      const parent = child.parent;
      if (!parent) return;
      const index = parent.children.indexOf(child);
      if (index >= 0) parent.children.splice(index, 1);
    },
    parentNode: (node) => node.parent || null,
    nextSibling: (node) => {
      const parent = node.parent;
      if (!parent) return null;
      const index = parent.children.indexOf(node);
      return parent.children[index + 1] || null;
    },
    querySelector: () => null,
    setScopeId: noop,
    cloneNode: (node) => node,
    insertStaticContent: () => null,
    patchProp: noop,
  };

  return createRenderer(nodeOps);
}

test("全部面板都能真正执行一次模板 render（Vuetify 用 stub）", async () => {
  const { createRenderer } = await import(pathToFileURL(vueLib).href);
  const renderer = createHostRenderer(createRenderer);
  const tags = collectVuetifyTags([srcPanels, srcComponents]);
  const Stub = {
    methods: {
      // SaveRecallPanel.mounted 会对 $refs.locationAliasField 调 focus()
      focus() {},
    },
    render() {
      return this.$slots.default ? this.$slots.default() : null;
    },
  };
  // 物品 / 武器 / 防具是同一个工厂生成的薄包装，真正渲染逻辑在 ItemTableTab
  // （已在下面的列表里单独挂载）；它们直接 import Vuetify 组件，需要完整
  // Vuetify defaults 才能跑，所以这里不重复挂载。
  const FACTORY_WRAPPERS = new Set([
    "ArmorSettingPanel.js",
    "ItemSettingPanel.js",
    "WeaponSettingPanel.js",
  ]);
  const panelFiles = readdirSync(builtPanels).filter(
    (name) => name.endsWith(".js") && !FACTORY_WRAPPERS.has(name),
  );

  assert.ok(panelFiles.length >= 20, `面板数量异常: ${panelFiles.length}`);

  const failures = [];

  for (const file of panelFiles) {
    const name = file.replace(/\.js$/, "");
    const mod = await import(pathToFileURL(path.join(builtPanels, file)).href);

    // ItemDatabasePanel 是工厂函数，不是可直接挂载的面板组件。
    if (!mod.default) {
      continue;
    }

    const errors = [];
    const root = { children: [] };
    const app = renderer.createApp(mod.default);

    for (const tag of tags) {
      app.component(tag, Stub);
    }

    app.config.warnHandler = (message) => {
      // stub 已覆盖模板里的全部 v-* 标签；这里只关心真正的运行时告警。
      if (!message.includes("Failed to resolve component")) {
        errors.push(`warn: ${message}`);
      }
    };
    app.config.errorHandler = (error) => {
      errors.push(`error: ${error && error.message ? error.message : error}`);
    };

    try {
      app.mount(root);
      assert.ok(root.children.length > 0, `${name} 没有渲染出任何节点`);
    } catch (error) {
      errors.push(`mount: ${error && error.stack ? error.stack : error}`);
    } finally {
      try {
        app.unmount();
      } catch (error) {
        errors.push(
          `unmount: ${error && error.message ? error.message : error}`,
        );
      }
    }

    if (errors.length > 0) {
      failures.push(`${name}\n  ${errors.join("\n  ")}`);
    }
  }

  assert.deepEqual(failures, [], failures.join("\n\n"));
});
