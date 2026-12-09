// @ts-check
// 把文本保存成文件。浏览器 / NW.js 都支持 Blob + <a download>。
// 没有 document 的环境（单元测试）返回 false，由调用方给提示。

/**
 * @param {string} name
 * @param {string} text
 * @param {string} [mime]
 * @returns {boolean}
 */
export function downloadText(name, text, mime) {
  try {
    if (
      typeof document === "undefined" ||
      !document ||
      typeof Blob === "undefined" ||
      typeof URL === "undefined" ||
      typeof URL.createObjectURL !== "function"
    ) {
      return false;
    }

    const blob = new Blob([text], {
      type: mime || "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    return true;
  } catch (error) {
    console.warn("[cheat plugin] 导出文本失败", error);
    return false;
  }
}
