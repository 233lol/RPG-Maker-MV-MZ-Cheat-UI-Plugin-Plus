// @ts-check
// 浏览器 UI 预览入口。
//
// 这个页面不属于游戏运行时：先安装假引擎数据，再复用真实的
// init/setup.js 把作弊界面挂到 #app 上。面板逻辑保持原样，点击按钮可能
// 没有实际效果（预览只关心界面）。
//
// 页面内置一个诊断条：挂载失败 / 窗口不可见 / 页面报错时，会把 URL、视口、
// 窗口几何、计算样式和最近的错误直接显示在页面底部，方便没有控制台的
// 情况下反馈问题。
import { installMockGame } from "./mock-game.js";

/** @type {any} */
const previewWindow = window;

previewWindow.__CHEAT_PREVIEW__ = true;

const restoreMock = installMockGame(previewWindow);
const CHEAT_ROOT = new URL("../cheat-engine/www/cheat/", import.meta.url);
// ?debug=1 时无条件显示诊断条，便于把状态截图发给开发者。
const DEBUG = new URLSearchParams(location.search).has("debug");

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

// ---------------------------------------------------------------- 诊断信息

/** @type {string[]} */
const errorLog = [];
const MAX_ERRORS = 20;

/** @type {HTMLElement | null} */
let banner = null;
/** @type {HTMLElement | null} */
let bannerBody = null;
/** @type {string | null} */
let bannerTitle = null;

/** @param {unknown} value */
function stringify(value) {
  if (value instanceof Error) {
    return String(value.stack || value.message || value);
  }

  if (typeof value === "string") {
    return value;
  }

  try {
    return JSON.stringify(value);
  } catch (error) {
    return String(value);
  }
}

/**
 * @param {string} kind
 * @param {unknown} message
 */
function recordError(kind, message) {
  const text = `${kind}: ${stringify(message)}`;

  if (errorLog.at(-1) === text) {
    return;
  }

  errorLog.push(text);

  if (errorLog.length > MAX_ERRORS) {
    errorLog.shift();
  }

  if (banner) {
    renderBanner();
  }
}

function ensureBanner() {
  if (banner || typeof document === "undefined") {
    return banner;
  }

  banner = document.createElement("section");
  banner.id = "preview-diagnostics";
  banner.setAttribute("role", "alert");
  bannerBody = document.createElement("pre");
  bannerBody.className = "preview-diagnostics__body";

  const title = document.createElement("h2");
  title.className = "preview-diagnostics__title";
  bannerTitle = title;

  const actions = document.createElement("div");
  actions.className = "preview-diagnostics__actions";

  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "复制诊断 / Copy";
  copy.addEventListener("click", () => copyDiagnostics(copy));

  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "关闭 / Close";
  close.addEventListener("click", () => {
    banner?.remove();
    banner = null;
  });

  actions.append(copy, close);
  banner.append(title, bannerBody, actions);
  document.body.appendChild(banner);

  return banner;
}

async function copyDiagnostics(button) {
  const text = bannerBody?.textContent || "";

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      button.textContent = "已复制 / Copied";
      return;
    }
  } catch (error) {
    // 非安全上下文（局域网 HTTP）没有 clipboard API，走兜底
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.top = "-1000px";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  textarea.remove();
  button.textContent = ok ? "已复制 / Copied" : "复制失败 / Copy failed";
}

function renderBanner() {
  const element = ensureBanner();

  if (!element || !bannerBody) {
    return;
  }

  if (bannerTitle) {
    bannerTitle.textContent = DEBUG
      ? "预览诊断（debug）/ Preview diagnostics"
      : "预览界面未正常显示 / Preview diagnostics";
  }

  bannerBody.textContent = buildDiagnostics();
}

/**
 * @param {string} text
 * @param {"ok" | "error" | ""} [state]
 */
function setStatus(text, state = "") {
  const element = document.getElementById("preview-status");

  if (!element) {
    return;
  }

  element.textContent = text;
  element.classList.toggle("preview-status--ok", state === "ok");
  element.classList.toggle("preview-status--error", state === "error");
}

/**
 * @param {Element | null} element
 */
function describeElement(element) {
  if (!element) {
    return "(none)";
  }

  const id = element.id ? `#${element.id}` : "";
  const classes = [...element.classList].slice(0, 4).join(".");

  return `${element.tagName.toLowerCase()}${id}${
    classes ? `.${classes}` : ""
  }`.slice(0, 160);
}

/**
 * @param {Element | null} card
 */
function cardDetails(card) {
  if (!card) {
    return ["card: (missing)"];
  }

  const rect = card.getBoundingClientRect();
  const style = getComputedStyle(card);

  return [
    `card rect: ${Math.round(rect.x)},${Math.round(rect.y)} ${Math.round(
      rect.width,
    )}x${Math.round(rect.height)}`,
    `card inline: ${/** @type {HTMLElement} */ (card).getAttribute("style")}`,
    `card computed: display=${style.display} visibility=${style.visibility} opacity=${style.opacity} z-index=${style.zIndex} position=${style.position}`,
  ];
}

