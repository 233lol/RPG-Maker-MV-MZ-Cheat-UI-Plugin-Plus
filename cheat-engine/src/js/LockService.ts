import { KeyValueStorage } from "./KeyValueStorage.js";
import { getCheatSettingsPath } from "./SettingsPath.js";
import {
  notifySettingsChanged,
  subscribeSettingsChanged,
} from "./CrossWindowState.js";
import {
  itemLockKey,
  normalizeItemAmount,
  parseItemLockKey,
  resolveItemData,
  sanitizeItemLocks,
} from "./ItemLockHelper.js";

// 开关 / 变量锁定的全局服务。
//
// 之前锁定逻辑写在面板组件的 setInterval 里：一关面板（或关掉作弊窗口）
// 定时器就被清掉，锁定实际只维持到离开面板为止，但磁盘上的锁记录还在，
// 下次打开面板又显示「已锁定」——状态和真实行为不一致。
//
// 这里把状态 + 定时器都搬到模块级：面板只负责编辑，服务负责持续生效。
// 面板卸载不会停止锁定；没有启用任何锁时定时器自动停掉，避免空转。

const LOCK_INTERVAL_MS = 1000;

type LockEntry = { lockEnabled: boolean; lockValue: any };

type ItemLockEntry = { lockEnabled: true; lockValue: number };

type GoldLockEntry = { lockEnabled: true; lockValue: number };

type ActorStateLockMap = Record<string, true>;

type EquipmentLockEntry = { kind: "weapon" | "armor" | "none"; id: number };

type EquipmentLockMap = Record<string, EquipmentLockEntry>;

function sanitizeEquipmentLocks(raw: any): EquipmentLockMap {
  const result: EquipmentLockMap = {};

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return result;
  }

  for (const key of Object.keys(raw)) {
    const [actorText, slotText] = key.split(":");
    const actorId = Number(actorText);
    const slotId = Number(slotText);
    const entry = raw[key];

    if (
      !Number.isInteger(actorId) ||
      actorId <= 0 ||
      !Number.isInteger(slotId) ||
      slotId < 0 ||
      !entry ||
      typeof entry !== "object"
    ) {
      continue;
    }

    const kind =
      entry.kind === "weapon" || entry.kind === "armor" ? entry.kind : "none";
    const id = Math.floor(Number(entry.id));

    result[`${actorId}:${slotId}`] = {
      kind,
      id: kind === "none" || !Number.isFinite(id) || id <= 0 ? 0 : id,
    };
  }

  return result;
}

function equipmentLockKey(actorId: unknown, slotId: unknown): string {
  const actor = Number(actorId);
  const slot = Number(slotId);

  if (
    !Number.isInteger(actor) ||
    actor <= 0 ||
    !Number.isInteger(slot) ||
    slot < 0
  ) {
    return "";
  }

  return `${actor}:${slot}`;
}

function sanitizeActorStateLocks(raw: any): ActorStateLockMap {
  const result: ActorStateLockMap = {};

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return result;
  }

  for (const key of Object.keys(raw)) {
    const [actorText, stateText] = key.split(":");
    const actorId = Number(actorText);
    const stateId = Number(stateText);

    if (
      Number.isInteger(actorId) &&
      actorId > 0 &&
      Number.isInteger(stateId) &&
      stateId > 0 &&
      raw[key]
    ) {
      result[`${actorId}:${stateId}`] = true;
    }
  }

  return result;
}

function actorStateKey(actorId: unknown, stateId: unknown): string {
  const actor = Number(actorId);
  const state = Number(stateId);

  if (
    !Number.isInteger(actor) ||
    actor <= 0 ||
    !Number.isInteger(state) ||
    state <= 0
  ) {
    return "";
  }

  return `${actor}:${state}`;
}

function sanitizeGoldLock(raw: any): GoldLockEntry | null {
  if (!raw || typeof raw !== "object" || !raw.lockEnabled) {
    return null;
  }

  const value = Math.floor(Number(raw.lockValue));

  if (!Number.isFinite(value) || value < 0) {
    return null;
  }

  return { lockEnabled: true, lockValue: value };
}

function cloneValue(value: any) {
  if (value === null || typeof value !== "object") {
    return value;
  }

  // JSON 深拷贝会把 Date 变成字符串、Map/Set 变成 {}、undefined/NaN 丢失，
  // 锁定值一旦被改写就会把游戏变量改坏。优先用 structuredClone 保留类型。
  if (typeof structuredClone === "function") {
    try {
      return structuredClone(value);
    } catch (error: any) {
      // 含函数 / DOM / 原生对象时无法克隆，退回 JSON
    }
  }

  try {
    return JSON.parse(JSON.stringify(value));
  } catch (error: any) {
    return value;
  }
}

