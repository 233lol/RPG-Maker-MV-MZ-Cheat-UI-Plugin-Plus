// 所有卡片锚点与唯一卡片层共享的小型状态仓库。
// 状态放在 Vue 之外，这样任意面板 / tooltip 都能打开卡片，且同一时间只
// 挂载一张卡片。

export type TcgCardSide = "front" | "back";

export type TcgCardRequest = {
  kind: string;
  recordId: number;
  label?: string;
  anchor?: any;
  pinned?: boolean;
};

export type TcgCardState = {
  kind: string;
  recordId: number;
  label: string;
  anchor: any;
  pinned: boolean;
  side: TcgCardSide;
  focusToken: number;
  closing: boolean;
  openedAt: number;
};

type Listener = (state: TcgCardState | null) => void;

let listeners: Listener[] = [];
let state: TcgCardState | null = null;
let closeTimer: ReturnType<typeof setTimeout> | null = null;
let closingTimer: ReturnType<typeof setTimeout> | null = null;

function logListenerError(error: any): void {
  try {
    if (typeof console !== "undefined" && console.error) {
      console.error(
        "[Cheat] TCG card layer failed",
        (error && error.stack) || error,
      );
    }
  } catch (logError: any) {
    // 记录日志本身失败时忽略
  }
}

function emit(): void {
  const snapshot = state;

  for (const listener of listeners) {
    try {
      listener(snapshot);
    } catch (error: any) {
      logListenerError(error);
    }
  }
}

function clearTimers(): void {
  if (closeTimer) {
    clearTimeout(closeTimer);
  }

  if (closingTimer) {
    clearTimeout(closingTimer);
  }

  closeTimer = null;
  closingTimer = null;
}

export function subscribeTcgCard(listener: Listener): () => void {
  if (typeof listener !== "function") {
    return () => {};
  }

  listeners.push(listener);

  try {
    listener(state);
  } catch (error: any) {
    logListenerError(error);
  }

  return () => {
    const index = listeners.indexOf(listener);

    if (index >= 0) {
      listeners.splice(index, 1);
    }
  };
}

export function getTcgCardState(): TcgCardState | null {
  return state;
}

export function openTcgCard(request: TcgCardRequest): void {
  if (!request || !request.kind) {
    return;
  }

  clearTimers();
  state = {
    kind: request.kind,
    recordId: Number(request.recordId),
    label: request.label ? String(request.label) : "",
    anchor: request.anchor || null,
    pinned: !!request.pinned,
    side: "front",
    focusToken: 0,
    closing: false,
    openedAt: Date.now(),
  };
  emit();
}

export function closeTcgCard(): void {
  if (!state || state.closing) {
    return;
  }

  clearTimers();
  state = { ...state, closing: true };
  emit();
  closingTimer = setTimeout(() => {
    closingTimer = null;
    state = null;
    emit();
  }, 150);
}

export function scheduleTcgCardClose(delay: number): void {
  if (!state || state.closing) {
    return;
  }

  if (closeTimer) {
    clearTimeout(closeTimer);
  }

  closeTimer = setTimeout(
    () => {
      closeTimer = null;
      closeTcgCard();
    },
    Math.max(0, Number(delay) || 0),
  );
}

export function cancelTcgCardClose(): void {
  if (closeTimer) {
    clearTimeout(closeTimer);
  }

  closeTimer = null;
}

export function setTcgCardSide(side: TcgCardSide): void {
  if (!state || (side !== "front" && side !== "back") || state.side === side) {
    return;
  }

  state = { ...state, side };
  emit();
}

export function flipTcgCard(): void {
  if (!state) {
    return;
  }

  setTcgCardSide(state.side === "back" ? "front" : "back");
}

export function focusTcgCard(): void {
  if (!state) {
    return;
  }

  state = {
    ...state,
    pinned: true,
    focusToken: (state.focusToken || 0) + 1,
  };
  emit();
}

export function isTcgCardPinned(): boolean {
  return !!(state && state.pinned);
}
