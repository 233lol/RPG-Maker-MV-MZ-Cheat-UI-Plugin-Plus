// @ts-check
// 复制文本到系统剪贴板。
//
// 顺序：
//   1. NW.js 的 nw.Clipboard：同步、不要求窗口焦点，游戏窗口里最可靠；
//   2. navigator.clipboard：浏览器预览 / 新版运行时；
//   3. textarea + execCommand("copy")：老 NW.js 与无权限环境兜底。
//
// 所有分支都吞掉异常并返回 false，由调用方决定提示文案。

/**
 * @param {unknown} value
 * @returns {string}
 */
function toText(value) {
  return value === null || value === undefined ? "" : String(value);
}

/**
 * @param {string} text
 * @returns {boolean}
 */
function copyWithNw(text) {
  try {
    if (typeof nw === "undefined" || !nw || !nw.Clipboard) {
      return false;
    }

    const clipboard = nw.Clipboard.get();

    if (!clipboard || typeof clipboard.set !== "function") {
      return false;
    }

    clipboard.set(text, "text");
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * @param {string} text
 * @returns {Promise<boolean>}
 */
async function copyWithNavigator(text) {
  try {
    if (
      typeof navigator === "undefined" ||
      !navigator ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== "function"
    ) {
      return false;
    }

    await navigator.clipboard.writeText(text);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * @param {string} text
 * @returns {boolean}
 */
function copyWithTextarea(text) {
  try {
    if (
      typeof document === "undefined" ||
      !document ||
      typeof document.createElement !== "function" ||
      typeof document.execCommand !== "function"
    ) {
      return false;
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();

    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);

    return !!ok;
  } catch (error) {
    return false;
  }
}

/**
 * 复制文本。空文本直接返回 false，避免往剪贴板写空内容。
 *
 * @param {unknown} value
 * @returns {Promise<boolean>}
 */
export async function copyText(value) {
  const text = toText(value);

  if (!text) {
    return false;
  }

  if (copyWithNw(text)) {
    return true;
  }

  if (await copyWithNavigator(text)) {
    return true;
  }

  return copyWithTextarea(text);
}