function valuesEqual(a: any, b: any) {
  if (Object.is(a, b)) {
    return true;
  }

  if (
    a === null ||
    b === null ||
    typeof a !== "object" ||
    typeof b !== "object"
  ) {
    return false;
  }

  if (a instanceof Date || b instanceof Date) {
    return (
      a instanceof Date && b instanceof Date && a.getTime() === b.getTime()
    );
  }

  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map) || !(b instanceof Map) || a.size !== b.size) {
      return false;
    }

    for (const [key, value] of a) {
      if (!b.has(key) || !valuesEqual(value, b.get(key))) {
        return false;
      }
    }

    return true;
  }

  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set) || !(b instanceof Set) || a.size !== b.size) {
      return false;
    }

    for (const value of a) {
      if (!b.has(value)) {
        return false;
      }
    }

    return true;
  }

  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }

  if (Array.isArray(a)) {
    if (a.length !== b.length) {
      return false;
    }

    for (let i = 0; i < a.length; i++) {
      if (!valuesEqual(a[i], b[i])) {
        return false;
      }
    }

    return true;
  }

  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);

  if (aKeys.length !== bKeys.length) {
    return false;
  }

  for (const key of aKeys) {
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      !valuesEqual(a[key], b[key])
    ) {
      return false;
    }
  }

  return true;
}

function sanitizeLocks(raw: any): Record<number, LockEntry> {
  const ret: Record<number, LockEntry> = {};

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return ret;
  }

  for (const [idText, lock] of Object.entries(raw)) {
    const id = Number(idText);
    const entry = lock as any;

    if (!Number.isInteger(id) || id <= 0) {
      continue;
    }

    if (!entry || typeof entry !== "object" || !entry.lockEnabled) {
      continue;
    }

    ret[id] = {
      lockEnabled: true,
      // 变量可能是数组 / 对象：拷贝一份，避免游戏原地修改后锁的目标跟着变。
      lockValue: cloneValue(entry.lockValue),
    };
  }

  return ret;
}

function getItemTables() {
  return {
    items: typeof $dataItems !== "undefined" ? $dataItems : null,
    weapons: typeof $dataWeapons !== "undefined" ? $dataWeapons : null,
    armors: typeof $dataArmors !== "undefined" ? $dataArmors : null,
  };
}

function getPartyItemCount(item: any) {
  if (
    typeof $gameParty === "undefined" ||
    !$gameParty ||
    typeof $gameParty.numItems !== "function"
  ) {
    return null;
  }

  try {
    const count = Number($gameParty.numItems(item));
    return Number.isInteger(count) && count >= 0 ? count : null;
  } catch (error: any) {
    return null;
  }
}

function getPartyItemMax(item: any) {
  if (
    typeof $gameParty !== "undefined" &&
    $gameParty &&
    typeof $gameParty.maxItems === "function"
  ) {
    try {
      const max = Math.floor(Number($gameParty.maxItems(item)));
      if (Number.isInteger(max) && max >= 0) {
        return max;
      }
    } catch (error: any) {
      // 落到默认值
    }
  }

  return 99;
}

export class LockService {
  declare static loaded: boolean;
  declare static switchStorage: KeyValueStorage;
  declare static variableStorage: KeyValueStorage;
  declare static itemStorage: KeyValueStorage;
  declare static goldStorage: KeyValueStorage;
  declare static actorStateStorage: KeyValueStorage;
  declare static equipmentStorage: KeyValueStorage;
  declare static switchLocks: Record<number, LockEntry>;
  declare static variableLocks: Record<number, LockEntry>;
  declare static itemLocks: Record<string, ItemLockEntry>;
  declare static goldLock: GoldLockEntry | null;
  declare static actorStateLocks: ActorStateLockMap;
  declare static equipmentLocks: EquipmentLockMap;
  declare static timer: number | null;

