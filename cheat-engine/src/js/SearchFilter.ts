// 面板搜索的公共实现。
//
// 各面板参与搜索的字段不同，但「trim + 转小写 + includes」的规则一致。
// 统一放在这里，避免每个面板各写一份 String(x ?? "").toLowerCase()
// （改版游戏数据里 description 等字段可能是 undefined / null）。

export function normalizeKeyword(keyword: unknown): string {
  return String(keyword ?? "")
    .trim()
    .toLowerCase();
}

/**
 * 关键词为空时视为全部命中；任一字段包含关键词即命中。
 */
export function matchesKeyword(
  keyword: unknown,
  ...values: unknown[]
): boolean {
  const needle = normalizeKeyword(keyword);

  if (!needle) {
    return true;
  }

  return values.some((value) =>
    String(value ?? "")
      .toLowerCase()
      .includes(needle),
  );
}

/**
 * 过滤列表；pick 返回该行参与搜索的字段。
 *
 * 泛型保留元素类型：面板表格把结果直接交给 v-data-table 时，
 * 模板里的 `item.xxx` 仍然能拿到具体字段类型。
 */
export function filterByKeyword<T>(
  items: readonly T[] | null | undefined,
  keyword: unknown,
  pick: (item: T) => unknown[],
): T[] {
  const list = (Array.isArray(items) ? items : []) as T[];
  const needle = normalizeKeyword(keyword);

  if (!needle) {
    return list;
  }

  return list.filter((item) =>
    pick(item).some((value) =>
      String(value ?? "")
        .toLowerCase()
        .includes(needle),
    ),
  );
}
