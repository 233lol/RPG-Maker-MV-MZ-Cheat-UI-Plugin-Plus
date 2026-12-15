/**
 * 面板筛选 / 分页状态的持久化。
 *
 * 每个面板在 `panel-state.json` 里占一个独立 key（`panel:<id>`）：
 *   { "panel:item-table-weapon": "{\"search\":\"剑\",...}" }
 *
 * 以前所有面板共用 `panels` 一个 key，主窗口和独立窗口会各自缓存整份
 * 状态并整体写回，后写的窗口会把另一个窗口刚保存的面板状态覆盖掉。
 * 改成按面板写 key 后，两个窗口只更新自己改过的面板；旧版本的 `panels`
 * 数据仍会在读取时迁移过来。
 *
 * 值在写入前按面板提供的默认值做一次类型收敛，避免旧版本 / 手工改坏的
 * 字段把 v-model 变成错误类型。写入做 300ms 防抖，拖动分页时不会每帧写盘。
 */
import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";

const STORAGE_KEY = "panels";
const PANEL_KEY_PREFIX = "panel:";
const WRITE_DELAY_MS = 300;

let storage: KeyValueStorage | null = null;
let cache: Record<string, any> | null = null;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let legacyDataLoaded = false;
let legacyPanelIds = new Set<string>();
let processedLegacyIds = new Set<string>();
const pendingPanelIds = new Set<string>();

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
    const raw = getStorage().getItemFresh(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;

    if (raw && parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      cache = parsed;
      legacyDataLoaded = true;
      legacyPanelIds = new Set(Object.keys(parsed));
    } else {
      cache = {};
      legacyDataLoaded = false;
      legacyPanelIds = new Set();
    }
  } catch (error: any) {
    console.warn("[cheat plugin] 读取面板状态失败，按空状态处理", error);
    cache = {};
  }

  return cache || {};
}

// 读取按面板拆分的 key；损坏 / 非对象时返回 found:false，让调用方回退到
// 旧版 `panels` 数据。这里用 getItemFresh：另一个窗口刚写入的状态必须可见。
function readPanelStateFromStorage(panelId: string): {
  found: boolean;
  value?: any;
} {
  if (!panelId) {
    return { found: false };
  }

  let raw: string | null;

  try {
    raw = getStorage().getItemFresh(`${PANEL_KEY_PREFIX}${panelId}`);
  } catch (error: any) {
    // 存储本身不可读：readAll() 已经记录过读取失败，这里不再重复警告。
    return { found: false };
  }

  if (!raw) {
    return { found: false };
  }

  try {
    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { found: true, value: parsed };
    }
  } catch (error: any) {
    console.warn(
      `[cheat plugin] 读取面板状态 ${panelId} 失败，回退到旧格式`,
      error,
    );
  }

  return { found: false };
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

  if (cache && pendingPanelIds.size > 0) {
    try {
      const values: Record<string, string> = {};

      for (const panelId of pendingPanelIds) {
        values[`${PANEL_KEY_PREFIX}${panelId}`] = JSON.stringify(
          cache[panelId] ?? {},
        );
      }

      // 一次读盘 + 一次原子写入所有待保存面板，避免多个面板各写一遍整文件。
      getStorage().setItems(values);

      for (const panelId of pendingPanelIds) {
        if (legacyPanelIds.has(panelId)) {
          processedLegacyIds.add(panelId);
        }
      }

      pendingPanelIds.clear();
    } catch (error: any) {
      // 保留 pendingPanelIds，下次 flush 可以重试
      console.warn("[cheat plugin] 写入面板状态失败", error);
    }
  }

  removeLegacyStateIfMigrated();
}

// 旧版 `panels` 里的条目全部处理完（迁移或确认无需迁移）且迁移写入成功后，
// 删除旧 key，避免新格式之外一直留着一份冗余数据。
function removeLegacyStateIfMigrated(): void {
  if (!legacyDataLoaded || pendingPanelIds.size > 0) {
    return;
  }

  for (const panelId of legacyPanelIds) {
    if (!processedLegacyIds.has(panelId)) {
      return;
    }
  }

  try {
    getStorage().removeItem(STORAGE_KEY);
  } catch (error: any) {
    console.warn("[cheat plugin] 清理旧面板状态失败", error);
    return;
  }

  legacyDataLoaded = false;
  legacyPanelIds = new Set();
  processedLegacyIds = new Set();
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
  if (!panelId) {
    return cloneJson(defaults);
  }

  const all = readAll();
  const stored = readPanelStateFromStorage(panelId);

  if (stored.found) {
    // 同步到本窗口缓存，避免之后整份写回时又用旧值覆盖它。
    all[panelId] = cloneJson(stored.value);
    processedLegacyIds.add(panelId);
    return sanitizeValue(stored.value, defaults);
  }

  const saved = all[panelId];

  if (!saved || typeof saved !== "object" || Array.isArray(saved)) {
    // 旧格式里的非对象条目无法迁移，但已经确认处理过，可以随后清理。
    if (legacyPanelIds.has(panelId)) {
      processedLegacyIds.add(panelId);
    }

    return cloneJson(defaults);
  }

  // 旧版本的 `panels` 数据：读一次后按新格式懒迁移，下次 flush 写回。
  if (legacyDataLoaded) {
    pendingPanelIds.add(panelId);
    scheduleWrite();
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
  pendingPanelIds.add(panelId);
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
      (state: any) => savePanelState(panelId, state),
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

    applyPanelState(state: any) {
      for (const [key, value] of Object.entries(state || {})) {
        this[key] = value;
      }
    },
  },
};

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", flushPanelState);
}