  static ensureLoaded() {
    if (this.loaded) {
      return this;
    }

    this.loaded = true;
    this.switchStorage = new KeyValueStorage(
      getCheatSettingsPath("switch-locks.json"),
    );
    this.variableStorage = new KeyValueStorage(
      getCheatSettingsPath("variable-locks.json"),
    );
    this.itemStorage = new KeyValueStorage(
      getCheatSettingsPath("item-locks.json"),
    );
    this.goldStorage = new KeyValueStorage(
      getCheatSettingsPath("gold-lock.json"),
    );
    this.actorStateStorage = new KeyValueStorage(
      getCheatSettingsPath("actor-state-locks.json"),
    );
    this.equipmentStorage = new KeyValueStorage(
      getCheatSettingsPath("equipment-locks.json"),
    );
    this.switchLocks = sanitizeLocks(this.readStorage(this.switchStorage));
    this.variableLocks = sanitizeLocks(this.readStorage(this.variableStorage));
    this.itemLocks = sanitizeItemLocks(this.readStorage(this.itemStorage));
    this.goldLock = sanitizeGoldLock(this.readStorage(this.goldStorage));
    this.actorStateLocks = sanitizeActorStateLocks(
      this.readStorage(this.actorStateStorage),
    );
    this.equipmentLocks = sanitizeEquipmentLocks(
      this.readStorage(this.equipmentStorage),
    );
    this.schedule();

    return this;
  }

  static reload() {
    if (!this.loaded) {
      return this.ensureLoaded();
    }

    this.switchLocks = sanitizeLocks(
      this.readStorage(this.switchStorage, true),
    );
    this.variableLocks = sanitizeLocks(
      this.readStorage(this.variableStorage, true),
    );
    this.itemLocks = sanitizeItemLocks(
      this.readStorage(this.itemStorage, true),
    );
    this.goldLock = sanitizeGoldLock(this.readStorage(this.goldStorage, true));
    this.actorStateLocks = sanitizeActorStateLocks(
      this.readStorage(this.actorStateStorage, true),
    );
    this.equipmentLocks = sanitizeEquipmentLocks(
      this.readStorage(this.equipmentStorage, true),
    );
    this.schedule();
    this.applyAllLocks();

    return this;
  }

  static readStorage(storage: KeyValueStorage, fresh = false): any {
    try {
      const raw =
        fresh && typeof storage.getItemFresh === "function"
          ? storage.getItemFresh("data")
          : storage.getItem("data");
      if (!raw) {
        return {};
      }

      const data = JSON.parse(raw);
      return data && typeof data === "object" ? data : {};
    } catch (error: any) {
      console.warn("[cheat plugin] 读取锁定设置失败，按空设置处理", error);
      return {};
    }
  }

  static writeStorage(storage: KeyValueStorage, locks: any): void {
    try {
      storage.setItem("data", JSON.stringify(locks));
    } catch (error: any) {
      console.warn("[cheat plugin] 写入锁定设置失败", error);
    }
  }

  static getSwitchLocks() {
    this.ensureLoaded();
    return this.switchLocks;
  }

  static getVariableLocks() {
    this.ensureLoaded();
    return this.variableLocks;
  }

  static getItemLocks() {
    this.ensureLoaded();
    return this.itemLocks;
  }

  static getGoldLock(): GoldLockEntry | null {
    this.ensureLoaded();
    return this.goldLock ? { ...this.goldLock } : null;
  }

  static getActorStateLocks(): ActorStateLockMap {
    this.ensureLoaded();
    return { ...this.actorStateLocks };
  }

  static hasActorStateLock(actorId: unknown, stateId: unknown): boolean {
    this.ensureLoaded();

    const key = actorStateKey(actorId, stateId);

    return !!key && !!this.actorStateLocks[key];
  }

  static setActorStateLocks(locks: any): ActorStateLockMap {
    this.ensureLoaded();
    this.actorStateLocks = sanitizeActorStateLocks(locks);

    try {
      this.actorStateStorage.setItem(
        "data",
        JSON.stringify(this.actorStateLocks),
      );
    } catch (error: any) {
      console.warn("[cheat plugin] 写入角色状态锁定设置失败", error);
    }

    this.schedule();
    this.applyActorStateLocks();
    notifySettingsChanged("locks");

    return this.getActorStateLocks();
  }

  static toggleActorStateLock(actorId: unknown, stateId: unknown): boolean {
    this.ensureLoaded();

    const key = actorStateKey(actorId, stateId);

    if (!key) {
      return false;
    }

    const next = { ...this.actorStateLocks };

    if (next[key]) {
      delete next[key];
    } else {
      next[key] = true;
    }

    this.setActorStateLocks(next);

    return !!this.actorStateLocks[key];
  }

  static getEquipmentLocks(): EquipmentLockMap {
    this.ensureLoaded();
    return { ...this.equipmentLocks };
  }

