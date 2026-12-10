/**
 * 面板筛选 / 分页状态的持久化。
 *
 * 所有面板共用一个 `panel-state.json`，按面板 id 存一段 JSON：
 *   { "item-table-weapon": { "search": "剑", "pagination": { ... } } }
 *
 * 值在写入前按面板提供的默认值做一次类型收敛，避免旧版本 / 手工改坏的
 * 字段把 v-model 变成错误类型。写入做 300ms 防抖，拖动分页时不会每帧写盘。
 */
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";

const STORAGE_KEY = "panels";
const WRITE_DELAY_MS = 300;

let storage: KeyValueStorage | null = null;
let cache: Record<string, any> | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;

function getStorage(): KeyValueStorage {
  if (!storage) {
    storage = new KeyValueStorage(getCheatSettingsPath("panel-state.json"));
  }

  return storage;
}

function readAll(): Record<string, any> {
  if (cache) {
    return cache;
  }

  try {
    const raw = getStorage().getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};

    cache =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : {};
  } catch (error: any) {
    console.warn("[cheat plugin] 读取面板状态失败，按空状态处理", error);
    cache = {};
  }

  return cache || {};
}

function sanitizeValue(value: any, fallback: any): any {
  if (Array.isArray(fallback)) {
    if (!Array.isArray(value)) {
      return fallback.slice();
    }

    const template = fallback[0];

    if (template && typeof template === "object") {
      return value.map((item) => sanitizeValue(item, template));
    }

    return value;
  }

  if (fallback && typeof fallback === "object") {
    const source =
      value && typeof value === "object" && !Array.isArray(value) ? value : {};
    const result: Record<string, any> = {};

    for (const [key, defaultValue] of Object.entries(fallback)) {
      result[key] = sanitizeValue(source[key], defaultValue);
    }

    return result;
  }

  if (typeof fallback === "number") {
    return typeof value === "number" && Number.isFinite(value)
      ? value
      : fallback;
  }

  if (typeof fallback === "boolean") {
    return typeof value === "boolean" ? value : fallback;
  }

  if (typeof fallback === "string") {
    return typeof value === "string" ? value : fallback;
  }

  return value === undefined ? fallback : value;
}

function cloneJson(value: any): any {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error: any) {
    return value;
  }
}

export function flushPanelState(): void {
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }

  if (!cache) {
    return;
  }

  try {
    getStorage().setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch (error: any) {
    console.warn("[cheat plugin] 写入面板状态失败", error);
  }
}

function scheduleWrite(): void {
  if (writeTimer) {
    clearTimeout(writeTimer);
  }

  writeTimer = setTimeout(flushPanelState, WRITE_DELAY_MS);
}

/**
 * 读取某个面板的状态；缺失 / 损坏字段回退到 defaults。
 */
export function loadPanelState(
  panelId: string,
  defaults: Record<string, unknown> = {},
): Record<string, unknown> {
  const all = readAll();
  const saved = all[panelId];

  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    return cloneJson(defaults);
  }

  return sanitizeValue(saved, defaults);
}

/**
 * 保存某个面板的状态（防抖）。
 */
export function savePanelState(
  panelId: string,
  state: Record<string, unknown>,
): void {
  if (!panelId) {
    return;
  }

  const all = readAll();
  all[panelId] = cloneJson(state);
  scheduleWrite();
}

/**
 * 面板 mixin：mounted 时恢复，之后深度监听快照并自动保存。
 *
 * 组件需要提供：
 * - `panelStateId`：字符串或 computed
 * - `getPanelStateSnapshot()`：返回要持久化的对象
 * - `applyPanelState(state)`：可选，默认把字段写回组件
 */
export const panelStateMixin = {
  mounted() {
    const panelId = this.panelStateId;

    if (!panelId) {
      return;
    }

    const defaults = this.getPanelStateSnapshot();

    // 恢复状态期间置标记：带 watcher 的面板（例如全局变量面板）不要在
    // 恢复 search / rootFilter 时顺手把分页重置到第 1 页或清空搜索词。
    // watcher 在 pre-flush 阶段执行，早于 $nextTick 回调，标记仍然有效。
    this.__restoringPanelState = true;

    try {
      this.applyPanelState(loadPanelState(panelId, defaults));
    } finally {
      this.$nextTick(() => {
        this.__restoringPanelState = false;
      });
    }

    this.__panelStateUnwatch = this.$watch(
      () => this.getPanelStateSnapshot(),
      (state) => savePanelState(panelId, state),
      { deep: true },
    );
  },

  deactivated() {
    // 面板被 keep-alive 缓存时不再走 beforeUnmount，切走时立即落盘。
    flushPanelState();
  },

  beforeUnmount() {
    if (this.__panelStateUnwatch) {
      this.__panelStateUnwatch();
      this.__panelStateUnwatch = null;
    }

    // 切换面板 / 关闭窗口时立即落盘，不等 300ms 防抖
    flushPanelState();
  },

  methods: {
    getPanelStateSnapshot() {
      return {};
    },

    applyPanelState(state) {
      for (const [key, value] of Object.entries(state || {})) {
        this[key] = value;
      }
    },
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", flushPanelState);
}
