// 可见性感知的轮询定时器。
//
// 面板打开时按固定间隔刷新游戏数据，但游戏窗口最小化 / 切到后台后继续
// setInterval 只是空转。这里在 document 隐藏时暂停，重新可见时恢复，
// 并在恢复后立即刷新一次，避免回到游戏时先看到一帧旧数据。
//
// 全局状态类定时器（锁定写回、战斗状态同步等）不能暂停，仍使用普通
// setInterval；本模块只给纯 UI 刷新使用。

export interface PollingTimerOptions {
  // 从后台回到前台时立即执行一次 callback（默认 true）。
  runOnResume?: boolean;
  // 显式传入 document / scope，便于单测；默认取全局对象。
  document?: Document | null;
  scope?: any;
}

export type TimerHandle = ReturnType<typeof setInterval>;
export type PollingTimerHandle = PollingTimer | TimerHandle | null | undefined;

export class PollingTimer {
  private readonly callback: () => void;
  private readonly intervalMs: number;
  private readonly runOnResume: boolean;
  private readonly doc: any;
  private readonly scope: any;
  private handle: TimerHandle | null = null;
  private started = false;
  private listening = false;
  private paused = false;

  constructor(
    callback: () => void,
    intervalMs: number,
    options: PollingTimerOptions = {},
  ) {
    this.callback = callback;
    this.intervalMs = Math.max(1, Number(intervalMs) || 1);
    this.runOnResume = options.runOnResume !== false;
    const candidate =
      options.scope || (typeof window !== "undefined" ? window : globalThis);
    this.scope =
      candidate && typeof candidate.setInterval === "function"
        ? candidate
        : globalThis;
    this.doc =
      options.document === undefined
        ? typeof document !== "undefined"
          ? document
          : null
        : options.document;
  }

  get active(): boolean {
    return this.handle !== null;
  }

  start(): void {
    if (this.started) {
      return;
    }

    this.started = true;
    this.listen();
    this.arm();
  }

  stop(): void {
    this.started = false;
    this.paused = false;
    this.disarm();
    this.unlisten();
  }

  private readonly onVisibilityChange = (): void => {
    if (!this.started) {
      return;
    }

    if (!this.isVisible()) {
      this.paused = true;
      this.disarm();
      return;
    }

    const wasPaused = this.paused;
    this.paused = false;
    this.arm();

    if (wasPaused && this.runOnResume) {
      this.run();
    }
  };

  private listen(): void {
    if (this.listening || !this.doc) {
      return;
    }

    try {
      if (typeof this.doc.addEventListener !== "function") {
        return;
      }

      this.doc.addEventListener("visibilitychange", this.onVisibilityChange);
      this.listening = true;
    } catch (error: any) {
      // 无 document / 旧宿主环境：退化成始终运行
    }
  }

  private unlisten(): void {
    if (!this.listening || !this.doc) {
      return;
    }

    this.listening = false;

    try {
      if (typeof this.doc.removeEventListener === "function") {
        this.doc.removeEventListener(
          "visibilitychange",
          this.onVisibilityChange,
        );
      }
    } catch (error: any) {
      // 窗口已销毁
    }
  }

  private arm(): void {
    if (this.handle || !this.started) {
      return;
    }

    if (!this.isVisible()) {
      this.paused = true;
      return;
    }

    this.handle = this.scope.setInterval(
      () => this.run(),
      this.intervalMs,
    ) as TimerHandle;
  }

  private disarm(): void {
    if (!this.handle) {
      return;
    }

    if (typeof this.scope.clearInterval === "function") {
      this.scope.clearInterval(this.handle);
    } else {
      clearInterval(this.handle);
    }
    this.handle = null;
  }

  private isVisible(): boolean {
    if (!this.doc) {
      return true;
    }

    try {
      return this.doc.visibilityState !== "hidden" && this.doc.hidden !== true;
    } catch (error: any) {
      return true;
    }
  }

  private run(): void {
    try {
      this.callback();
    } catch (error: any) {
      console.warn("[cheat plugin] 轮询回调执行失败", error);
    }
  }
}

/**
 * 停止任意轮询句柄。除了 PollingTimer 也接受裸 interval id，
 * 便于兼容旧面板 / 单测里直接塞入的 timer 值。
 */
export function stopPollingTimer(handle: PollingTimerHandle): null {
  if (handle instanceof PollingTimer) {
    handle.stop();
  } else if (handle) {
    clearInterval(handle);
  }

  return null;
}