  static hasEquipmentLock(actorId: unknown, slotId: unknown): boolean {
    this.ensureLoaded();

    const key = equipmentLockKey(actorId, slotId);

    return !!key && !!this.equipmentLocks[key];
  }

  static getEquipmentLock(
    actorId: unknown,
    slotId: unknown,
  ): EquipmentLockEntry | null {
    this.ensureLoaded();

    const key = equipmentLockKey(actorId, slotId);
    const entry = key ? this.equipmentLocks[key] : null;

    return entry ? { ...entry } : null;
  }

  static setEquipmentLocks(locks: any): EquipmentLockMap {
    this.ensureLoaded();
    this.equipmentLocks = sanitizeEquipmentLocks(locks);

    try {
      this.equipmentStorage.setItem(
        "data",
        JSON.stringify(this.equipmentLocks),
      );
    } catch (error: any) {
      console.warn("[cheat plugin] 写入装备锁定设置失败", error);
    }

    this.schedule();
    this.applyEquipmentLocks();
    notifySettingsChanged("locks");

    return this.getEquipmentLocks();
  }

  static toggleEquipmentLock(actorId: unknown, slotId: unknown): boolean {
    this.ensureLoaded();

    const key = equipmentLockKey(actorId, slotId);

    if (!key) {
      return false;
    }

    const next = { ...this.equipmentLocks };

    if (next[key]) {
      delete next[key];
    } else {
      const current = this.readActorEquipment(Number(actorId), Number(slotId));

      if (!current) {
        return false;
      }

      next[key] = current;
    }

    this.setEquipmentLocks(next);

    return !!this.equipmentLocks[key];
  }

  static readActorEquipment(
    actorId: number,
    slotId: number,
  ): EquipmentLockEntry | null {
    if (
      typeof $gameActors === "undefined" ||
      !$gameActors ||
      typeof $gameActors.actor !== "function"
    ) {
      return null;
    }

    try {
      const actor = $gameActors.actor(actorId);

      if (!actor || typeof actor.equips !== "function") {
        return null;
      }

      const item = actor.equips()[slotId] || null;

      if (!item) {
        return { kind: "none", id: 0 };
      }

      return {
        kind: item.wtypeId !== undefined ? "weapon" : "armor",
        id: Number(item.id) || 0,
      };
    } catch (error: any) {
      return null;
    }
  }

  static setGoldLock(lock: any): GoldLockEntry | null {
    this.ensureLoaded();
    this.goldLock = sanitizeGoldLock(lock);

    try {
      this.goldStorage.setItem("data", JSON.stringify(this.goldLock || {}));
    } catch (error: any) {
      console.warn("[cheat plugin] 写入金币锁定设置失败", error);
    }

    this.schedule();
    this.applyGoldLock();
    notifySettingsChanged("locks");

    return this.getGoldLock();
  }

  // 面板用完整表数据重建锁定表，一次写入磁盘。
  static setSwitchLocks(locks: any) {
    this.ensureLoaded();
    this.switchLocks = sanitizeLocks(locks);
    this.writeStorage(this.switchStorage, this.switchLocks);
    this.schedule();
    this.applySwitchLocks();
    notifySettingsChanged("locks");
    return this.switchLocks;
  }

  static setVariableLocks(locks: any) {
    this.ensureLoaded();
    this.variableLocks = sanitizeLocks(locks);
    this.writeStorage(this.variableStorage, this.variableLocks);
    this.schedule();
    this.applyVariableLocks();
    notifySettingsChanged("locks");
    return this.variableLocks;
  }

  static setItemLocks(locks: any) {
    this.ensureLoaded();
    this.itemLocks = sanitizeItemLocks(locks);
    this.writeStorage(this.itemStorage, this.itemLocks);
    this.schedule();
    this.applyItemLocks();
    notifySettingsChanged("locks");
    return this.itemLocks;
  }

  static hasItemLocks() {
    this.ensureLoaded();

    return Object.keys(this.itemLocks).length > 0;
  }

  static hasAnyLock() {
    this.ensureLoaded();

    return (
      Object.values(this.switchLocks).some((lock) => lock.lockEnabled) ||
      Object.values(this.variableLocks).some((lock) => lock.lockEnabled) ||
      Object.values(this.itemLocks).some((lock) => lock.lockEnabled) ||
      !!this.goldLock ||
      Object.keys(this.actorStateLocks).length > 0 ||
      Object.keys(this.equipmentLocks).length > 0
    );
  }

  static schedule() {
    if (this.hasAnyLock()) {
      this.start();
    } else {
      this.stop();
    }
  }