function buildDiagnostics() {
  const app = document.getElementById("app");
  const card = app?.querySelector(".cheat-window") || null;
  const previewBar = document.querySelector(".preview-bar");
  const bridge = previewWindow.__CHEAT_PREVIEW_BRIDGE__;
  const appearanceKeys = [];
  const cardRect = card ? card.getBoundingClientRect() : null;
  const marker = cardRect
    ? document.elementFromPoint(
        Math.min(
          window.innerWidth - 1,
          Math.max(0, cardRect.left + cardRect.width / 2),
        ),
        Math.min(
          window.innerHeight - 1,
          Math.max(0, cardRect.top + cardRect.height / 2),
        ),
      )
    : null;
  const appStyle = app ? getComputedStyle(app) : null;

  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);

      if (key && key.includes("appearance")) {
        appearanceKeys.push(`${key} => ${localStorage.getItem(key)}`);
      }
    }
  } catch (error) {
    appearanceKeys.push(`(localStorage 读取失败: ${stringify(error)})`);
  }

  return [
    `url: ${location.href}`,
    `viewport: ${window.innerWidth}x${window.innerHeight} dpr=${window.devicePixelRatio} hasFocus=${document.hasFocus()}`,
    `toolbar: ${previewBar ? Math.round(previewBar.getBoundingClientRect().height) + "px" : "(missing)"}`,
    `bridge: ${bridge ? "ready" : "missing"}`,
    `#app children: ${app ? app.children.length : "(no #app)"}`,
    `#app html length: ${app ? app.innerHTML.length : 0}`,
    `#app computed: position=${appStyle?.position} z-index=${appStyle?.zIndex} display=${appStyle?.display} visibility=${appStyle?.visibility} pointer-events=${appStyle?.pointerEvents}`,
    ...cardDetails(card),
    `element at card center: ${describeElement(marker)}${
      card && marker && !card.contains(marker) && marker !== card
        ? " （可能被其他元素遮挡）"
        : ""
    }`,
    `appearance storage: ${appearanceKeys.length ? appearanceKeys.join(" | ") : "(none)"}`,
    "",
    "recent errors:",
    ...(errorLog.length ? errorLog : ["(none)"]),
    "",
    "提示：打开浏览器 DevTools 的 Console 可以看到完整堆栈。",
  ].join("\n");
}

function showDiagnostics() {
  setStatus("诊断信息已显示", "error");
  renderBanner();
}

/** @param {unknown} reason */
function reasonText(reason) {
  return reason instanceof Error ? reason.stack || reason.message : reason;
}

window.addEventListener("error", (event) => {
  recordError("window.error", event.error || event.message);
});

window.addEventListener("unhandledrejection", (event) => {
  recordError("unhandledrejection", reasonText(event.reason));
});

const originalConsoleError = console.error.bind(console);

console.error = (...args) => {
  recordError("console.error", args.map(stringify).join(" "));
  originalConsoleError(...args);
};

/**
 * 挂载完成后检查窗口是否真的可见；不可见时把原因显示出来。
 *
 * @param {string} reason
 * @param {boolean} [report] 只有最后一次检查才弹诊断条，避免首帧渲染误报
 */
function diagnose(reason, report = true) {
  const app = document.getElementById("app");
  const card = app?.querySelector(".cheat-window") || null;

  if (!card) {
    if (report) {
      recordError(
        reason,
        "找不到 .cheat-window —— 面板外壳没有渲染（查看下方错误）",
      );
      showDiagnostics();
    }
    return false;
  }

  const rect = card.getBoundingClientRect();
  const style = getComputedStyle(card);
  const opacity = Number(style.opacity);
  const invisible =
    rect.width < 2 ||
    rect.height < 2 ||
    rect.bottom <= 0 ||
    rect.right <= 0 ||
    rect.left >= window.innerWidth ||
    rect.top >= window.innerHeight ||
    style.display === "none" ||
    style.visibility === "hidden" ||
    (Number.isFinite(opacity) && opacity < 0.02);

  if (invisible) {
    if (report) {
      recordError(reason, "窗口已挂载但不可见（尺寸 / 位置 / 透明度异常）");
      showDiagnostics();
    }
    return false;
  }

  return true;
}

// 首帧可能还没算好尺寸：等渲染稳定后再检查，失败重试几次。
function verifyMount(retries = 3) {
  if (diagnose("post-mount", false)) {
    setStatus("窗口已显示", "ok");

    if (DEBUG) {
      renderBanner();
    }
    return;
  }

  if (retries > 0) {
    setTimeout(() => verifyMount(retries - 1), 500);
    return;
  }

  setStatus("窗口不可见", "error");
  diagnose("post-mount", true);
}

// ---------------------------------------------------------------- 工具栏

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

function onPreviewReady() {
  setupToolbar();
  // 等 Vue 完成首帧 + 尺寸计算后再检查窗口是否可见。
  requestAnimationFrame(() => {
    requestAnimationFrame(() => setTimeout(() => verifyMount(), 200));
  });
}

document.addEventListener("cheat-preview-ready", onPreviewReady, {
  once: true,
});

// 暴露给手动排查：控制台执行 __CHEAT_PREVIEW_DIAGNOSE__("manual") 可重新检查。
previewWindow.__CHEAT_PREVIEW_DIAGNOSE__ = diagnose;

try {
  await import(new URL("init/setup.js", CHEAT_ROOT).href);
} catch (error) {
  restoreMock();
  recordError("setup.import", error);
  showDiagnostics();
}
