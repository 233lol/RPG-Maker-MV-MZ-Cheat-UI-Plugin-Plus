// 触屏 / 粗指针设备上的界面模式。
//
// 不能只看 UA 或 `(pointer: coarse)`：Windows 二合一平板的主动指针可能被
// 识别成鼠标，但用户实际用手指操作；反过来，接上鼠标的安卓平板也不该继续
// 使用放大的触屏布局。因此初始按粗指针判断，之后跟随真实 pointerType 切换。
// 样式全部挂在 html.cheat-touch-ui 下，桌面鼠标环境不会命中这些规则。

export const TOUCH_UI_CLASS = "cheat-touch-ui";

type TouchUiListener = (active: boolean) => void;

const listeners = new Set<TouchUiListener>();

let installed = false;
let active = false;

function getWindow(): (Window & typeof globalThis) | null {
  return typeof window === "undefined" ? null : window;
}

function getDocument(): Document | null {
  return typeof document === "undefined" ? null : document;
}

function matchesCoarsePointer(win: Window): boolean {
  try {
    return (
      typeof win.matchMedia === "function" &&
      win.matchMedia("(pointer: coarse)").matches
    );
  } catch (error: any) {
    return false;
  }
}

function applyTouchUi(next: boolean): void {
  const normalized = !!next;

  if (normalized === active) {
    return;
  }

  active = normalized;

  const doc = getDocument();

  if (doc && doc.documentElement) {
    doc.documentElement.classList.toggle(TOUCH_UI_CLASS, active);
    doc.documentElement.dataset.cheatInput = active ? "touch" : "pointer";
  }

  for (const listener of [...listeners]) {
    try {
      listener(active);
    } catch (error: any) {
      console.warn("[cheat plugin] 触屏模式回调失败", error);
    }
  }
}

export function isTouchUiActive(): boolean {
  return active;
}

export function isCoarsePrimaryPointer(): boolean {
  const win = getWindow();
  return !!win && matchesCoarsePointer(win);
}

export function onTouchUiChange(listener: TouchUiListener): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function isTextEntry(target: any): boolean {
  if (!target || target.nodeType !== 1) {
    return false;
  }

  const tag = String(target.tagName || "").toLowerCase();

  if (tag === "textarea") {
    return true;
  }

  if (tag === "input") {
    const type = String(target.type || "text").toLowerCase();
    return ![
      "button",
      "checkbox",
      "color",
      "file",
      "hidden",
      "image",
      "radio",
      "range",
      "reset",
      "submit",
    ].includes(type);
  }

  return target.isContentEditable === true;
}

// 软键盘弹出后把焦点输入框滚回可视区域。只处理作弊 UI 内的文本输入，
// 避免影响游戏自己的输入框。
export function revealFocusedTouchInput(target: any): void {
  const doc = getDocument();

  if (!active || !doc || !target || typeof target.closest !== "function") {
    return;
  }

  if (!isTextEntry(target) || !target.closest("#app")) {
    return;
  }

  try {
    target.scrollIntoView({ block: "center", inline: "nearest" });
  } catch (error: any) {
    // 老旧 WebView 不支持对象参数时忽略，浏览器仍会自行滚动
  }
}

export function installTouchMode(): void {
  const win = getWindow();
  const doc = getDocument();

  if (installed || !win || !doc) {
    return;
  }

  installed = true;
  active = false;

  // 先同步应用初始状态，避免首屏先按桌面布局画出来再跳成触屏尺寸。
  applyTouchUi(matchesCoarsePointer(win));

  win.addEventListener(
    "pointerdown",
    (event: PointerEvent) => {
      const type = String(event.pointerType || "");

      if (type === "touch") {
        applyTouchUi(true);
      } else if (type === "mouse") {
        applyTouchUi(false);
      }
    },
    true,
  );

  try {
    const query = win.matchMedia("(pointer: coarse)");

    if (query && typeof query.addEventListener === "function") {
      query.addEventListener("change", () => applyTouchUi(query.matches));
    }
  } catch (error: any) {
    // matchMedia change 不可用时仍由 pointerdown 切换
  }

  doc.addEventListener(
    "focusin",
    (event: FocusEvent) => {
      if (!active) {
        return;
      }

      const target = event.target;

      // 等软键盘把可视区域缩完、Vuetify 完成弹层定位后再滚动。
      win.setTimeout(() => revealFocusedTouchInput(target), 120);
    },
    true,
  );

  const viewport = (win as any).visualViewport;

  if (viewport && typeof viewport.addEventListener === "function") {
    viewport.addEventListener("resize", () => {
      if (active) {
        revealFocusedTouchInput(doc.activeElement);
      }
    });
  }
}
