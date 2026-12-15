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

// 空格分隔多个关键词：每个词都必须出现在任意字段里，顺序不限。
function splitKeywords(keyword: unknown): string[] {
  const text = normalizeKeyword(keyword);

  return text ? text.split(/\s+/).filter(Boolean) : [];
}

/**
 * 预先拆分关键词，返回可直接逐行调用的匹配函数。
 *
 * 列表过滤时不要把 keyword 传进每一行重新 trim / split / toLowerCase；
 * 在 filter 外面调用一次本函数即可。
 */
export function createKeywordMatcher(
  keyword: unknown,
): (...values: unknown[]) => boolean {
  const words = splitKeywords(keyword);

  if (words.length === 0) {
    return () => true;
  }

  return (...values: unknown[]) => {
    for (const word of words) {
      let found = false;

      for (const value of values) {
        if (
          String(value ?? "")
            .toLowerCase()
            .includes(word)
        ) {
          found = true;
          break;
        }
      }

      if (!found) {
        return false;
      }
    }

    return true;
  };
}

/**
 * 关键词为空时视为全部命中；多关键词时每个词都要命中任意一个字段。
 */
export function matchesKeyword(
  keyword: unknown,
  ...values: unknown[]
): boolean {
  return createKeywordMatcher(keyword)(...values);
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
  const matcher = createKeywordMatcher(keyword);

  if (normalizeKeyword(keyword) === "") {
    return list;
  }

  return list.filter((item) => matcher(...pick(item)));
}
