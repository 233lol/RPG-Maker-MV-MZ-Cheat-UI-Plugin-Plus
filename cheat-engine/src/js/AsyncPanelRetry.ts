// 异步面板加载失败时记住 Vue 提供的 retry 回调，供错误组件上的「重试」按钮使用。
// 只保存 WeakMap，不持有面板或错误对象，避免泄漏。

const retries = new WeakMap<object, () => void>();

export function registerPanelRetry(error: unknown, retry: unknown): void {
  if (
    !error ||
    (typeof error !== "object" && typeof error !== "function") ||
    typeof retry !== "function"
  ) {
    return;
  }

  retries.set(error as object, retry as () => void);
}

export function retryPanelLoad(error: unknown): boolean {
  if (!error || (typeof error !== "object" && typeof error !== "function")) {
    return false;
  }

  const retry = retries.get(error as object);

  if (!retry) {
    return false;
  }

  try {
    retry();
    return true;
  } catch (failure: any) {
    return false;
  }
}
