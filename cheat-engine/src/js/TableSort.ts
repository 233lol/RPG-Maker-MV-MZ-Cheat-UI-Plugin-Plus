// 客户端分页表格的排序辅助。
//
// 既然表格已经只把当前页交给 v-data-table，表头点击后的排序也必须先在
// 完整结果上完成再切页。比较规则尽量和 Vuetify 默认排序保持一致：
// 空值在前、纯数字按数值比较、其余按本地化字符串比较。

export type TableSortItem = {
  key: string;
  order?: "asc" | "desc" | boolean;
};

export const TABLE_SORT_COLLATOR = new Intl.Collator(undefined, {
  sensitivity: "accent",
  usage: "sort",
});

export function compareTableValues(left: unknown, right: unknown): number {
  const a =
    left === null || left === undefined ? "" : String(left).toLowerCase();
  const b =
    right === null || right === undefined ? "" : String(right).toLowerCase();

  if (a === b) {
    return 0;
  }

  if (a === "") {
    return -1;
  }

  if (b === "") {
    return 1;
  }

  const numA = Number(a);
  const numB = Number(b);

  if (!Number.isNaN(numA) && !Number.isNaN(numB)) {
    return numA - numB;
  }

  return TABLE_SORT_COLLATOR.compare(a, b);
}

export function sortTableItems<T>(
  items: readonly T[] | null | undefined,
  sortBy: readonly TableSortItem[] | null | undefined,
  getValue: (item: T, key: string) => unknown = (item, key) =>
    (item as any)?.[key],
): T[] {
  const list = (Array.isArray(items) ? items : []) as T[];
  const active = (Array.isArray(sortBy) ? sortBy : []).filter(
    (entry): entry is TableSortItem =>
      !!entry && !!entry.key && entry.order !== false,
  );

  if (active.length === 0) {
    return list;
  }

  return list.slice().sort((left, right) => {
    for (const entry of active) {
      const result = compareTableValues(
        getValue(left, entry.key),
        getValue(right, entry.key),
      );

      if (result !== 0) {
        return entry.order === "desc" ? -result : result;
      }
    }

    return 0;
  });
}