  static start() {
    if (this.timer) {
      return;
    }

    // 单元测试 / 非浏览器沙箱没有 window，锁仍然会在 setXxxLocks 时立即应用一次；
    // 这里直接跳过定时器，避免 ReferenceError。
    if (
      typeof window === "undefined" ||
      typeof window.setInterval !== "function"
    ) {
      return;
    }

    this.timer = window.setInterval(() => {
      this.applyAllLocks();
    }, LOCK_INTERVAL_MS);
  }

  static stop() {
    if (!this.timer) {
      return;
    }

    if (
      typeof window !== "undefined" &&
      typeof window.clearInterval === "function"
    ) {
      window.clearInterval(this.timer);
    }

    this.timer = null;
  }

  static applyAllLocks() {
    if (!this.hasAnyLock()) {
      this.stop();
      return;
    }

    this.applySwitchLocks();
    this.applyVariableLocks();
    this.applyItemLocks();
    this.applyGoldLock();
    this.applyActorStateLocks();
    this.applyEquipmentLocks();
  }

  static applyActorStateLocks(): boolean {
    this.ensureLoaded();

    if (typeof $gameActors === "undefined" || !$gameActors) {
      return false;
    }

    let changed = false;

    for (const key of Object.keys(this.actorStateLocks)) {
      const [actorText, stateText] = key.split(":");
      const actorId = Number(actorText);
      const stateId = Number(stateText);

      try {
        const actor =
          typeof $gameActors.actor === "function"
            ? $gameActors.actor(actorId)
            : null;

        if (
          !actor ||
          typeof actor.isStateAffected !== "function" ||
          typeof actor.addState !== "function"
        ) {
          continue;
        }

        if (!actor.isStateAffected(stateId)) {
          actor.addState(stateId);
          changed = true;
        }
      } catch (error: any) {
        // 单个角色异常不影响其它锁定
      }
    }

    return changed;
  }

  static applyEquipmentLocks(): boolean {
    this.ensureLoaded();

    if (
      typeof $gameActors === "undefined" ||
      !$gameActors ||
      typeof $gameActors.actor !== "function"
    ) {
      return false;
    }

    let changed = false;

    for (const key of Object.keys(this.equipmentLocks)) {
      const [actorText, slotText] = key.split(":");
      const actorId = Number(actorText);
      const slotId = Number(slotText);
      const lock = this.equipmentLocks[key];

      if (!lock) {
        continue;
      }

      try {
        const actor = $gameActors.actor(actorId);

        if (!actor || typeof actor.equips !== "function") {
          continue;
        }

        const current = actor.equips()[slotId] || null;
        const currentId = current ? Number(current.id) || 0 : 0;
        const currentKind = current
          ? current.wtypeId !== undefined
            ? "weapon"
            : "armor"
          : "none";

        if (currentId === lock.id && currentKind === lock.kind) {
          continue;
        }

        if (typeof actor.forceChangeEquip !== "function") {
          continue;
        }

        let item: any = null;

        if (lock.kind === "weapon") {
          item =
            typeof $dataWeapons !== "undefined"
              ? $dataWeapons[lock.id] || null
              : null;
        } else if (lock.kind === "armor") {
          item =
            typeof $dataArmors !== "undefined"
              ? $dataArmors[lock.id] || null
              : null;
        }

        actor.forceChangeEquip(slotId, item);
        changed = true;
      } catch (error: any) {
        // 单个角色 / 槽位异常不影响其它锁定
      }
    }

    return changed;
  }

  static applyGoldLock(): boolean {
    this.ensureLoaded();

    if (!this.goldLock || typeof $gameParty === "undefined" || !$gameParty) {
      return false;
    }

    const target = this.goldLock.lockValue;
    const current = Number($gameParty._gold);

    if (current === target) {
      return false;
    }

    try {
      $gameParty._gold = target;
      return true;
    } catch (error: any) {
      console.warn("[cheat plugin] 应用金币锁定失败", error);
      return false;
    }
  }

  static applySwitchLocks() {
    if (typeof $gameSwitches === "undefined" || !$gameSwitches) {
      return false;
    }

    let changed = false;

    for (const [idText, lock] of Object.entries(this.switchLocks)) {
      const id = Number(idText);

      if (!Number.isInteger(id) || id <= 0 || !lock.lockEnabled) {
        continue;
      }

      const target = !!lock.lockValue;

      if (!!$gameSwitches.value(id) !== target) {
        $gameSwitches.setValue(id, target);
        changed = true;
      }
    }

    return changed;
  }

