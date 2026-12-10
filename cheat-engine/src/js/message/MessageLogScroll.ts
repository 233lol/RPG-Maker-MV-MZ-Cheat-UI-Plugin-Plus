// 消息记录的滚动状态：只在读者位于底部时跟随最新消息；
// 面板被 keep-alive 缓存 / 切走时记住阅读位置。

const DEFAULT_THRESHOLD = 32;

export type ScrollMetrics = {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
};
export type ViewState = {
  scrollTop: number;
  followLatest: boolean;
  known: boolean;
};

let viewState: ViewState = { scrollTop: 0, followLatest: true, known: false };

export function isNearBottom(
  metrics: ScrollMetrics | any,
  threshold: number = DEFAULT_THRESHOLD,
): boolean {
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

export function bottomScrollTop(
  metrics: ScrollMetrics | any,
  threshold: number = DEFAULT_THRESHOLD,
): number {
  if (!metrics) {
    return 0;
  }

  const scrollHeight = Number(metrics.scrollHeight) || 0;
  const clientHeight = Number(metrics.clientHeight) || 0;

  return Math.max(0, scrollHeight - clientHeight - Math.min(threshold, 0));
}

export function readMessageLogViewState(): ViewState {
  return { ...viewState };
}

export function writeMessageLogViewState(patch: Partial<ViewState>): ViewState {
  viewState = { ...viewState, ...patch, known: true };
  return { ...viewState };
}

export function recordMessageLogScroll(
  metrics: ScrollMetrics | any,
  threshold: number = DEFAULT_THRESHOLD,
): ViewState {
  return writeMessageLogViewState({
    scrollTop: Math.max(0, Number(metrics && metrics.scrollTop) || 0),
    followLatest: isNearBottom(metrics, threshold),
  });
}

export function resetMessageLogViewState() {
  viewState = { scrollTop: 0, followLatest: true, known: false };
}

export function resolveMessageLogScrollTop(
  state: ViewState,
  metrics: ScrollMetrics | any,
  threshold: number = DEFAULT_THRESHOLD,
): number {
  if (!state || !state.known || state.followLatest) {
    return bottomScrollTop(metrics, threshold);
  }

  return Math.max(0, Number(state.scrollTop) || 0);
}
