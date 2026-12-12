// 「收藏状态」过滤：收藏只是列表过滤条件，不再把收藏项排到最前面。
//
// 过滤值会存进 panel-state.json，因此只接受固定的三个字符串；
// 读到旧版本或手工改坏的值时按「全部」处理，避免列表突然变空。
import { t } from "./strings.js";

export const FAVORITE_FILTER_ALL = "all";
export const FAVORITE_FILTER_ONLY = "favorite";
export const FAVORITE_FILTER_OTHER = "other";

export function matchesFavoriteFilter(
  filter: unknown,
  favorite: unknown,
): boolean {
  if (filter === FAVORITE_FILTER_ONLY) {
    return !!favorite;
  }

  if (filter === FAVORITE_FILTER_OTHER) {
    return !favorite;
  }

  return true;
}

/**
 * 下拉选项。文案每次调用时读取，切换语言后会自动重新求值。
 */
export function getFavoriteFilterOptions(): Array<{
  title: string;
  value: string;
}> {
  return [
    { title: t("common.favoriteFilterAll"), value: FAVORITE_FILTER_ALL },
    { title: t("common.favoriteFilterOnly"), value: FAVORITE_FILTER_ONLY },
    { title: t("common.favoriteFilterOther"), value: FAVORITE_FILTER_OTHER },
  ];
}