  static applyVariableLocks() {
    if (typeof $gameVariables === "undefined" || !$gameVariables) {
      return false;
    }

    let changed = false;

    for (const [idText, lock] of Object.entries(this.variableLocks)) {
      const id = Number(idText);

      if (!Number.isInteger(id) || id <= 0 || !lock.lockEnabled) {
        continue;
      }

      const current = $gameVariables.value(id);

      if (!valuesEqual(current, lock.lockValue)) {
        $gameVariables.setValue(id, cloneValue(lock.lockValue));
        changed = true;
      }
    }

    return changed;
  }

  static applyItemLocks() {
    this.ensureLoaded();
    return this.applyItemLocksFor(Object.keys(this.itemLocks || {}));
  }

  static applyItemLock(kind: any, id: any) {
    this.ensureLoaded();
    const key = itemLockKey(kind, id);
    return key ? this.applyItemLocksFor([key]) : false;
  }

  static applyItemLocksFor(keys: string[]): boolean {
    if (
      typeof $gameParty === "undefined" ||
      !$gameParty ||
      typeof $gameParty.gainItem !== "function"
    ) {
      return false;
    }

    const tables = getItemTables();
    let changed = false;

    for (const rawKey of keys) {
      const parsed = parseItemLockKey(rawKey);

      if (!parsed) {
        continue;
      }

      const lock = this.itemLocks[rawKey];

      if (!lock || !lock.lockEnabled) {
        continue;
      }

      const item = resolveItemData(tables, parsed.kind, parsed.id);

      if (!item) {
        continue;
      }

      const current = getPartyItemCount(item);

      if (current === null) {
        continue;
      }

      // 引擎的背包上限（MV / MZ 默认 99）会截断 gainItem。
      // 不在这里按上限收敛的话，锁 999 会每秒写一次、永远不相等。
      const max = getPartyItemMax(item);
      const desired = normalizeItemAmount(lock.lockValue, 0);

      if (current === desired) {
        continue;
      }

      // 当前数量已经超过背包上限（改过上限的插件 / 旧存档 / 手动修改）时，
      // 锁定值大于等于当前数量只表示「保持现状」；不能再向下夹到 max，
      // 否则勾选锁定会把 500 个物品直接扣成 99 个。
      if (desired > current && current >= max) {
        continue;
      }

      const target = desired > current ? Math.min(desired, max) : desired;

      if (current === target) {
        continue;
      }

      try {
        $gameParty.gainItem(item, target - current);
        changed = true;
      } catch (error: any) {
        console.warn("[cheat plugin] 应用物品锁定失败", error);
      }
    }

    return changed;
  }

  static applySwitchLock(id: any) {
    this.ensureLoaded();
    return this.applySwitchLocksFor([id]);
  }

  static applyVariableLock(id: any) {
    this.ensureLoaded();
    return this.applyVariableLocksFor([id]);
  }

  static applySwitchLocksFor(ids: number[]): boolean {
    if (typeof $gameSwitches === "undefined" || !$gameSwitches) {
      return false;
    }

    let changed = false;

    for (const rawId of ids) {
      const id = Number(rawId);
      const lock = this.switchLocks[id];

      if (!lock || !lock.lockEnabled) {
        continue;
      }

      const target = !!lock.lockValue;

      if (!!$gameSwitches.value(id) !== target) {
        $gameSwitches.setValue(id, target);
        changed = true;
      }
    }

    return changed;
  }

  static applyVariableLocksFor(ids: number[]): boolean {
    if (typeof $gameVariables === "undefined" || !$gameVariables) {
      return false;
    }

    let changed = false;

    for (const rawId of ids) {
      const id = Number(rawId);
      const lock = this.variableLocks[id];

      if (!lock || !lock.lockEnabled) {
        continue;
      }

      const current = $gameVariables.value(id);

      if (!valuesEqual(current, lock.lockValue)) {
        $gameVariables.setValue(id, cloneValue(lock.lockValue));
        changed = true;
      }
    }

    return changed;
  }
}

// 模块加载即恢复锁定（此时游戏数据可能还没创建，定时器里会自行跳过）。
LockService.ensureLoaded();

// 另一个窗口修改锁定表后，从磁盘重新加载并立即应用。
subscribeSettingsChanged((kind) => {
  if (kind !== "locks") {
    return;
  }

  try {
    LockService.reload();
  } catch (error: any) {
    console.warn("[cheat plugin] 重新加载锁定表失败", error);
  }
});
