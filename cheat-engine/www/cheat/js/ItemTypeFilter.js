// @ts-check
// 物品 / 武器 / 防具的「原生类型」筛选。
//
// 类型 ID 直接取数据库字段，名称优先用引擎自己的类型表：
//   item   -> itypeId（普通 / 关键 / 隐藏 A / 隐藏 B，引擎固定值）
//   weapon -> wtypeId（$dataSystem.weaponTypes）
//   armor  -> etypeId（$dataSystem.equipTypes，饰品也在其中）
//
// 只列出数据里实际出现的类型，避免把游戏没用的空类型塞进下拉框；
// 类型表缺失时显示 `#id`，不影响筛选本身。

export const ITEM_TYPE_ALL = "all";

/** @type {Record<string, string>} */
const ITEM_TYPE_KEYS = {
  1: "items.typeRegular",
  2: "items.typeKey",
  3: "items.typeHiddenA",
  4: "items.typeHiddenB",
};

/** @type {Record<string, string>} */
const KIND_FIELDS = {
  item: "itypeId",
  weapon: "wtypeId",
  armor: "etypeId",
};

/**
 * @typedef {object} ItemTypeOption
 * @property {string} value  下拉框的值，始终是字符串，便于写进 panel-state.json
 * @property {string} titleKey item 使用固定文案 key，其它类型为空
 * @property {string} name     武器 / 防具的原生类型名，item 为空
 */

/**
 * @param {unknown} value
 * @returns {number}
 */
function typeIdOf(value) {
  const number = Number(value);

  return Number.isFinite(number) ? Math.trunc(number) : 0;
}

/**
 * @param {unknown} kind
 * @returns {string}
 */
export function itemTypeField(kind) {
  return KIND_FIELDS[String(kind)] || KIND_FIELDS.item;
}

/**
 * @param {string} kind
 * @param {Array<any>} items
 * @param {any} system
 * @returns {ItemTypeOption[]}
 */
export function buildItemTypeOptions(kind, items, system) {
  const list = Array.isArray(items) ? items : [];

  if (kind === "item") {
    return [1, 2, 3, 4].map((id) => ({
      value: String(id),
      titleKey: ITEM_TYPE_KEYS[id],
      name: "",
    }));
  }

  const field = itemTypeField(kind);
  const table =
    kind === "weapon"
      ? system && system.weaponTypes
      : system && system.equipTypes;
  const ids = new Set();

  for (const item of list) {
    if (!item) {
      continue;
    }

    ids.add(typeIdOf(item[field]));
  }

  return [...ids]
    .sort((left, right) => left - right)
    .map((id) => ({
      value: String(id),
      titleKey: id > 0 ? "" : "items.typeUnclassified",
      name:
        id > 0 && Array.isArray(table) && table[id] ? String(table[id]) : "",
    }));
}

/**
 * 判断一行数据是否属于当前筛选类型。空值 / 非法值一律视为「全部」，
 * 这样旧版面板状态或手工改坏的配置不会把表格清空。
 *
 * @param {unknown} kind
 * @param {any} item 原始数据库条目（不是表格行）
 * @param {unknown} value 当前筛选值
 * @returns {boolean}
 */
export function matchesItemType(kind, item, value) {
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    value === ITEM_TYPE_ALL
  ) {
    return true;
  }

  const target = Number(value);

  if (!Number.isFinite(target)) {
    return true;
  }

  if (!item || typeof item !== "object") {
    return true;
  }

  return typeIdOf(item[itemTypeField(kind)]) === target;
}
