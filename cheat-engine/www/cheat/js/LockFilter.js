// @ts-check
// 「锁定状态」过滤：给带锁定列的表格（开关 / 变量 / 物品）共用。
//
// 过滤值会存进 panel-state.json，因此这里只接受固定的三个字符串；
// 读到旧版本或手工改坏的值时按「全部」处理，避免列表突然变空。
import { t } from "./strings.js";

export const LOCK_FILTER_ALL = "all";
export const LOCK_FILTER_LOCKED = "locked";
export const LOCK_FILTER_UNLOCKED = "unlocked";

/**
 * 判断一行是否匹配当前锁定状态过滤。
 *
 * @param {unknown} filter LOCK_FILTER_* 之一
 * @param {unknown} lockEnabled 行当前的锁定状态
 * @returns {boolean}
 */
export function matchesLockFilter(filter, lockEnabled) {
  if (filter === LOCK_FILTER_LOCKED) {
    return !!lockEnabled;
  }

  if (filter === LOCK_FILTER_UNLOCKED) {
    return !lockEnabled;
  }

  return true;
}

/**
 * 下拉选项。文案每次调用时读取，切换语言后会自动重新求值。
 *
 * @returns {Array<{ title: string, value: string }>}
 */
export function getLockFilterOptions() {
  return [
    { title: t("common.lockFilterAll"), value: LOCK_FILTER_ALL },
    { title: t("common.lockFilterLocked"), value: LOCK_FILTER_LOCKED },
    { title: t("common.lockFilterUnlocked"), value: LOCK_FILTER_UNLOCKED },
  ];
}
