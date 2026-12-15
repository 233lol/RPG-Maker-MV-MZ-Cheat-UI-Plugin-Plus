// 开关 / 变量面板的公共逻辑：列表构建、锁定状态、批量锁定、锁定表持久化。
//
// 这两个面板原本是逐字复制的两份实现（约 400 行重复）。真正的差异收敛成
// 几个适配方法，由面板提供：
//   lockKind              "switch" | "variable"
//   isDataReady()         游戏数据是否就绪（静默判断）
//   requireDataReady(msg) 就绪检查 + 提示
//   getNames()            引擎里的名字表（$dataSystem.switches / variables）
//   readValue(id)         游戏里的当前值
//   writeValue(id, value) 写回游戏
//   normalizeValue(value) 展示 / 存锁定表前的归一化（变量需要 markRaw）
import { LOCK_FILTER_ALL } from "./LockFilter.js";
import { FavoriteService } from "./FavoriteService.js";
import { LockService } from "./LockService.js";
import { subscribeSettingsChanged } from "./CrossWindowState.js";
import { tablePanelMixin } from "./TablePanelMixin.js";
import { t } from "./strings.js";

/**
 * 由表格行构造要写盘的锁定表（纯函数，便于单测）。
 *
 * @param isVariable 变量保留原始类型，开关统一成布尔
 */
export function buildLockPayload(
  items: Array<{ id: number; lockEnabled?: boolean; lockValue?: unknown }>,
  isVariable: boolean,
): Record<string, { lockEnabled: true; lockValue: unknown }> {
  const payload: Record<string, { lockEnabled: true; lockValue: unknown }> = {};
  const list = Array.isArray(items) ? items : [];

  for (const item of list) {
    if (!item || !item.lockEnabled) {
      continue;
    }

    const id = Number(item.id);
    if (!Number.isInteger(id) || id <= 0) {
      continue;
    }

    payload[id] = {
      lockEnabled: true,
      lockValue: isVariable ? item.lockValue : !!item.lockValue,
    };
  }

  return payload;
}

interface LockSyncCache {
  __lockedSyncTable?: any[] | null;
  __lockedSyncItems?: any[] | null;
}

