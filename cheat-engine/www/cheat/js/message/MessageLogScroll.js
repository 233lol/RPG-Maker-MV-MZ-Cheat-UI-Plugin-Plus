// @ts-check
// 消息记录的滚动状态：只在读者位于底部时跟随最新消息；
// 面板被 keep-alive 缓存 / 切走时记住阅读位置。

const DEFAULT_THRESHOLD = 32;

/**
 * @typedef {{ scrollTop: number, clientHeight: number, scrollHeight: number }} ScrollMetrics
 * @typedef {{ scrollTop: number, followLatest: boolean, known: boolean }} ViewState
 */

/** @type {ViewState} */
let viewState = { scrollTop: 0, followLatest: true, known: false };

/**
 * @param {ScrollMetrics | any} metrics
 * @param {number} [threshold]
 * @returns {boolean}
 */
export function isNearBottom(metrics, threshold = DEFAULT_THRESHOLD) {
  if (!metrics) {
    return true;
  }

  const scrollTop = Number(metrics.scrollTop) || 0;
  const clientHeight = Number(metrics.clientHeight) || 0;
  const scrollHeight = Number(metrics.scrollHeight) || 0;
  const maxScroll = scrollHeight - clientHeight;

  if (maxScroll <= 0) {
    return true;
  }

  return maxScroll - scrollTop <= threshold;
}

/**
 * @param {ScrollMetrics | any} metrics
 * @param {number} [threshold]
 * @returns {number}
 */
export function bottomScrollTop(metrics, threshold = DEFAULT_THRESHOLD) {
  if (!metrics) {
    return 0;
  }

  const scrollHeight = Number(metrics.scrollHeight) || 0;
  const clientHeight = Number(metrics.clientHeight) || 0;

  return Math.max(0, scrollHeight - clientHeight - Math.min(threshold, 0));
}

/**
 * @returns {ViewState}
 */
export function readMessageLogViewState() {
  return { ...viewState };
}

/**
 * @param {Partial<ViewState>} patch
 * @returns {ViewState}
 */
export function writeMessageLogViewState(patch) {
  viewState = { ...viewState, ...patch, known: true };
  return { ...viewState };
}

/**
 * @param {ScrollMetrics | any} metrics
 * @param {number} [threshold]
 * @returns {ViewState}
 */
export function recordMessageLogScroll(metrics, threshold = DEFAULT_THRESHOLD) {
  return writeMessageLogViewState({
    scrollTop: Math.max(0, Number(metrics && metrics.scrollTop) || 0),
    followLatest: isNearBottom(metrics, threshold),
  });
}

export function resetMessageLogViewState() {
  viewState = { scrollTop: 0, followLatest: true, known: false };
}

/**
 * @param {ViewState} state
 * @param {ScrollMetrics | any} metrics
 * @param {number} [threshold]
 * @returns {number}
 */
export function resolveMessageLogScrollTop(
  state,
  metrics,
  threshold = DEFAULT_THRESHOLD,
) {
  if (!state || !state.known || state.followLatest) {
    return bottomScrollTop(metrics, threshold);
  }

  return Math.max(0, Number(state.scrollTop) || 0);
}
