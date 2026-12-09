// @ts-check
// 浏览器 UI 预览入口。
//
// 这个页面不属于游戏运行时：先安装假引擎数据，再复用真实的
// init/setup.js 把作弊界面挂到 #app 上。面板逻辑保持原样，点击按钮可能
// 没有实际效果（预览只关心界面）。
import { installMockGame } from "./mock-game.js";

/** @type {any} */
const previewWindow = window;

previewWindow.__CHEAT_PREVIEW__ = true;

const restoreMock = installMockGame(previewWindow);
const CHEAT_ROOT = new URL("../cheat-engine/www/cheat/", import.meta.url);

const STYLE_SHEETS = [
  "css/roboto.css",
  "css/materialdesignicons.css",
  "css/vuetify.css",
  "css/main.css",
];

for (const href of STYLE_SHEETS) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(href, CHEAT_ROOT).href;
  document.head.appendChild(link);
}

document
  .getElementById("preview-reload")
  ?.addEventListener("click", () => location.reload());

/**
 * @param {HTMLSelectElement | null} select
 * @param {Array<{ value: string, label: string }>} entries
 * @param {string} selected
 */
function fillSelect(select, entries, selected) {
  if (!select) {
    return;
  }

  select.textContent = "";

  for (const entry of entries) {
    const option = document.createElement("option");
    option.value = entry.value;
    option.textContent = entry.label;
    select.appendChild(option);
  }

  select.value = selected;
}

function fillPanelSelect() {
  const bridge = previewWindow.__CHEAT_PREVIEW_BRIDGE__;

  if (!bridge) {
    return;
  }

  fillSelect(
    /** @type {HTMLSelectElement | null} */ (
      document.getElementById("preview-panel")
    ),
    bridge.listPanels().map((item) => ({
      value: item.component,
      label: item.name,
    })),
    bridge.currentPanel(),
  );
}

function fillLocaleSelect() {
  const bridge = previewWindow.__CHEAT_PREVIEW_BRIDGE__;

  if (!bridge) {
    return;
  }

  fillSelect(
    /** @type {HTMLSelectElement | null} */ (
      document.getElementById("preview-locale")
    ),
    bridge.locales().map((item) => ({
      value: item.value,
      label: item.title,
    })),
    bridge.getLocale(),
  );
}

function setupToolbar() {
  const bridge = previewWindow.__CHEAT_PREVIEW_BRIDGE__;

  if (!bridge) {
    return;
  }

  fillPanelSelect();
  fillLocaleSelect();

  const panelSelect = /** @type {HTMLSelectElement | null} */ (
    document.getElementById("preview-panel")
  );
  const localeSelect = /** @type {HTMLSelectElement | null} */ (
    document.getElementById("preview-locale")
  );

  panelSelect?.addEventListener("change", () => {
    bridge.openPanel(panelSelect.value);
  });

  localeSelect?.addEventListener("change", () => {
    bridge.setLocale(localeSelect.value);
    // t() 是响应式的；等 Vue 重新求值后再刷新下拉框里的面板名称。
    setTimeout(() => {
      fillPanelSelect();
      fillLocaleSelect();
    }, 0);
  });

  document.addEventListener("cheat-preview-panel-changed", (event) => {
    const panel = /** @type {CustomEvent} */ (event).detail;

    if (panelSelect && panel) {
      panelSelect.value = panel;
    }
  });
}

document.addEventListener("cheat-preview-ready", setupToolbar, { once: true });

try {
  await import(new URL("init/setup.js", CHEAT_ROOT).href);
} catch (error) {
  restoreMock();
  console.error("[cheat preview] 启动失败", error);
  document.body.insertAdjacentHTML(
    "beforeend",
    `<pre class="preview-error">${String(
      (error && /** @type {any} */ (error).stack) || error,
    )}</pre>`,
  );
}