export const lockTableMixin = {
  mixins: [tablePanelMixin],

  mounted() {
    this.startLockSync();
  },

  activated() {
    // keep-alive 切回时恢复同步；重复调用 startLockSync 是幂等的。
    this.startLockSync();
  },

  deactivated() {
    this.stopLockSync();
  },

  beforeUnmount() {
    this.stopLockSync();

    if (this.__unsubscribeLockSettings) {
      this.__unsubscribeLockSettings();
      this.__unsubscribeLockSettings = null;
    }
  },

  data() {
    return {
      lockKind: "switch",
      excludeNameless: true,
      // 「全部 / 已锁定 / 未锁定」，见 LockFilter.js
      lockFilter: LOCK_FILTER_ALL,
      // 「全部 / 已收藏 / 未收藏」，见 FavoriteFilter.js
      favoriteFilter: "all",
      // e2e / 调试读取的名字表（面板通过 computed 暴露成 switchNames 等）
      names: [] as any[],
      tableItems: [] as any[],
      persistedLockMap: {} as Record<string, any>,
      panelStateExtraKeys: ["excludeNameless", "lockFilter", "favoriteFilter"],
    };
  },

  created() {
    LockService.ensureLoaded();
    this.readPersistedLocks();
    this.initializeVariables();
    // 另一个窗口改了锁定表：同步本面板的锁定开关和锁定值。
    this.__unsubscribeLockSettings = subscribeSettingsChanged((kind) => {
      if (kind === "favorites") {
        // 收藏只影响行上的星标 / 过滤，重新取值后 computed 会重新筛选。
        FavoriteService.reload();
        this.syncFavoriteFlags();
        return;
      }

      if (kind !== "locks") {
        return;
      }

      this.readPersistedLocks();
      this.applyPersistedLocks();
    });
  },

  computed: {
    lockLabel() {
      return this.lockKind === "variable"
        ? t("variable.label")
        : t("switch.label");
    },

    allFilteredLocked() {
      let found = false;

      for (const item of this.filteredTableItems || []) {
        if (item.id <= 0) {
          continue;
        }

        found = true;

        if (!item.lockEnabled) {
          return false;
        }
      }

      return found;
    },
  },

  methods: {
    startLockSync() {
      if (this.__lockSyncTimer) {
        return;
      }

      // LockService 每秒会把被锁的值写回游戏，但不会通知面板。
      // 面板必须定期把锁定行的显示值同步回来，否则会一直显示旧值。
      this.__lockSyncTimer = window.setInterval(() => {
        this.syncLockedRows();
      }, 1000);
    },

    stopLockSync() {
      if (this.__lockSyncTimer) {
        window.clearInterval(this.__lockSyncTimer);
        this.__lockSyncTimer = null;
      }
    },

    isVariableLock() {
      return this.lockKind === "variable";
    },

    // 开关永远是布尔值；变量保留原始类型（对象 / 数组 / 字符串 / 数字）
    normalizeLockValue(value: any) {
      return this.isVariableLock() ? value : !!value;
    },

    initializeVariables() {
      if (!this.isDataReady() || typeof $dataSystem === "undefined") {
        this.tableItems = [];
        this.invalidateLockedSyncCache();
        return;
      }

      const previousLocks = this.getLockMapById();
      const names: any = this.getNames();
      const build = (resolvedNames: any[]) => {
        this.names = resolvedNames;

        this.tableItems = this.names.map((name: any, id: any) => {
          const savedLock = previousLocks.get(id);
          const current = this.normalizeValue(this.readValue(id));

          return {
            id,
            name,
            value: current,
            favorite: FavoriteService.has(this.lockKind, id),
            lockEnabled: savedLock ? savedLock.lockEnabled : false,
            lockValue: savedLock ? savedLock.lockValue : current,
          };
        });
        this.invalidateLockedSyncCache();
      };

      // 真实面板的 getNames 是同步数组，直接同步构建避免多一次微任务和
      // 空表渲染；保留对 async getNames 的兼容。
      if (names && typeof names.then === "function") {
        return names.then(build);
      }

      build(names);
    },

    invalidateLockedSyncCache() {
      const cache = this as unknown as LockSyncCache;
      cache.__lockedSyncTable = null;
      cache.__lockedSyncItems = null;
    },

    getLockedSyncItems() {
      const cache = this as unknown as LockSyncCache;

      if (
        cache.__lockedSyncTable !== this.tableItems ||
        !Array.isArray(cache.__lockedSyncItems)
      ) {
        const locked: any[] = [];

        for (const item of this.tableItems || []) {
          if (item && item.lockEnabled) {
            locked.push(item);
          }
        }

        cache.__lockedSyncTable = this.tableItems;
        cache.__lockedSyncItems = locked;
      }

      return cache.__lockedSyncItems as any[];
    },

    readPersistedLocks() {
      this.persistedLockMap = this.isVariableLock()
        ? LockService.getVariableLocks()
        : LockService.getSwitchLocks();
    },

    applyPersistedLocks() {
      if (!Array.isArray(this.tableItems) || this.tableItems.length === 0) {
        return;
      }

      const map = new Map();

      for (const [id, lock] of Object.entries(this.persistedLockMap || {})) {
        map.set(Number(id), lock);
      }

      for (const item of this.tableItems) {
        const lock = map.get(Number(item.id));

        item.lockEnabled = !!(lock && lock.lockEnabled);

        if (item.lockEnabled && lock && "lockValue" in lock) {
          item.lockValue = this.normalizeValue(lock.lockValue);
        }
      }

      this.invalidateLockedSyncCache();
    },

    writePersistedLocks() {
      const payload = buildLockPayload(
        this.getLockedSyncItems(),
        this.isVariableLock(),
      );

      this.persistedLockMap = payload;

      if (this.isVariableLock()) {
        LockService.setVariableLocks(payload);
      } else {
        LockService.setSwitchLocks(payload);
      }
    },

    // 重新构建 tableItems 时用来保留「哪些项被锁定 / 锁的值是多少」。
    getLockMapById() {
      const map = new Map();

      if (this.tableItems.length > 0) {
        this.tableItems.forEach((item: any) => {
          map.set(item.id, {
            lockEnabled: !!item.lockEnabled,
            lockValue: this.normalizeLockValue(item.lockValue),
          });
        });
        return map;
      }

      Object.keys(this.persistedLockMap || {}).forEach((idText) => {
        const id = Number(idText);
        if (!Number.isInteger(id)) {
          return;
        }

        const lockItem = this.persistedLockMap[idText] || {};
        map.set(id, {
          lockEnabled: !!lockItem.lockEnabled,
          lockValue: this.normalizeLockValue(lockItem.lockValue),
        });
      });

      return map;
    },

    lockValueOf(id: any) {
      return this.normalizeValue(this.readValue(id));
    },

    applyLock(item: any) {
      if (!item || !item.lockEnabled) {
        return;
      }

      if (this.isVariableLock()) {
        LockService.applyVariableLock(item.id);
      } else {
        LockService.applySwitchLock(item.id);
      }

      item.value = this.normalizeValue(this.readValue(item.id));
    },

    toggleItemLock(item: any) {
      if (
        !this.requireDataReady(t("features.lockItem", { kind: this.lockLabel }))
      )
        return;

      // buildLockPayload / LockService 都会跳过 id <= 0（第 0 号是占位），
      // 这里不拦就会得到「图标显示已锁定但实际不生效」的假状态。
      if (!item || !Number.isInteger(item.id) || item.id <= 0) {
        return;
      }

      item.lockEnabled = !item.lockEnabled;
      if (item.lockEnabled) {
        item.lockValue = this.lockValueOf(item.id);
        this.applyLock(item);
      }

      this.invalidateLockedSyncCache();
      this.writePersistedLocks();
    },

    toggleFavorite(item: any) {
      if (!item || !Number.isInteger(item.id) || item.id <= 0) {
        return;
      }

      item.favorite = FavoriteService.toggle(this.lockKind, item.id);
    },

    syncFavoriteFlags() {
      if (!Array.isArray(this.tableItems)) {
        return;
      }

      for (const item of this.tableItems) {
        item.favorite = FavoriteService.has(this.lockKind, item.id);
      }
    },

    toggleAllFilteredLocks() {
      if (
        !this.requireDataReady(
          t("features.lockAllItems", { kind: this.lockLabel }),
        )
      )
        return;

      const targetLockEnabled = !this.allFilteredLocked;

      this.filteredTableItems.forEach((item: any) => {
        if (item.id <= 0) {
          return;
        }

        item.lockEnabled = targetLockEnabled;
        if (targetLockEnabled) {
          item.lockValue = this.lockValueOf(item.id);
          this.applyLock(item);
        }
      });

      this.invalidateLockedSyncCache();
      this.writePersistedLocks();
    },

    // 只同步「已锁定」的行：未锁定的行可能正在被用户编辑，
    // 不能每秒用游戏值覆盖输入框。
    syncLockedRows() {
      if (!Array.isArray(this.tableItems) || this.tableItems.length === 0) {
        return;
      }

      if (!this.isDataReady() || !LockService.hasAnyLock()) {
        return;
      }

      for (const item of this.getLockedSyncItems()) {
        const value = this.normalizeValue(this.readValue(item.id));

        if (!Object.is(item.value, value)) {
          item.value = value;
        }
      }
    },

    // 值被修改后刷新显示；锁定时把新值同步进锁定表
    afterValueChange(item: any) {
      item.value = this.normalizeValue(this.readValue(item.id));

      if (item.lockEnabled) {
        item.lockValue = this.lockValueOf(item.id);
        this.invalidateLockedSyncCache();
        this.writePersistedLocks();
      }
    },
  },
};
