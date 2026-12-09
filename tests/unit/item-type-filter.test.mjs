import test from "node:test";
import assert from "node:assert/strict";

import {
  ITEM_TYPE_ALL,
  buildItemTypeOptions,
  itemTypeField,
  matchesItemType,
} from "../../cheat-engine/www/cheat/js/ItemTypeFilter.js";

const system = {
  weaponTypes: ["", "Sword", "Axe"],
  equipTypes: ["", "Weapon", "Shield", "Head", "Body", "Accessory"],
};

test("buildItemTypeOptions：物品固定四种原生类型", () => {
  const options = buildItemTypeOptions("item", [], system);

  assert.deepEqual(
    options.map((option) => option.value),
    ["1", "2", "3", "4"],
  );
  assert.deepEqual(
    options.map((option) => option.titleKey),
    [
      "items.typeRegular",
      "items.typeKey",
      "items.typeHiddenA",
      "items.typeHiddenB",
    ],
  );
  assert.ok(options.every((option) => option.name === ""));
});

test("buildItemTypeOptions：武器取出现过的 wtypeId 并用原生类型表命名", () => {
  const options = buildItemTypeOptions(
    "weapon",
    [
      { id: 1, wtypeId: 2 },
      { id: 2, wtypeId: 1 },
      { id: 3, wtypeId: 2 },
    ],
    system,
  );

  assert.deepEqual(options, [
    { value: "1", titleKey: "", name: "Sword" },
    { value: "2", titleKey: "", name: "Axe" },
  ]);
});

test("buildItemTypeOptions：防具按 etypeId 分组，包含饰品与未分类", () => {
  const options = buildItemTypeOptions(
    "armor",
    [
      { id: 1, etypeId: 5 },
      { id: 2, etypeId: 2 },
      { id: 3, etypeId: 0 },
      { id: 4, etypeId: "5" },
    ],
    system,
  );

  assert.deepEqual(options, [
    { value: "0", titleKey: "items.typeUnclassified", name: "" },
    { value: "2", titleKey: "", name: "Shield" },
    { value: "5", titleKey: "", name: "Accessory" },
  ]);
});

test("buildItemTypeOptions：类型表缺失 / 空数据时回退", () => {
  assert.deepEqual(buildItemTypeOptions("weapon", null, null), []);
  assert.deepEqual(
    buildItemTypeOptions("armor", [null, undefined, { id: 1 }], null),
    [{ value: "0", titleKey: "items.typeUnclassified", name: "" }],
  );
  // 未在类型表里的 id 不编造名称
  assert.deepEqual(buildItemTypeOptions("weapon", [{ wtypeId: 9 }], system), [
    { value: "9", titleKey: "", name: "" },
  ]);
});

test("itemTypeField：未知种类回退到 itypeId", () => {
  assert.equal(itemTypeField("item"), "itypeId");
  assert.equal(itemTypeField("weapon"), "wtypeId");
  assert.equal(itemTypeField("armor"), "etypeId");
  assert.equal(itemTypeField("unknown"), "itypeId");
  assert.equal(itemTypeField(undefined), "itypeId");
});

test("matchesItemType：全部 / 空值 / 非法值不过滤", () => {
  const item = { itypeId: 2 };

  for (const value of [undefined, null, "", ITEM_TYPE_ALL, "abc", Number.NaN]) {
    assert.equal(matchesItemType("item", item, value), true, String(value));
  }

  // 原始条目缺失时也不应该把行过滤掉
  assert.equal(matchesItemType("item", null, "2"), true);
  assert.equal(matchesItemType("item", "bad", "2"), true);
});

test("matchesItemType：按种类字段精确匹配", () => {
  assert.equal(matchesItemType("item", { itypeId: 2 }, "2"), true);
  assert.equal(matchesItemType("item", { itypeId: 1 }, "2"), false);
  assert.equal(matchesItemType("weapon", { wtypeId: 3 }, "3"), true);
  assert.equal(matchesItemType("weapon", { wtypeId: 0 }, "3"), false);
  assert.equal(matchesItemType("armor", { etypeId: 5 }, "5"), true);
  assert.equal(matchesItemType("armor", { etypeId: 1 }, "5"), false);

  // 数字值也能用（旧版状态 / 直接调用）
  assert.equal(matchesItemType("item", { itypeId: 2 }, 2), true);
  // 未分类（0）匹配缺字段的条目
  assert.equal(matchesItemType("armor", {}, "0"), true);
  assert.equal(matchesItemType("armor", { etypeId: "abc" }, "0"), true);
});
