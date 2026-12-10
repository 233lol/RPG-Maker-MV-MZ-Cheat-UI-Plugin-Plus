import { MAX_KEY_CODE } from "./KeyCodes.js";

export class ShortcutMap {
  actionTable: any[];

  constructor() {
    this.actionTable = new Array(2 * 2 * 2 * 2 * (MAX_KEY_CODE + 1));
  }

  static toInt(booleanVar: any): number {
    // Number(booleanVar) / booleanVar|0 ... can be slot
    return booleanVar === true ? 1 : 0;
  }

  /**
   * get flatten index of key
   */
  static tableIndex(key: any): number {
    return (
      this.toInt(key.ctrl) +
      2 * this.toInt(key.alt) +
      4 * this.toInt(key.shift) +
      8 * this.toInt(key.meta) +
      16 * key.code
    );
  }

  /**
   * register key-action
   */
  register(
    key: any,
    value: any,
    enterAction: any,
    repeatAction: any,
    leaveAction: any,
  ): void {
    if (!key || key.isEmpty()) {
      return;
    }

    this.actionTable[ShortcutMap.tableIndex(key)] = {
      value: value,
      enterAction: enterAction,
      repeatAction: repeatAction,
      leaveAction: leaveAction,
    };
  }

  /**
   * remove key-action
   *
   * @return: previous value of removed key
   */
  remove(key: any): any {
    if (!key || key.isEmpty()) {
      return null;
    }

    const idx = ShortcutMap.tableIndex(key);
    const removed = this.actionTable[idx];

    this.actionTable[idx] = null;

    if (removed) {
      return removed.value;
    }

    return null;
  }

  getValue(key: any): any {
    const item = this.getItem(key);

    if (item) {
      return item.value;
    }

    return null;
  }

  /**
   * run action on key
   */
  runEnterAction(key: import("./KeyCodes.js").Key): boolean {
    const item = this.getItem(key);

    if (item) {
      item.enterAction();
      return true;
    }

    return false;
  }

  runRepeatAction(key: import("./KeyCodes.js").Key): boolean {
    const item = this.getItem(key);

    if (item) {
      item.repeatAction();
      return true;
    }

    return false;
  }

  runLeaveAction(key: import("./KeyCodes.js").Key): boolean {
    const item = this.getItem(key);

    if (item) {
      item.leaveAction();
      return true;
    }

    return false;
  }

  getItem(key: import("./KeyCodes.js").Key): any {
    const index = ShortcutMap.tableIndex(key);

    if (index < this.actionTable.length && this.actionTable[index]) {
      return this.actionTable[index];
    }

    return null;
  }
}
